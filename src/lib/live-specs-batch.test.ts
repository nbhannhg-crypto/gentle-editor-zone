import { describe, expect, it } from "vitest";
import { makeSpecsBatch, removeSpecsBatch } from "./live-specs-batch";

const specs = [
  { id: "a", n: 1, speech: "مواصفات أولى" },
  { id: "b", n: 2, speech: "مواصفات ثانية" },
  { id: "c", n: 3, speech: "مواصفات ثالثة" },
];
describe("selected live specifications", () => {
  it("queues several selected specifications in displayed order", () => {
    expect(makeSpecsBatch(specs, ["c", "a"], []).map((item) => item.text)).toEqual(["مواصفات أولى", "مواصفات ثالثة"]);
  });
  it("does not queue the same selected specification twice", () => {
    expect(makeSpecsBatch(specs, ["a", "a", "b"], [{ id: "current", specId: "a" }]).map((item) => item.specId)).toEqual(["b"]);
  });
  it("stops selected specifications without touching other live replies", () => {
    const queue = [{ id: "one", specId: "a" }, { id: "two", specId: "b" }, { id: "reply" }];
    expect(removeSpecsBatch(queue, ["a"])).toEqual([{ id: "two", specId: "b" }, { id: "reply" }]);
  });
  it("stops the whole batch but preserves unrelated speech", () => {
    expect(removeSpecsBatch([{ id: "speaking", specId: "a" }, { id: "reply" }])).toEqual([{ id: "reply" }]);
  });
});