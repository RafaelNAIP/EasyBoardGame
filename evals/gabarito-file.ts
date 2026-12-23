import { z } from "zod";
import type { EvalCase } from "./types";

/**
 * `manuais/<id>/gabarito.json`: a game's test questions, in JSON.
 * The gameId comes from the folder; each case id gets the game prefix ("a1" → "azul-a1").
 */
export class GabaritoError extends Error {
  constructor(gameId: string, detail: string) {
    super(`manuais/${gameId}/gabarito.json: ${detail}`);
    this.name = "GabaritoError";
  }
}

const CaseSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "use só a-z, 0-9 e hífen"),
    question: z.string().trim().min(1, "pergunta vazia"),
    /** Conversation case: the earlier questions and answers, oldest first. */
    before: z
      .array(z.object({ question: z.string().trim().min(1, "pergunta vazia"), answer: z.string().trim().min(1, "resposta vazia") }).strict())
      .min(1, "sem perguntas anteriores, tire o campo")
      .optional(),
    mode: z.enum(["consulta", "ensino"]),
    expect: z.enum(["answer", "not_found"]),
    mustInclude: z.array(z.string().min(1)).optional(),
    mustNotInclude: z.array(z.string().min(1)).optional(),
    expectedCitation: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]).optional(),
    /** Language of the question (Phase L); without it, pt-BR. */
    language: z.enum(["pt-BR", "en"]).optional(),
  })
  .strict();

const FileSchema = z.object({ casos: z.array(CaseSchema).min(1, "precisa de pelo menos 1 caso") });

export function parseGabarito(gameId: string, json: string): EvalCase[] {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new GabaritoError(gameId, "não é um JSON válido");
  }

  const parsed = FileSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".") || "(raiz)"}: ${i.message}`);
    throw new GabaritoError(gameId, issues.join("; "));
  }
  const casos = parsed.data.casos;

  const seen = new Set<string>();
  for (const c of casos) {
    if (seen.has(c.id)) throw new GabaritoError(gameId, `id "${c.id}" repetido`);
    seen.add(c.id);
    if (c.expect === "not_found" && (c.mustInclude || c.expectedCitation)) {
      throw new GabaritoError(
        gameId,
        `"${c.id}" é not_found: não pode ter mustInclude nem expectedCitation (a resposta certa é "não encontrei")`,
      );
    }
  }

  const notFound = casos.filter((c) => c.expect === "not_found").length;
  if (notFound * 3 < casos.length) {
    throw new GabaritoError(
      gameId,
      `só ${notFound} de ${casos.length} casos são not_found; pelo menos 1/3 precisa ser (são eles que pegam alucinação)`,
    );
  }

  return casos.map((c) => ({ ...c, id: `${gameId}-${c.id}`, gameId }));
}
