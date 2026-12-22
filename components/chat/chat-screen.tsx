"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { answerWasCut } from "@/lib/ui/answer-cut";
import { chatErrorKind, chatErrorMessage, chatErrorOffersKey, freeBlockOf, freeCodeOf } from "@/lib/ui/chat-error";
import {
  fetchFreeBalance,
  freeAfterAnswer,
  freeAfterBlock,
  freeAfterRefusedRead,
  freeIsStale,
  freeQuestionsLeftOf,
  type FreeState,
} from "@/lib/ui/free-balance";
import { answerEvents, feedbackProps, nextQuestionIsFirst } from "@/lib/ui/chat-analytics";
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
import { API_KEY_HEADER, textOfParts } from "@/lib/core/api";
import { DEFAULT_MODEL } from "@/lib/ui/models";
import { LLM_PROVIDERS, providerOfModel, type LlmProviderId } from "@/lib/core/providers";
import { ChatView, type ChatViewFree, type ChatViewMessage } from "./chat-view";
import type { ChatGame } from "@/lib/ui/chat-game";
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
  game: ChatGame;
}

function toViewMessage(m: UIMessage, completedAnswerId: string | null): ChatViewMessage {
  return {
    id: m.id,
    role: m.role === "user" ? "user" : "assistant",
    text: textOfParts(m),
    cut: answerWasCut(m.metadata),
    interrupted: m.role === "assistant" && m.id !== completedAnswerId,
  };
}

/** Wires useChat (AI SDK) to ChatView. All presentation lives in ChatView (tested via stories). */
export function ChatScreen({ game }: ChatScreenProps) {
  const locale = useLocale();
  const [input, setInput] = useState("");
  const [keys, setKeys] = useState<ProviderKeys>({});
  const [model, setModel] = useState(DEFAULT_MODEL);
  // Saved keys are read after mounting; until then we cannot tell whether the free test applies.
  const [keysLoaded, setKeysLoaded] = useState(false);
  // Phase G3: the free test's balance (only asked for people with no key of their own).
  const [free, setFree] = useState<FreeState>("loading");
  // Phase P: the model name picks the provider, and the key sent is that provider's.
  const provider = providerOfModel(model) ?? "anthropic";
  const apiKey = keys[provider] ?? null;

  // localStorage only exists in the browser: read it after mounting (no SSR mismatch).
  useEffect(() => {
    setKeys(loadAllKeys());
    setModel(loadModel());
    setKeysLoaded(true);
  }, []);

  // Reads the free balance (never spends a question). With a key of their own the person never
  // sees tokens, so nothing is asked.
  const noKeyRef = useRef(true);
  noKeyRef.current = apiKey === null;
  function refreshFree({ keepBlock = false } = {}) {
    if (!noKeyRef.current) return;
    // A key saved while the read is out hides the answer: the view shows no tokens with a key.
    void fetchFreeBalance().then((read) => setFree((prev) => (keepBlock ? freeAfterRefusedRead(prev, read) : read)));
  }
  useEffect(() => {
    if (keysLoaded && apiKey === null) refreshFree();
    // refreshFree only reads refs and setters.
  }, [keysLoaded, apiKey]);

  // A phone keeps the tab open overnight: back on it, yesterday's tokens or limit are read again.
  const freeRef = useRef(free);
  freeRef.current = free;
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && freeIsStale(freeRef.current, new Date())) refreshFree();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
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
  const [completedAnswerId, setCompletedAnswerId] = useState<string | null>(null);
  const providerRef = useRef(provider);
  providerRef.current = provider;

  const { messages, setMessages, sendMessage, status, error, stop, regenerate, clearError } = useChat({
    // MVP without a database: 1 conversation per game, lost on refresh.
    id: `game-${game.id}`,
    transport,
    // Phase M: the answer's numbers come from the server in the metadata; none on abort or error.
    onFinish: ({ message, isAbort, isError, isDisconnect, finishReason }) => {
      setCompletedAnswerId(!isAbort && !isError && !isDisconnect && finishReason === "stop" ? message.id : null);
      // A stopped answer brings no metadata, but its question was spent.
      if (isAbort) refreshFree();
      if (isAbort || isError) return;
      // The metadata says how many questions are left; 0 left already shows the limit card.
      const left = freeQuestionsLeftOf(message.metadata);
      if (left !== undefined) setFree((prev) => freeAfterAnswer(prev, left));
      const client = analyticsClient();
      for (const [name, props] of answerEvents(game.id, { text: textOfParts(message), metadata: message.metadata })) {
        track(client, name, props as never);
      }
    },
    onError: (err) => {
      // A refusal of the free test shows its card at once; any error may have given the question
      // back, so the balance is read again.
      const block = freeBlockOf(err);
      if (block) setFree((prev) => freeAfterBlock(prev, block));
      refreshFree({ keepBlock: true });
      const freeBlock = freeCodeOf(err);
      track(analyticsClient(), "chat_error", { kind: chatErrorKind(err), provider: providerRef.current, ...(freeBlock ? { freeBlock } : {}) });
    },
  });

  function send(text: string) {
    const t = text.trim();
    if (!t || status === "submitted" || status === "streaming") return;
    setCompletedAnswerId(null);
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
    // The model (and Phase X variant) that wrote this answer, from its metadata.
    const answer = messages.find((m) => m.id === messageId);
    track(analyticsClient(), "answer_feedback", feedbackProps(game.id, answer?.metadata, model, value));
  }

  // What ChatView shows of the free test: nothing with a key of their own or with the test off.
  const freeView: ChatViewFree | undefined =
    apiKey !== null || (free !== "loading" && !free.enabled)
      ? undefined
      : free === "loading"
        ? { state: "loading" }
        : {
            state: "ready",
            limit: free.limit,
            questionsLeft: free.questionsLeft,
            ...(free.inviteName ? { inviteName: free.inviteName } : {}),
            ...(free.code ? { block: { code: free.code, ...(free.resetsAt ? { resetsAt: free.resetsAt } : {}) } } : {}),
          };

  /** The last question was refused by the free test: put it back in the field, so a saved key can send it. */
  function takeBackRefusedQuestion() {
    if (!freeBlockOf(error)) return;
    const last = messages.at(-1);
    if (last?.role !== "user") return;
    setInput((current) => (current === "" ? textOfParts(last) : current));
    setMessages(messages.slice(0, -1));
    clearError();
  }

  return (
    <ChatView
      game={game}
      messages={messages.map((message) => toViewMessage(message, completedAnswerId))}
      status={status}
      errorMessage={error ? chatErrorMessage(error, locale) : undefined}
      errorKind={error ? chatErrorKind(error) : undefined}
      errorOffersKey={error ? chatErrorOffersKey(error) : undefined}
      free={freeView}
      input={input}
      onInputChange={setInput}
      onSubmit={() => send(input)}
      onPick={send}
      onStop={() => void stop()}
      onRetry={() => {
        setCompletedAnswerId(null);
        void regenerate();
      }}
      feedback={feedback}
      onFeedback={rate}
      keySettings={{
        savedKey: apiKey,
        model,
        onSaveKey: (key) => {
          saveProviderKey(provider, key);
          // Even if the browser refuses to store it, the key works until the page is closed.
          setKeys((prev) => ({ ...prev, [provider]: key }));
          takeBackRefusedQuestion();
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
