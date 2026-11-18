"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useMemo, useState } from "react";
import { chatErrorMessage } from "@/lib/ui/chat-error";
import { ChatView, type ChatViewMessage } from "./chat-view";

interface ChatScreenProps {
  game: { id: string; name: string; manualVersion: string };
}

function toViewMessage(m: UIMessage): ChatViewMessage {
  const text = m.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
  return { id: m.id, role: m.role === "user" ? "user" : "assistant", text };
}

/** Liga o useChat (AI SDK) ao ChatView. Toda a apresentação fica no ChatView (testado via stories). */
export function ChatScreen({ game }: ChatScreenProps) {
  const [input, setInput] = useState("");

  // gameId vai no body de TODA requisição → a API valida com Zod e escolhe o manual.
  const transport = useMemo(
    () => new DefaultChatTransport({ api: "/api/chat", body: { gameId: game.id } }),
    [game.id],
  );

  const { messages, sendMessage, status, error, stop, regenerate } = useChat({
    // MVP sem banco: 1 conversa por jogo, perdida no refresh.
    id: `game-${game.id}`,
    transport,
  });

  function send(text: string) {
    const t = text.trim();
    if (!t || status === "submitted" || status === "streaming") return;
    void sendMessage({ text: t });
    setInput("");
  }

  return (
    <ChatView
      game={game}
      messages={messages.map(toViewMessage)}
      status={status}
      errorMessage={error ? chatErrorMessage(error) : undefined}
      input={input}
      onInputChange={setInput}
      onSubmit={() => send(input)}
      onPick={send}
      onStop={() => void stop()}
      onRetry={() => void regenerate()}
    />
  );
}
