import { act, fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ vault: vi.fn(), play: vi.fn(), end: undefined as (() => void) | undefined }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@/lib/ai.functions", () => ({ fishSpeak: vi.fn(), smartReply: vi.fn() }));
vi.mock("@/lib/call-vault", () => ({ vaultSpeak: mocks.vault }));
vi.mock("@/lib/use-live-plus", () => ({ useLivePlus: () => ({ enabled: false, config: { reconnect: false }, onEvent: () => false }) }));
vi.mock("@/components/LiveStudioPlus", () => ({ LiveStudioPlus: () => null }));
vi.mock("@/components/CallVoiceVault", () => ({ CallVoiceVault: () => null }));
vi.mock("@/components/QuickVoiceBoard", () => ({ QuickVoiceBoard: ({ onBatch, onStopBatch }: {
  onBatch: (items: { id: string; text: string }[], selected: string[], seconds: number) => void;
  onStopBatch: (selected?: string[]) => void;
}) => <div>
  <button onClick={() => onBatch([{ id: "r1", text: "رد أول" }, { id: "r2", text: "رد ثاني" }], ["r1", "r2"], 3)}>start replies</button>
  <button onClick={() => onStopBatch()}>stop replies</button>
</div> }));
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
import { HOST_LINES } from "@/lib/live-auto-host";

class TestAudio extends EventTarget {
  src: string; volume = 1; muted = false; currentTime = 0;
  onplaying: (() => void) | null = null;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(src = "") { super(); this.src = src; }
  play() { if (this.src && !this.src.startsWith("data:")) { mocks.play(this.src); mocks.end = () => this.onended?.(); this.onplaying?.(); } return Promise.resolve(); }
  pause() {}
  load() {}
  removeAttribute() {}
}
beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); mocks.end = undefined; vi.stubGlobal("Audio", TestAudio); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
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

describe("selected replies through the live queue", () => {
  it("waits three seconds after the first reply ends before starting the second", async () => {
    vi.useFakeTimers(); mocks.vault.mockImplementation((text: string) => Promise.resolve(text));
    render(<LiveStudio />);
    fireEvent.click(screen.getByText("start replies"));
    await act(async () => { await vi.advanceTimersByTimeAsync(10000); });
    expect(mocks.play.mock.calls.map((call) => call[0])).toEqual(["رد أول"]);
    await act(async () => { mocks.end?.(); await vi.advanceTimersByTimeAsync(2999); });
    expect(mocks.play).not.toHaveBeenCalledWith("رد ثاني");
    await act(async () => { await vi.advanceTimersByTimeAsync(51); });
    expect(mocks.play).toHaveBeenCalledWith("رد ثاني");
    await act(async () => { fireEvent.click(screen.getByText("stop replies")); });
  });
  it("cancels while waiting and still plays independent speech", async () => {
    vi.useFakeTimers(); mocks.vault.mockImplementation((text: string) => Promise.resolve(text));
    render(<LiveStudio />); fireEvent.click(screen.getByText("start replies"));
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    await act(async () => { mocks.end?.(); await vi.advanceTimersByTimeAsync(100); });
    fireEvent.change(screen.getByPlaceholderText("اكتب جملة تقولها الموظفة، أو فكرة وخلّ الذكاء يصيغها بأسلوبها"), { target: { value: "رد مستقل" } });
    fireEvent.click(screen.getByText("➕ للطابور"));
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(mocks.play).toHaveBeenCalledWith("رد مستقل");
    await act(async () => { fireEvent.click(screen.getByText("stop replies")); mocks.end?.(); await vi.advanceTimersByTimeAsync(5000); });
    expect(mocks.play).not.toHaveBeenCalledWith("رد ثاني");
  });
  it("cancels late reply synthesis without playing its result", async () => {
    let resolve: ((src: string) => void) | undefined;
    mocks.vault.mockImplementation(() => new Promise<string>((done) => { resolve = done; }));
    render(<LiveStudio />); fireEvent.click(screen.getByText("start replies"));
    await waitFor(() => expect(mocks.vault).toHaveBeenCalled());
    fireEvent.click(screen.getByText("stop replies"));
    await act(async () => { resolve?.("late-reply"); await Promise.resolve(); });
    expect(mocks.play).not.toHaveBeenCalledWith("late-reply");
  });
});

describe("automatic hosting through the live controls", () => {
  it("stops active automatic speech immediately without clearing independent speech", async () => {
    vi.useFakeTimers();
    mocks.vault.mockResolvedValue("host-audio");
    render(<LiveStudio storeId="store-a" />);
    fireEvent.click(screen.getByRole("button", { name: "تشغيل أو إطفاء الخطابة التلقائية" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(20000); });
    expect(mocks.play).toHaveBeenCalledWith("host-audio");
    fireEvent.click(screen.getByRole("button", { name: "تشغيل أو إطفاء الخطابة التلقائية" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(screen.queryByText("📻 خطابة تلقائية")).not.toBeInTheDocument();
    expect(mocks.play).toHaveBeenCalledTimes(1);
  });
  it("is opt-in, starts after silence, and cancels late synthesis when switched off", async () => {
    vi.useFakeTimers();
    let resolveAudio: ((value: string) => void) | undefined;
    mocks.vault.mockImplementation(() => new Promise<string>((resolve) => { resolveAudio = resolve; }));
    render(<LiveStudio storeId="store-a" />);
    await act(async () => { await vi.advanceTimersByTimeAsync(25000); });
    expect(mocks.vault).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "تشغيل أو إطفاء الخطابة التلقائية" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(19000); });
    expect(mocks.vault).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(mocks.vault).toHaveBeenCalledTimes(1);
    expect(mocks.vault).toHaveBeenCalledWith(HOST_LINES[0], expect.anything(), expect.anything());
    fireEvent.click(screen.getByRole("button", { name: "تشغيل أو إطفاء الخطابة التلقائية" }));
    await act(async () => { resolveAudio?.("late-host-audio"); await vi.advanceTimersByTimeAsync(60000); });
    expect(mocks.play).not.toHaveBeenCalledWith("late-host-audio");
    expect(mocks.vault).toHaveBeenCalledTimes(1);
  });
  it("interrupts only automatic speech when the owner queues a reply", async () => {
    vi.useFakeTimers();
    let resolveAudio: ((value: string) => void) | undefined;
    mocks.vault.mockImplementation((text: string) => text === "رد مستقل" ? Promise.resolve("independent-audio") : new Promise<string>((resolve) => { resolveAudio = resolve; }));
    render(<LiveStudio storeId="store-a" />);
    fireEvent.click(screen.getByRole("button", { name: "تشغيل أو إطفاء الخطابة التلقائية" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(20000); });
    fireEvent.change(screen.getByPlaceholderText("اكتب جملة تقولها الموظفة، أو فكرة وخلّ الذكاء يصيغها بأسلوبها"), { target: { value: "رد مستقل" } });
    fireEvent.click(screen.getByText("➕ للطابور"));
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    expect(mocks.play).toHaveBeenCalledWith("independent-audio");
    fireEvent.click(screen.getByRole("button", { name: "تشغيل أو إطفاء الخطابة التلقائية" }));
    await act(async () => { resolveAudio?.("late-host-audio"); await vi.advanceTimersByTimeAsync(100); });
    expect(mocks.play).not.toHaveBeenCalledWith("late-host-audio");
  });
  it("handles real input from the comment control without enabling legacy auto replies", async () => {
    mocks.vault.mockResolvedValue("marriage-audio");
    render(<LiveStudio storeId="store-a" />);
    fireEvent.click(screen.getByRole("button", { name: "تشغيل أو إطفاء الخطابة التلقائية" }));
    const input = screen.getByDisplayValue("وش أخبارك اليوم؟");
    fireEvent.change(input, { target: { value: "أبي عريس" } });
    fireEvent.click(screen.getByRole("button", { name: "إرسال تعليق" }));
    await waitFor(() => expect(mocks.play).toHaveBeenCalledWith("marriage-audio"));
    expect(mocks.vault).toHaveBeenCalledTimes(1);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "تشغيل أو إطفاء الخطابة التلقائية" })); });
  });
  it("cancels a store's pending automatic audio on a store change", async () => {
    vi.useFakeTimers();
    let resolveAudio: ((value: string) => void) | undefined;
    mocks.vault.mockImplementation(() => new Promise<string>((resolve) => { resolveAudio = resolve; }));
    localStorage.setItem("live_host_v1:store-a", JSON.stringify({ idleSec: 15, lines: ["عبارة المتجر الأول"] }));
    const { rerender } = render(<LiveStudio storeId="store-a" />);
    fireEvent.click(screen.getByRole("button", { name: "تشغيل أو إطفاء الخطابة التلقائية" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(15000); });
    expect(mocks.vault).toHaveBeenCalledWith("عبارة المتجر الأول", expect.anything(), expect.anything());
    rerender(<LiveStudio storeId="store-b" />);
    await act(async () => { resolveAudio?.("store-a-audio"); await vi.advanceTimersByTimeAsync(30000); });
    expect(mocks.play).not.toHaveBeenCalledWith("store-a-audio");
    expect(mocks.vault).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "تشغيل أو إطفاء الخطابة التلقائية" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(20000); });
    expect(mocks.vault).toHaveBeenLastCalledWith(HOST_LINES[0], expect.anything(), expect.anything());
  });
});