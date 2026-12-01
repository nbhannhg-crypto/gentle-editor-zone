import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PLUS, type LiveEvent } from "./live-plus";
const mocks = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn(), eq: vi.fn(), from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));
import { useLivePlus } from "./use-live-plus";
const comment: LiveEvent = { id: "one", type: "comment", user: "اختبار", text: "كيف اسجل", at: 1000 };
beforeEach(() => {
  vi.clearAllMocks();
  mocks.read.mockResolvedValue({ data: null, error: null }); mocks.save.mockResolvedValue({ error: null });
  const query = { select: vi.fn(), eq: mocks.eq, maybeSingle: mocks.read, upsert: mocks.save };
  query.select.mockReturnValue(query); mocks.eq.mockReturnValue(query); mocks.from.mockReturnValue(query);
});
describe("isolated advanced live controller", () => {
  it("starts off and leaves legacy events untouched until enabled", async () => {
    const say = vi.fn(); const { result } = renderHook(() => useLivePlus("store-one", say));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.enabled).toBe(false); expect(result.current.onEvent(comment)).toBe(false); expect(say).not.toHaveBeenCalled();
    act(() => result.current.toggle(true));
    act(() => expect(result.current.onEvent(comment)).toBe(true));
    expect(say).toHaveBeenCalledTimes(1);
    act(() => result.current.toggle(false));
    expect(result.current.onEvent({ ...comment, id: "two" })).toBe(false); expect(say).toHaveBeenCalledTimes(1);
  });
  it("saves leads under the current store only, separately from legacy preferences", async () => {
    const { result } = renderHook(() => useLivePlus("store-one", vi.fn()));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    act(() => result.current.capture(comment));
    await waitFor(() => expect(mocks.save).toHaveBeenCalled());
    expect(mocks.save.mock.calls[0]?.[0]).toMatchObject({ store_id: "store-one", key: "live_plus_v1", value: { leads: [{ eventId: "one" }] } });
    expect(mocks.eq).toHaveBeenCalledWith("store_id", "store-one");
    act(() => result.current.capture(comment)); expect(result.current.leads).toHaveLength(1);
  });
  it("resets leads and activation when the store changes", async () => {
    const { result, rerender } = renderHook(({ id }) => useLivePlus(id, vi.fn()), { initialProps: { id: "first" } });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    act(() => { result.current.toggle(true); result.current.capture(comment); });
    rerender({ id: "second" });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.enabled).toBe(false); expect(result.current.leads).toEqual([]);
  });
  it("does not capture automatically unless separately opted in", async () => {
    const { result } = renderHook(() => useLivePlus("first", vi.fn()));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    act(() => result.current.toggle(true));
    act(() => result.current.onEvent({ ...comment, text: "مواصفاتي عريس" }));
    expect(result.current.leads).toEqual([]);
    act(() => result.current.updateConfig({ capture: true }));
    act(() => result.current.onEvent({ ...comment, text: "مواصفاتي عريس" }));
    expect(result.current.leads).toHaveLength(1);
    await waitFor(() => expect(result.current.saveState).toBe("saved"));
  });
  it("reloads saved settings but never auto-activates the advanced tools", async () => {
    mocks.read.mockResolvedValue({ data: { value: { config: { ...DEFAULT_PLUS, instant: false }, leads: [] } }, error: null });
    const { result } = renderHook(() => useLivePlus("first", vi.fn()));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.config.instant).toBe(false); expect(result.current.enabled).toBe(false);
  });
});
