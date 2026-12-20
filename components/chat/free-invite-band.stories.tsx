import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { FreeInviteBand } from "./free-invite-band";

const meta = {
  title: "Chat/FreeInviteBand",
  component: FreeInviteBand,
  parameters: { layout: "centered" },
  args: { name: "Ludoteca Dado Certo" },
} satisfies Meta<typeof FreeInviteBand>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Phase G4: the shop or community that offered the access, shown only when it agreed. */
export const NomeCurto: Story = {};
/** The longest name the server sends (80 characters), with no spaces to break at in the worst case. */
export const NomeLongo: Story = {
  args: { name: "Associação Brasileira dos Jogadores de Tabuleiro e Amigos da Mesa Redonda de Campinas" },
};
export const NomeSemEspacos: Story = { args: { name: "A".repeat(80) } };
export const EmIngles: Story = { parameters: { locale: "en" } };
