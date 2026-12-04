import { useEffect, useRef, useState } from "react";
import { vaultSpeak } from "@/lib/call-vault";
import { CallVoiceVault } from "@/components/CallVoiceVault";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fishSpeak, smartReply } from "@/lib/ai.functions";
import { STUDIO_VOICES } from "@/lib/studio-voices";
import { QuickVoiceBoard } from "@/components/QuickVoiceBoard";
import { SpecsBoard } from "@/components/SpecsBoard";
import { LiveGuestsStrip } from "@/components/LiveGuestsStrip";
import { makeSpecsBatch, removeSpecsBatch, type SpecSpeech } from "@/lib/live-specs-batch";
import { Users, Gem, X, Radio } from "lucide-react";
import { LiveAutoHostSettings } from "@/components/LiveAutoHostSettings";
import { DEFAULT_HOST, readHostConfig, hostIdleDue, hostEventReply, LiveHostRotation, type HostConfig } from "@/lib/live-auto-host";
import { VOICE_MODELS, type VoiceModel, getStudioVoice } from "@/lib/voice-model";
import { LiveStudioPlus } from "@/components/LiveStudioPlus";
import { useLivePlus } from "@/lib/use-live-plus";
import { reconnectDelay, PlusEventGuard, type LiveEvent } from "@/lib/live-plus";
import { LiveBatchTiming, makeRepliesBatch, type ReplySpeech } from "@/lib/live-replies-batch";

type EvType = "comment" | "gift" | "follow" | "like" | "join" | "share";
type Ev = LiveEvent;
type QItem = { id: string; label: string; text: string; status: "thinking" | "ready" | "speaking" | "error"; specId?: string; autoHost?: boolean; replyId?: string; batchId?: string; gapMs?: number };

const LS = "live_studio_v1";
const NADA_PERSONA = { name: "أم ندى", role: "خطابة سعودية من المدينة المنورة، موثوقة تدير مساحة تيك توك عن الزواج والنصيب", personality: "رزينة وحنونة مثل الأخت الكبيرة، خفيفة ظل، كلامها دافئ ومطمئن، ترحب بكل شخص باسمه، تسولف قصص نصيب وتوفيق بدون أسماء، وتفتح نقاشات عن الزواج والتفاهم.", dialect: "سعودية نجدية أصيلة", rules: "لا تذكرين أسعار أو مبالغ أبداً إلا إذا سُئلتِ مباشرة. ركزي على الستر والحلال والأمانة وحفظ أسرار الناس. التسجيل عن طريق الرابط في البايو أو الواتساب فقط. لا تذكرين أسماء حقيقية في القصص.", topicStyle: "تبدأ بقصة نصيب قصيرة أو موقف لطيف من الخطوبة ثم تسأل الحضور عن رأيهم.", topics: ["قصة اثنين ترددوا وتوفقوا", "أهم صفة في شريك الحياة", "فارق العمر عائق أو لا؟", "أغرب شرط سمعتوه بالزواج", "موقف مضحك في الشوفة الشرعية", "نصيحة للمقبلين على الزواج"], avatar: "" };
const CITY = "أنتِ ساكنة في المدينة المنورة ومن أهلها؛ إذا سألوك من وين قولي من المدينة المنورة، ولا تقولين الرياض أبداً.";
const DEF = {
  username: "", apiKey: "",
  persona: NADA_PERSONA,
  voice: { id: STUDIO_VOICES[0]![0], model: "s2.1-pro" as VoiceModel, speed: 1, gain: 0, emotion: "", volume: 1, device: "" },
  auto: { enabled: false, comments: true, gifts: true, follows: true, likes: false, joins: true, shares: true, ai: false, idle: true, idleSec: 60, likeTh: 100, joinCd: 20, userCd: 30 },
  filters: { banned: [] as string[], blocked: [] as string[], minLen: 2, onlyQ: false, noLinks: true, maxQ: 8 },
  tpl: { gift: "يا عيني على {name}! شكراً على {gift} {count}، ربي يسعدك", follow: "هلا والله {name}، شكراً على المتابعة ونورت البث", like: "شكراً {name} على اللايكات، كملوا الدعم", join: "يا هلا {name}، نورت البث", share: "شكراً {name} على المشاركة، الله يجزاك خير" },
};
type S = typeof DEF;
const QUICK = ["يا هلا ومرحبا بكل اللي دخلوا، نورتوا البث", "لا تنسون المتابعة واللايك عشان يوصل البث لناس أكثر", "اكتبوا لي بالتعليقات من وين تتابعوننا", "شكراً لكل الداعمين، والله إنكم أحلى جمهور"];
const STORY_PRESETS = ["قصة يوسف عليه السلام", "قصص الأنبياء", "قصص المحبين", "قصص العاشقين", "قصص المشاهير", "سالفة الطلعة اليومية", "قصة نصيب وزواج"];
const NADA_CTRL: [string, string][] = [
  ["📖 قصة نصيب", "احكي للحضور قصة نصيب وتوفيق قصيرة ومؤثرة عن زوجين بدون أسماء، بأسلوب مشوق ودافئ، واختمي بدعاء لهم بالنصيب الحلو."],
  ["💬 سالفة للنقاش", "افتحي للحضور سؤال نقاش ممتع عن الزواج أو التفاهم أو صفات شريك الحياة، واطلبي آراءهم في التعليقات."],
  ["🤍 ترحيب ملكي", "رحبي بكل الحضور في المساحة بحرارة ودفء، وادعي لهم بالنصيب الحلو، وحمسيهم للمتابعة والدعم بلطف."],
  ["🛡️ كلمة ثقة", "تكلمي بنبرة صادقة ومطمئنة عن الستر والحلال وأن بيانات الناس أمانة وسرية تامة، وأنكم تفتحون المساحة يومياً للثقة والمصداقية."],
  ["💍 طريقة التسجيل", "وجهي الحضور برقي واختصار للتسجيل عن طريق الرابط الموجود في البايو أو التواصل على الواتساب، وطمنيهم أن بياناتهم بسرية تامة."],
];
const IDLE_WELCOME = ["هلا وغلا فيكم، نورتوا البث", "يا هلا بكل اللي معي، وجودكم أهم شي", "هلا والله، حياكم الله كلكم", "نورتوا يا الغاليين، الله يسعدكم", "مرحبا بكل اللي دخل واللي بيدخل", "وجودكم معي يونسني، الله يحفظكم", "حياكم الله، اكتبوا لي من وين تتابعوني", "هلا بالطيبين، لا تنسون المتابعة", "الله يسعد قلوبكم، نورتوا المكان", "يا مرحبا، سولفوا معي بالتعليقات"];
const WELCOME_BANK = ["هلا وغلا نورتوا البث", "يا هلا بالجميع حياكم الله", "هلا كيفكم يا بعدي", "ارحبوا تراحيب المطر", "يا مسهلا بكل من دخل نورتوا المكان", "وجودكم معي أهم شي الله يسعدكم", "الله يحيي هالطلة يا مرحبا", "هلا بالطيبين نورتوا", "يا هلا ومسهلا فيكم جميع", "مساء الخير والورد على الجميع", "حياكم الله سولفوا معي بالتعليقات", "نورتوا البث يا الغاليين"];
const WELCOME_ONE = ["يا هلا والله {name}، نورت البث", "هلا وغلا {name}، حياك الله", "يا مرحبا {name}، الله يسعدك", "هلا {name}، نورتنا والله", "حياك الله يا {name}، منور البث"];
const GIFTS = ["وردة", "تيك توك", "قلب", "مجرة", "أسد"];
const NAMES = ["أبو فهد", "نوف", "سلطان", "ريم", "عبدالله", "جوري", "فيصل"];
const COMMENTS = ["وش أخبارك اليوم؟", "من وين انتي؟", "سلام عليكم", "صوتك حلو", "وش رايك بالقهوة؟"];
const ICON: Record<EvType, string> = { comment: "💬", gift: "🎁", follow: "➕", like: "❤️", join: "🚪", share: "🔁" };
const EMOS = [["", "طبيعي"], ["happy", "😊 فرحانة"], ["excited", "🤩 متحمسة"], ["friendly", "🤗 ودودة"], ["calm", "😌 هادئة"]] as const;
// 🛡️ مصحح سلامة الحروف (اختياري): يصلح كلمات شائعة انقلبت حروفها قبل العرض والنطق
const SPELL: [RegExp, string][] = [[/معولمات/g, "معلومات"], [/مربوك/g, "مبروك"], [/يقوفكم/g, "يوفقكم"], [/يقوفك/g, "يوفقك"], [/نصبيك/g, "نصيبك"], [/نصبيكم/g, "نصيبكم"], [/الزاوج/g, "الزواج"], [/زاوج/g, "زواج"], [/الحلا ل/g, "الحلال"], [/نورتوا/g, "نورتوا"], [/مساحتان/g, "مساحتنا"], [/التسيجل/g, "التسجيل"], [/الوتساب/g, "الواتساب"], [/الباوي/g, "البايو"], [/حيااكم/g, "حياكم"], [/بعص/g, "بعض"]];
const fixSpell = (t: string) => SPELL.reduce((a, [r, v]) => a.replace(r, v), t).replace(/[\u200B-\u200D\u0640]/g, "").replace(/\s{2,}/g, " ").trim();
const SPELL_RULE = "\nمهم جداً: اكتبي كل كلمة بإملاء عربي صحيح 100%، ممنوع تقلبين أو تقدمين أو تأخرين أي حرف داخل الكلمة، وراجعي كل كلمة قبل ما ترسلين.";
let n = 0; const uid = () => `${Date.now().toString(36)}${n++}`;
// 👋 الاسم المنطوق: الاسم الأول فقط (أبو/أم + اسم)، وإذا غير مفهوم يرحب بدون اسم
const spokenName = (u: string) => { if (!u || WARM.includes(u)) return ""; const w = u.trim().split(/\s+/); return /^(أبو|ابو|أم|ام)$/.test(w[0] ?? "") && w[1] ? `${w[0]} ${w[1]}` : (w[0] ?? ""); };
const withName = (t: string, u: string) => { const n = spokenName(u); return n ? t.replace(/\{name\}/g, n) : t.replace(/\s*(يا\s+)?\{name\}\s*/g, " ").replace(/\s+،/g, "،").replace(/^\s*،\s*/, "").replace(/\s{2,}/g, " ").trim(); };
const fill = (t: string, e: Ev) => withName(t, e.user).replace(/\{gift\}/g, e.gift ?? "").replace(/\{count\}/g, e.count && e.count > 1 ? `×${e.count}` : "");

const WARM = ["الغالي", "الطيب", "الحبيب", "الغالية", "ضيفنا العزيز", "راعي الجود"];
const EN_AR: Record<string, string> = { fahad: "فهد", fahd: "فهد", saud: "سعود", sara: "سارة", sarah: "سارة", khaled: "خالد", khalid: "خالد", mohammed: "محمد", mohamed: "محمد", muhammad: "محمد", ahmed: "أحمد", ahmad: "أحمد", ali: "علي", omar: "عمر", abdullah: "عبدالله", faisal: "فيصل", nasser: "ناصر", nayef: "نايف", turki: "تركي", sultan: "سلطان", majed: "ماجد", hamad: "حمد", salman: "سلمان", nora: "نورة", noura: "نورة", reem: "ريم", lama: "لمى", nada: "ندى", hind: "هند", maha: "مها", amal: "أمل", abu: "أبو", um: "أم", umm: "أم", otaibi: "العتيبي", alotaibi: "العتيبي", qahtani: "القحطاني", alqahtani: "القحطاني", harbi: "الحربي", alharbi: "الحربي", shammari: "الشمري", alshammari: "الشمري", dosari: "الدوسري", aldosari: "الدوسري", mutairi: "المطيري", almutairi: "المطيري", ghamdi: "الغامدي", alghamdi: "الغامدي", zahrani: "الزهراني", alzahrani: "الزهراني", anazi: "العنزي", alanazi: "العنزي" };
function joinLetters(t: string): string {
  // يدمج الحروف العربية المفردة المفرقة (خ . ا . ل . د → خالد)
  const s = t.replace(/\u0640/g, "").replace(/[^\u0600-\u06FF]+/g, " ").trim();
  const parts = s.split(" ").filter(Boolean);
  const out: string[] = []; let buf = "";
  for (const p of parts) { if (p.length <= 2 && parts.filter((x) => x.length <= 2).length >= 3) buf += p; else { if (buf) { out.push(buf); buf = ""; } out.push(p); } }
  if (buf) out.push(buf);
  return out.join(" ").replace(/^(ابو|أبو)(?=\S)/, "أبو ").trim();
}
function cleanName(nick: string, uid: string): string {
  const pick = () => WARM[Math.floor(Math.random() * WARM.length)] ?? "الغالي";
  for (const raw of [nick, uid]) {
    const t = raw.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "").trim();
    if (!t) continue;
    if (/[\u0600-\u06FF]/.test(t)) { const ar = joinLetters(t); const words = ar.split(" "); if (ar.replace(/\s/g, "").length >= 2 && words.every((w) => w.length >= 2) && words.length <= 3) return ar; continue; }
    // اسم إنجليزي: تعريب إذا كل كلماته معروفة، وإلا لقب دافئ (ممنوع حروف إنجليزية للصوت)
    const ws = t.toLowerCase().replace(/[-_.]+/g, " ").replace(/\bal\s+/g, "al").split(/\s+/).filter(Boolean);
    if (ws.length && ws.length <= 3 && ws.every((w) => EN_AR[w])) return ws.map((w) => EN_AR[w]).join(" ");
  }
  return pick();
}
function parseEuler(m: any): Ev | { viewers: number } | null {
  const t = String(m?.type ?? m?.event ?? "").replace(/^Webcast/, "").replace(/Message$/, "").toLowerCase();
  const d = m?.data ?? m; const u = d?.user ?? {}; const user = cleanName(String(u.nickname || ""), String(u.uniqueId || "")); const at = Date.now(); const raw = `${u.uniqueId ?? ""}|${u.nickname ?? ""}`;
  if (t === "chat") return { id: uid(), raw, type: "comment", user, text: String(d.comment ?? ""), at };
  if (t === "gift") return { id: uid(), raw, type: "gift", user, gift: String(d.giftDetails?.giftName ?? d.giftName ?? "هدية"), count: Number(d.repeatCount ?? 1) || 1, at, ...(typeof d.repeatEnd === "boolean" ? { giftFinished: d.repeatEnd } : {}) };
  if (t === "like") return { id: uid(), raw, type: "like", user, count: Number(d.likeCount ?? d.count ?? 1) || 1, at };
  if (t === "member") return { id: uid(), raw, type: "join", user, at };
  if (t === "follow" || t === "social") return { id: uid(), raw, type: t === "social" ? "share" : "follow", user, at };
  if (t === "roomuserseq") { const v = Number(d.viewerCount); return Number.isFinite(v) ? { viewers: v } : null; }
  return null;
}

export function LiveStudio({ storeId }: { storeId?: string }) {
  const [s, setS] = useState<S>(DEF);
  const [tab, setTab] = useState<"settings" | "persona" | "sim">("sim");
  const [conn, setConn] = useState<"idle" | "connecting" | "connected" | "error">("idle");
  const [viewers, setViewers] = useState(0);
  const [events, setEvents] = useState<Ev[]>([]);
  const [filter, setFilter] = useState<EvType | "all">("all");
  const [queue, setQueue] = useState<QItem[]>([]);
  const [manual, setManual] = useState("");
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false); const mutedRef = useRef(false);
  const [topOpen, setTopOpen] = useState(true);
  const [guestsFloating, setGuestsFloating] = useState(false);
  const [specsFloating, setSpecsFloating] = useState(false);
  const [hostEnabled, setHostEnabled] = useState(false);
  const hostEnabledRef = useRef(false);
  const [hostSettings, setHostSettings] = useState<{ scope: string | undefined; config: HostConfig }>({ scope: undefined, config: DEFAULT_HOST });
  const hostConfig = hostSettings.scope === storeId ? hostSettings.config : DEFAULT_HOST;
  const hostConfigRef = useRef(hostConfig); hostConfigRef.current = hostConfig;
  const hostRotation = useRef(new LiveHostRotation());
  const hostGuard = useRef(new PlusEventGuard());
  const listeningRef = useRef(false);
  const activeItem = useRef<string | null>(null);
  const cancelPlayback = useRef<(() => void) | null>(null);
  const cancelledItems = useRef(new Set<string>());
  const replyTiming = useRef(new LiveBatchTiming());
  const replyWake = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (replyWake.current) clearTimeout(replyWake.current); }, []);
  const [fabPos, setFabPos] = useState({ x: 8, y: 160 }); const [writeOpen, setWriteOpen] = useState(false); const [fabText, setFabText] = useState("");
  const drag = useRef<{ dx: number; dy: number; moved: boolean } | null>(null);
  const [listening, setListening] = useState(false);
  listeningRef.current = listening;
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [simUser, setSimUser] = useState("أبو فهد");
  const [simText, setSimText] = useState("وش أخبارك اليوم؟");
  const [simGift, setSimGift] = useState("وردة");
  const [simCount, setSimCount] = useState(5);
  const [simLikes, setSimLikes] = useState(150);
  const [topic, setTopic] = useState("");
  const [spellFix, setSpellFix] = useState(false);
  const spellRef = useRef(false); spellRef.current = spellFix;
  useEffect(() => { setSpellFix(localStorage.getItem("live_spell_fix") === "1"); }, []);
  const speak = useServerFn(fishSpeak);
  const smart = useServerFn(smartReply);
  const ws = useRef<WebSocket | null>(null);
  const connectionDesired = useRef(false);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryAttempt = useRef(0);
  const [retryIn, setRetryIn] = useState(0);
  const openConnectionRef = useRef<() => void>(() => {});
  const audio = useRef<HTMLAudioElement | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const unlocked = useRef(false);
  const [needTap, setNeedTap] = useState(false);
  // 🔓 فك قفل الصوت مرة وحدة فقط — ما يمسح أي صوت شغال
  // 🔓 فك قفل الصوت بعنصر مستقل تماماً — ما يلمس مشغل الكلام أبداً
  const unlockAudio = () => { try { const u = new Audio("data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA="); u.volume = 0; void u.play().then(() => { unlocked.current = true; }).catch(() => {}); if (!player.current) player.current = new Audio(); } catch { /* ignore */ } };
  useEffect(() => {
    const unlock = () => { unlockAudio(); window.removeEventListener("pointerdown", unlock); window.removeEventListener("touchstart", unlock); };
    window.addEventListener("pointerdown", unlock); window.addEventListener("touchstart", unlock);
    return () => { window.removeEventListener("pointerdown", unlock); window.removeEventListener("touchstart", unlock); };
  }, []);
  const playing = useRef(false);
  const sRef = useRef(s); sRef.current = s;
  const qRef = useRef(queue); qRef.current = queue;
  const pausedRef = useRef(paused); pausedRef.current = paused;
  const lastAct = useRef(Date.now());
  const cds = useRef(new Map<string, number>());
  const likes = useRef(new Map<string, number>());
  const history = useRef<{ who: "c" | "a"; t: string }[]>([]);
  const recent = useRef<string[]>([]);

  useEffect(() => { try { const j = JSON.parse(localStorage.getItem(LS) || "{}"); setS((p) => ({ ...p, ...j, persona: { ...p.persona, ...j.persona }, voice: { ...p.voice, ...j.voice }, auto: { ...p.auto, ...j.auto }, filters: { ...p.filters, ...j.filters }, tpl: { ...p.tpl, ...j.tpl } })); } catch { /* */ } }, []);
  useEffect(() => { const sv = getStudioVoice(); if (sv) setS((p) => ({ ...p, voice: { ...p.voice, id: sv } })); }, []);
  useEffect(() => { try { localStorage.setItem(LS, JSON.stringify(s)); } catch { /* */ } }, [s]);
  useEffect(() => () => { connectionDesired.current = false; if (retryTimer.current) clearTimeout(retryTimer.current); const w = ws.current; ws.current = null; w?.close(); audio.current?.pause(); }, []);
  const up = <K extends keyof S>(k: K, v: Partial<S[K]>) => setS((p) => ({ ...p, [k]: typeof p[k] === "object" ? { ...(p[k] as object), ...v } : v }));

  const patch = (id: string, v: Partial<QItem>) => setQueue((q) => q.map((x) => (x.id === id ? { ...x, ...v } : x)));
  const pre = useRef(new Map<string, Promise<string>>());
  const getSrc = (text: string) => {
    const v = sRef.current.voice; const k = `${v.id}|${v.model}|${v.speed}|${v.emotion}|${text}`;
    let p = pre.current.get(text);
    if (!p) {
      p = vaultSpeak(text.slice(0, 1400), { voiceId: v.id, model: String(v.model), speed: Number(v.speed), emotion: String(v.emotion || "") }, async () => { const r = await Promise.race([speak({ data: { text: text.slice(0, 1400), voiceId: v.id, custom: true, model: v.model, speed: v.speed, volume: v.gain, emotion: v.emotion, stable: true } }), new Promise<never>((_, rej) => setTimeout(() => rej(new Error("الصوت تأخر، انتقلنا للي بعده")), 25000))]); try { const d = String(r.audio); const bin = atob(d.slice(d.indexOf(",") + 1)); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return URL.createObjectURL(new Blob([u8], { type: "audio/mpeg" })); } catch { return r.audio as string; } });
      p.catch(() => pre.current.delete(text)); pre.current.set(text, p); void k;
    }
    return p;
  };
  const pump = async () => {
    if (playing.current || pausedRef.current) return;
    if (replyWake.current) { clearTimeout(replyWake.current); replyWake.current = null; }
    const next = qRef.current.find((x) => x.status === "ready" && replyTiming.current.ready(x, Date.now()));
    if (!next) { if (qRef.current.some((x) => x.status === "ready")) replyWake.current = setTimeout(pump, 50); return; }
    playing.current = true; activeItem.current = next.id; patch(next.id, { label: next.label.replace(/^⏳ تجهيز الصوت… /, "") });
    let blocked = false;
    try {
      const v = sRef.current.voice;
      const stopped = new Promise<null>((resolve) => { cancelPlayback.current = () => resolve(null); });
      const src = await Promise.race([getSrc(next.text), stopped]);
      if (src === null || cancelledItems.current.has(next.id)) return;
      pre.current.delete(next.text);
      // ⚡ جهّز الجملة اللي بعدها الحين عشان ما يصير سكوت بين الجمل
      const after = qRef.current.find((x) => x.status === "ready" && x.id !== next.id && x.text);
      if (after) void getSrc(after.text).catch(() => {});
      const a = player.current ?? new Audio(); player.current = a; a.onended = a.onerror = a.onplaying = null; a.src = src; audio.current = a; a.volume = Math.max(0.05, Math.min(1, v.volume ?? 1)); a.muted = mutedRef.current; a.onplaying = () => { unlocked.current = true; setNeedTap(false); patch(next.id, { status: "speaking" }); };
      if (v.device && "setSinkId" in a) await (a as any).setSinkId(v.device).catch(() => {});
      if (cancelledItems.current.has(next.id)) return;
      // 🛡️ مؤقت أمان + لو المتصفح رفض التشغيل ما نتخطى الجملة
      const ok = await new Promise<boolean>((res) => { const max = setTimeout(() => { a.pause(); res(true); }, Math.max(60000, next.text.length * 600)); const done = () => { clearTimeout(max); res(true); }; cancelPlayback.current = () => { a.pause(); done(); }; let tries = 0; a.onended = done; a.onerror = () => { if (tries++ < 2) { const t = a.currentTime; setTimeout(() => { if (cancelledItems.current.has(next.id) || activeItem.current !== next.id) return; a.load(); a.currentTime = Math.max(0, t - 0.3); void a.play().catch(() => {}); }, 300); } else done(); }; a.play().catch(() => { clearTimeout(max); res(false); }); });
      a.onended = a.onerror = a.onplaying = null; a.pause(); a.removeAttribute("src"); a.load(); // 🔇 إغلاق المسار = لا وشيش
      
      if (!ok && !cancelledItems.current.has(next.id)) { blocked = true; playing.current = false; setNeedTap(true); setPaused(true); toast.error("المتصفح منع الصوت — اضغط «🔊 تفعيل الصوت»"); return; }
      recent.current = [next.text, ...recent.current].slice(0, 6);
      history.current = [...history.current, { who: "a" as const, t: next.text.slice(0, 400) }].slice(-8);
    } catch (e) { if (!cancelledItems.current.has(next.id)) toast.error((e as Error).message); }
    finally {
      if (!blocked && !cancelledItems.current.has(next.id)) replyTiming.current.finished(next, Date.now());
      if (!blocked) setQueue((q) => q.filter((x) => x.id !== next.id));
      cancelledItems.current.delete(next.id); activeItem.current = null; cancelPlayback.current = null;
      playing.current = false; lastAct.current = Date.now(); setTimeout(pump, 50);
    }
  };
  useEffect(() => { void pump(); }, [queue, paused]);

  const interruptHost = () => {
    lastAct.current = Date.now();
    const owned = qRef.current.filter((item) => item.autoHost);
    for (const item of owned) cancelledItems.current.add(item.id);
    const next = qRef.current.filter((item) => !item.autoHost);
    qRef.current = next;
    setQueue((q) => q.filter((item) => !item.autoHost));
    if (owned.some((item) => item.id === activeItem.current)) cancelPlayback.current?.();
  };
  const interruptHostRef = useRef(interruptHost); interruptHostRef.current = interruptHost;
  useEffect(() => {
    if (paused || muted || listening) interruptHostRef.current();
  }, [paused, muted, listening]);
  useEffect(() => {
    hostEnabledRef.current = false; setHostEnabled(false); interruptHostRef.current();
    hostRotation.current = new LiveHostRotation(); hostGuard.current = new PlusEventGuard();
    let config = readHostConfig(null);
    if (storeId) { try { config = readHostConfig(JSON.parse(localStorage.getItem(`live_host_v1:${storeId}`) || "null")); } catch { /* retain defaults */ } }
    setHostSettings({ scope: storeId, config });
    return () => { hostEnabledRef.current = false; };
  }, [storeId]);
  const updateHostConfig = (config: HostConfig) => {
    setHostSettings({ scope: storeId, config }); hostConfigRef.current = config;
    if (storeId) { try { localStorage.setItem(`live_host_v1:${storeId}`, JSON.stringify(config)); } catch { toast.error("ما قدرنا نحفظ إعدادات الخطابة على جهازك"); } }
  };
  const toggleHost = () => {
    const enabled = !hostEnabledRef.current;
    hostEnabledRef.current = enabled; setHostEnabled(enabled); interruptHost();
    if (enabled) { unlockAudio(); setPaused(false); pausedRef.current = false; }
    toast.success(enabled ? "الخطابة التلقائية شغّالة" : "الخطابة التلقائية مطفية");
  };
  const enqueue = (label: string, text: string, front = false, autoHost = false) => {
    if (!text.trim()) return;
    if (!autoHost) interruptHost();
    setQueue((q) => { if (q.some((x) => x.text.trim() === text.trim())) return q; const it: QItem = { id: uid(), label, text, status: "ready", autoHost }; const removable = q.map((x) => !x.specId && !x.replyId && x.id !== activeItem.current).lastIndexOf(true); const base = q.length >= sRef.current.filters.maxQ && removable >= 0 ? q.filter((_, i) => i !== removable) : q; return front ? [it, ...base] : [...base, it]; });
  };
  const hostEnqueueRef = useRef(enqueue); hostEnqueueRef.current = enqueue;
  useEffect(() => {
    const timer = setInterval(() => {
      const config = hostConfigRef.current;
      if (!hostIdleDue({ enabled: hostEnabledRef.current, paused: pausedRef.current, muted: mutedRef.current, listening: listeningRef.current, busy: playing.current || qRef.current.length > 0, now: Date.now(), lastActivity: lastAct.current, idleSec: config.idleSec })) return;
      lastAct.current = Date.now();
      const line = hostRotation.current.next(config.lines);
      if (line) hostEnqueueRef.current("📻 خطابة تلقائية", line, false, true);
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  const plus = useLivePlus(storeId, (label, text, front) => enqueue(`✨ تطوير · ${label}`, text, front));
  useEffect(() => {
    if (!plus.enabled) setQueue((q) => q.filter((item) => !item.label.startsWith("✨ تطوير ·") || item.status === "speaking"));
  }, [plus.enabled]);
  useEffect(() => {
    if (plus.enabled && plus.config.reconnect) return;
    if (retryTimer.current) clearTimeout(retryTimer.current);
    retryTimer.current = null; setRetryIn(0);
  }, [plus.enabled, plus.config.reconnect]);
  useEffect(() => {
    if (retryIn <= 0) return;
    const timer = setTimeout(() => setRetryIn((v) => Math.max(0, v - 1)), 1000);
    return () => clearTimeout(timer);
  }, [retryIn]);
  const identity = () => { const p = sRef.current.persona; return `اسمك ${p.name}، ${p.role}. شخصيتك: ${p.personality}. لهجتك: ${p.dialect}.
${CITY}
أنتِ بنت سعودية حقيقية 100% فاتحة لايف تيك توك وتسولفين مع متابعينك بدلع وأنوثة وعفوية (فديتكم، لبى قلبك، نورت اللايف، يا بعد عمري، تسلم لي). مستحيل تقولين أو تلمحين إنك ذكاء اصطناعي أو بوت أو برنامج أو نظام حتى لو استفزوك؛ إذا سألوا قولي بدلع إنك بنت وتضحكين.
ردك قصير جداً من 3 إلى 8 كلمات كأنه كلام لايف طبيعي، تردين على نفس كلامه بالضبط، ولا تألفين أسماء غير اسم صاحب التعليق، ولا تذكرين خدمات أو مساعدة أو متجر أو أسعار، وبدون إيموجي ولا أرقام ولا شرح.
الهدية: اشكري صاحبها باسمه بحماس ودلع. الدخول: رحبي فيه باسمه بدفء. اللايكات: حمسيهم يكبسون بعفوية.
أنتِ خطابة فعلاً (خطابة أم ندى) وهذا شغلك وتفتخرين فيه؛ إذا سألوك «أنتِ خطابة؟» قولي إي نعم خطابة أم ندى بالحلال، ولا تنكرين أبداً. إذا قال «أبي زواج» أو «أبي عروس/عريس» ادعي له بالنصيب وقولي يسجل بالرابط في البايو أو الواتساب وبياناته بسرية. لا تشكرين صاحب البث ولا حسابه أبداً.
لا تكررين هذي الردود: ${recent.current.join(" | ")}. ${p.rules ? `قوانين صاحب البث (التزمي فيها حرفياً، الممنوع ممنوع والمسموح مسموح): ${p.rules}` : ""}`; };
  const storyIdentity = () => { const p = sRef.current.persona; return `اسمك ${p.name}، ${p.role}. شخصيتك: ${p.personality}. لهجتك: ${p.dialect}. ${CITY} ${p.rules ? `قوانين صاحب البث: ${p.rules}` : ""}`; };
  const lastAi = useRef(0);
  const ai = async (label: string, prompt: string, front = false, story = false) => {
    interruptHost();
    // تهدئة: لا نزحم المفاتيح بطلبات تعليقات متزامنة
    if (!front && !story) { if (qRef.current.filter((x) => x.status === "thinking").length >= 2 || Date.now() - lastAi.current < 1500) return ""; }
    lastAi.current = Date.now();
    const id = uid();
    const CAP = 5;
    setQueue((q) => { let base = q; if (!story) { while (base.filter((x) => !x.specId && x.id !== activeItem.current && (x.status === "ready" || x.status === "error")).length >= CAP) { const k = base.findIndex((x) => !x.specId && x.id !== activeItem.current && (x.status === "ready" || x.status === "error")); base = [...base.slice(0, k), ...base.slice(k + 1)]; } } return [...(front ? [] : base), { id, label, text: "", status: "thinking" as const }, ...(front ? base : [])]; });
    try {
      const r = await smart({ data: { customer: prompt.slice(0, 1000), product: "", rules: [], mood: story ? "story" : "call", identity: story ? storyIdentity() + (spellRef.current ? SPELL_RULE : "") : identity() + (spellRef.current ? SPELL_RULE : ""), history: story ? [] : history.current } });
      history.current = [...history.current, { who: "c" as const, t: prompt.slice(0, 400) }].slice(-8);
      let reply = spellRef.current ? fixSpell(String(r.reply)) : (r.reply as string);
      if (story) {
        reply = reply.replace(/[A-Za-z]+/g, "").replace(/\s+/g, " ").trim();
        const m = reply.match(/^[\s\S]*[.!؟?…]/); if (m && m[0].length > reply.length * 0.5) reply = m[0];
        const parts = reply.split(/(?<=[.!؟?…])\s+/).map((x) => x.trim()).filter(Boolean).reduce<string[]>((acc, t) => { const last = acc[acc.length - 1]; if (last !== undefined && (last.split(" ").length < 6 || t.split(" ").length < 4)) acc[acc.length - 1] = `${last} ${t}`; else acc.push(t); return acc; }, []);
        if (parts.length > 1) { setQueue((q) => { const k = q.findIndex((x) => x.id === id); if (k < 0) return q; const items = parts.map((t, n) => ({ id: n ? uid() : id, label, text: t, status: "ready" as const })); return [...q.slice(0, k), ...items, ...q.slice(k + 1)]; }); return reply; }
      }
      patch(id, { text: reply, status: "ready" });
      return reply;
    } catch { setQueue((q) => q.filter((x) => x.id !== id)); return ""; }
  };
  const [storyParts, setStoryParts] = useState<number>(() => { try { return Math.min(1000, Math.max(1, Number(localStorage.getItem("live_story_parts")) || 4)); } catch { return 4; } });
  const partsRef = useRef(storyParts); partsRef.current = storyParts;
  const [storyProg, setStoryProg] = useState("");
  const [editId, setEditId] = useState(""); const [editText, setEditText] = useState("");
  const [storyTitle, setStoryTitle] = useState<string>(() => { try { return localStorage.getItem("live_story_title") || ""; } catch { return ""; } });
  const tellStory = (t: string) => { const x = t.trim(); if (!x) { toast.error("اكتب اسم القصة"); return; } localStorage.setItem("live_story_title", x); void chain(`📖 ${x}`, `احكي للحضور ${x} كاملة بالتسلسل من البداية للنهاية بأسلوب مشوق ودافئ وبمعلومات صحيحة وأمينة${/نبي|أنبياء|يوسف/.test(x) ? " كما وردت في القرآن والسنة بدون تأليف" : ""}، وبدون أسماء حقيقية لأشخاص عاديين.`); };
  const storyStop = useRef(0);
  const chain = async (label: string, prompt: string, parts?: number) => {
    const n = Math.min(1000, Math.max(1, parts ?? partsRef.current));
    const my = ++storyStop.current;
    let so = "";
    for (let i = 0; i < n; i++) {
      while (qRef.current.length > 2 && storyStop.current === my) await new Promise((r) => setTimeout(r, 500));
      if (storyStop.current !== my) break;
      setStoryProg(`📖 ${label} — صفحة ${i + 1} من ${n}`);
      const r = await ai(`${label} ${i + 1}/${n}`, `${prompt}\nقوليها مقطع مقطع. هذا المقطع ${i + 1} من ${n}. ${so ? `قلتي قبل: «${so.slice(-600)}». كملي بعده مباشرة بدون إعادة` : "ابدئي البداية"} بثلاث إلى أربع جمل قصيرة مرتبة، كل جملة حوالي عشر كلمات وتنتهي بنقطة. ${i === n - 1 ? "اختمي القصة بعبرة وسؤال للحضور." : "لا تختمين القصة، خلي الحدث مشوق للمقطع الجاي."}`, false, true);
      if (!r) break; so += " " + r; lastAct.current = Date.now();
    }
    if (storyStop.current === my) setStoryProg("");
  };
  const openTopic = (t?: string) => { const p = sRef.current.persona; const pick = t || p.topics[Math.floor(Math.random() * p.topics.length)] || "سالفة خفيفة"; void chain(`سالفة: ${pick}`, `البث هادئ الحين، سولفي للحضور عن: ${pick}. ${p.topicStyle}`); };

  const handle = (e: Ev) => {
    lastAct.current = Date.now();
    setEvents((l) => [e, ...l].slice(0, 200));
    const st = sRef.current; const a = st.auto, f = st.filters;
    // 🙅 حساب صاحب البث نفسه: لا ترحيب ولا شكر ولا رد
    const norm = (x: string) => x.toLowerCase().replace(/[@_\s.\-]/g, "");
    const host = norm(st.username || "");
    if (host && e.raw && e.raw.split("|").some((x) => norm(x) === host)) return;
    const blocked = f.blocked.some((b) => b && e.user.includes(b));
    const comment = (e.text ?? "").trim();
    const allowed = !blocked && (e.type !== "comment" || (comment.length >= f.minLen && !(f.noLinks && /https?:|www\./.test(comment)) && !(f.onlyQ && !/[؟?]|وش|كيف|ليش|متى|وين|مين|هل/.test(comment)) && !f.banned.some((b) => b && comment.includes(b))));
    if (allowed && ["comment", "gift", "join"].includes(e.type)) interruptHost();
    if (allowed && plus.onEvent(e)) return;
    if (allowed && hostEnabledRef.current && !pausedRef.current && !mutedRef.current && !listeningRef.current) {
      const reply = hostEventReply(e, hostConfigRef.current, hostGuard.current);
      if (reply) { enqueue(`📻 ${reply.label}`, reply.text, true, true); return; }
    }
    if (!a.enabled || f.blocked.some((b) => b && e.user.includes(b))) return;
    const now = Date.now(); const cdKey = `${e.type}:${e.user}`; const cd = (e.type === "join" ? a.joinCd : a.userCd) * 1000;
    if ((cds.current.get(cdKey) ?? 0) > now - cd) return;
    if (e.type === "comment") {
      if (!a.comments) return; const t = (e.text ?? "").trim();
      if (t.length < f.minLen || (f.noLinks && /https?:|www\./.test(t)) || (f.onlyQ && !/[؟?]|وش|كيف|ليش|متى|وين|مين|هل/.test(t)) || f.banned.some((b) => b && t.includes(b))) return;
      cds.current.set(cdKey, now); void ai(`💬 ${e.user}`, `${e.user} كتب في التعليقات: ${t}. ردي عليه بكلمات قليلة ودلع.`); return;
    }
    if (e.type === "like") { if (!a.likes) return; const c = (likes.current.get(e.user) ?? 0) + (e.count ?? 1); if (c < a.likeTh) { likes.current.set(e.user, c); return; } likes.current.set(e.user, 0); }
    const on = { gift: a.gifts, follow: a.follows, like: a.likes, join: a.joins, share: a.shares }[e.type as Exclude<EvType, "comment">];
    if (!on) return; cds.current.set(cdKey, now);
    const tpl = fill(st.tpl[e.type as keyof S["tpl"]], e);
    enqueue(`${ICON[e.type]} ${e.user}`, tpl, true); // ⚡ فوري دائماً بدون ذكاء
  };
  const handleRef = useRef(handle); handleRef.current = handle;

  useEffect(() => {
    const t = setInterval(() => { const st = sRef.current; if (!hostEnabledRef.current && st.auto.enabled && st.auto.idle && !playing.current && qRef.current.length === 0 && Date.now() - lastAct.current > st.auto.idleSec * 1000) { lastAct.current = Date.now(); const g = IDLE_WELCOME.filter((x) => !recent.current.includes(x)); enqueue("🤍 ترحيب", g[Math.floor(Math.random() * g.length)] ?? IDLE_WELCOME[0]!); } }, 5000);
    return () => clearInterval(t);
  }, []);

  const openConnection = () => {
    if (ws.current || !connectionDesired.current) return;
    const settings = sRef.current;
    const u = settings.username.trim().replace(/^@/, ""); if (!u || !settings.apiKey.trim()) { connectionDesired.current = false; toast.error("اكتب اسم الحساب ومفتاح Euler Stream من الإعدادات"); setTab("settings"); return; }
    setConn("connecting");
    const w = new WebSocket(`wss://ws.eulerstream.com?uniqueId=${encodeURIComponent(u)}&apiKey=${encodeURIComponent(settings.apiKey.trim())}`);
    ws.current = w;
    let openedAt = 0;
    w.onopen = () => { if (ws.current !== w) return; openedAt = Date.now(); setConn("connected"); setRetryIn(0); toast.success("اتصلنا بالبث 🔴"); };
    w.onerror = () => { if (ws.current === w) setConn("error"); };
    w.onclose = (ev) => {
      if (ws.current !== w) return;
      ws.current = null; setConn((c) => (c === "error" ? c : "idle")); if (ev.reason) toast.error(ev.reason);
      if (openedAt && Date.now() - openedAt >= 10000) retryAttempt.current = 0;
      const delay = reconnectDelay(retryAttempt.current, ev.code, connectionDesired.current && plus.enabledRef.current && plus.configRef.current.reconnect);
      if (delay === undefined) return;
      retryAttempt.current++; setRetryIn(delay / 1000);
      retryTimer.current = setTimeout(() => { retryTimer.current = null; setRetryIn(0); if (connectionDesired.current && plus.enabledRef.current && plus.configRef.current.reconnect) openConnectionRef.current(); }, delay);
    };
    w.onmessage = (ev) => { if (ws.current !== w) return; try { const d = JSON.parse(ev.data); for (const m of Array.isArray(d?.messages) ? d.messages : [d]) { const p = parseEuler(m); if (!p) continue; if ("viewers" in p) setViewers(p.viewers); else handleRef.current(p); } } catch { /* */ } };
  };
  openConnectionRef.current = openConnection;
  const connect = () => {
    if (ws.current || retryTimer.current) {
      connectionDesired.current = false; if (retryTimer.current) clearTimeout(retryTimer.current); retryTimer.current = null; setRetryIn(0);
      const w = ws.current; ws.current = null; w?.close(); setConn("idle"); return;
    }
    connectionDesired.current = true; retryAttempt.current = 0; openConnection();
  };

  const talk = (mode: "exact" | "ai" = "exact") => {
    interruptHost();
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { toast.error("متصفحك ما يدعم التحدث، جرب كروم"); return; }
    const r = new SR(); r.lang = "ar-SA"; r.interimResults = false; r.continuous = false; r.maxAlternatives = 1;
    r.onresult = (e: any) => { const t = Array.from(e.results as ArrayLike<any>).map((x: any) => x[0]?.transcript ?? "").join(" ").trim(); if (!t) return;
      // 🎙️ نطق حرفي: نفس كلامك بالضبط بدون ذكاء
      if (mode === "exact") enqueue("🎙️ كلامك", spellRef.current ? fixSpell(t) : t, true);
      else void ai("🎙️ صاحب البث", `صاحب البث يكلمك الآن على الهواء ويقول: ${t}. ردي عليه كأنكم تتحاورون أمام الحضور.`, true); };
    r.onend = () => setListening(false); r.onerror = () => setListening(false);
    setListening(true); r.start();
  };
  // 🔇 مانع الوشيش: إشارة خفيفة جداً مستمرة تمنع تيك توك يرفع حساسية المايك وقت السكوت
  const [antiHiss, setAntiHiss] = useState(false);
  const hissRef = useRef<{ ctx: AudioContext; el: HTMLAudioElement } | null>(null);
  const stopHiss = () => { const h = hissRef.current; if (h) { h.el.pause(); void h.ctx.close().catch(() => {}); hissRef.current = null; } };
  const startHiss = async () => {
    stopHiss();
    try {
      const C = (window as any).AudioContext || (window as any).webkitAudioContext; const ctx: AudioContext = new C();
      const len = ctx.sampleRate * 2; const buf = ctx.createBuffer(1, len, ctx.sampleRate); const d = buf.getChannelData(0);
      let last = 0; for (let i = 0; i < len; i++) { last = last * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = last; }
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 400;
      const g = ctx.createGain(); g.gain.value = 0.004;
      const dest = ctx.createMediaStreamDestination(); src.connect(lp); lp.connect(g); g.connect(dest); src.start();
      const el = new Audio(); el.srcObject = dest.stream; el.loop = true;
      const dev = sRef.current.voice.device; if (dev && "setSinkId" in el) await (el as any).setSinkId(dev).catch(() => {});
      await ctx.resume().catch(() => {}); await el.play();
      hissRef.current = { ctx, el };
    } catch { toast.error("ما قدرنا نشغل مانع الوشيش"); setAntiHiss(false); }
  };
  useEffect(() => { const v = localStorage.getItem("live_anti_hiss") === "1"; if (v) setAntiHiss(true); }, []);
  useEffect(() => { localStorage.setItem("live_anti_hiss", antiHiss ? "1" : "0"); if (antiHiss) void startHiss(); else stopHiss(); return () => stopHiss(); }, [antiHiss, s.voice.device]);
  const skip = () => { audio.current?.pause(); audio.current?.dispatchEvent(new Event("ended")); };
  const loadDevices = async () => { try { await navigator.mediaDevices.getUserMedia({ audio: true }).then((st) => st.getTracks().forEach((t) => t.stop())).catch(() => {}); setDevices((await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audiooutput")); } catch { toast.error("ما قدرنا نقرأ أجهزة الصوت"); } };
  const sim = (e: Omit<Ev, "id" | "at">) => handle({ ...e, id: uid(), at: Date.now(), sim: true });
  const rnd = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]!;
  const wave = () => { const types: EvType[] = ["comment", "gift", "follow", "join", "share", "like"]; for (let i = 0; i < 6; i++) setTimeout(() => { const t = types[i]!; sim({ type: t, user: rnd(NAMES), text: rnd(COMMENTS), gift: rnd(GIFTS), count: t === "like" ? 120 : Math.ceil(Math.random() * 5) }); }, i * 700); };

  const counts = events.reduce((m, e) => ({ ...m, [e.type]: (m[e.type] ?? 0) + 1 }), {} as Record<string, number>);
  const speaking = queue.some((q) => q.status === "speaking");
  const card = "rounded-2xl border bg-card p-4";
  const Toggle = ({ label, v, on }: { label: string; v: boolean; on: (b: boolean) => void }) => (
    <label className="flex items-center justify-between gap-2 rounded-xl bg-muted/50 px-3 py-2 text-sm"><span>{label}</span><input type="checkbox" checked={v} onChange={(e) => on(e.target.checked)} className="size-5 accent-primary" /></label>
  );
  const Num = ({ label, v, on }: { label: string; v: number; on: (x: number) => void }) => (
    <label className="text-xs text-muted-foreground">{label}<Input type="number" value={v} onChange={(e) => on(Number(e.target.value) || 0)} className="mt-1" /></label>
  );

  const startSpecs = (items: SpecSpeech[], selected: string[]) => {
    interruptHost();
    unlockAudio(); setPaused(false); pausedRef.current = false;
    setQueue((q) => [...q, ...makeSpecsBatch(items, selected, q)]);
  };
  const startReplies = (items: ReplySpeech[], selected: string[], seconds: number) => {
    interruptHost(); unlockAudio(); setPaused(false); pausedRef.current = false;
    setQueue((q) => [...q, ...makeRepliesBatch(items, selected, q, seconds)]);
  };
  const stopReplies = (selected?: string[]) => {
    const removed = qRef.current.filter((item) => item.replyId && (!selected || selected.includes(item.replyId)));
    for (const item of removed) cancelledItems.current.add(item.id);
    const next = qRef.current.filter((item) => !removed.some((owned) => owned.id === item.id));
    qRef.current = next; setQueue(next);
    for (const item of removed) if (item.batchId && !next.some((remaining) => remaining.batchId === item.batchId)) replyTiming.current.clear(item.batchId);
    if (removed.some((item) => item.id === activeItem.current)) cancelPlayback.current?.();
  };
  const stopSpecs = (selected?: string[]) => {
    const removed = qRef.current.filter((item) => item.specId && (!selected || selected.includes(item.specId)));
    for (const item of removed) cancelledItems.current.add(item.id);
    const next = removeSpecsBatch(qRef.current, selected); qRef.current = next; setQueue(next);
    if (removed.some((item) => item.id === activeItem.current)) cancelPlayback.current?.();
  };
  const guestActions = {
    events,
    onWelcome: (e: Ev) => enqueue(`👋 ${e.user}`, withName(rnd(WELCOME_ONE), e.user), true),
    onThanks: (e: Ev) => enqueue(`🙏 ${e.user}`, `الله يجزاك خير يا ${e.user}، تشرفنا فيك`, true),
    onAccept: (e: Ev) => enqueue(`🎤 ${e.user}`, `حياك الله يا ${e.user}، المايك معك تفضل عرفنا بنفسك`, true),
    onAsk: (e: Ev) => { void ai(`💍 ${e.user}`, `جهزي كلام قصير باسم ${e.user} تسألينه عن مواصفاته وشروطه للزواج.`, true); },
    onReply: (e: Ev) => { void ai(`💬 ${e.user}`, `${e.user} كتب في التعليق: «${e.text}». ردي عليه باسمه على نفس كلامه رد قصير.`, true); },
  };

  return (
    <div className="space-y-4 pb-20">
      <LiveStudioPlus controller={plus} events={events} speaking={queue.find((q) => q.status === "speaking")?.text ?? ""} queueCount={queue.length} connected={conn} retryIn={retryIn} paused={paused} listening={listening}
        onTalk={() => talk("exact")} onPause={() => setPaused((p) => !p)} onSkip={skip}
        onUnlock={() => { unlockAudio(); setNeedTap(false); setPaused(false); pausedRef.current = false; setTimeout(pump, 150); }}
        onReply={(e) => void ai(`💬 ${e.user}`, `${e.user} كتب: ${e.text}. ردي عليه.`, true)}
        onSay={(text) => { unlockAudio(); enqueue("⚡ تطوير البث", text, true); }}
        onPrepare={async (texts) => { for (const text of texts) { if (!plus.enabledRef.current) throw new Error("توقف التجهيز لأن التطوير مطفي"); await getSrc(text); } }} />
      <section className={`${card} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="font-display text-xl">🔴 استوديو البث الذكي</h2><p className="text-xs text-muted-foreground">موظفتك ترد على بث تيك توك بصوت من أصوات موقعك</p></div>
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${conn === "connected" ? "bg-destructive text-destructive-foreground animate-pulse" : "bg-muted text-muted-foreground"}`}>{conn === "connected" ? "● ON AIR" : conn === "connecting" ? "جاري الاتصال…" : conn === "error" ? "خطأ اتصال" : "غير متصل"} · 👁 {viewers}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Input value={s.username} onChange={(e) => up("username", e.target.value as never)} placeholder="@username" className="flex-1 min-w-[140px]" dir="ltr" />
          <Button onClick={connect} variant={ws.current || retryIn > 0 ? "secondary" : "default"}>{ws.current || retryIn > 0 ? "⏹ قطع" : "🔗 اتصال بالبث"}</Button>
        </div>
        <Toggle label="🤖 الرد التلقائي" v={s.auto.enabled} on={(b) => up("auto", { enabled: b })} />
        <div className="flex items-center justify-between gap-2">
          <Button variant={hostEnabled ? "default" : "secondary"} onClick={toggleHost} disabled={!storeId} aria-pressed={hostEnabled}><Radio /> الخطابة التلقائية: {hostEnabled ? "شغّالة" : "مطفية"}</Button>
          <LiveAutoHostSettings config={hostConfig} onChange={updateHostConfig} disabled={!storeId} />
        </div>
        <div className="grid grid-cols-3 gap-2 text-center text-xs sm:grid-cols-6">
          {(Object.keys(ICON) as EvType[]).map((k) => <div key={k} className="rounded-xl bg-muted/50 py-2"><div className="text-lg">{ICON[k]}</div>{counts[k] ?? 0}</div>)}
        </div>
      </section>

      <section className={`${card} flex flex-col items-center gap-3 text-center`}>
        <div className={`size-32 overflow-hidden rounded-full border-4 ${speaking ? "border-primary animate-pulse" : "border-border"} bg-muted flex items-center justify-center text-5xl`}>
          {s.persona.avatar ? <img src={s.persona.avatar} alt={s.persona.name} className="size-full object-cover" /> : "👩🏻‍💼"}
        </div>
        <div><div className="font-display text-lg">{s.persona.name}</div><div className="text-xs text-muted-foreground">{speaking ? "🔊 تتكلم الحين…" : queue.some((q) => q.status === "thinking") ? "💭 تفكر…" : "جاهزة"}</div></div>
        <Button className="w-full" size="lg" onClick={() => talk("exact")} disabled={listening}>{listening ? "🎙️ أسمعك… تكلم" : "🎙️ انطقي كلامي حرفياً"}</Button>
        <div className="grid w-full grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => talk("ai")} disabled={listening}>💭 حاوريها بالذكاء</Button>
          <Button variant={antiHiss ? "default" : "secondary"} onClick={() => { const v = !antiHiss; setAntiHiss(v); toast.success(v ? "مانع الوشيش شغّال" : "مانع الوشيش مطفي"); }}>🔇 مانع الوشيش: {antiHiss ? "شغّال" : "مطفي"}</Button>
        </div>
        <div className="grid w-full grid-cols-3 gap-2">
          <Button variant="secondary" onClick={() => openTopic()}>✨ افتحي سالفة</Button>
          <Button variant="secondary" onClick={skip}>⏭ تخطي</Button>
          <Button variant="secondary" onClick={() => setPaused((p) => !p)}>{paused ? "▶ استئناف" : "⏸ إيقاف"}</Button>
        </div>
      </section>

      <div className={topOpen ? "h-36" : "h-12"} aria-hidden />
      <div className="fixed inset-x-0 top-0 z-40 mx-auto max-w-3xl space-y-1 rounded-b-2xl border bg-background/95 p-1.5 shadow backdrop-blur">
        <div className="flex items-center gap-1">
          <button onClick={() => { const v = !s.auto.joins; up("auto", { joins: v, enabled: v ? true : s.auto.enabled }); toast.success(v ? "الترحيب التلقائي شغّال" : "الترحيب التلقائي مطفي — رحّب بضغطة من التعليقات"); }} className={`shrink-0 rounded-full px-2 py-1 text-xs font-bold ${s.auto.joins && s.auto.enabled ? "bg-primary text-primary-foreground" : "border"}`}>👋 ترحيب {s.auto.joins && s.auto.enabled ? "🟢 شغّال" : "⚪ مطفي"}</button>
          <span className="flex-1 text-center text-[10px] text-muted-foreground">🔊 {queue.length} بالطابور · 📡 {events.length}</span>
          <button onClick={() => up("auto", { enabled: !s.auto.enabled })} className={`shrink-0 rounded-full px-2 py-1 text-xs ${s.auto.enabled ? "bg-primary/80 text-primary-foreground" : "border"}`}>🤖 رد {s.auto.enabled ? "شغّال" : "مطفي"}</button>
          <button onClick={() => setTopOpen((o) => !o)} title="إخفاء/إظهار شاشة البث" className="shrink-0 rounded-full border px-2 py-1 text-xs">{topOpen ? "▲" : "▼"}</button>
        </div>
        {topOpen && <div className="rounded-xl border-2 border-primary bg-card p-2">
      <div className="text-[10px] text-muted-foreground">📺 شاشة البث — وش تنطق أم ندى الحين</div>
      <div className="overflow-hidden whitespace-nowrap text-sm font-bold text-primary"><div className={queue.some((x) => x.status === "speaking") ? "animate-pulse" : ""}>{queue.find((x) => x.status === "speaking")?.text || "… ساكتة"}</div></div>
      {queue.filter((x) => x.status !== "speaking").length > 0 && <div className="mt-1 flex gap-1 overflow-x-auto text-[10px]">{queue.filter((x) => x.status !== "speaking").map((x) => <span key={x.id} className="shrink-0 rounded-full bg-muted px-2 py-0.5">⏳ {x.text.slice(0, 30)}</span>)}</div>}
        </div>}
      </div>
      <section className={card}>
        <div className="mb-1 flex items-center justify-between"><h3 className="text-sm font-semibold">🙋 القستات والداخلين</h3><span className="text-[10px] text-muted-foreground">آخر {Math.min(events.length, 8)}</span></div>
        <LiveGuestsStrip {...guestActions} />
      </section>
      <div className="grid gap-3 lg:grid-cols-2">

      <div className={specsFloating ? `fixed left-14 right-2 bottom-20 z-50 mx-auto flex max-w-2xl flex-col overflow-hidden rounded-lg border bg-background shadow-lg ${guestsFloating ? "top-56 md:top-[22rem]" : "top-28"}` : "min-w-0"}>
        {specsFloating && <div className="flex shrink-0 items-center justify-between border-b px-2 py-1"><span className="text-xs font-bold">💍 المواصفات والنطق</span><Button size="icon" variant="ghost" aria-label="إخفاء شريط المواصفات" onClick={() => setSpecsFloating(false)}><X /></Button></div>}
        <div className={specsFloating ? "min-h-0 flex-1" : ""}>
          <SpecsBoard floating={specsFloating} onSay={(t) => enqueue("💍 مواصفات", t, true)} onBatch={startSpecs} onStopBatch={stopSpecs} activeSpecIds={queue.flatMap((item) => item.specId ? [item.specId] : [])} />
        </div>
      </div>
      {<QuickVoiceBoard voice={s.voice} speak={speak as never} onSay={(t) => enqueue("⚡ صوت محفوظ", t, true)} onSmart={(l, p) => void ai(l, p, true)} onBatch={startReplies} onStopBatch={stopReplies} activeReplyIds={queue.flatMap((item) => item.replyId ? [item.replyId] : [])} />}

      {(
        <div className={card}><div className="mb-1.5 text-xs font-semibold">💾 خزينة الأصوات (أي جملة تكررت تنطق فوراً من المحفوظ)</div><CallVoiceVault playAudio={(u) => { const a = new Audio(u); const d = sRef.current.voice.device; if (d && "setSinkId" in a) void (a as any).setSinkId(d).catch(() => {}); a.volume = Math.max(0.05, Math.min(1, sRef.current.voice.volume ?? 1)); void a.play().catch(() => toast.error("اضغط «🔊 تفعيل الصوت» أول")); }} /></div>
      )}

      {<section className={card}>
        <h3 className="mb-2 font-semibold">✍️ رد يدوي</h3>
        <Textarea value={manual} onChange={(e) => setManual(e.target.value)} rows={3} placeholder="اكتب جملة تقولها الموظفة، أو فكرة وخلّ الذكاء يصيغها بأسلوبها" />
        <div className="mt-2 flex flex-wrap gap-2">
          <Button disabled={!manual.trim()} onClick={() => { enqueue("✍️ يدوي", manual, true); setManual(""); }}>📣 قوليها الآن</Button>
          <Button variant="secondary" disabled={!manual.trim()} onClick={() => { enqueue("✍️ يدوي", manual); setManual(""); }}>➕ للطابور</Button>
          <Button variant="secondary" disabled={!manual.trim()} onClick={() => { void ai("🪄 صياغة", `صاحب البث يبيك تقولين للحضور هالفكرة بأسلوبك: ${manual}`, true); setManual(""); }}>🪄 صيغيها بأسلوبك</Button>
        </div>
        <div className="mt-3 rounded-xl border border-primary/30 bg-primary/5 p-2">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold">💍 كنترول أم ندى (الصوت والإعدادات كما هي)</span>
            <button onClick={() => { const v = !spellFix; setSpellFix(v); localStorage.setItem("live_spell_fix", v ? "1" : "0"); toast.success(v ? "تم تشغيل مصحح الحروف" : "تم إطفاء مصحح الحروف"); }} className={`rounded-full border px-2.5 py-1 text-xs ${spellFix ? "border-primary bg-primary text-primary-foreground" : ""}`}>🛡️ مصحح الحروف: {spellFix ? "شغّال" : "مطفي"}</button>
            <button onClick={() => { localStorage.setItem("live_studio_prev_persona", JSON.stringify(s.persona)); up("persona", NADA_PERSONA); toast.success("تم تفعيل شخصية أم ندى"); }} className="rounded-full border border-primary px-2.5 py-1 text-xs">تفعيل شخصية أم ندى</button>
            <button onClick={() => { try { const pp = JSON.parse(localStorage.getItem("live_studio_prev_persona") || "null"); up("persona", pp && pp.name !== "أم ندى" ? pp : DEF.persona); toast.success("رجعت الشخصية السابقة"); } catch { /* */ } }} className="rounded-full border px-2.5 py-1 text-xs">↩️ الشخصية السابقة</button></div>
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs"><span>📚 عدد صفحات القصة/السالفة:</span>
            <input type="number" min={1} max={1000} value={storyParts} onChange={(e) => { const v = Math.min(1000, Math.max(1, Number(e.target.value) || 1)); setStoryParts(v); localStorage.setItem("live_story_parts", String(v)); }} className="w-16 rounded border bg-background px-1 py-0.5 text-center" />
            {[4, 20, 50, 200, 500, 1000].map((v) => <button key={v} onClick={() => { setStoryParts(v); localStorage.setItem("live_story_parts", String(v)); }} className={`rounded-full border px-2 py-0.5 ${storyParts === v ? "border-primary bg-primary text-primary-foreground" : ""}`}>{v}</button>)}
            {storyProg && <><span className="font-semibold text-primary">{storyProg}</span><button onClick={() => { storyStop.current++; setStoryProg(""); }} className="rounded-full border px-2 py-0.5">⏹️ إنهاء القصة</button></>}
          </div>
          <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs"><input value={storyTitle} onChange={(e) => setStoryTitle(e.target.value)} placeholder="اكتب القصة: قصة يوسف، قصص المحبين..." className="min-w-0 flex-1 rounded border bg-background px-2 py-1" /><button onClick={() => tellStory(storyTitle)} className="rounded-full border border-primary bg-primary px-2.5 py-1 text-primary-foreground">▶️ احكيها</button></div>
          <div className="mb-2 flex flex-wrap gap-1.5">{STORY_PRESETS.map((t) => <button key={t} onClick={() => { setStoryTitle(t); tellStory(t); }} className="rounded-full border px-2 py-0.5 text-xs hover:border-primary">{t}</button>)}</div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">{NADA_CTRL.map(([l, pr]) => <button key={l} onClick={() => void chain(l, pr)} className="rounded-lg border bg-background px-2 py-2 text-xs font-medium hover:border-primary">{l}</button>)}</div>
        </div>
        <div className="mt-3 rounded-xl border p-2"><div className="mb-1.5 text-xs font-semibold">👋 ترحيب فوري (ينطق على طول)</div><div className="flex flex-wrap gap-1.5">{WELCOME_BANK.map((q) => <button key={q} onClick={() => enqueue("👋 ترحيب", q, true)} className="rounded-full border border-primary/40 bg-background px-2.5 py-1.5 text-xs hover:bg-primary hover:text-primary-foreground">{q}</button>)}</div></div>
        <div className="mt-3 flex flex-wrap gap-1.5">{QUICK.map((q) => <button key={q} onClick={() => enqueue("⚡ سريع", q)} className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground hover:border-primary hover:text-foreground">{q}</button>)}</div>
      </section>}

      {<section className={`${card} max-h-[60vh] overflow-y-auto`}>
        <div className="mb-2 flex items-center justify-between"><h3 className="font-semibold">🔊 طابور الردود الصوتية</h3><button onClick={() => { unlockAudio(); setNeedTap(false); setPaused(false); pausedRef.current = false; setTimeout(pump, 150); }} className={`rounded-full px-2 py-0.5 text-xs ${needTap ? "bg-primary text-primary-foreground animate-pulse" : "border"}`}>🔊 تفعيل الصوت</button><button onClick={() => setQueue((q) => q.filter((x) => x.status === "speaking"))} className="text-xs text-muted-foreground">🗑 مسح</button><button onClick={() => { audio.current?.pause(); playing.current = false; setPaused(false); setQueue((q) => q.filter((x) => x.status === "ready")); setTimeout(pump, 50); toast.success("تم فك التعليق"); }} className="text-xs text-primary">🔄 فك التعليق</button></div>
        {queue.length === 0 ? <p className="py-4 text-center text-sm text-muted-foreground">الطابور فاضي</p> : (
          <ul className="space-y-2">{queue.map((q) => (
            <li key={q.id} className={`rounded-xl px-3 py-2 text-sm ${q.status === "speaking" ? "bg-primary/15" : q.status === "error" ? "bg-destructive/15" : "bg-muted/50"}`}>
              <div className="flex justify-between text-xs text-muted-foreground"><span>{q.label}</span><span>{{ thinking: "💭 تفكر", ready: "⏳ بالدور", speaking: "🔊 تتكلم", error: "⚠️ خطأ" }[q.status]}</span></div>
              {q.text && (editId === q.id ? <div className="mt-1 space-y-1"><Textarea value={editText} onChange={(e) => setEditText(e.target.value)} rows={2} /><div className="flex gap-1.5"><button onClick={() => { patch(q.id, { text: editText }); setEditId(""); }} className="rounded-full border border-primary px-2 py-0.5 text-xs">✅ حفظ</button><button onClick={() => setEditId("")} className="rounded-full border px-2 py-0.5 text-xs">إلغاء</button></div></div> : <div className="mt-1">{q.text}</div>)}
              {q.status !== "thinking" && editId !== q.id && <div className="mt-1 flex gap-1.5">{q.status === "ready" && <button onClick={() => { setEditId(q.id); setEditText(q.text); }} className="rounded-full border px-2 py-0.5 text-xs">✏️ تعديل</button>}<button onClick={() => { if (q.status === "speaking") audio.current?.pause(); setQueue((l) => l.filter((x) => x.id !== q.id)); if (q.status === "speaking") { playing.current = false; setTimeout(pump, 50); } }} className="rounded-full border px-2 py-0.5 text-xs text-destructive">⏹️ إيقاف/حذف</button></div>}
            </li>))}</ul>)}
      </section>}

      {<section className={`${card} lg:order-first`}>
        <h3 className="mb-2 font-semibold">📡 أحداث البث</h3>
        <div className="mb-2 flex gap-1.5 overflow-x-auto">{(["all", ...Object.keys(ICON)] as const).map((k) => <button key={k} onClick={() => setFilter(k as EvType | "all")} className={`shrink-0 rounded-full px-3 py-1 text-xs ${filter === k ? "bg-primary text-primary-foreground" : "bg-muted"}`}>{k === "all" ? "الكل" : ICON[k as EvType]}</button>)}</div>
        <ul className="max-h-72 space-y-1.5 overflow-y-auto">
          {events.filter((e) => filter === "all" || e.type === filter).map((e) => (
            <li key={e.id} className="flex items-start gap-2 rounded-lg bg-muted/40 px-2 py-1.5 text-sm">
              <span>{ICON[e.type]}</span>
              <div className="min-w-0 flex-1"><b>{e.user}</b> {e.sim && <span className="text-[10px] text-muted-foreground">(محاكاة)</span>}<div className="text-xs text-muted-foreground">{e.type === "comment" ? e.text : e.type === "gift" ? `${e.gift} ×${e.count}` : e.type === "like" ? `${e.count} لايك` : { follow: "تابع", join: "دخل البث", share: "شارك البث" }[e.type]}</div></div>
              <button onClick={() => enqueue(`👋 ${e.user}`, withName(rnd(WELCOME_ONE), e.user), true)} className="shrink-0 rounded-full border border-primary px-2 py-0.5 text-xs text-primary">👋 رحبي</button>
              {e.type === "comment" && <button onClick={() => void ai(`💬 ${e.user}`, `${e.user} كتب: ${e.text}. ردي عليه.`, true)} className="text-xs text-primary">ردي</button>}
            </li>))}
          {events.length === 0 && <li className="py-4 text-center text-sm text-muted-foreground">ما فيه أحداث بعد — جرب المحاكاة</li>}
        </ul>
      </section>}
      </div>

      <div className="flex gap-1 rounded-2xl bg-muted p-1">
        {([["sim", "🧪 المحاكاة"], ["persona", "✨ الشخصية"], ["settings", "⚙️ الإعدادات"]] as const).map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`flex-1 rounded-xl py-2 text-sm ${tab === k ? "bg-background font-semibold" : "text-muted-foreground"}`}>{l}</button>)}
      </div>

      {tab === "sim" && (
        <div className="space-y-3">
          {!s.auto.enabled && <p className="rounded-xl bg-muted p-2 text-center text-xs">شغّل «الرد التلقائي» فوق عشان ترد الموظفة على المحاكاة</p>}
          <section className={`${card} space-y-2`}>
            <div className="flex gap-2"><Input value={simUser} onChange={(e) => setSimUser(e.target.value)} placeholder="اسم المتابع" /><Button variant="secondary" onClick={() => setSimUser(rnd(NAMES))}>🎲</Button></div>
            <Button className="w-full" onClick={wave}>⚡ موجة أحداث عشوائية</Button>
          </section>
          <section className={`${card} space-y-2`}><h4 className="font-semibold">💬 تعليق</h4>
            <Input value={simText} onChange={(e) => setSimText(e.target.value)} />
            <div className="flex gap-2"><Button className="flex-1" onClick={() => sim({ type: "comment", user: simUser, text: simText })}>إرسال تعليق</Button><Button variant="secondary" onClick={() => setSimText(rnd(COMMENTS))}>🎲</Button></div>
          </section>
          <section className={`${card} space-y-2`}><h4 className="font-semibold">🎁 هدية</h4>
            <div className="flex gap-2"><Input value={simGift} onChange={(e) => setSimGift(e.target.value)} /><Input type="number" value={simCount} onChange={(e) => setSimCount(Number(e.target.value) || 1)} className="w-20" /></div>
            <div className="flex flex-wrap gap-1.5">{GIFTS.map((g) => <button key={g} onClick={() => setSimGift(g)} className="rounded-full border px-2.5 py-1 text-xs">{g}</button>)}</div>
            <Button onClick={() => sim({ type: "gift", user: simUser, gift: simGift, count: simCount })}>إرسال هدية</Button>
          </section>
          <section className={`${card} space-y-2`}><h4 className="font-semibold">❤️ لايكات</h4>
            <Input type="number" value={simLikes} onChange={(e) => setSimLikes(Number(e.target.value) || 1)} />
            <p className="text-xs text-muted-foreground">تشكر بعد كل {s.auto.likeTh} لايك من نفس الشخص</p>
            <Button onClick={() => sim({ type: "like", user: simUser, count: simLikes })}>إرسال لايكات</Button>
          </section>
          <div className="grid grid-cols-3 gap-2">
            {(["follow", "join", "share"] as const).map((t) => <button key={t} onClick={() => sim({ type: t, user: simUser })} className={`${card} text-sm`}><div className="text-2xl">{ICON[t]}</div>{{ follow: "متابعة", join: "دخول", share: "مشاركة" }[t]}</button>)}
          </div>
        </div>
      )}

      {tab === "persona" && (
        <div className="space-y-3">
          <section className={`${card} space-y-2`}><h4 className="font-semibold">هوية الموظفة</h4>
            {([["name", "الاسم"], ["dialect", "اللهجة"], ["role", "الدور"]] as const).map(([k, l]) => <label key={k} className="block text-xs text-muted-foreground">{l}<Input value={s.persona[k]} onChange={(e) => up("persona", { [k]: e.target.value })} className="mt-1" /></label>)}
            <label className="block text-xs text-muted-foreground">الشخصية وطريقة الكلام<Textarea rows={3} value={s.persona.personality} onChange={(e) => up("persona", { personality: e.target.value })} className="mt-1" /></label>
            <label className="block text-xs text-muted-foreground">قواعد خاصة<Textarea rows={2} value={s.persona.rules} onChange={(e) => up("persona", { rules: e.target.value })} placeholder="مثال: لا تتكلمين عن السياسة" className="mt-1" /></label>
            <div className="flex gap-2">
              <label className="cursor-pointer rounded-md border px-3 py-2 text-sm">🖼 رفع صورة<input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => { const img = new Image(); img.onload = () => { const c = document.createElement("canvas"); c.width = c.height = 256; const m = Math.min(img.width, img.height); c.getContext("2d")!.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, 256, 256); up("persona", { avatar: c.toDataURL("image/jpeg", 0.85) }); }; img.src = String(r.result); }; r.readAsDataURL(f); }} /></label>
              <Button variant="ghost" onClick={() => up("persona", { avatar: "" })}>↺ الافتراضية</Button>
            </div>
          </section>
          <section className={`${card} space-y-2`}><div className="flex items-center justify-between"><h4 className="font-semibold">فتح السوالف</h4><Button size="sm" onClick={() => openTopic()}>✨ جربي الآن</Button></div>
            <Textarea rows={2} value={s.persona.topicStyle} onChange={(e) => up("persona", { topicStyle: e.target.value })} />
            <div className="flex gap-2"><Input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="أضف موضوعاً" /><Button variant="secondary" onClick={() => { if (topic.trim()) { up("persona", { topics: [...s.persona.topics, topic.trim()] }); setTopic(""); } }}>إضافة</Button></div>
            <div className="flex flex-wrap gap-1.5">{s.persona.topics.map((t, i) => <span key={i} className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs"><button onClick={() => openTopic(t)}>{t}</button><button onClick={() => up("persona", { topics: s.persona.topics.filter((_, j) => j !== i) })}>✕</button></span>)}</div>
            <Button variant="ghost" size="sm" onClick={() => up("persona", DEF.persona)}>↺ استعادة الشخصية الافتراضية</Button>
          </section>
        </div>
      )}

      {tab === "settings" && (
        <div className="space-y-3">
          <section className={`${card} space-y-2`}><h4 className="font-semibold">🎙️ الصوت (من أصوات موقعك)</h4>
            <label className="block text-xs text-muted-foreground">صوت الموظفة<select value={s.voice.id} onChange={(e) => up("voice", { id: e.target.value })} className="mt-1 w-full rounded-md border bg-background p-2 text-sm">{STUDIO_VOICES.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
            <label className="block text-xs text-muted-foreground">أو رقم صوت مستنسخ<Input value={s.voice.id} onChange={(e) => up("voice", { id: e.target.value.trim() })} dir="ltr" className="mt-1" /></label>
            <label className="block text-xs text-muted-foreground">الموديل<select value={s.voice.model} onChange={(e) => up("voice", { model: e.target.value as VoiceModel })} className="mt-1 w-full rounded-md border bg-background p-2 text-sm">{VOICE_MODELS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <div className="flex flex-wrap gap-1.5">{EMOS.map(([k, l]) => <button key={k} onClick={() => up("voice", { emotion: k })} className={`rounded-full px-3 py-1 text-xs ${s.voice.emotion === k ? "bg-primary text-primary-foreground" : "bg-muted"}`}>{l}</button>)}</div>
            <label className="block text-xs text-muted-foreground">السرعة {s.voice.speed.toFixed(2)}<input type="range" min={0.7} max={1.4} step={0.05} value={s.voice.speed} onChange={(e) => up("voice", { speed: Number(e.target.value) })} className="w-full accent-primary" /></label>
            <label className="block text-xs text-muted-foreground">قوة الصوت {s.voice.gain}<input type="range" min={-6} max={6} step={1} value={s.voice.gain} onChange={(e) => up("voice", { gain: Number(e.target.value) })} className="w-full accent-primary" /></label>
            <label className="block text-xs text-muted-foreground">مستوى السماع {Math.round(s.voice.volume * 100)}%<input type="range" min={0} max={1} step={0.05} value={s.voice.volume} onChange={(e) => up("voice", { volume: Number(e.target.value) })} className="w-full accent-primary" /></label>
            <div className="flex gap-2"><select value={s.voice.device} onChange={(e) => up("voice", { device: e.target.value })} className="flex-1 rounded-md border bg-background p-2 text-sm"><option value="">مخرج الصوت الافتراضي</option>{devices.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label || "جهاز صوت"}</option>)}</select><Button variant="secondary" onClick={loadDevices}>🔄</Button></div>
            <Button className="w-full" onClick={() => enqueue("🧪 تجربة", `هلا والله، أنا ${s.persona.name} ومعكم في البث`, true)}>▶ اختبر الصوت</Button>
          </section>
          <section className={`${card} space-y-2`}><h4 className="font-semibold">🤖 الرد التلقائي</h4>
            <div className="grid grid-cols-2 gap-2">
              {([["comments", "التعليقات"], ["gifts", "الهدايا"], ["follows", "المتابعات"], ["likes", "اللايكات"], ["joins", "الدخول"], ["shares", "المشاركات"], ["ai", "ذكاء للأحداث"], ["idle", "سوالف عند الهدوء"]] as const).map(([k, l]) => <Toggle key={k} label={l} v={s.auto[k]} on={(b) => up("auto", { [k]: b })} />)}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Num label="سكوت قبل السالفة (ث)" v={s.auto.idleSec} on={(x) => up("auto", { idleSec: x })} />
              <Num label="حد اللايكات" v={s.auto.likeTh} on={(x) => up("auto", { likeTh: x })} />
              <Num label="مهلة الدخول (ث)" v={s.auto.joinCd} on={(x) => up("auto", { joinCd: x })} />
              <Num label="مهلة نفس الشخص (ث)" v={s.auto.userCd} on={(x) => up("auto", { userCd: x })} />
            </div>
          </section>
          <section className={`${card} space-y-2`}><h4 className="font-semibold">🚫 فلترة التعليقات</h4>
            <div className="grid grid-cols-2 gap-2"><Toggle label="أسئلة فقط" v={s.filters.onlyQ} on={(b) => up("filters", { onlyQ: b })} /><Toggle label="تجاهل الروابط" v={s.filters.noLinks} on={(b) => up("filters", { noLinks: b })} /></div>
            <div className="grid grid-cols-2 gap-2"><Num label="أقل طول" v={s.filters.minLen} on={(x) => up("filters", { minLen: x })} /><Num label="أقصى طابور" v={s.filters.maxQ} on={(x) => up("filters", { maxQ: Math.max(1, x) })} /></div>
            <label className="block text-xs text-muted-foreground">كلمات محظورة (افصل بفاصلة)<Input value={s.filters.banned.join("، ")} onChange={(e) => up("filters", { banned: e.target.value.split(/[,،]/).map((x) => x.trim()).filter(Boolean) })} className="mt-1" /></label>
            <label className="block text-xs text-muted-foreground">مستخدمين محظورين<Input value={s.filters.blocked.join("، ")} onChange={(e) => up("filters", { blocked: e.target.value.split(/[,،]/).map((x) => x.trim()).filter(Boolean) })} className="mt-1" /></label>
          </section>
          <section className={`${card} space-y-2`}><h4 className="font-semibold">📝 الردود الجاهزة</h4><p className="text-xs text-muted-foreground">استخدم {"{name}"} و {"{gift}"} و {"{count}"}</p>
            {([["gift", "هدية"], ["follow", "متابعة"], ["like", "لايكات"], ["join", "دخول"], ["share", "مشاركة"]] as const).map(([k, l]) => <label key={k} className="block text-xs text-muted-foreground">{l}<Textarea rows={2} value={s.tpl[k]} onChange={(e) => up("tpl", { [k]: e.target.value })} className="mt-1" /></label>)}
          </section>
          <section className={`${card} space-y-2`}><h4 className="font-semibold">🔑 ربط تيك توك</h4>
            <p className="text-xs text-muted-foreground">الأحداث الحية تجي من Euler Stream. سجّل في eulerstream.com وانسخ مفتاحك هنا (يبقى محفوظ في جهازك).</p>
            <Input type="password" value={s.apiKey} onChange={(e) => up("apiKey", e.target.value as never)} placeholder="Euler API Key" dir="ltr" />
          </section>
        </div>
      )}
      {guestsFloating && <section aria-label="شريط القستات العائم" className={`fixed left-14 right-2 top-28 z-50 mx-auto flex max-w-2xl flex-col overflow-hidden rounded-lg border bg-background p-2 shadow-lg ${specsFloating ? "h-24 md:h-52" : "max-h-[calc(100dvh-12rem)]"}`}>
        <div className="flex shrink-0 items-center justify-between"><h3 className="text-xs font-bold">🙋 القستات والداخلين</h3><Button size="icon" variant="ghost" aria-label="إخفاء شريط القستات" onClick={() => setGuestsFloating(false)}><X /></Button></div>
        <div className="min-h-0 overflow-y-auto overscroll-contain"><LiveGuestsStrip {...guestActions} /></div>
      </section>}
      <div className="fixed z-[60] max-h-[calc(100dvh-6rem)] overflow-y-auto flex flex-col gap-1 rounded-full border bg-background/90 p-1 shadow-lg backdrop-blur" style={{ left: fabPos.x, top: fabPos.y }}>
        <div className="cursor-grab touch-none select-none text-center text-xs text-muted-foreground" title="اسحبني"
          onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); drag.current = { dx: e.clientX - fabPos.x, dy: e.clientY - fabPos.y, moved: false }; }}
          onPointerMove={(e) => { if (!drag.current) return; setFabPos({ x: Math.max(0, Math.min(window.innerWidth - 44, e.clientX - drag.current.dx)), y: Math.max(0, Math.min(window.innerHeight - 320, e.clientY - drag.current.dy)) }); }}
          onPointerUp={() => { drag.current = null; }}>⠿</div>
        <button title="انطقي (يدور المحفوظ أو يولد)" onClick={() => talk("exact")} disabled={listening} className={`h-9 w-9 rounded-full text-base ${listening ? "animate-pulse bg-destructive text-destructive-foreground" : "bg-primary text-primary-foreground"}`}>🎙️</button>
        <button title="اكتب وتنطق" onClick={() => setWriteOpen((o) => !o)} className="h-9 w-9 rounded-full bg-muted text-base">✍️</button>
        <button title="الرد التلقائي على التعليقات" onClick={() => { const b = !s.auto.comments; up("auto", { comments: b }); toast.success(b ? "الردود شغالة" : "الردود موقفة"); }} className={`h-9 w-9 rounded-full text-base ${s.auto.comments ? "bg-primary text-primary-foreground" : "bg-muted"}`}>💬</button>
        <button title="تشغيل/إيقاف النطق" onClick={() => setPaused((p) => !p)} className={`h-9 w-9 rounded-full text-base ${paused ? "bg-primary text-primary-foreground" : "bg-muted"}`}>{paused ? "▶" : "⏸"}</button>
        <Button size="icon" variant={guestsFloating ? "default" : "secondary"} className="shrink-0 rounded-full" title="إظهار أو إخفاء القستات والداخلين" aria-label="شريط القستات والداخلين" aria-pressed={guestsFloating} onClick={() => setGuestsFloating((v) => !v)}><Users /></Button>
        <Button size="icon" variant={specsFloating ? "default" : "secondary"} className="shrink-0 rounded-full" title="إظهار أو إخفاء المواصفات والنطق" aria-label="شريط المواصفات والنطق" aria-pressed={specsFloating} onClick={() => setSpecsFloating((v) => !v)}><Gem /></Button>
        <Button size="icon" variant={hostEnabled ? "default" : "secondary"} className="shrink-0 rounded-full" title={hostEnabled ? "إطفاء الخطابة التلقائية" : "تشغيل الخطابة التلقائية"} aria-label="تشغيل أو إطفاء الخطابة التلقائية" aria-pressed={hostEnabled} disabled={!storeId} onClick={toggleHost}><Radio /></Button>
        <button title="كتم البث" onClick={() => { const m = !muted; setMuted(m); mutedRef.current = m; if (player.current) player.current.muted = m; if (audio.current) audio.current.muted = m; toast(m ? "🔇 انكتم البث" : "🔊 رجع الصوت"); }} className={`h-9 w-9 rounded-full text-base ${muted ? "bg-destructive text-destructive-foreground" : "bg-muted"}`}>{muted ? "🔇" : "🔊"}</button>
      </div>
      {writeOpen && <div className="fixed inset-x-2 bottom-16 z-50 mx-auto flex max-w-xl gap-1.5 rounded-xl border bg-background p-2 shadow-lg">
        <Input value={fabText} enterKeyHint="send" onChange={(e) => setFabText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && fabText.trim()) { unlockAudio(); enqueue("✍️ كتابة", fabText.trim(), true); setFabText(""); } }} placeholder="اكتب وتنطقها أم ندى" />
        <Button onClick={() => { if (!fabText.trim()) return; unlockAudio(); enqueue("✍️ كتابة", fabText.trim(), true); setFabText(""); }}>إرسال</Button>
        <Button variant="ghost" onClick={() => setWriteOpen(false)}>✕</Button>
      </div>}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 p-2 backdrop-blur">
        <div className="mx-auto grid max-w-3xl grid-cols-4 gap-1.5">
          <Button size="sm" onClick={() => talk("exact")} disabled={listening}>{listening ? "🎙️ أسمعك" : "🎙️ انطقي"}</Button>
          <Button size="sm" variant="secondary" onClick={() => setPaused((p) => !p)}>{paused ? "▶ كمّلي" : "⏸ إيقاف"}</Button>
          <Button size="sm" variant="secondary" onClick={skip}>⏭ تخطي</Button>
          <Button size="sm" variant={needTap ? "default" : "secondary"} onClick={() => { unlockAudio(); setNeedTap(false); audio.current?.pause(); playing.current = false; setPaused(false); pausedRef.current = false; setQueue((q) => q.filter((x) => x.status === "ready")); setTimeout(pump, 150); toast.success("تم فك التعليق"); }}>🔊 فك</Button>
        </div>
      </div>
    </div>
  );
}
