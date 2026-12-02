export type SpecSpeech = { id: string; n: number; speech: string };
export type SpecQueueItem = { id: string; specId?: string };

export function makeSpecsBatch(list: SpecSpeech[], selected: string[], queued: SpecQueueItem[]) {
  const wanted = new Set(selected);
  const existing = new Set(queued.map((item) => item.specId));
  return list.filter((item) => wanted.has(item.id) && item.speech.trim() && !existing.has(item.id))
    .map((item) => ({ id: crypto.randomUUID(), specId: item.id, label: `💍 مواصفات #${item.n}`, text: item.speech, status: "ready" as const }));
}

export function removeSpecsBatch<T extends SpecQueueItem>(queue: T[], selected?: string[]) {
  const ids = selected ? new Set(selected) : null;
  return queue.filter((item) => !item.specId || (ids !== null && !ids.has(item.specId)));
}