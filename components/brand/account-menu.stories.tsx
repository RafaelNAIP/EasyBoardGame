import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { AccountMenu } from "./account-menu";

const meta = {
  title: "Marca/AccountMenu",
  component: AccountMenu,
  // The panel opens to the left of the trigger, as in the header's right corner.
  decorators: [
    (Story) => (
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          alignItems: "flex-start",
          minHeight: 220,
        }}
      >
        <Story />
      </div>
    ),
  ],
  args: { account: { status: "signed-out" }, onSignIn: fn(), onSignOut: fn() },
} satisfies Meta<typeof AccountMenu>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Nobody signed in: "Entrar" opens the Google / GitHub choice. */
export const Deslogado: Story = {};

/** Signed in: the name's initial in a round "piece"; the menu has the name and "Sair". */
export const Logado: Story = {
  args: {
    account: {
      status: "signed-in",
      name: "Ana Lima",
      image: "https://img.test/ana.png",
    },
  },
};

/** Login turned off on the server (no auth variables): nothing is shown. */
export const LoginDesligado: Story = { args: { account: { status: "off" } } };

/** Sign-in failed (e.g. the server went down between loading and clicking). */
export const ErroAoEntrar: Story = { args: { error: "signIn" } };

export const DeslogadoEmIngles: Story = { parameters: { locale: "en" } };

export const LogadoEmIngles: Story = {
  ...Logado,
  parameters: { locale: "en" },
};
