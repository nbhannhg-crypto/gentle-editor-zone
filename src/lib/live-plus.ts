import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

export type LiveEvent = { id: string; type: "comment" | "gift" | "follow" | "like" | "join" | "share"; user: string; text?: string; gift?: string; count?: number; at: number; sim?: boolean; raw?: string; giftFinished?: boolean; giftId?: string };
export type InstantRule = { id: string; title: string; keywords: string[]; reply: string; enabled: boolean };
export type LiveLead = { id: string; eventId: string; user: string; handle: string; text: string; phone: string; gender: "unknown" | "groom" | "bride"; status: "new" | "contacted" | "done"; at: number; sim: boolean };
export type PlusConfig = { instant: boolean; vip: boolean; reconnect: boolean; capture: boolean; cooldown: number; vipGifts: string[]; vipReply: string; rules: InstantRule[] };
export const MARRIAGE_FEES = { beforeApproval: 0, seriousness: 500, afterMarriage: 1500, searchAgain: true } as const;
export const DEFAULT_PLUS: PlusConfig = {
  instant: true, vip: true, reconnect: true, capture: false, cooldown: 30,
  vipGifts: ["أسد", "مجرة", "lion", "galaxy"],
  vipReply: "{name}، شكراً على هديتك الكبيرة، الله يسعد قلبك ويرزقك الخير",
  rules: [
    { id: "register", title: "التسجيل", keywords: ["كيف اسجل", "كيف اسجّل", "كيف التسجيل", "رابط التسجيل", "ابي اسجل"], reply: "التسجيل بالرابط في البايو أو الواتساب، وبياناتك بسرية تامة", enabled: true },
    { id: "city", title: "المدينة", keywords: ["من وين", "وين موقعك", "وين ساكنه", "وين ساكنة"], reply: "أنا أم ندى من المدينة المنورة، حياك الله", enabled: true },
    { id: "fees", title: "الرسوم", keywords: ["كم الرسوم", "كم رسوم", "كم السعر", "كم المبلغ", "كم تدفع", "كم العموله", "كم العمولة"], reply: "ما فيه دفع قبل الطرف المناسب والموافقة المبدئية من الطرفين. بعدها خمسمية ريال ضمان جدية، وألف وخمسمية ريال بعد الزواج. وإذا ما تم النصيب نبحث لك عن طرف آخر بإذن الله", enabled: true },
    { id: "privacy", title: "خصوصية البيانات", keywords: ["بياناتي سريه", "بياناتي سرية", "تنشرون رقمي", "تنشرين رقمي"], reply: "بياناتك أمانة، وما ننشر رقمك أو تفاصيلك الخاصة", enabled: true },
  ],
};
export const normalizeLiveText = (text: string) => text.toLowerCase().replace(/[أإآ]/g, "ا").replace(/[\u064B-\u065F\u0640]/g, "").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
export function matchInstant(text: string, rules: InstantRule[]) {
  const normalized = ` ${normalizeLiveText(text)} `;
  return rules.find((r) => r.enabled && r.reply.trim() && r.keywords.some((k) => { const word = normalizeLiveText(k); return word.length > 1 && normalized.includes(` ${word} `); }));
}
export function firstLiveName(user: string) {
  const words = user.trim().split(/\s+/);
  const first = words[0] ?? "";
  if (["الغالي", "الطيب", "الحبيب", "الغالية", "ضيفنا", "راعي"].includes(first) || !/^[\u0621-\u064A]{2,20}$/.test(first)) return "";
  if (/^(أبو|ابو|أم|ام)$/.test(first)) { const second = words[1]; return second && /^[\u0621-\u064A]{2,20}$/.test(second) ? `${first} ${second}` : ""; }
  return first;
}
export function vipReply(event: LiveEvent, config: PlusConfig) {
  if (event.type !== "gift" || event.giftFinished === false || !config.vipGifts.some((g) => normalizeLiveText(g) === normalizeLiveText(event.gift ?? ""))) return undefined;
  return config.vipReply.replace(/\{name\}/g, firstLiveName(event.user)).replace(/\{gift\}/g, event.gift ?? "هديتك").replace(/^\s*،\s*/, "").replace(/\s+/g, " ").trim();
}
export function livePhone(text: string, country: CountryCode = "SA") {
  const normalized = text.replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) >= 0x6f0 ? c.charCodeAt(0) - 0x6f0 : c.charCodeAt(0) - 0x660));
  const candidates = normalized.match(/(?:\+|00)?\d[\d ()-]{7,18}\d/g) ?? [];
  for (const candidate of candidates) { const cleaned = candidate.replace(/[^\d+]/g, "").replace(/^00/, "+"); const phone = parsePhoneNumberFromString(cleaned, country); if (phone?.isValid()) return phone.number; }
  return "";
}
export function isLeadComment(text: string) { return /عريس|عروس|عروسه|عروسة|ابي اتزوج|أبي أتزوج|ابغى اتزوج|مواصفاتي/.test(text) || Boolean(livePhone(text)); }
export function makeLiveLead(event: LiveEvent): LiveLead {
  const text = event.text ?? "";
  return { id: crypto.randomUUID(), eventId: event.id, user: event.user, handle: event.raw?.split("|")[0] ?? "", text, phone: livePhone(text), gender: "unknown", status: "new", at: event.at, sim: Boolean(event.sim) };
}
export function insertLead(leads: LiveLead[], lead: LiveLead) {
  const existing = leads.find((l) => l.eventId === lead.eventId || (l.handle && l.handle === lead.handle && l.text === lead.text) || (l.user === lead.user && l.text === lead.text));
  return existing ? leads : [lead, ...leads];
}
export function reconnectDelay(attempt: number, closeCode: number, desired: boolean) {
  if (!desired || attempt >= 6 || [1000, 1008, 4001, 4003, 4401, 4403].includes(closeCode)) return undefined;
  return Math.min(30000, 2000 * 2 ** Math.max(0, attempt));
}
export class PlusEventGuard {
  private handled = new Set<string>();
  private last = new Map<string, number>();
  accept(event: LiveEvent, category: string, cooldown: number, now = Date.now()) {
    const id = `${category}:${event.id}`;
    const identity = event.raw?.split("|")[0] || event.user;
    const key = `${category}:${identity}`;
    const previous = this.last.get(key);
    if (this.handled.has(id) || (previous !== undefined && now - previous < cooldown * 1000)) return false;
    this.handled.add(id); this.last.set(key, now);
    if (this.handled.size > 1000) { const oldest = this.handled.values().next().value; if (oldest) this.handled.delete(oldest); }
    if (this.last.size > 1000) { const oldest = this.last.keys().next().value; if (oldest) this.last.delete(oldest); }
    return true;
  }
}
