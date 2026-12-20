import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { FreeLimitCard } from "./free-limit-card";

const meta = {
  title: "Chat/FreeLimitCard",
  component: FreeLimitCard,
  parameters: { layout: "centered" },
  args: { kind: "person", limit: 5, onUseKey: fn() },
  decorators: [(Story) => <div className="w-[22rem] max-w-full"><Story /></div>],
} satisfies Meta<typeof FreeLimitCard>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Phase G3: the card that takes the question field's place when the free test says no. */
export const PessoaNoLimite: Story = {};
export const PessoaComConvite: Story = { args: { limit: 15 } };
export const Conexao: Story = { args: { kind: "ip" } };
export const GrupoNoMes: Story = { args: { kind: "group", resetsAt: "2027-01-01T03:00:00.000Z" } };
export const SiteNoDia: Story = { args: { kind: "siteDay" } };
export const SiteNoMes: Story = { args: { kind: "siteMonth", resetsAt: "2027-01-01T03:00:00.000Z" } };
export const SiteNoMesSemData: Story = { args: { kind: "siteMonth" } };
export const ConexaoDesconhecida: Story = { args: { kind: "ipUnknown" } };
export const ConviteIndisponivel: Story = { args: { kind: "invite" } };
export const PessoaEmIngles: Story = { parameters: { locale: "en" } };
export const SiteNoMesEmIngles: Story = { args: { kind: "siteMonth", resetsAt: "2027-01-01T03:00:00.000Z" }, parameters: { locale: "en" } };
