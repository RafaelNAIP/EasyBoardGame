import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Markdown } from "./markdown";

export interface ChatBubbleProps {
  role: "user" | "assistant";
  text: string;
  /** Answer still being generated with no text yet: shows "checking the manual". */
  pending?: boolean;
  /** The finished answer hit the output cap: a note under the text says it stopped there (G5). */
  cut?: boolean;
  /** Phase M: rating already given to this answer (null = none yet). */
  feedback?: FeedbackValue | null;
  /** Phase M: shows 👍/👎 under a finished answer. Absent = no rating (questions, old answers). */
  onFeedback?: (value: FeedbackValue) => void;
  /** V3 "Fichas de regra": inside the rule card (ChatView) there is no bubble frame and the
   * question is the card's title. */
  inCard?: boolean;
}

export type FeedbackValue = "up" | "down";

const RATE_BUTTON =
  "inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60 aria-pressed:text-accent";

export function ChatBubble({ role, text, pending = false, cut = false, feedback = null, onFeedback, inCard = false }: ChatBubbleProps) {
  const t = useTranslations("chat.bubble");
  const isUser = role === "user";
  const showFeedback = !isUser && !pending && onFeedback !== undefined;
  // Clicking the rating already given does nothing: no duplicate events.
  const rate = (value: FeedbackValue) => {
    if (value !== feedback) onFeedback?.(value);
  };
  return (
    <article
      aria-label={isUser ? t("user") : t("assistant")}
      className={cn(
        inCard
          ? isUser
            ? "whitespace-pre-wrap pr-2 text-base font-extrabold leading-snug"
            : "text-[0.95rem] leading-relaxed"
          : [
              "max-w-[88%] rounded-2xl px-4 py-3 text-[0.95rem] md:max-w-[80%]",
              isUser
                ? "self-end whitespace-pre-wrap rounded-br-md bg-secondary text-secondary-foreground"
                : "self-start rounded-bl-md bg-card text-card-foreground",
            ],
      )}
    >
      {isUser ? (
        text
      ) : pending && !text ? (
        <span role="status" aria-live="polite" className="flex items-center gap-2 text-muted-foreground">
          <span aria-hidden className="flex gap-1">
            <span className="size-1.5 animate-bounce rounded-full bg-accent [animation-delay:-0.3s]" />
            <span className="size-1.5 animate-bounce rounded-full bg-accent [animation-delay:-0.15s]" />
            <span className="size-1.5 animate-bounce rounded-full bg-accent" />
          </span>
          {t("pending")}
        </span>
      ) : (
        <Markdown text={text} />
      )}
      {cut && !isUser && !pending && (
        <p className="mt-3 border-t border-border/60 pt-3 text-sm text-muted-foreground">
          {t("cut")}
        </p>
      )}
      {showFeedback && (
        <div role="group" aria-label={t("feedback.label")} className="-mb-2 mt-1 flex justify-end gap-1">
          <button
            type="button"
            aria-label={t("feedback.up")}
            aria-pressed={feedback === "up"}
            onClick={() => rate("up")}
            className={RATE_BUTTON}
          >
            <ThumbsUp aria-hidden className="size-4" />
          </button>
          <button
            type="button"
            aria-label={t("feedback.down")}
            aria-pressed={feedback === "down"}
            onClick={() => rate("down")}
            className={RATE_BUTTON}
          >
            <ThumbsDown aria-hidden className="size-4" />
          </button>
        </div>
      )}
    </article>
  );
}
