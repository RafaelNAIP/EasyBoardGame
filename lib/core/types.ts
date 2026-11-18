/**
 * Tipos de domínio do RuleBot.
 * REGRA: nada aqui importa React, Next ou SDKs de LLM. Só TypeScript puro.
 */

/** Identificador de jogo = nome da pasta em manuais/<gameId>/ (slug). */
export type GameId = string;

/** Metadados de um jogo, lidos de manuais/<gameId>/meta.json. */
export interface GameMeta {
  id: GameId;
  /** Nome exibido no catálogo. */
  name: string;
  /** Versão/edição do manual (ex.: "2ª edição, rev. 2023"). Ajuda a citar a fonte certa. */
  manualVersion: string;
  /** Idioma do manual (BCP-47, ex.: "pt-BR"). */
  language: string;
  /** Descrição curta para o card do catálogo. */
  description?: string;
  minPlayers?: number;
  maxPlayers?: number;
  /** Duração típica em minutos. */
  playTimeMinutes?: number;
  /** Caminho relativo a public/ para a capa (opcional). */
  coverImage?: string;
}

/**
 * Pedaço de contexto devolvido por um Retriever.
 * No MVP (FullTextRetriever) é UM chunk com o manual inteiro.
 * No RAG (VectorRetriever) são N chunks com score.
 */
export interface ContextChunk {
  /** Id estável do chunk (ex.: "<gameId>#full" ou "<gameId>#sec-4.2"). */
  id: string;
  gameId: GameId;
  /** Texto do trecho, em Markdown. */
  text: string;
  /** Rótulo legível da origem, usado para citação (ex.: "Seção 4.2 – Combate", "p. 12"). */
  source: string;
  /** Relevância 0..1. Ausente quando a estratégia não ranqueia (full-text). */
  score?: number;
}

export type MessageRole = "user" | "assistant";

/**
 * Mensagem de domínio, independente do formato do SDK de LLM / UI.
 * A borda (rota) converte UIMessage do AI SDK <-> Message quando necessário
 * (ex.: evals, logs, retriever que usa histórico).
 */
export interface Message {
  role: MessageRole;
  content: string;
}

/** Modo de resposta pedido pelo usuário (o modelo também pode inferir). */
export type AnswerMode = "consulta" | "ensino";

export type LlmProviderId = "anthropic" | "openai";
export const LLM_EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export type LlmEffort = (typeof LLM_EFFORTS)[number];
export type RetrieverKind = "full-text" | "vector";

/** Configuração da aplicação, já validada (ver lib/core/schemas.ts e lib/config.ts). */
export interface Config {
  llm: {
    provider: LlmProviderId;
    /** Id do modelo no provedor (ex.: "claude-opus-5-5"). */
    model: string;
    maxOutputTokens: number;
    /** Quanto o modelo pensa (só Anthropic). Ausente = padrão do modelo. */
    effort?: LlmEffort;
  };
  retriever: {
    kind: RetrieverKind;
    /** Pasta raiz dos manuais. */
    manualsDir: string;
    /** Só para "vector": quantos chunks devolver. */
    topK?: number;
  };
}
