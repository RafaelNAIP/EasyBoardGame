import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import type { AccountClient, Profile } from "@/lib/ui/account-client";
import type { FavoritesClient, FavoritesLoad } from "@/lib/ui/favorites-client";
import { AccountView } from "./account-view";

/** Fakes of /api/auth and /api/favoritos, so the stories run without a server. */
function fakeAccount(
  profile: Profile,
  over: Partial<AccountClient> = {},
): AccountClient {
  return {
    load: fn(async () => ({ status: "off" as const })),
    loadProfile: fn(async () => profile),
    signIn: fn(async () => ""),
    signOut: fn(async () => {}),
    deleteAccount: fn(async () => {}),
    ...over,
  };
}
function fakeFavorites(load: FavoritesLoad): FavoritesClient {
  return {
    list: fn(async () => load),
    add: fn(async () => {}),
    remove: fn(async () => {}),
  };
}

const ANA: Profile = {
  status: "signed-in",
  name: "Ana Lima",
  email: "ana@exemplo.test",
  image: "https://img.test/ana.png",
};

const meta = {
  title: "Conta/AccountView",
  component: AccountView,
  parameters: { layout: "fullscreen" },
  args: {
    loginEnabled: true,
    client: fakeAccount(ANA),
    favorites: fakeFavorites({ status: "ok", ids: ["azul", "catan"] }),
    onSignInRequest: fn(),
  },
} satisfies Meta<typeof AccountView>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Signed in: what we keep, "Sair" and "Excluir minha conta". */
export const Logado: Story = {};

export const SemFoto: Story = {
  args: {
    client: fakeAccount({ ...ANA, image: null }),
    favorites: fakeFavorites({ status: "ok", ids: [] }),
  },
};

export const Deslogado: Story = {
  args: { client: fakeAccount({ status: "signed-out" }) },
};

export const LoginDesligado: Story = { args: { loginEnabled: false } };

/** Session older than a day: Better Auth asks for a fresh sign-in before deleting. */
export const ExcluirPedeLoginRecente: Story = {
  args: {
    client: fakeAccount(ANA, {
      deleteAccount: fn(async () => {
        const { AccountError } = await import("@/lib/ui/account-client");
        throw new AccountError("session_expired");
      }),
    }),
  },
};

export const LogadoEmIngles: Story = { parameters: { locale: "en" } };
