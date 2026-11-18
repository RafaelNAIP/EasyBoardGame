import type { GameId, GameMeta } from "./types";
import type { ManualStore } from "./ports";
import { MANUAL_FILES } from "./ports";
import { GameIdSchema, GameMetaSchema } from "./schemas";

/**
 * Lê manuais/*\/meta.json e devolve os jogos do catálogo, ordenados por nome (pt-BR).
 * Pasta inválida (sem meta.json, sem clean.md, JSON quebrado, schema inválido ou
 * id diferente do nome da pasta) é ignorada com console.warn — não derruba o catálogo.
 * Erro ao listar a raiz é propagado: config errada não pode virar catálogo vazio.
 */
export async function listGames(store: ManualStore): Promise<GameMeta[]> {
  const dirs = await store.listGameDirs();
  const results = await Promise.all(
    dirs.map(async (dir) => {
      const loaded = await loadGame(store, dir);
      if (!loaded.ok) {
        console.warn(`[catalog] jogo "${dir}" ignorado: ${loaded.reason}`);
        return null;
      }
      return loaded.game;
    }),
  );
  return results
    .filter((g): g is GameMeta => g !== null)
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

/**
 * Busca um jogo pelo id, lendo só a pasta dele.
 * Devolve null se o id não for slug (sem tocar no store), se não existir ou for inválido.
 */
export async function getGame(store: ManualStore, gameId: GameId): Promise<GameMeta | null> {
  if (!GameIdSchema.safeParse(gameId).success) return null;
  const loaded = await loadGame(store, gameId);
  return loaded.ok ? loaded.game : null;
}

type LoadResult = { ok: true; game: GameMeta } | { ok: false; reason: string };

/** Carrega e valida um jogo a partir da pasta `dir`. Nunca lança. */
async function loadGame(store: ManualStore, dir: string): Promise<LoadResult> {
  try {
    if (!(await store.exists(dir, MANUAL_FILES.meta))) {
      return { ok: false, reason: `sem ${MANUAL_FILES.meta}` };
    }
    if (!(await store.exists(dir, MANUAL_FILES.clean))) {
      return { ok: false, reason: `sem ${MANUAL_FILES.clean}` };
    }

    let json: unknown;
    try {
      json = JSON.parse(await store.readFile(dir, MANUAL_FILES.meta));
    } catch {
      return { ok: false, reason: `${MANUAL_FILES.meta} não é JSON válido` };
    }

    const parsed = GameMetaSchema.safeParse(json);
    if (!parsed.success) {
      const campos = parsed.error.issues.map((i) => i.path.join(".") || "(raiz)").join(", ");
      return { ok: false, reason: `${MANUAL_FILES.meta} inválido (${campos})` };
    }
    if (parsed.data.id !== dir) {
      return { ok: false, reason: `id "${parsed.data.id}" difere do nome da pasta` };
    }
    return { ok: true, game: parsed.data };
  } catch (err) {
    return { ok: false, reason: `erro de leitura (${err instanceof Error ? err.message : String(err)})` };
  }
}
