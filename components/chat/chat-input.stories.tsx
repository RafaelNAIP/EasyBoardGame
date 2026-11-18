import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { ChatInput } from "./chat-input";

const meta = {
  title: "Chat/ChatInput",
  component: ChatInput,
  args: {
    value: "",
    busy: false,
    placeholder: "Pergunte uma regra…",
    onChange: fn(),
    onSubmit: fn(),
    onStop: fn(),
  },
} satisfies Meta<typeof ChatInput>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Vazio: Story = {};
export const ComTexto: Story = { args: { value: "posso comprar duas cartas?" } };
export const Respondendo: Story = { args: { value: "", busy: true } };
