import { describe, expect, it } from "vitest";
import { answerWasCut } from "@/lib/ui/answer-cut";

describe("answerWasCut", () => {
  it("só o true do servidor conta", () => {
    expect(answerWasCut({ cut: true, model: "x" })).toBe(true);
  });

  it.each([undefined, null, "cut", {}, { cut: false }, { cut: "true" }, { cut: 1 }])("%j → false", (metadata) => {
    expect(answerWasCut(metadata)).toBe(false);
  });
});
