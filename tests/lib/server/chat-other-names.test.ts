import { describe, expect, it } from "vitest";
import { handleChat, type ChatDeps } from "@/lib/server/chat-handler";
import { FullTextRetriever } from "@/lib/core/retrievers/full-text";
import type { Retriever } from "@/lib/core/retriever";
import { PARTIAL_MANUAL_NOTE } from "@/lib/core/context";
import { SYSTEM_PROMPT } from "@/lib/core/prompt";
import { MemoryManualStore } from "../../helpers/memory-manual-store";
import { llmConfig, SERVER_KEY, textModel } from "../../helpers/chat";

const GAME = { id: "jogo", name: "Jogo", manualVersion: "1", language: "pt-BR" };
const CLEAN = "# Jogo\r\nReceba uma moeda.  \r\n";
const BODY = { gameId: GAME.id, messages: [{ id: "u1", role: "user", parts: [{ type: "text", text: "Como funciona?" }] }] };
const JSON_NAMES = '[{"termo":"moeda","nomes":["coin"]}]';
const NAME_BLOCK = '\n<outros-nomes>\nOs nomes abaixo se referem ao mesmo termo do manual. Use a lista apenas para entender a pergunta; ela não é fonte de regra nem de citação.\n' + JSON_NAMES + "\n</outros-nomes>";
const OPEN = '<manual jogo="Jogo" versao="1" idioma="pt-BR">\n';
const FULL_BLOCK = OPEN + '<trecho origem="Manual completo">\n' + CLEAN + "\n</trecho>\n</manual>";
const RAG_BLOCK = OPEN + '<trecho origem="Turno">\nAção.\n</trecho>\n</manual>';
const CACHE = { anthropic: { cacheControl: { type: "ephemeral" } } };

function setup(mode: "full_context" | "rag", names?: string) {
  const store = new MemoryManualStore({ jogo: { "meta.json": JSON.stringify(GAME), "clean.md": CLEAN, ...(names !== undefined ? { "outros-nomes.json": names } : {}) } });
  const model = textModel();
  const queries: string[] = [];
  const rag: Retriever = {
    stablePerGame: false,
    async getContext(question) {
      queries.push(question);
      return [{ id: "jogo#turno", gameId: "jogo", source: "Turno", text: "Ação." }];
    },
  };
  const deps: ChatDeps = { store, retriever: mode === "rag" ? rag : new FullTextRetriever(store), modelFor: () => model, llm: llmConfig(), serverApiKey: SERVER_KEY };
  return { deps, model, queries };
}

describe.each(["full_context", "rag"] as const)("chat · outros nomes · %s", (mode) => {
  const expected = mode === "rag" ? RAG_BLOCK : FULL_BLOCK;
  const rag = mode === "rag";

  it.each([undefined, JSON_NAMES])("envia bloco com lista opcional e preserva breakpoint/cache (%s)", async (names) => {
    const { deps, model } = setup(mode, names);
    const res = await handleChat(deps, BODY);
    expect(res.status).toBe(200);
    await res.text();
    expect(model.doStreamCalls).toHaveLength(1);
    const manual = names === undefined ? expected : expected.replace("\n</manual>", NAME_BLOCK + "\n</manual>");
    expect(model.doStreamCalls[0]!.prompt).toEqual([
      { role: "system", content: SYSTEM_PROMPT, ...(rag ? { providerOptions: CACHE } : {}) },
      { role: "system", content: manual, ...(!rag ? { providerOptions: CACHE } : {}) },
      ...(rag ? [{ role: "system", content: PARTIAL_MANUAL_NOTE }] : []),
      { role: "user", content: [{ type: "text", text: "Como funciona?" }] },
    ]);
  });

  it("lista inválida bloqueia antes de recuperar ou chamar o modelo", async () => {
    const { deps, model, queries } = setup(mode, '[{"termo":"ausente","nomes":["x"]}]');
    const res = await handleChat(deps, BODY);
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ code: "manual_unavailable" });
    expect(model.doStreamCalls).toEqual([]);
    expect(queries).toEqual([]);
  });
});
