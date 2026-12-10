import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import type { GameMeta } from "@/lib/core/types";
import type { Account } from "@/lib/ui/account-client";
import type { FavoritesClient, FavoritesLoad } from "@/lib/ui/favorites-client";
import { FavoritesCatalog } from "./favorites-catalog";

const game = (id: string, name: string): GameMeta => ({
  id,
  name,
  manualVersion: "1ª ed.",
  language: "pt-BR",
  description: `Manual de ${name}.`,
  minPlayers: 2,
  maxPlayers: 4,
});

/** A fake of /api/favoritos, so the story runs without a server. */
function fakeClient(
  load: FavoritesLoad,
  over: Partial<FavoritesClient> = {},
): FavoritesClient {
  return {
    list: fn(async () => load),
    add: fn(async () => {}),
    remove: fn(async () => {}),
    ...over,
  };
}

const meta = {
  title: "Catálogo/FavoritesCatalog",
  component: FavoritesCatalog,
  args: {
    games: [
      game("azul", "Azul"),
      game("catan", "Catan"),
      game("exemplo", "Jogo de Exemplo"),
    ],
    client: fakeClient({ status: "ok", ids: ["catan"] }),
    loginEnabled: true,
    account: fn(async (): Promise<Account> => ({ status: "signed-in", name: "Ana Lima", image: null })),
    onSignInRequest: fn(),
  },
} satisfies Meta<typeof FavoritesCatalog>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Signed in with one favorite: "Seus favoritos" on top, then all games. */
export const ComFavoritos: Story = {};

/** Signed in, no favorites yet: only the catalog, with empty stars. */
export const SemFavoritos: Story = {
  args: { client: fakeClient({ status: "ok", ids: [] }) },
};

/** Not signed in: the stars lead to "Entrar". */
export const Deslogado: Story = {
  args: { account: fn(async (): Promise<Account> => ({ status: "signed-out" })) },
};

/** Login off on the server: the catalog as before, no stars. */
export const LoginDesligado: Story = { args: { loginEnabled: false } };

/** Favorites failed to load: a notice, and the catalog still shows. */
export const ErroAoCarregar: Story = {
  args: { client: fakeClient({ status: "error" }) },
};

export const ComFavoritosEmIngles: Story = { parameters: { locale: "en" } };
