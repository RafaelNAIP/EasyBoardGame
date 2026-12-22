import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChatScreen } from "@/components/chat/chat-screen";
import { renderStory } from "../../helpers/render-story";

// jsdom here has no usable localStorage (opaque origin), so the saved key is a variable.
const stored = vi.hoisted(() => ({ key: null as string | null }));
vi.mock("@/lib/ui/key-storage", async (orig) => ({
  ...(await orig<typeof import("@/lib/ui/key-storage")>()),
  loadProviderKey: (provider: string) => (provider === "anthropic" ? stored.key : null),
  saveProviderKey: (provider: string, key: string) => {
    if (provider === "anthropic") stored.key = key;
    return true;
  },
  forgetProviderKey: () => {
    stored.key = null;
  },
}));

const analytics = vi.hoisted(() => ({ sent: [] as Array<[string, Record<string, unknown>]> }));
vi.mock("@/lib/analytics/posthog", async (orig) => ({
  ...(await orig<typeof import("@/lib/analytics/posthog")>()),
  analyticsClient: () => ({ capture: (event: string, props: Record<string, unknown>) => void analytics.sent.push([event, props]) }),
}));

// Phase G3: ChatScreen with the real useChat and a fake network. Only fetch is replaced: the balance
// route and the chat route answer what the real ones would (see tests/lib/server/free-balance.test.ts).

const GAME = { id: "exemplo", name: "Jogo de Exemplo", manualVersion: "1ª edição (fictício)" };
const story = { render: () => <ChatScreen game={GAME} /> };
const meta = { title: "Tests/ChatScreen", component: ChatScreen };
const mount = () => renderStory(story, meta);

type Free = Record<string, unknown>;
let free: Free;
/** When set, the balance route waits for it (a slow read). */
let freeGate: Promise<void> | null;
let chat: () => Response;
let calls: string[];
let chatHeaders: Array<Record<string, string>>;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const ON = (questionsLeft: number, extra: Free = {}): Free => ({ enabled: true, limit: 5, questionsLeft, ...extra });
const PERSON_BLOCK = { code: "free_person_limit", error: "limite", resetsAt: "2026-12-21T03:00:00.000Z" };

/** A finished answer in the AI SDK's UI message stream, with the free metadata the route sends. */
function answer(questionsLeft: number, extra: Record<string, unknown> = {}, messageId = "a1"): Response {
  const part = (p: object) => `data: ${JSON.stringify(p)}\n\n`;
  const body =
    part({ type: "start", messageId, messageMetadata: {} }) +
    part({ type: "text-start", id: "t1" }) +
    part({ type: "text-delta", id: "t1", delta: "Vence quem tiver mais." }) +
    part({ type: "text-end", id: "t1" }) +
    part({ type: "finish", messageMetadata: { free: { questionsLeft }, ...extra } }) +
    "data: [DONE]\n\n";
  return new Response(body, { headers: { "content-type": "text/event-stream", "x-vercel-ai-ui-message-stream": "v1" } });
}

beforeEach(() => {
  stored.key = null;
  analytics.sent = [];
  calls = [];
  chatHeaders = [];
  free = ON(3);
  freeGate = null;
  chat = () => json(PERSON_BLOCK, 429);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith("/api/free")) {
        calls.push("GET free");
        const answerNow = free;
        if (freeGate) await freeGate;
        return json(answerNow);
      }
      if (url.endsWith("/api/chat")) {
        calls.push("POST chat");
        chatHeaders.push(Object.fromEntries(new Headers(init?.headers).entries()));
        return chat();
      }
      throw new Error(`unexpected fetch ${url}`);
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const field = () => screen.queryByRole("textbox", { name: "Sua pergunta" }) as HTMLTextAreaElement | null;
const keyPanel = () => screen.queryByLabelText(/^Sua chave da Anthropic/);
async function ask(text: string) {
  await userEvent.type(field()!, `${text}{Enter}`);
}

describe("ChatScreen · teste grátis", () => {
  it("sem chave e com o grátis ligado: lê o saldo uma vez, mostra as fichas e não pede a chave", async () => {
    await mount();
    expect(await screen.findByText("3 perguntas grátis hoje")).toBeInTheDocument();
    expect(calls).toEqual(["GET free"]);
    expect(keyPanel()).toBeNull();
    expect(field()).toBeInTheDocument();
  });

  it("grátis desligado: a tela de hoje, com o painel da chave e sem fichas", async () => {
    free = { enabled: false };
    await mount();
    expect(await screen.findByLabelText(/^Sua chave da Anthropic/)).toBeInTheDocument();
    expect(screen.queryByText(/perguntas? grátis hoje/)).toBeNull();
  });

  it("resposta estranha da rota (sem enabled) conta como desligado", async () => {
    free = { limit: 5 };
    await mount();
    expect(await screen.findByLabelText(/^Sua chave da Anthropic/)).toBeInTheDocument();
  });

  it("com chave própria salva: não consulta o saldo e não mostra fichas", async () => {
    stored.key = "sk-ant-teste-0000";
    await mount();
    await waitFor(() => expect(field()).toBeInTheDocument());
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toEqual([]);
    expect(screen.queryByText(/perguntas? grátis hoje/)).toBeNull();
  });

  it("abrir a página já bloqueada: cartão no lugar do campo, sem consultar de novo", async () => {
    free = ON(0, { code: "free_person_limit", resetsAt: "2026-12-21T03:00:00.000Z" });
    await mount();
    expect(await screen.findByRole("region", { name: "Suas fichas de hoje acabaram" })).toBeInTheDocument();
    expect(field()).toBeNull();
    expect(calls).toEqual(["GET free"]);
  });

  it("pergunta com sucesso: sem chave no cabeçalho, e as fichas seguem o metadado da resposta", async () => {
    chat = () => answer(2);
    await mount();
    await screen.findByText("3 perguntas grátis hoje");
    await ask("como vence?");
    expect(await screen.findByText("2 perguntas grátis hoje")).toBeInTheDocument();
    expect(chatHeaders[0]).not.toHaveProperty("x-llm-key");
  });

  it("a última ficha gasta já mostra o cartão, sem esperar a próxima pergunta falhar", async () => {
    free = ON(1);
    chat = () => answer(0);
    await mount();
    await screen.findByText("1 pergunta grátis hoje");
    // What the server will say when the screen reads the balance again after the answer.
    free = ON(0, { code: "free_person_limit", resetsAt: "2026-12-21T03:00:00.000Z" });
    await ask("como vence?");
    expect(await screen.findByRole("region", { name: "Suas fichas de hoje acabaram" })).toBeInTheDocument();
    expect(screen.getByText("Vence quem tiver mais.")).toBeInTheDocument();
  });

  it("429 no meio da conversa: o cartão aparece, a conversa fica, o saldo é lido de novo e nada mais é enviado", async () => {
    await mount();
    await screen.findByText("3 perguntas grátis hoje");
    free = ON(0, { code: "free_person_limit", resetsAt: "2026-12-21T03:00:00.000Z" });
    await ask("como vence?");
    expect(await screen.findByRole("region", { name: "Suas fichas de hoje acabaram" })).toBeInTheDocument();
    expect(screen.getByText("como vence?")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    await waitFor(() => expect(calls.filter((c) => c === "GET free")).toHaveLength(2));
  });

  it("bloqueado ao abrir: tocar numa sugestão não envia nada", async () => {
    free = ON(0, { code: "free_person_limit" });
    await mount();
    await screen.findByRole("region", { name: "Suas fichas de hoje acabaram" });
    for (const b of screen.getByRole("group", { name: "Sugestões de pergunta" }).querySelectorAll("button")) await userEvent.click(b);
    expect(calls).toEqual(["GET free"]);
  });

  it("429: o cartão aparece na hora, sem esperar a releitura do saldo", async () => {
    await mount();
    await screen.findByText("3 perguntas grátis hoje");
    let release = () => {};
    freeGate = new Promise<void>((r) => (release = r));
    await ask("como vence?");
    expect(await screen.findByRole("region", { name: "Suas fichas de hoje acabaram" })).toBeInTheDocument();
    release();
  });

  it("chave salva enquanto o saldo ainda era lido: a resposta atrasada não traz as fichas de volta", async () => {
    let release = () => {};
    freeGate = new Promise<void>((r) => (release = r));
    await mount();
    await userEvent.click(await screen.findByRole("button", { name: "Chave e modelo" }));
    await userEvent.type(await screen.findByLabelText(/^Sua chave da Anthropic/), "sk-ant-api03-teste-0000");
    await userEvent.click(screen.getByRole("button", { name: "Salvar chave" }));
    release();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(/perguntas? grátis hoje/)).toBeNull();
  });

  it("erro que devolveu a pergunta: o saldo é lido de novo e as fichas voltam", async () => {
    chat = () => json({ code: "internal_error", error: "x" }, 500);
    await mount();
    await screen.findByText("3 perguntas grátis hoje");
    free = ON(3);
    await ask("como vence?");
    await waitFor(() => expect(calls.filter((c) => c === "GET free")).toHaveLength(2));
    expect(await screen.findByText("3 perguntas grátis hoje")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("limite do mês do site no POST: cartão com a data de volta", async () => {
    chat = () => json({ code: "free_site_month_limit", error: "x", resetsAt: "2027-01-01T03:00:00.000Z" }, 429);
    await mount();
    await screen.findByText("3 perguntas grátis hoje");
    free = ON(3, { code: "free_site_month_limit", resetsAt: "2027-01-01T03:00:00.000Z" });
    await ask("como vence?");
    expect(await screen.findByText("Ele volta em 1 de janeiro.")).toBeInTheDocument();
  });

  // The read cannot know a question's worst case, so near the money cap it still says "free".
  it("limite de dinheiro no POST: o cartão fica, mesmo que a releitura diga que há saldo", async () => {
    chat = () => json({ code: "free_site_day_limit", error: "x", resetsAt: "2099-01-01T03:00:00.000Z" }, 429);
    await mount();
    await screen.findByText("3 perguntas grátis hoje");
    await ask("como vence?");
    await waitFor(() => expect(calls.filter((c) => c === "GET free")).toHaveLength(2));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByRole("region", { name: "O teste grátis chegou ao limite de hoje" })).toBeInTheDocument();
    expect(field()).toBeNull();
  });

  it("parar a resposta no meio: a pergunta foi gasta, então as fichas são lidas de novo", async () => {
    chat = () =>
      new Response(
        new ReadableStream({
          start(c) {
            const part = (p: object) => c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(p)}\n\n`));
            part({ type: "start", messageId: "a1", messageMetadata: {} });
            part({ type: "text-start", id: "t1" });
            part({ type: "text-delta", id: "t1", delta: "Vence quem" });
          },
        }),
        { headers: { "content-type": "text/event-stream", "x-vercel-ai-ui-message-stream": "v1" } },
      );
    await mount();
    await screen.findByText("3 perguntas grátis hoje");
    free = ON(2);
    await ask("como vence?");
    await screen.findByText("Vence quem");
    await userEvent.click(screen.getByRole("button", { name: /parar/i }));
    expect(await screen.findByText("2 perguntas grátis hoje")).toBeInTheDocument();
  });

  it("recusa completa convida a reformular sem gastar outra ficha", async () => {
    const parts = [
      { type: "start", messageId: "a1" },
      { type: "text-start", id: "t1" },
      { type: "text-delta", id: "t1", delta: "Não encontrei isso no manual." },
      { type: "text-end", id: "t1" },
      { type: "finish", finishReason: "stop", messageMetadata: { free: { questionsLeft: 2 } } },
    ];
    chat = () => new Response(parts.map((part) => `data: ${JSON.stringify(part)}\n\n`).join("") + "data: [DONE]\n\n", {
      headers: { "content-type": "text/event-stream", "x-vercel-ai-ui-message-stream": "v1" },
    });
    await mount();
    await screen.findByText("3 perguntas grátis hoje");
    await ask("como troca pontos?");
    expect(await screen.findByText("Tente perguntar com outras palavras ou usar o nome que aparece no manual.")).toBeInTheDocument();
    expect(screen.getByText("2 perguntas grátis hoje")).toBeInTheDocument();
    expect(calls).toEqual(["GET free", "POST chat"]);
  });

  it("recusa interrompida pelo botão Parar não convida a reformular", async () => {
    chat = () => new Response(new ReadableStream({
      start(c) {
        for (const part of [
          { type: "start", messageId: "a1" },
          { type: "text-start", id: "t1" },
          { type: "text-delta", id: "t1", delta: "Não encontrei isso no manual." },
        ]) c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(part)}\n\n`));
      },
    }), { headers: { "content-type": "text/event-stream", "x-vercel-ai-ui-message-stream": "v1" } });
    await mount();
    await screen.findByText("3 perguntas grátis hoje");
    free = ON(2);
    await ask("como troca pontos?");
    await screen.findByText("Não encontrei isso no manual.");
    const invitation = "Tente perguntar com outras palavras ou usar o nome que aparece no manual.";
    expect(screen.queryByText(invitation)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /parar/i }));
    expect(await screen.findByText("2 perguntas grátis hoje")).toBeInTheDocument();
    expect(screen.getByText("Não encontrei isso no manual.")).toBeInTheDocument();
    expect(screen.queryByText(invitation)).toBeNull();
    expect(calls.filter((c) => c === "POST chat")).toHaveLength(1);
  });

  it("stream que termina sem o evento final não convida a reformular", async () => {
    const parts = [
      { type: "start", messageId: "a1" },
      { type: "text-start", id: "t1" },
      { type: "text-delta", id: "t1", delta: "Não encontrei isso no manual." },
      { type: "text-end", id: "t1" },
    ];
    chat = () => new Response(parts.map((part) => `data: ${JSON.stringify(part)}\n\n`).join(""), {
      headers: { "content-type": "text/event-stream", "x-vercel-ai-ui-message-stream": "v1" },
    });
    await mount();
    await screen.findByText("3 perguntas grátis hoje");
    await ask("como troca pontos?");
    await screen.findByText("Não encontrei isso no manual.");
    await waitFor(() => expect(screen.queryByRole("button", { name: /parar/i })).toBeNull());
    expect(screen.queryByText("Tente perguntar com outras palavras ou usar o nome que aparece no manual.")).toBeNull();
  });

  it("voltar à aba no dia seguinte: o limite que já venceu é lido de novo e as fichas voltam", async () => {
    free = ON(0, { code: "free_person_limit", resetsAt: "2020-01-02T03:00:00.000Z" });
    await mount();
    await screen.findByRole("region", { name: "Suas fichas de hoje acabaram" });
    free = ON(5);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(await screen.findByText("5 perguntas grátis hoje")).toBeInTheDocument();
  });

  it("voltar à aba antes da renovação: o cartão fica e nada é consultado", async () => {
    free = ON(0, { code: "free_site_day_limit", resetsAt: "2099-01-01T03:00:00.000Z" });
    await mount();
    await screen.findByRole("region", { name: "O teste grátis chegou ao limite de hoje" });
    document.dispatchEvent(new Event("visibilitychange"));
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toEqual(["GET free"]);
  });

  it("voltar à aba com chave própria: nada é consultado", async () => {
    stored.key = "sk-ant-teste-0000";
    await mount();
    await waitFor(() => expect(field()).toBeInTheDocument());
    document.dispatchEvent(new Event("visibilitychange"));
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toEqual([]);
  });

  it("continuar com a chave numa conversa longa: rola até o painel, que abre no topo", async () => {
    await mount();
    await screen.findByText("3 perguntas grátis hoje");
    free = ON(0, { code: "free_person_limit" });
    await ask("como vence?");
    const log = screen.getByRole("log");
    await screen.findByRole("button", { name: "Continuar com minha chave" });
    log.scrollTop = 900;
    await userEvent.click(screen.getByRole("button", { name: "Continuar com minha chave" }));
    expect(keyPanel()).toBeInTheDocument();
    expect(log.scrollTop).toBe(0);
  });

  it("IP desconhecido no POST: aviso com o atalho da chave, não o cartão", async () => {
    chat = () => json({ code: "free_ip_unknown", error: "Não consegui identificar sua conexão, então o teste grátis não está disponível agora." }, 429);
    await mount();
    await screen.findByText("3 perguntas grátis hoje");
    await ask("como vence?");
    expect(await screen.findByRole("alert")).toHaveTextContent("Não consegui identificar sua conexão");
    expect(screen.getByRole("button", { name: "Abrir chave e modelo" })).toBeInTheDocument();
  });

  it("salvar a chave depois do limite: o campo volta com a última pergunta, o cartão some e não há mais consulta de saldo", async () => {
    await mount();
    await screen.findByText("3 perguntas grátis hoje");
    free = ON(0, { code: "free_person_limit" });
    await ask("como vence?");
    await userEvent.click(await screen.findByRole("button", { name: "Continuar com minha chave" }));
    await userEvent.type(await screen.findByLabelText(/^Sua chave da Anthropic/), "sk-ant-api03-teste-0000");
    await userEvent.click(screen.getByRole("button", { name: "Salvar chave" }));
    await waitFor(() => expect(field()).toBeInTheDocument());
    expect(field()!.value).toBe("como vence?");
    expect(screen.queryByRole("region", { name: "Suas fichas de hoje acabaram" })).toBeNull();
    expect(screen.queryByText("como vence?", { selector: "p, div, span" })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    const reads = calls.filter((c) => c === "GET free").length;
    chat = () => answer(0);
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(chatHeaders.at(-1)).toHaveProperty("x-llm-key", "sk-ant-api03-teste-0000"));
    expect(calls.filter((c) => c === "GET free")).toHaveLength(reads);
  });
});

describe("ChatScreen · convite (G4)", () => {
  it("o nome da loja que a rota devolve vira a faixa acima das fichas", async () => {
    free = { enabled: true, limit: 15, questionsLeft: 15, inviteName: "Ludoteca Dado Certo" };
    await mount();
    expect(await screen.findByText("Acesso oferecido por Ludoteca Dado Certo")).toBeInTheDocument();
    expect(screen.getByText("15 perguntas grátis hoje")).toBeInTheDocument();
  });

  it("convite que a rota não nomeou: fichas sem faixa", async () => {
    free = { enabled: true, limit: 15, questionsLeft: 15 };
    await mount();
    expect(await screen.findByText("15 perguntas grátis hoje")).toBeInTheDocument();
    expect(screen.queryByText(/Acesso oferecido por/)).toBeNull();
  });

  it("convite que deixou de valer (429 free_invite_unavailable): erro com atalho para a chave, e a releitura volta ao teste aberto sem cartão", async () => {
    free = { enabled: true, limit: 15, questionsLeft: 15, inviteName: "Ludoteca Dado Certo" };
    chat = () => {
      free = ON(5);
      return json({ code: "free_invite_unavailable", error: "Este convite não vale mais." }, 429);
    };
    await mount();
    await screen.findByText("15 perguntas grátis hoje");
    await ask("como vence?");
    expect(await screen.findByText("5 perguntas grátis hoje")).toBeInTheDocument();
    expect(screen.queryByText(/Acesso oferecido por/)).toBeNull();
    expect(screen.queryByRole("region", { name: "Este convite não está disponível" })).toBeNull();
    expect(screen.getByText("Este convite não vale mais.")).toBeInTheDocument();
  });
});

describe("ChatScreen · medição do bloqueio (G5)", () => {
  const errors = () => analytics.sent.filter(([name]) => name === "chat_error").map(([, props]) => props);

  it("429 do grátis: chat_error leva o código do bloqueio", async () => {
    await mount();
    await screen.findByText("3 perguntas grátis hoje");
    await ask("como vence?");
    await waitFor(() => expect(errors()).toEqual([{ kind: "generic", provider: "anthropic", freeBlock: "free_person_limit" }]));
  });

  it("erro comum: sem o campo, para não parecer limite", async () => {
    chat = () => json({ code: "manual_unavailable", error: "x" }, 500);
    await mount();
    await screen.findByText("3 perguntas grátis hoje");
    await ask("como vence?");
    await waitFor(() => expect(errors()).toEqual([{ kind: "generic", provider: "anthropic" }]));
  });
});

describe("ChatScreen · resposta cortada", () => {
  const NOTE = /^Esta resposta ficou longa demais e parou aqui\./;

  it("o servidor diz que cortou: o aviso aparece na resposta e o campo continua aberto", async () => {
    chat = () => answer(2, { cut: true });
    await mount();
    await screen.findByText("3 perguntas grátis hoje");
    await ask("Me ensina tudo");
    expect(await screen.findByText(NOTE)).toBeInTheDocument();
    expect(field()).toBeInTheDocument();
  });

  it("resposta completa: sem aviso", async () => {
    chat = () => answer(2);
    await mount();
    await screen.findByText("3 perguntas grátis hoje");
    await ask("Como vence?");
    expect(await screen.findByText("2 perguntas grátis hoje")).toBeInTheDocument();
    expect(screen.getByText("Vence quem tiver mais.")).toBeInTheDocument();
    expect(screen.queryByText(NOTE)).toBeNull();
  });

  it("duas respostas: só a cortada leva o aviso", async () => {
    chat = () => answer(2, { cut: true });
    await mount();
    await screen.findByText("3 perguntas grátis hoje");
    await ask("Me ensina tudo");
    await screen.findByText(NOTE);
    chat = () => answer(1, {}, "a2");
    await ask("Como vence?");
    expect(await screen.findByText("1 pergunta grátis hoje")).toBeInTheDocument();
    expect(screen.getAllByText("Vence quem tiver mais.")).toHaveLength(2);
    expect(screen.getAllByText(NOTE)).toHaveLength(1);
  });
});
