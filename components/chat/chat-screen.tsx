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

/** Wires useChat (AI SDK) to ChatView. All presentation lives in ChatView (tested via stories). */
export function ChatScreen({ game }: ChatScreenProps) {
  const [input, setInput] = useState("");

  // gameId goes in the body of EVERY request → the API validates it with Zod and picks the manual.
  const transport = useMemo(
    () => new DefaultChatTransport({ api: "/api/chat", body: { gameId: game.id } }),
    [game.id],
  );

  const { messages, sendMessage, status, error, stop, regenerate } = useChat({
    // MVP without a database: 1 conversation per game, lost on refresh.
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
