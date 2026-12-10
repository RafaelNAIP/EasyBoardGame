/**
 * RuleBot domain types.
 * RULE: nothing here imports React, Next or LLM SDKs. Plain TypeScript only.
 */

import type { LlmProviderId } from "./providers";
import type { GameTheme } from "./theme";

export type { LlmProviderId };

/** Game identifier = folder name in manuais/<gameId>/ (slug). */
export type GameId = string;

/** Game metadata, read from manuais/<gameId>/meta.json. */
export interface GameMeta {
  id: GameId;
  /** Name shown in the catalog. */
  name: string;
  /** Manual version/edition (e.g. "2ª edição, rev. 2023"). Helps cite the right source. */
  manualVersion: string;
  /** Manual language (BCP-47, e.g. "pt-BR"). */
  language: string;
  /** Short description for the catalog card. */
  description?: string;
  minPlayers?: number;
  maxPlayers?: number;
  /** Typical play time in minutes. */
  playTimeMinutes?: number;
  /** Cover image path, relative to public/ (optional). */
  coverImage?: string;
  /**
   * 1 to 3 colors (#rrggbb) taken from the manual (box, teams, components) for the generated
   * cover on the catalog card. Without it the cover uses the theme colors.
   */
  coverColors?: string[];
  /** Manual publisher. Required to publish the game in the repository (A5). */
  publisher?: string;
  /** Manual license. Required to publish; "local" never goes to the repository. */
  license?: ManualLicense;
  /**
   * V5: the game's colors over the base theme, applied to its page. Dropped when the mix fails
   * WCAG AA (lib/core/theme.ts), so the game falls back to the base theme.
   */
  theme?: GameTheme;
}

/**
 * Accepted manual licenses (decided on 2026-12-03, closed list):
 * - CC0-1.0, CC-BY-4.0, CC-BY-SA-4.0: free licenses;
 * - "autorizacao": written permission from the publisher;
 * - "local": no license, only on the user's own computer. Never goes to the repository.
 */
export const MANUAL_LICENSES = ["CC0-1.0", "CC-BY-4.0", "CC-BY-SA-4.0", "autorizacao", "local"] as const;
export type ManualLicense = (typeof MANUAL_LICENSES)[number];

/**
 * Piece of context returned by a Retriever.
 * In full-context mode (FullTextRetriever) it is ONE chunk with the whole manual.
 * With RAG (VectorRetriever) it is N chunks with a score.
 */
export interface ContextChunk {
  /** Stable chunk id (e.g. "<gameId>#full" or "<gameId>#sec-4.2"). */
  id: string;
  gameId: GameId;
  /** Text of the excerpt, in Markdown. */
  text: string;
  /** Human-readable source label, used for citations (e.g. "Seção 4.2 – Combate", "p. 12"). */
  source: string;
  /** Relevance 0..1. Absent when the strategy doesn't rank (full-text). */
  score?: number;
}

export type MessageRole = "user" | "assistant";

/**
 * Domain message, independent of the LLM SDK / UI format.
 * The edge (route) converts the AI SDK's UIMessage <-> Message when needed
 * (e.g. evals, logs, a retriever that uses the history).
 */
export interface Message {
  role: MessageRole;
  content: string;
}

/** Answer mode asked for by the user (the model can also infer it). */
export type AnswerMode = "consulta" | "ensino";

export const LLM_EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export type LlmEffort = (typeof LLM_EFFORTS)[number];
export const RETRIEVER_KINDS = ["full-text", "vector"] as const;
export type RetrieverKind = (typeof RETRIEVER_KINDS)[number];

/** How the manual reaches the model: whole (cached) or only the chunks found by the search (RAG, Phase R). */
export const RETRIEVAL_MODES = ["full_context", "rag"] as const;
export type RetrievalMode = (typeof RETRIEVAL_MODES)[number];

/** Application configuration, already validated (see lib/core/schemas.ts and lib/config.ts). */
export interface Config {
  llm: {
    provider: LlmProviderId;
    /** Model id at the provider (e.g. "claude-opus-5-5"). */
    model: string;
    maxOutputTokens: number;
    /** How much the model thinks (all three providers; see lib/llm/provider.ts). Absent = the model's default. */
    effort?: LlmEffort;
  };
  retriever: {
    kind: RetrieverKind;
    /** Root folder of the manuals. */
    manualsDir: string;
    /** "vector" only: how many chunks to return. */
    topK?: number;
  };
}
