import { describe, expect, it } from "vitest";
import { LiveBatchTiming, makeRepliesBatch } from "./live-replies-batch";

describe("selected live replies", () => {
  const items = [{ id: "a", text: "الأولى" }, { id: "b", text: "الثانية" }, { id: "c", text: "الثالثة" }];
  it("queues only selected replies in board order without requeuing active ones", () => {
    expect(makeRepliesBatch(items, ["c", "a", "b"], [{ replyId: "b" }], 3).map((item) => item.replyId)).toEqual(["a", "c"]);
  });
  it("waits the chosen three seconds after playback ends, not after it starts", () => {
    const timing = new LiveBatchTiming();
    const item = { batchId: "batch", gapMs: 3000 };
    expect(timing.ready(item, 1000)).toBe(true);
    timing.finished(item, 10000);
    expect(timing.ready(item, 12999)).toBe(false);
    expect(timing.ready(item, 13000)).toBe(true);
  });
  it("does not delay independent replies or other batches", () => {
    const timing = new LiveBatchTiming();
    timing.finished({ batchId: "batch", gapMs: 5000 }, 1000);
    expect(timing.ready({}, 1001)).toBe(true);
    expect(timing.ready({ batchId: "other" }, 1001)).toBe(true);
  });
  it("supports zero delay", () => {
    const timing = new LiveBatchTiming();
    timing.finished({ batchId: "batch", gapMs: 0 }, 1000);
    expect(timing.ready({ batchId: "batch" }, 1000)).toBe(true);
  });
});