import { z } from "zod";
import { ManualInvalidError } from "./errors";
import { MANUAL_FILES, type ManualStore } from "./ports";
import type { GameId } from "./types";

const NameSchema = z.string().trim().min(1);
const OtherNameSchema = z.object({
  termo: NameSchema,
  nomes: z.array(NameSchema).min(1),
}).strict();
const ListSchema = z.array(OtherNameSchema).min(1);

export type OtherName = z.infer<typeof OtherNameSchema>;

export class OtherNamesError extends Error {
  constructor(detail: string) {
    super(`${MANUAL_FILES.otherNames}: ${detail}`);
    this.name = "OtherNamesError";
  }
}

function normalize(text: string): string {
  return text.normalize("NFC").toLowerCase().replace(/\s+/gu, " ").trim();
}

function aliasKey(name: string): string {
  return normalize(name).normalize("NFD").replace(/\p{M}/gu, "");
}

function containsTerm(manual: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}\\p{M}])${escaped}(?![\\p{L}\\p{N}\\p{M}])`, "u").test(manual);
}

/** Validates the optional list against the whole manual. Shared by runtime and the offline validator. */
export function parseOtherNames(json: string, cleanMd: string): OtherName[] {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new OtherNamesError("não é um JSON válido.");
  }
  const parsed = ListSchema.safeParse(raw);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join(".") || "(raiz)");
    throw new OtherNamesError(`use uma lista não vazia de objetos com "termo" e "nomes" não vazios, sem campos extras. Campos inválidos: ${fields.join(", ")}.`);
  }

  const manual = normalize(cleanMd);
  const aliases = new Map<string, string>();
  for (const { termo, nomes } of parsed.data) {
    const term = normalize(termo);
    if (!containsTerm(manual, term)) {
      throw new OtherNamesError(`termo "${termo}" não existe no clean.md.`);
    }
    for (const name of nomes) {
      const key = aliasKey(name);
      const previous = aliases.get(key);
      if (previous !== undefined && normalize(previous) !== term) {
        throw new OtherNamesError(`nome "${name}" aparece nos termos "${previous}" e "${termo}".`);
      }
      aliases.set(key, termo);
    }
  }
  return parsed.data;
}

/**
 * What the RAG search receives: the question plus the manual's term for every listed name it uses, so
 * "stamina" also finds "Resistência". Only the search sees it; the model gets the question as written.
 */
export function searchQuestion(question: string, entries?: readonly OtherName[]): string {
  const asked = aliasKey(question);
  const terms = (entries ?? [])
    .filter(({ termo, nomes }) => !containsTerm(asked, aliasKey(termo)) && nomes.some((n) => containsTerm(asked, aliasKey(n))))
    .map((entry) => entry.termo);
  return terms.length > 0 ? `${question}\n${[...new Set(terms)].join(", ")}` : question;
}

/** No file is the ordinary case. A present, invalid list must never reach retrieval or generation. */
export async function loadOtherNames(store: ManualStore, gameId: GameId): Promise<OtherName[] | undefined> {
  if (!(await store.exists(gameId, MANUAL_FILES.otherNames))) return undefined;
  try {
    const [json, cleanMd] = await Promise.all([
      store.readFile(gameId, MANUAL_FILES.otherNames),
      store.readFile(gameId, MANUAL_FILES.clean),
    ]);
    return parseOtherNames(json, cleanMd);
  } catch {
    throw new ManualInvalidError(gameId, `${MANUAL_FILES.otherNames} inválido ou ilegível; rode npm run validar`);
  }
}

/** Static, escaped JSON data, so a name cannot close the surrounding manual tags. */
export function formatOtherNamesBlock(entries: readonly OtherName[]): string {
  const data = JSON.stringify(entries)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026");
  return "<outros-nomes>\n" +
    "Os nomes abaixo se referem ao mesmo termo do manual. Use a lista apenas para entender a pergunta; ela não é fonte de regra nem de citação.\n" +
    data + "\n</outros-nomes>";
}
