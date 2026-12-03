import { DEFAULT_PLUS, firstLiveName, matchInstant, PlusEventGuard, type LiveEvent } from "./live-plus";

export const HOST_FEES_REPLY = DEFAULT_PLUS.rules.find((rule) => rule.id === "fees")?.reply ?? "";
export const HOST_LINES = [
  "هلا وغلا، نورتوا البث، الله يكتب لكم النصيب اللي يسعد قلوبكم",
  "الجادين والجادّات بالزواج، التسجيل بالرابط في البايو أو الواتساب",
  "بياناتكم عندنا أمانة، ما ننشر أرقامكم ولا تفاصيلكم الخاصة",
  "وش أهم صفة تتمنونها في شريك الحياة؟ خلونا نسمع آراءكم",
  "يا هلا بكل اللي دخلوا، الله يرزقكم الستر والحلال وراحة البال",
  HOST_FEES_REPLY,
  "كل عريس يدور عروس، وكل عروس تدور عريس، حياكم على الواتساب",
  "التفاهم والاحترام أساس البيت، الله يجمع كل اثنين على خير",
];
export type HostConfig = { idleSec: number; lines: string[]; marriageReplies: boolean; welcomes: boolean };
export const DEFAULT_HOST: HostConfig = { idleSec: 20, lines: HOST_LINES, marriageReplies: true, welcomes: true };
export function readHostConfig(value: unknown): HostConfig {
  if (!value || typeof value !== "object") return { ...DEFAULT_HOST, lines: [...HOST_LINES] };
  const v = value as Record<string, unknown>;
  return {
    idleSec: typeof v["idleSec"] === "number" && Number.isFinite(v["idleSec"]) ? Math.max(15, Math.min(120, v["idleSec"])) : 20,
    lines: Array.isArray(v["lines"]) ? v["lines"].filter((line): line is string => typeof line === "string" && Boolean(line.trim())).slice(0, 40).map((line) => line.slice(0, 600)) : [...HOST_LINES],
    marriageReplies: typeof v["marriageReplies"] === "boolean" ? v["marriageReplies"] : true,
    welcomes: typeof v["welcomes"] === "boolean" ? v["welcomes"] : true,
  };
}
export function hostIdleDue(state: { enabled: boolean; paused: boolean; muted: boolean; listening: boolean; busy: boolean; now: number; lastActivity: number; idleSec: number }) {
  return state.enabled && !state.paused && !state.muted && !state.listening && !state.busy && state.now - state.lastActivity >= state.idleSec * 1000;
}
export class LiveHostRotation {
  private previous = "";
  private cursor = 0;
  next(lines: string[]) {
    const options = [...new Set(lines.map((line) => line.trim()).filter(Boolean))];
    for (let i = 0; i < options.length; i++) {
      const index = this.cursor++ % options.length;
      const line = options[index];
      if (line && line !== this.previous) { this.previous = line; return line; }
    }
    return undefined;
  }
}
const HOST_RULES = [...DEFAULT_PLUS.rules,
  { id: "bride", title: "طلب عروس", keywords: ["ابي عروس", "ابغى عروس", "ابي عروسه", "ابغى عروسة", "ابي اتزوج", "ابغى اتزوج"], reply: "الله يكتب لك النصيب الطيب، سجّل بالرابط في البايو أو الواتساب", enabled: true },
  { id: "groom", title: "طلب عريس", keywords: ["ابي عريس", "ابغى عريس", "ابغى زوج", "ابي زوج"], reply: "الله يرزقك الزوج الصالح، سجّلي بالرابط في البايو أو الواتساب", enabled: true },
  { id: "matchmaker", title: "الخطابة", keywords: ["انتي خطابه", "انت خطابه", "انتي خطابة", "هل انتي خطابة"], reply: "إي نعم، خطابة أم ندى من المدينة المنورة، حياك الله", enabled: true },
];
export function hostEventReply(event: LiveEvent, config: HostConfig, guard: PlusEventGuard, now = Date.now()) {
  if (event.type === "join" && config.welcomes) {
    if (!guard.accept(event, "host-join", 30, now)) return undefined;
    const name = firstLiveName(event.user);
    return { label: "ترحيب بالداخلين", text: name ? `يا هلا ${name}، نورت البث، الله يسعدك` : "يا هلا وغلا، نورت البث، حياك الله" };
  }
  if (event.type !== "comment" || !config.marriageReplies) return undefined;
  const rule = matchInstant(event.text ?? "", HOST_RULES);
  if (!rule || !guard.accept(event, "host-marriage", 30, now)) return undefined;
  return { label: rule.title, text: rule.reply };
}