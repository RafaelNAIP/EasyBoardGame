"use client";

import { ArrowUp, Square } from "lucide-react";
import type { FormEvent, KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { MAX_QUESTION_CHARS } from "@/lib/core/limits";

export interface ChatInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  busy: boolean;
  placeholder?: string;
}

/** Question field: Enter sends, Shift+Enter adds a line break; while answering, the button becomes "stop". */
export function ChatInput({ value, onChange, onSubmit, onStop, busy, placeholder }: ChatInputProps) {
  const t = useTranslations("chat.input");
  const canSend = value.trim() !== "" && !busy;

  function submit(e?: FormEvent) {
    e?.preventDefault();
    if (canSend) onSubmit();
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  }

  return (
    <form onSubmit={submit} className="flex items-end gap-2">
      <textarea
        aria-label={t("label")}
        rows={1}
        maxLength={MAX_QUESTION_CHARS}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        className="field-sizing-content max-h-40 min-h-11 flex-1 resize-none rounded-xl border border-input bg-muted px-4 py-2.5 text-base text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
      />
      {busy ? (
        <Button type="button" variant="outline" size="icon" onClick={onStop} aria-label={t("stop")}>
          <Square className="size-4 fill-current" />
        </Button>
      ) : (
        <Button type="submit" size="icon" disabled={!canSend} aria-label={t("send")}>
          <ArrowUp className="size-5" />
        </Button>
      )}
    </form>
  );
}
