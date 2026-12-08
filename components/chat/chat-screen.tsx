"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { chatErrorKind, chatErrorMessage } from "@/lib/ui/chat-error";
import { answerEvents, nextQuestionIsFirst } from "@/lib/ui/chat-analytics";
import { track } from "@/lib/analytics/events";
import { analyticsClient } from "@/lib/analytics/posthog";
import type { Locale } from "@/i18n/routing";
import type { FeedbackValue } from "./chat-bubble";
import {
  forgetProviderKey,
  loadModel,
  loadProviderKey,
  saveModel,
  saveProviderKey,
} from "@/lib/ui/key-storage";
import { DEFAULT_MODEL } from "@/lib/ui/models";
import { LLM_PROVIDERS, providerOfModel, type LlmProviderId } from "@/lib/core/providers";
import { ChatView, type ChatViewMessage } from "./chat-view";
import type { ManualLicense } from "@/lib/core/types";
import { chatRequestBody, newSessionId } from "@/lib/ui/chat-body";

type ProviderKeys = Partial<Record<LlmProviderId, string>>;

function loadAllKeys(): ProviderKeys {
  const keys: ProviderKeys = {};
  for (const p of LLM_PROVIDERS) {
    const key = loadProviderKey(p);
    if (key) keys[p] = key;
  }
  return keys;
}

interface ChatScreenProps {
  game: { id: string; name: string; manualVersion: string; publisher?: string; license?: ManualLicense };
}

/** Header the route reads the user's key from (lib/server/chat-handler.ts). */
const API_KEY_HEADER = "x-llm-key";

function textOf(m: UIMessage): string {
  return m.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
}

function toViewMessage(m: UIMessage): ChatViewMessage {
  return { id: m.id, role: m.role === "user" ? "user" : "assistant", text: textOf(m) };
}

/** Wires useChat (AI SDK) to ChatView. All presentation lives in ChatView (tested via stories). */
export function ChatScreen({ game }: ChatScreenProps) {
  const locale = useLocale();
  const [input, setInput] = useState("");
  const [keys, setKeys] = useState<ProviderKeys>({});
  const [model, setModel] = useState(DEFAULT_MODEL);
  // Phase P: the model name picks the provider, and the key sent is that provider's.
  const provider = providerOfModel(model) ?? "anthropic";
  const apiKey = keys[provider] ?? null;

  // localStorage only exists in the browser: read it after mounting (no SSR mismatch).
  useEffect(() => {
    setKeys(loadAllKeys());
    setModel(loadModel());
  }, []);

  // The transport is created once; it reads the current key and model on every request.
  const keyRef = useRef(apiKey);
  const modelRef = useRef(model);
  keyRef.current = apiKey;
  modelRef.current = model;
  // Phase X: anonymous id of this conversation (memory only: no cookie, no storage).
  const sessionRef = useRef<string | null>(null);

  // gameId goes in the body of EVERY request → the API validates it with Zod and picks the manual.
  // The key goes in a header (never in the body or URL). The model only goes with the user's own
  // key: with the server key (local mode) only the default model is allowed. The site language
  // goes along so the route's error messages come in it.
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        headers: (): Record<string, string> =>
          keyRef.current ? { [API_KEY_HEADER]: keyRef.current } : {},
        body: () => {
          // Phase X: created on the first request, in the browser only (never during SSR).
          sessionRef.current ??= newSessionId();
          return chatRequestBody({
            gameId: game.id,
            locale,
            apiKey: keyRef.current ?? "",
            model: modelRef.current,
            sessionId: sessionRef.current,
          });
        },
      }),
    [game.id, locale],
  );

  // Phase M: ratings given in this conversation, by message id.
  const [feedback, setFeedback] = useState<Record<string, FeedbackValue>>({});
  const providerRef = useRef(provider);
  providerRef.current = provider;

  const { messages, sendMessage, status, error, stop, regenerate } = useChat({
    // MVP without a database: 1 conversation per game, lost on refresh.
    id: `game-${game.id}`,
    transport,
    // Phase M: the answer's numbers come from the server in the metadata; none on abort or error.
    onFinish: ({ message, isAbort, isError }) => {
      if (isAbort || isError) return;
      const client = analyticsClient();
      for (const [name, props] of answerEvents(game.id, { text: textOf(message), metadata: message.metadata })) {
        track(client, name, props as never);
      }
    },
    onError: (err) => {
      track(analyticsClient(), "chat_error", { kind: chatErrorKind(err), provider: providerRef.current });
    },
  });

  function send(text: string) {
    const t = text.trim();
    if (!t || status === "submitted" || status === "streaming") return;
    void sendMessage({ text: t });
    setInput("");
    track(analyticsClient(), "question_asked", {
      game: game.id,
      lang: locale as Locale,
      model,
      isFirstQuestionInSession: nextQuestionIsFirst(),
    });
  }

  function rate(messageId: string, value: FeedbackValue) {
    setFeedback((prev) => ({ ...prev, [messageId]: value }));
    // The model that wrote this answer (from its metadata), or the current one.
    const answer = messages.find((m) => m.id === messageId);
    const meta = answer?.metadata as { model?: unknown } | undefined;
    const answeredBy = typeof meta?.model === "string" ? meta.model : model;
    track(analyticsClient(), "answer_feedback", { game: game.id, model: answeredBy, value });
  }

  return (
    <ChatView
      game={game}
      messages={messages.map(toViewMessage)}
      status={status}
      errorMessage={error ? chatErrorMessage(error, locale) : undefined}
      input={input}
      onInputChange={setInput}
      onSubmit={() => send(input)}
      onPick={send}
      onStop={() => void stop()}
      onRetry={() => void regenerate()}
      feedback={feedback}
      onFeedback={rate}
      keySettings={{
        savedKey: apiKey,
        model,
        onSaveKey: (key) => {
          saveProviderKey(provider, key);
          // Even if the browser refuses to store it, the key works until the page is closed.
          setKeys((prev) => ({ ...prev, [provider]: key }));
          // Only the provider: the key never goes to the analytics.
          track(analyticsClient(), "byok_key_added", { provider });
        },
        onForgetKey: () => {
          forgetProviderKey(provider);
          setKeys((prev) => ({ ...prev, [provider]: undefined }));
        },
        onModelChange: (next) => {
          saveModel(next);
          setModel(next);
          if (next !== model) track(analyticsClient(), "model_switched", { from: model, to: next });
        },
      }}
    />
  );
}
