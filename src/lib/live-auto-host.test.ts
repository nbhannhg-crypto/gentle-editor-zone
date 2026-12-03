import { describe, expect, it } from "vitest";
import { DEFAULT_HOST, hostIdleDue, hostEventReply, LiveHostRotation, readHostConfig } from "./live-auto-host";
import { PlusEventGuard, type LiveEvent } from "./live-plus";

const idle = { enabled: true, paused: false, muted: false, listening: false, busy: false, now: 20000, lastActivity: 0, idleSec: 20 };
const event: LiveEvent = { id: "one", type: "comment", user: "نوف عبدالله", text: "أبي عريس", at: 1000 };
describe("automatic live hosting", () => {
  it("waits twenty seconds of silence by default", () => {
    expect(DEFAULT_HOST.idleSec).toBe(20);
    expect(hostIdleDue({ ...idle, now: 19999 })).toBe(false);
    expect(hostIdleDue(idle)).toBe(true);
  });
  it.each(["paused", "muted", "listening", "busy"] as const)("does not fill silence while %s", (key) => {
    expect(hostIdleDue({ ...idle, [key]: true })).toBe(false);
  });
  it("does not run when switched off and restarts the delay after activity", () => {
    expect(hostIdleDue({ ...idle, enabled: false })).toBe(false);
    expect(hostIdleDue({ ...idle, lastActivity: 10000 })).toBe(false);
  });
  it("cycles different selected phrases without adjacent repetition", () => {
    const rotation = new LiveHostRotation();
    expect([rotation.next(["a", "b", "c"]), rotation.next(["a", "b", "c"]), rotation.next(["a", "b", "c"]), rotation.next(["a", "b", "c"])]).toEqual(["a", "b", "c", "a"]);
    expect(rotation.next(["a", "a", " "])).toBeUndefined();
    expect(rotation.next([])).toBeUndefined();
  });
  it("matches marriage questions only and respects disabled categories", () => {
    expect(hostEventReply(event, DEFAULT_HOST, new PlusEventGuard())?.label).toBe("طلب عريس");
    expect(hostEventReply({ ...event, text: "أبي عروس" }, DEFAULT_HOST, new PlusEventGuard())?.label).toBe("طلب عروس");
    expect(hostEventReply({ ...event, text: "كم الرسوم" }, DEFAULT_HOST, new PlusEventGuard())?.label).toBe("الرسوم");
    expect(hostEventReply({ ...event, text: "كيف اسجل" }, DEFAULT_HOST, new PlusEventGuard())?.label).toBe("التسجيل");
    expect(hostEventReply({ ...event, text: "صباح الخير" }, DEFAULT_HOST, new PlusEventGuard())).toBeUndefined();
    expect(hostEventReply(event, { ...DEFAULT_HOST, marriageReplies: false }, new PlusEventGuard())).toBeUndefined();
  });
  it("prevents duplicate events and repeated replies from one person for thirty seconds", () => {
    const guard = new PlusEventGuard();
    expect(hostEventReply(event, DEFAULT_HOST, guard, 1000)).toBeDefined();
    expect(hostEventReply(event, DEFAULT_HOST, guard, 32000)).toBeUndefined();
    expect(hostEventReply({ ...event, id: "two" }, DEFAULT_HOST, guard, 2000)).toBeUndefined();
    expect(hostEventReply({ ...event, id: "three" }, DEFAULT_HOST, guard, 31000)).toBeDefined();
  });
  it("welcomes without exposing the full name or inventing an unclear name", () => {
    expect(hostEventReply({ ...event, type: "join" }, DEFAULT_HOST, new PlusEventGuard())?.text).not.toContain("عبدالله");
    expect(hostEventReply({ ...event, type: "join", user: "user_123" }, DEFAULT_HOST, new PlusEventGuard())?.text).not.toContain("user_123");
    expect(hostEventReply({ ...event, type: "join" }, { ...DEFAULT_HOST, welcomes: false }, new PlusEventGuard())).toBeUndefined();
  });
  it("bounds saved delays and removes invalid entries", () => {
    expect(readHostConfig({ idleSec: 2, lines: ["a", 4, ""] })).toEqual({ ...DEFAULT_HOST, idleSec: 15, lines: ["a"] });
    expect(readHostConfig({ idleSec: 300 }).idleSec).toBe(120);
    expect(readHostConfig({ idleSec: NaN }).idleSec).toBe(20);
  });
});