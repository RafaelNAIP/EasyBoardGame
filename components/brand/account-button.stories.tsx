import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import type { Account, AccountClient } from "@/lib/ui/account-client";
import { AccountButton } from "./account-button";

/** A fake of the /api/auth calls, so the story runs without a server. */
function fakeClient(
  account: Account,
  over: Partial<AccountClient> = {},
): AccountClient {
  return {
    load: fn(async () => account),
    signIn: fn(async () => "https://accounts.google.com/o/oauth2/auth?fake"),
    signOut: fn(async () => {}),
    loadProfile: fn(async () => ({ status: "off" as const })),
    deleteAccount: fn(async () => {}),
    ...over,
  };
}

const meta = {
  title: "Marca/AccountButton",
  component: AccountButton,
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
  args: { client: fakeClient({ status: "signed-out" }), navigate: fn() },
} satisfies Meta<typeof AccountButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Deslogado: Story = {};

export const Logado: Story = {
  args: {
    client: fakeClient({ status: "signed-in", name: "Ana Lima", image: null }),
  },
};

export const LoginDesligado: Story = {
  args: { client: fakeClient({ status: "off" }) },
};

export const FalhaAoEntrar: Story = {
  args: {
    client: fakeClient(
      { status: "signed-out" },
      { signIn: fn(async () => Promise.reject(new Error("503"))) },
    ),
  },
};

export const FalhaAoSair: Story = {
  args: {
    client: fakeClient(
      { status: "signed-in", name: "Ana Lima", image: null },
      { signOut: fn(async () => Promise.reject(new Error("500"))) },
    ),
  },
};
