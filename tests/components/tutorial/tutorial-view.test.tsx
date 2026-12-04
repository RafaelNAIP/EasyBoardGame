import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, within } from "@testing-library/react";
import meta, * as S from "@/components/tutorial/tutorial-view.stories";
import { REPO_URL } from "@/lib/ui/site";
import { renderStory } from "../../helpers/render-story";

const PROMPT = "Você vai transformar o manual...\n\n## Etapa 1 · Levantamento (PARE)\n```json\n{}\n```";

let writeText: ReturnType<typeof vi.fn>;
beforeEach(() => {
  writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
});
afterEach(() => {
  Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
});

const steps = () => within(screen.getByRole("list", { name: "Passo a passo" })).getAllByRole("listitem");
const step = (n: number) => steps()[n - 1]!;

describe("TutorialView", () => {
  it("título da página", async () => {
    await renderStory(S.Padrao, meta, { prompt: PROMPT });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Adicionar um jogo");
  });

  it("seis passos, nesta ordem", async () => {
    await renderStory(S.Padrao, meta, { prompt: PROMPT });
    expect(steps().map((li) => within(li).getByRole("heading", { level: 2 }).textContent)).toEqual([
      "Escolha o jogo e confira a licença",
      "Gere o clean.md com IA",
      "Confira o meta.json",
      "Salve as perguntas de teste",
      "Valide e revise",
      "Envie para o EasyBoardGame",
    ]);
  });

  it("todo passo diz como saber que deu certo", async () => {
    await renderStory(S.Padrao, meta, { prompt: PROMPT });
    for (const li of steps()) expect(within(li).getByText("Deu certo se:")).toBeInTheDocument();
  });

  it("passo 1 avisa que manual de editora sem licença não entra", async () => {
    await renderStory(S.Padrao, meta, { prompt: PROMPT });
    expect(step(1)).toHaveTextContent(/sem licença/i);
    expect(step(1)).toHaveTextContent(/autorização/i);
  });

  it("passo 2 mostra o prompt inteiro, exatamente como recebido", async () => {
    await renderStory(S.Padrao, meta, { prompt: PROMPT });
    const pre = step(2).querySelector("pre");
    expect(pre?.textContent).toBe(PROMPT);
  });

  it("'Copiar prompt' copia exatamente o prompt", async () => {
    await renderStory(S.Padrao, meta, { prompt: PROMPT });
    await act(async () => {
      fireEvent.click(within(step(2)).getByRole("button", { name: "Copiar prompt" }));
    });
    expect(writeText).toHaveBeenCalledExactlyOnceWith(PROMPT);
  });

  it("o bloco do prompt tem rótulo acessível e rola sozinho (não estoura a tela do celular)", async () => {
    await renderStory(S.Padrao, meta, { prompt: PROMPT });
    const region = within(step(2)).getByRole("region", { name: "Prompt para o Claude" });
    expect(region.querySelector("pre")).toHaveClass("overflow-auto");
  });

  it("passo 3 cita a pasta manuais/<id>/ e os três arquivos", async () => {
    await renderStory(S.Padrao, meta, { prompt: PROMPT });
    for (const t of ["manuais/<id>/", "meta.json", "clean.md", "gabarito.json"]) {
      expect(step(3)).toHaveTextContent(t);
    }
  });

  // A4 (2026-12-03): `npm run revisar` replaces `npm run eval -- <id>`, as PLANO planned.
  it("passo 5 mostra os comandos de validar e de revisar", async () => {
    await renderStory(S.Padrao, meta, { prompt: PROMPT });
    const codes = within(step(5))
      .getAllByRole("code")
      .map((c) => c.textContent);
    expect(codes).toContain("npm run validar <id>");
    expect(codes).toContain("npm run revisar <id>");
    expect(codes).not.toContain("npm run eval -- <id>");
  });

  it("passo 6 pede o relatório da revisão no Pull Request", async () => {
    await renderStory(S.Padrao, meta, { prompt: PROMPT });
    expect(step(6)).toHaveTextContent("evals/results/revisao-<id>-");
  });

  it("passo 6 tem o link do GitHub, abrindo em outra aba com segurança", async () => {
    await renderStory(S.Padrao, meta, { prompt: PROMPT });
    const link = within(step(6)).getByRole("link", { name: /GitHub/ });
    expect(link).toHaveAttribute("href", REPO_URL);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });

  it("não exibe o nome interno RuleBot", async () => {
    const { container } = await renderStory(S.Padrao, meta, { prompt: PROMPT });
    expect(container).toHaveTextContent("EasyBoardGame");
    expect(container.textContent).not.toMatch(/RuleBot/);
  });
});

describe("TutorialView · em inglês", () => {
  const enSteps = () => within(screen.getByRole("list", { name: "Step by step" })).getAllByRole("listitem");

  it("título, 6 passos e 'It worked if:' em inglês", async () => {
    await renderStory(S.EmIngles, meta);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Add a game");
    expect(enSteps().map((li) => within(li).getByRole("heading", { level: 2 }).textContent)).toEqual([
      "Pick the game and check the license",
      "Generate the clean.md with AI",
      "Check the meta.json",
      "Save the test questions",
      "Validate and review",
      "Send it to EasyBoardGame",
    ]);
    for (const li of enSteps()) expect(within(li).getByText("It worked if:")).toBeInTheDocument();
  });

  it("códigos e link continuam iguais; o revisar em inglês usa --en", async () => {
    await renderStory(S.EmIngles, meta);
    const s = (n: number) => enSteps()[n - 1]!;
    expect(s(3)).toHaveTextContent("manuais/<id>/");
    const codes = within(s(5)).getAllByRole("code").map((c) => c.textContent);
    expect(codes).toEqual(["npm run validar <id>", "npm run dev", "npm run revisar <id> --en"]);
    expect(s(6)).toHaveTextContent("evals/results/revisao-<id>-");
    expect(within(s(6)).getByRole("link", { name: /GitHub/ })).toHaveAttribute("href", REPO_URL);
  });

  it("botão e bloco do prompt em inglês", async () => {
    await renderStory(S.EmIngles, meta);
    const region = screen.getByRole("region", { name: "Prompt for Claude" });
    expect(within(region).getByRole("button", { name: "Copy prompt" })).toBeInTheDocument();
    expect(region).toHaveTextContent("You are going to turn a board game rulebook");
  });
});
