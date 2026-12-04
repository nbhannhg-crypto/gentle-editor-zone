export type ReplySpeech = { id: string; text: string };
export type TimedReply = { batchId?: string; gapMs?: number };

export function makeRepliesBatch(items: ReplySpeech[], selected: string[], queued: { replyId?: string }[], seconds: number) {
  const wanted = new Set(selected);
  const existing = new Set(queued.map((item) => item.replyId));
  const batchId = crypto.randomUUID();
  const gapMs = Number.isFinite(seconds) ? Math.max(0, seconds) * 1000 : 0;
  return items.filter((item) => wanted.has(item.id) && item.text.trim() && !existing.has(item.id))
    .map((item) => ({ id: crypto.randomUUID(), replyId: item.id, batchId, gapMs, text: item.text, label: "⚡ رد محدد", status: "ready" as const }));
}

// Each batch waits from the end of its last spoken reply, without delaying other sources.
export class LiveBatchTiming {
  private due = new Map<string, number>();
  ready(item: TimedReply, now: number) { return !item.batchId || now >= (this.due.get(item.batchId) ?? 0); }
  finished(item: TimedReply, now: number) { if (item.batchId) this.due.set(item.batchId, now + (item.gapMs ?? 0)); }
  clear(batchId: string) { this.due.delete(batchId); }
}