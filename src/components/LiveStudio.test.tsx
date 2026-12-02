import { act, fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ vault: vi.fn(), play: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@/lib/ai.functions", () => ({ fishSpeak: vi.fn(), smartReply: vi.fn() }));
vi.mock("@/lib/call-vault", () => ({ vaultSpeak: mocks.vault }));
vi.mock("@/lib/use-live-plus", () => ({ useLivePlus: () => ({ enabled: false, config: { reconnect: false }, onEvent: () => false }) }));
vi.mock("@/components/LiveStudioPlus", () => ({ LiveStudioPlus: () => null }));
vi.mock("@/components/CallVoiceVault", () => ({ CallVoiceVault: () => null }));
vi.mock("@/components/QuickVoiceBoard", () => ({ QuickVoiceBoard: () => null }));
vi.mock("@/components/SpecsBoard", () => ({ SpecsBoard: ({ onBatch, onStopBatch, activeSpecIds }: {
  onBatch: (items: { id: string; n: number; speech: string }[], selected: string[]) => void;
  onStopBatch: (selected?: string[]) => void; activeSpecIds: string[];
}) => <div>
  <button onClick={() => onBatch([{ id: "a", n: 1, speech: "الأولى" }, { id: "b", n: 2, speech: "الثانية" }], ["a", "b"])}>start batch</button>
  <button onClick={() => onStopBatch(["a"])}>stop first</button>
  <button onClick={() => onStopBatch()}>stop batch</button>
  <output data-testid="batch-ids">{activeSpecIds.join(",")}</output>
</div> }));
import { LiveStudio } from "./LiveStudio";

class TestAudio extends EventTarget {
  src: string; volume = 1; muted = false; currentTime = 0;
  onplaying: (() => void) | null = null;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(src = "") { super(); this.src = src; }
  play() { if (this.src === "first-audio" || this.src === "second-audio") { mocks.play(this.src); this.onplaying?.(); } return Promise.resolve(); }
  pause() {}
  load() {}
  removeAttribute() {}
}
beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); vi.stubGlobal("Audio", TestAudio); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("live specification playback cancellation", () => {
  it("stops a pending synthesis immediately and never plays its late result", async () => {
    let resolveFirst: ((value: string) => void) | undefined;
    mocks.vault.mockImplementation((text: string) => text === "الأولى" ? new Promise<string>((resolve) => { resolveFirst = resolve; }) : Promise.resolve("second-audio"));
    render(<LiveStudio />);
    fireEvent.click(screen.getByText("start batch"));
    await waitFor(() => expect(mocks.vault).toHaveBeenCalledWith("الأولى", expect.anything(), expect.anything()));
    fireEvent.click(screen.getByText("stop first"));
    await waitFor(() => expect(mocks.play).toHaveBeenCalledWith("second-audio"));
    await act(async () => { resolveFirst?.("first-audio"); await Promise.resolve(); });
    expect(mocks.play).not.toHaveBeenCalledWith("first-audio");
    expect(screen.getByTestId("batch-ids")).toHaveTextContent("b");
    await act(async () => { fireEvent.click(screen.getByText("stop batch")); });
  });
  it("stops active and queued specifications without clearing unrelated replies", async () => {
    mocks.vault.mockImplementation((text: string) => Promise.resolve(text === "الأولى" ? "first-audio" : text === "الثانية" ? "second-audio" : "independent-audio"));
    render(<LiveStudio />);
    fireEvent.click(screen.getByText("start batch"));
    await waitFor(() => expect(mocks.play).toHaveBeenCalledWith("first-audio"));
    fireEvent.change(screen.getByPlaceholderText("اكتب جملة تقولها الموظفة، أو فكرة وخلّ الذكاء يصيغها بأسلوبها"), { target: { value: "رد مستقل" } });
    fireEvent.click(screen.getByText("➕ للطابور"));
    await act(async () => { fireEvent.click(screen.getByText("stop batch")); });
    expect(screen.getByTestId("batch-ids")).toBeEmptyDOMElement();
    expect(screen.getAllByText("رد مستقل").length).toBeGreaterThan(0);
    expect(mocks.play).not.toHaveBeenCalledWith("second-audio");
  });
});