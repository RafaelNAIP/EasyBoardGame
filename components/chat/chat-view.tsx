"use client";

import { ArrowLeft, BookOpen, KeyRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { ErrorState } from "@/components/feedback/error-state";
import { ChatBubble, type FeedbackValue } from "./chat-bubble";
import { ChatInput } from "./chat-input";
import { SuggestionChips } from "./suggestion-chips";
import { shouldFollowScroll } from "./auto-scroll";
import { KeySettings, type KeySettingsProps } from "@/components/settings/key-settings";
import type { ManualLicense } from "@/lib/core/types";

export interface ChatViewMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
}

export interface ChatViewProps {
  /** publisher/license come from meta.json: the page credits the publisher (F11). */
  game: { name: string; manualVersion: string; publisher?: string; license?: ManualLicense };
  messages: ChatViewMessage[];
  status: "ready" | "submitted" | "streaming" | "error";
  errorMessage?: string;
  input: string;
  onInputChange: (value: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  onPick: (text: string) => void;
  onRetry: () => void;
  /** Key and model panel (F10 · bring your own key). */
  keySettings: KeySettingsProps;
  /** Phase M: ratings already given, by message id. */
  feedback?: Readonly<Record<string, FeedbackValue>>;
  /** Phase M: 👍/👎 on finished answers. Absent = no rating. */
  onFeedback?: (messageId: string, value: FeedbackValue) => void;
}

/** Credit line message key for each kind of license. */
function creditKey(license: ManualLicense | undefined) {
  if (license === undefined) return "credit.plain" as const;
  if (license === "autorizacao") return "credit.authorized" as const;
  if (license === "local") return "credit.reserved" as const;
  return "credit.open" as const;
}

/**
 * Chat screen, presentation only (useChat lives in ChatScreen).
 * Phone: full screen, thin header, scrolling messages and a field pinned to the bottom.
 * Tablet/desktop: same structure with the conversation column centered.
 */
export function ChatView(props: ChatViewProps) {
  const { game, messages, status, errorMessage, input } = props;
  const t = useTranslations("chat");
  // First-question suggestions in the site language (the bot answers in the question's language).
  const suggestions = [t("suggestions.learn"), t("suggestions.turn"), t("suggestions.win")];
  const busy = status === "submitted" || status === "streaming";
  const last = messages.at(-1);
  const waitingFirstToken = status === "submitted" || (status === "streaming" && last?.role !== "assistant");

  const panelId = useId();
  const [panelOpen, setPanelOpen] = useState(false);
  // No free trial: with no saved key, the empty chat asks for one (unless the header panel is open).
  const askKeyInEmptyState = !props.keySettings.savedKey && !panelOpen;

  const logRef = useRef<HTMLDivElement>(null);
  const followRef = useRef(true);

  // On each user scroll, decides whether the view should keep following the answer.
  function onScroll() {
    const el = logRef.current;
    if (el) followRef.current = shouldFollowScroll(el);
  }

  // New text arriving: scroll to the end only if the user was following along.
  // An empty conversation stays at the top (the key panel and the welcome stay in view).
  useEffect(() => {
    const el = logRef.current;
    if (el && followRef.current && messages.length > 0) el.scrollTop = el.scrollHeight;
  }, [messages, status]);

  return (
    <div data-slot="chat-view" className="flex h-dvh flex-col bg-background">
      <header className="shrink-0 border-b border-border/60 bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-2 px-2 md:px-4">
          <Link
            href="/"
            aria-label={t("back")}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-foreground outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/60"
          >
            <ArrowLeft aria-hidden className="size-5" />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-semibold leading-tight">{game.name}</h1>
            <p className="truncate text-xs text-muted-foreground">{t("rulebook", { version: game.manualVersion })}</p>
          </div>
          <button
            type="button"
            aria-label={t("keySettings")}
            aria-expanded={panelOpen}
            aria-controls={panelOpen ? panelId : undefined}
            onClick={() => setPanelOpen((open) => !open)}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-foreground outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/60 aria-expanded:bg-muted"
          >
            <KeyRound aria-hidden className="size-5" />
          </button>
        </div>
      </header>

      <div
        ref={logRef}
        onScroll={onScroll}
        role="log"
        aria-label={t("conversation")}
        aria-live="polite"
        className="flex-1 overflow-y-auto overscroll-contain"
      >
        <div className="mx-auto flex min-h-full max-w-3xl flex-col gap-3 px-4 py-4 md:px-6">
          {panelOpen && (
            <div id={panelId}>
              <KeySettings {...props.keySettings} />
            </div>
          )}
          {messages.length === 0 ? (
            <div className="m-auto flex w-full max-w-md flex-col items-center gap-4 py-8 text-center">
              <BookOpen aria-hidden className="size-10 text-accent" />
              <div className="space-y-1">
                <h2 className="text-lg font-semibold">{t("emptyTitle", { game: game.name })}</h2>
                <p className="text-sm text-muted-foreground">{t("emptyDescription")}</p>
              </div>
              {askKeyInEmptyState && <KeySettings {...props.keySettings} />}
              <SuggestionChips suggestions={suggestions} onPick={props.onPick} />
            </div>
          ) : (
            messages.map((m) => {
              const pending = busy && m === last && m.role === "assistant";
              const { onFeedback } = props;
              return (
                <ChatBubble
                  key={m.id}
                  role={m.role}
                  text={m.text}
                  pending={pending}
                  feedback={props.feedback?.[m.id] ?? null}
                  // ChatBubble itself hides the rating while the answer is pending.
                  onFeedback={onFeedback ? (value) => onFeedback(m.id, value) : undefined}
                />
              );
            })
          )}
          {waitingFirstToken && <ChatBubble role="assistant" text="" pending />}
          {status === "error" && (
            <ErrorState
              title={t("errorTitle")}
              description={errorMessage}
              onRetry={props.onRetry}
            />
          )}
        </div>
      </div>

      <footer className="shrink-0 border-t border-border/60 bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-6">
        <div className="mx-auto max-w-3xl">
          <ChatInput
            value={input}
            onChange={props.onInputChange}
            onSubmit={props.onSubmit}
            onStop={props.onStop}
            busy={busy}
            placeholder={t("placeholder")}
          />
          {game.publisher && (
            <p className="mt-2 text-center text-xs text-muted-foreground">
              {t(creditKey(game.license), { publisher: game.publisher, license: game.license ?? "" })}
            </p>
          )}
        </div>
      </footer>
    </div>
  );
}
