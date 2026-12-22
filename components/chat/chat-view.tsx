"use client";

import { ArrowLeft, KeyRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { ErrorState } from "@/components/feedback/error-state";
import type { FriendlyErrorKey } from "@/lib/llm/friendly-errors";
import type { FreeBlockCode } from "@/lib/core/api";
import { notFoundLanguage } from "@/lib/core/prompt";
import { isKeyErrorKind } from "@/lib/ui/chat-error";
import { freeCardKind } from "@/lib/ui/free-balance";
import { FreeLimitCard } from "./free-limit-card";
import { FreeInviteBand } from "./free-invite-band";
import { FreeTokens } from "./free-tokens";
import { ChatBubble, type FeedbackValue } from "./chat-bubble";
import { ChatInput } from "./chat-input";
import { SuggestionChips } from "./suggestion-chips";
import { shouldFollowScroll } from "./auto-scroll";
import { KeySettings, type KeySettingsProps } from "@/components/settings/key-settings";
import type { ManualLicense } from "@/lib/core/types";
import type { GameTheme } from "@/lib/core/theme";
import { themeStyle } from "@/lib/ui/theme-style";

export interface ChatViewMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  /** The answer stopped at the output cap (G5). */
  cut?: boolean;
  /** The answer did not finish normally (E5). */
  interrupted?: boolean;
}

/**
 * What the screen shows of the free test (Phase G3). Absent = the test is off or the person uses
 * their own key: the screen is the one it always was.
 */
export type ChatViewFree =
  | { state: "loading" }
  | {
      state: "ready";
      /** Questions per day (5, or 15 with an invite). */
      limit: number;
      questionsLeft: number;
      /** Set when the test would refuse the next question: the limit card replaces the field. */
      block?: { code: FreeBlockCode; resetsAt?: string };
      /** The shop or community that offered the access, when it agreed to be named (Phase G4). */
      inviteName?: string;
    };

export interface ChatViewProps {
  /** publisher/license come from meta.json: the page credits the publisher (F11). */
  game: {
    name: string;
    manualVersion: string;
    publisher?: string;
    license?: ManualLicense;
    /** The manual's colors (meta.json, validated #rrggbb): the cover behind the header (V3). */
    coverColors?: string[];
    /** V5: the game's colors (already AA-checked by the catalog), over the base theme. */
    theme?: GameTheme;
  };
  messages: ChatViewMessage[];
  status: "ready" | "submitted" | "streaming" | "error";
  errorMessage?: string;
  /** The error's kind (chatErrorKind): key errors get a shortcut to the key panel (V3). */
  errorKind?: FriendlyErrorKey;
  /** The error can be got around with the person's own key (a free-test one the kind alone does not say). */
  errorOffersKey?: boolean;
  /** The free test's counter and limit (Phase G3). */
  free?: ChatViewFree;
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

/** One rule card (V3 "Fichas de regra"): a question and its answer. Either may be missing. */
interface Turn {
  question?: ChatViewMessage;
  answer?: ChatViewMessage;
}

/** Pairs each question with the answer right after it; a lone message gets its own card. */
function toTurns(messages: ChatViewMessage[]): Turn[] {
  const turns: Turn[] = [];
  for (const m of messages) {
    const open = turns.at(-1);
    if (m.role === "assistant" && open?.question && !open.answer) open.answer = m;
    else turns.push(m.role === "user" ? { question: m } : { answer: m });
  }
  return turns;
}

/** The game's cover colors as a gradient; none: the theme's colors (class fallback). */
function coverStyle(colors?: string[]) {
  if (!colors?.length) return undefined;
  const stops = colors.length === 1 ? [...colors, "var(--background)"] : colors;
  return { backgroundImage: `linear-gradient(135deg, ${stops.join(", ")})` };
}

/**
 * Chat screen, presentation only (useChat lives in ChatScreen).
 * Phone: full screen, thin header, scrolling messages and a field pinned to the bottom.
 * Tablet/desktop: same structure with the conversation column centered.
 */
export function ChatView(props: ChatViewProps) {
  const { game, messages, status, errorMessage, errorKind, input } = props;
  const t = useTranslations("chat");
  // First-question suggestions in the site language (the bot answers in the question's language).
  const suggestions = [t("suggestions.learn"), t("suggestions.turn"), t("suggestions.win")];
  const busy = status === "submitted" || status === "streaming";
  const last = messages.at(-1);
  const showRefusalInvitation = status === "ready" && last?.role === "assistant" &&
    !last.cut && !last.interrupted && notFoundLanguage(last.text) !== null;
  const waitingFirstToken = status === "submitted" || (status === "streaming" && last?.role !== "assistant");
  const turns = toTurns(messages);

  const panelId = useId();
  const [panelOpen, setPanelOpen] = useState(false);
  // A saved key always wins: the free test is for people without one.
  const free = props.keySettings.savedKey ? undefined : props.free;
  const block = free?.state === "ready" ? free.block : undefined;
  // Free test on (or about to be known): the chat opens ready to ask. Otherwise, with no saved key,
  // the empty chat asks for one (unless the header panel is open).
  const askKeyInEmptyState = !props.keySettings.savedKey && !free && !panelOpen;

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

  // The key panel opens at the top of the conversation: in a long one it would open out of sight.
  useEffect(() => {
    const el = logRef.current;
    if (!panelOpen || !el) return;
    el.scrollTop = 0;
  }, [panelOpen]);

  return (
    <div data-slot="chat-view" className="flex h-dvh flex-col bg-background" style={themeStyle(game.theme)}>
      <header className="relative shrink-0 overflow-hidden border-b border-border/60 bg-background pt-[env(safe-area-inset-top)]">
        {/* V3: the game's cover, faded into the table, behind the name. */}
        <div
          data-cover
          aria-hidden="true"
          style={coverStyle(game.coverColors)}
          className={`absolute inset-0 ${game.coverColors?.length ? "" : "bg-gradient-to-br from-secondary to-card"}`}
        />
        <div data-fade aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-background/40 to-background" />
        <div className="relative mx-auto flex min-h-16 max-w-3xl items-center gap-2 px-2 md:px-4">
          <Link
            href="/"
            aria-label={t("back")}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-foreground outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/60"
          >
            <ArrowLeft aria-hidden className="size-5" />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-extrabold leading-tight">{game.name}</h1>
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
            <div className="flex w-full flex-col gap-4">
              <div className="rounded-2xl bg-card p-5 text-card-foreground shadow-piece">
                <h2 className="text-lg font-extrabold">{t("emptyTitle", { game: game.name })}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{t("emptyDescription")}</p>
              </div>
              {askKeyInEmptyState && <KeySettings {...props.keySettings} />}
              <p className="text-sm font-bold text-muted-foreground">{t("suggestionsHeading")}</p>
              <SuggestionChips layout="list" suggestions={suggestions} onPick={props.onPick} disabled={block !== undefined} />
            </div>
          ) : (
            turns.map((turn, i) => {
              const isLast = i === turns.length - 1;
              const { onFeedback } = props;
              const answer = turn.answer;
              // V3: the last question left without an answer by an error.
              const unanswered = isLast && !answer && status === "error";
              return (
                <div
                  key={(turn.question ?? answer)!.id}
                  data-rule-card
                  className="relative flex flex-col gap-2 rounded-2xl bg-card py-4 pr-4 pl-5 text-card-foreground shadow-piece"
                >
                  {/* The rule card's spine. */}
                  <div
                    data-spine
                    aria-hidden="true"
                    className={`absolute inset-y-3 left-0 w-1.5 rounded-r-full ${unanswered ? "bg-border" : "bg-primary"}`}
                  />
                  {turn.question && <ChatBubble inCard role="user" text={turn.question.text} />}
                  {answer && (
                    <ChatBubble
                      inCard
                      role="assistant"
                      text={answer.text}
                      pending={busy && answer === last}
                      cut={answer.cut}
                      feedback={props.feedback?.[answer.id] ?? null}
                      // ChatBubble itself hides the rating while the answer is pending.
                      onFeedback={onFeedback ? (value) => onFeedback(answer.id, value) : undefined}
                    />
                  )}
                  {isLast && !answer && waitingFirstToken && <ChatBubble inCard role="assistant" text="" pending />}
                  {unanswered && <p className="text-sm text-muted-foreground">{t("noAnswer")}</p>}
                </div>
              );
            })
          )}
          {showRefusalInvitation && (
            <p className="px-1 text-sm leading-relaxed text-muted-foreground">{t("refusalInvitation")}</p>
          )}
        </div>
      </div>

      <footer className="shrink-0 border-t border-border/60 bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-6">
        <div className="mx-auto max-w-3xl">
          {/* V3 "Aviso na mesa": the error sits right above the field, where the user acts next. */}
          {status === "error" && !block && (
            <div className="mb-3">
              <ErrorState
                title={t("errorTitle")}
                description={errorMessage}
                onRetry={props.onRetry}
                action={props.errorOffersKey || isKeyErrorKind(errorKind) ? { label: t("openKeySettings"), onClick: () => setPanelOpen(true) } : undefined}
              />
            </div>
          )}
          {block && free?.state === "ready" ? (
            <FreeLimitCard kind={freeCardKind(block.code)} limit={free.limit} resetsAt={block.resetsAt} onUseKey={() => setPanelOpen(true)} />
          ) : (
            <>
              {free?.state === "ready" && free.inviteName && <FreeInviteBand name={free.inviteName} />}
              {free?.state === "ready" && <FreeTokens limit={free.limit} left={free.questionsLeft} />}
              <ChatInput
                value={input}
                onChange={props.onInputChange}
                onSubmit={props.onSubmit}
                onStop={props.onStop}
                busy={busy}
                placeholder={t("placeholder")}
              />
            </>
          )}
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
