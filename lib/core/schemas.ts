/**
 * Schemas Zod das BORDAS do domínio: meta.json, config e input da API.
 * Os tipos em types.ts são a fonte de verdade conceitual; os testes garantem
 * que z.infer<...> continua compatível com eles.
 */
import { z } from "zod";
import { LLM_EFFORTS, MANUAL_LICENSES } from "./types";

/** Slug seguro: impede path traversal (../) ao montar manuais/<gameId>/. */
export const GameIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "gameId deve ser um slug (a-z, 0-9, hífen)");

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
  publisher: z.string().min(1).optional(),
  license: z.enum(MANUAL_LICENSES).optional(),
});

export const ConfigSchema = z.object({
  llm: z.object({
    provider: z.enum(["anthropic", "openai"]),
    model: z.string().min(1),
    maxOutputTokens: z.number().int().positive(),
    effort: z.enum(LLM_EFFORTS).optional(),
  }),
  retriever: z.object({
    kind: z.enum(["full-text", "vector"]),
    manualsDir: z.string().min(1),
    topK: z.number().int().positive().optional(),
  }),
});

/**
 * Body do POST /api/chat.
 * `messages` vem do useChat (UIMessage[] do AI SDK). Validamos só o envelope
 * aqui; a conversão fina fica a cargo do convertToModelMessages na rota.
 */
export const ChatRequestSchema = z.object({
  id: z.string().optional(),
  gameId: GameIdSchema,
  /** Modelo escolhido pela pessoa (F10). O formato é conferido na rota, com mensagem própria. */
  model: z.unknown().optional(),
  messages: z
    .array(
      z
        .object({
          id: z.string(),
          // "system" NÃO é aceito do cliente: só o servidor injeta instruções.
          role: z.enum(["user", "assistant"]),
          parts: z.array(z.unknown()),
        })
        .passthrough(),
    )
    .min(1)
    .max(200),
});

export type ChatRequest = z.infer<typeof ChatRequestSchema>;
