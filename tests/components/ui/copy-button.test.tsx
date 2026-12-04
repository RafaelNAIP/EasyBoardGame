import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen } from "@testing-library/react";
import meta, * as S from "@/components/ui/copy-button.stories";
import { renderStory } from "../../helpers/render-story";

// Fake clipboard: jsdom has no navigator.clipboard.
let writeText: ReturnType<typeof vi.fn>;
function setClipboard(value: unknown) {
  Object.defineProperty(navigator, "clipboard", { value, configurable: true });
}
beforeEach(() => {
  writeText = vi.fn().mockResolvedValue(undefined);
  setClipboard({ writeText });
});
afterEach(() => {
  setClipboard(undefined);
  vi.useRealTimers();
});

async function click(name: RegExp | string) {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
}

describe("CopyButton", () => {
  it("mostra o rótulo recebido", async () => {
    await renderStory(S.Padrao, meta, { text: "abc", label: "Copiar prompt" });
    expect(screen.getByRole("button", { name: "Copiar prompt" })).toBeInTheDocument();
  });

  it("sem rótulo → 'Copiar'", async () => {
    await renderStory(S.Padrao, meta, { text: "abc", label: undefined });
    expect(screen.getByRole("button", { name: "Copiar" })).toBeInTheDocument();
  });

  it("clicar copia exatamente o texto, uma vez", async () => {
    const text = "linha 1\n  linha 2 com `código`\n";
    await renderStory(S.Padrao, meta, { text, label: "Copiar prompt" });
    await click("Copiar prompt");
    expect(writeText).toHaveBeenCalledExactlyOnceWith(text);
  });

  it("depois de copiar, o botão diz 'Copiado!' e o leitor de tela é avisado", async () => {
    await renderStory(S.Padrao, meta, { text: "abc", label: "Copiar prompt" });
    await click("Copiar prompt");
    expect(screen.getByRole("button", { name: "Copiado!" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Copiado!");
  });

  it("volta ao rótulo depois de 2 segundos", async () => {
    vi.useFakeTimers();
    await renderStory(S.Padrao, meta, { text: "abc", label: "Copiar prompt" });
    await click("Copiar prompt");
    act(() => vi.advanceTimersByTime(1999));
    expect(screen.getByRole("button", { name: "Copiado!" })).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByRole("button", { name: "Copiar prompt" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("");
  });

  it("a área de transferência recusa → aviso de erro e o rótulo não muda", async () => {
    writeText.mockRejectedValue(new Error("negado"));
    await renderStory(S.Padrao, meta, { text: "abc", label: "Copiar prompt" });
    await click("Copiar prompt");
    expect(screen.getByRole("alert")).toHaveTextContent("Não consegui copiar. Selecione o texto e copie.");
    expect(screen.getByRole("button", { name: "Copiar prompt" })).toBeInTheDocument();
  });

  it("navegador sem área de transferência → mesmo aviso, sem quebrar", async () => {
    setClipboard(undefined);
    await renderStory(S.Padrao, meta, { text: "abc", label: "Copiar prompt" });
    await click("Copiar prompt");
    expect(screen.getByRole("alert")).toHaveTextContent("Não consegui copiar");
  });

  it("um erro some quando a cópia seguinte dá certo", async () => {
    writeText.mockRejectedValueOnce(new Error("negado"));
    await renderStory(S.Padrao, meta, { text: "abc", label: "Copiar prompt" });
    await click("Copiar prompt");
    await click("Copiar prompt");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: "Copiado!" })).toBeInTheDocument();
  });

  it("alvo de toque confortável (44px)", async () => {
    await renderStory(S.Padrao, meta, { text: "abc" });
    expect(screen.getByRole("button")).toHaveClass("h-11");
  });
});

describe("CopyButton · em inglês", () => {
  it("'Copy' vira 'Copied!' e o aviso de falha sai em inglês", async () => {
    await renderStory(S.EmIngles, meta);
    await click("Copy");
    expect(screen.getByRole("button", { name: "Copied!" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Copied!");
  });

  it("sem área de transferência → aviso em inglês", async () => {
    setClipboard(undefined);
    await renderStory(S.EmIngles, meta);
    await click("Copy");
    expect(screen.getByRole("alert")).toHaveTextContent("I couldn’t copy it. Select the text and copy it.");
  });
});
