import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Markdown } from "./markdown";

export interface ChatBubbleProps {
  role: "user" | "assistant";
  text: string;
  /** Answer still being generated with no text yet: shows "checking the manual". */
  pending?: boolean;
}

export function ChatBubble({ role, text, pending = false }: ChatBubbleProps) {
  const t = useTranslations("chat.bubble");
  const isUser = role === "user";
  return (
    <article
      aria-label={isUser ? t("user") : t("assistant")}
      className={cn(
        "max-w-[88%] rounded-2xl px-4 py-3 text-[0.95rem] md:max-w-[80%]",
        isUser
          ? "self-end whitespace-pre-wrap rounded-br-md bg-secondary text-secondary-foreground"
          : "self-start rounded-bl-md bg-card text-card-foreground",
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
    </article>
  );
}
