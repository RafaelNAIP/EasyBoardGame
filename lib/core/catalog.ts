import type { GameId, GameMeta } from "./types";
import type { ManualStore } from "./ports";
import { MANUAL_FILES } from "./ports";
import { GameIdSchema, GameMetaSchema } from "./schemas";
import { themeContrastFailures } from "./theme";

/**
 * Reads manuais/*\/meta.json and returns the catalog games, sorted by name (pt-BR).
 * An invalid folder (no meta.json, no clean.md, broken JSON, invalid schema or an
 * id different from the folder name) is skipped with console.warn; it doesn't break the catalog.
 * An error listing the root is propagated: a wrong config must not become an empty catalog.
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

/** The made-up game in manuais/exemplo/, for dev, evals and E2E. */
export const EXAMPLE_GAME_ID: GameId = "exemplo";

/**
 * The games a page offers to visitors. On the public site the example game stays out: it reads as an
 * unfinished page. It still opens by its address, and it shows if it is the only game (never an empty catalog).
 */
export async function listShowcaseGames(
  store: ManualStore,
  { publicSite }: { publicSite: boolean },
): Promise<GameMeta[]> {
  const games = await listGames(store);
  if (!publicSite) return games;
  const real = games.filter((g) => g.id !== EXAMPLE_GAME_ID);
  return real.length > 0 ? real : games;
}

/**
 * Finds a game by id, reading only its folder.
 * Returns null if the id is not a slug (without touching the store), doesn't exist or is invalid.
 */
export async function getGame(store: ManualStore, gameId: GameId): Promise<GameMeta | null> {
  if (!GameIdSchema.safeParse(gameId).success) return null;
  const loaded = await loadGame(store, gameId);
  return loaded.ok ? loaded.game : null;
}

type LoadResult = { ok: true; game: GameMeta } | { ok: false; reason: string };

/** Loads and validates a game from the `dir` folder. Never throws. */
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
    return { ok: true, game: withReadableTheme(parsed.data) };
  } catch (err) {
    return { ok: false, reason: `erro de leitura (${err instanceof Error ? err.message : String(err)})` };
  }
}

/** V5: keeps the game's theme only if it passes WCAG AA; otherwise drops it, with a warning. */
function withReadableTheme(game: GameMeta): GameMeta {
  if (!game.theme) return game;
  const failures = themeContrastFailures(game.theme);
  if (failures.length === 0) return game;
  const list = failures.map((f) => `${f.fg} sobre ${f.bg} ${f.ratio} < ${f.min}`).join(", ");
  console.warn(`[catalog] tema do jogo "${game.id}" ignorado (contraste abaixo do AA): ${list}`);
  const { theme: _dropped, ...rest } = game;
  return rest;
}
