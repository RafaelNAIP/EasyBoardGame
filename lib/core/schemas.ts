/**
 * Zod schemas for the domain's EDGES: meta.json, config and API input.
 * The types in types.ts are the conceptual source of truth; the tests make sure
 * that z.infer<...> stays compatible with them.
 */
import { z } from "zod";
import { LLM_EFFORTS, MANUAL_LICENSES, RETRIEVER_KINDS } from "./types";
import { LLM_PROVIDERS } from "./providers";
import { THEME_TOKENS } from "./theme";

/** Safe slug: prevents path traversal (../) when building manuais/<gameId>/. */
export const GameIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "gameId deve ser um slug (a-z, 0-9, hífen)");

// Only #rrggbb: colors go into inline styles, so nothing else may get through.
const HexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "cor deve ser #rrggbb");

export const GameMetaSchema = z.object({
  id: GameIdSchema,
  name: z.string().min(1),
  manualVersion: z.string().min(1),
  language: z.string().min(2),
  description: z.string().optional(),
  minPlayers: z.number().int().positive().optional(),
  maxPlayers: z.number().int().positive().optional(),
  playTimeMinutes: z.number().int().positive().optional(),
  coverImage: z.string().optional(),
  coverColors: z
    .array(HexColor)
    .min(1)
    .max(3)
    .optional(),
  publisher: z.string().min(1).optional(),
  license: z.enum(MANUAL_LICENSES).optional(),
  // V5: the game's colors over the base theme. Strict: a misspelled token is an error, not a no-op.
  theme: z.record(z.enum(THEME_TOKENS), HexColor).optional(),
});

export const ConfigSchema = z.object({
  llm: z.object({
    provider: z.enum(LLM_PROVIDERS),
    model: z.string().min(1),
    maxOutputTokens: z.number().int().positive(),
    effort: z.enum(LLM_EFFORTS).optional(),
  }),
  retriever: z.object({
    kind: z.enum(RETRIEVER_KINDS),
    manualsDir: z.string().min(1),
    topK: z.number().int().positive().optional(),
  }),
});

/**
 * Body of POST /api/chat.
 * `messages` comes from useChat (the AI SDK's UIMessage[]). We only validate the envelope
 * here; the detailed conversion is left to convertToModelMessages in the route.
 */
export const ChatRequestSchema = z.object({
  id: z.string().optional(),
  gameId: GameIdSchema,
  /** Site language for error messages (Phase L). Free-form: an unknown one falls back to pt-BR. */
  locale: z.unknown().optional(),
  /** Model chosen by the user (F10). The format is checked in the route, with its own message. */
  model: z.unknown().optional(),
  /** Anonymous session id (Phase X). The format is checked in the route; a bad one is ignored. */
  sessionId: z.unknown().optional(),
  messages: z
    .array(
      z
        .object({
          id: z.string(),
          // "system" is NOT accepted from the client: only the server injects instructions.
          role: z.enum(["user", "assistant"]),
          parts: z.array(z.unknown()),
        })
        .passthrough(),
    )
    .min(1)
    .max(200),
});

