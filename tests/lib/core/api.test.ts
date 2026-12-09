import { describe, expect, it } from "vitest";
import type { UIMessage } from "ai";
import { API_KEY_HEADER, textOfParts } from "@/lib/core/api";

describe("API_KEY_HEADER", () => {
  // The Android app and the BYOK flow send the key in this header: renaming it breaks both.
  it("é o cabeçalho x-llm-key", () => {
    expect(API_KEY_HEADER).toBe("x-llm-key");
  });
});

describe("textOfParts", () => {
  const msg = (parts: UIMessage["parts"]): Pick<UIMessage, "parts"> => ({ parts });

  it("junta as partes de texto, sem separador", () => {
    expect(textOfParts(msg([{ type: "text", text: "Quantas " }, { type: "text", text: "cartas?" }]))).toBe(
      "Quantas cartas?",
    );
  });

  it("ignora partes que não são texto", () => {
    expect(
      textOfParts(
        msg([
          { type: "step-start" },
          { type: "text", text: "A" },
          { type: "reasoning", text: "pensando" },
          { type: "text", text: "B" },
        ]),
      ),
    ).toBe("AB");
  });

  it("sem partes → texto vazio", () => {
    expect(textOfParts(msg([]))).toBe("");
  });

  it("preserva espaços e quebras de linha do texto", () => {
    expect(textOfParts(msg([{ type: "text", text: "  a\nb  " }]))).toBe("  a\nb  ");
  });
});
