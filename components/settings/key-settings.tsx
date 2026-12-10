"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Check, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LLM_PROVIDERS, providerOfModel, type LlmProviderId } from "@/lib/core/providers";
import { maskKey } from "@/lib/ui/key-storage";
import {
  DEFAULT_MODELS,
  KEY_PLACEHOLDERS,
  MODEL_PLACEHOLDERS,
  PROVIDER_LABELS,
  PROVIDER_PRODUCTS,
  PROVIDER_MODELS,
} from "@/lib/ui/models";

export interface KeySettingsProps {
  /** The saved key of the current model's provider (only shown masked), or null when there is none. */
  savedKey: string | null;
  /** The current model; its name picks the provider (Phase P). */
  model: string;
  /** Saves the key for the current model's provider. */
  onSaveKey: (key: string) => void;
  onForgetKey: () => void;
  onModelChange: (model: string) => void;
}

const CREATE_KEY_URLS: Record<LlmProviderId, string> = {
  anthropic: "https://console.anthropic.com/settings/keys",
  google: "https://aistudio.google.com/apikey",
  openai: "https://platform.openai.com/settings/organization/api-keys",
};
const OTHER = "outro";

const fieldClass =
  "min-h-11 min-w-0 flex-1 rounded-xl border border-primary bg-muted px-4 py-2.5 text-base text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60";

/**
 * F10 · bring your own key: pick the provider (Phase P), paste its key (kept only in this
 * browser) and pick the model. The provider is not separate state: it comes from the model
 * name, and picking a provider switches to its default model. Presentation only: storage
 * lives in ChatScreen. V3 "Ficha compacta": one card with the rule cards' spine.
 */
export function KeySettings({
  savedKey,
  model,
  onSaveKey,
  onForgetKey,
  onModelChange,
}: KeySettingsProps) {
  const t = useTranslations("keySettings");
  const id = useId();
  const provider = providerOfModel(model) ?? "anthropic";
  const options = PROVIDER_MODELS[provider];
  const [draftKey, setDraftKey] = useState("");
  const inList = options.some((m) => m.id === model);
  const [otherChecked, setOtherChecked] = useState(!inList);
  const [otherName, setOtherName] = useState(inList ? "" : model);
  const canSaveKey = draftKey.trim() !== "";
  const canUseOther = providerOfModel(otherName.trim()) === provider;

  function saveKey(e: FormEvent) {
    e.preventDefault();
    if (!canSaveKey) return;
    onSaveKey(draftKey.trim());
    setDraftKey("");
  }

  function useOther(e: FormEvent) {
    e.preventDefault();
    if (canUseOther) onModelChange(otherName.trim());
  }

  // Only runs for another provider: a checked radio fires no change event when clicked again.
  function pickProvider(next: LlmProviderId) {
    // A half-typed key belongs to the old provider: never save it under the new one.
    setDraftKey("");
    setOtherChecked(false);
    setOtherName("");
    onModelChange(DEFAULT_MODELS[next]);
  }

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="relative w-full space-y-5 rounded-2xl bg-card py-5 pr-5 pl-6 text-left text-card-foreground shadow-piece"
    >
      <div data-spine aria-hidden="true" className="absolute inset-y-3 left-0 w-1.5 rounded-r-full bg-primary" />
      <h2 id={`${id}-title`} className="text-lg font-extrabold">
        {t("title")}
      </h2>

      <div className="space-y-2">
        <h3 id={`${id}-provider`} className="sr-only">
          {t("provider")}
        </h3>
        {/* Segmented bar: the real radios stay (keyboard, screen readers), transparent over the
            whole segment so a tap lands on them. */}
        <div role="radiogroup" aria-labelledby={`${id}-provider`} className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
          {LLM_PROVIDERS.map((p) => (
            <label
              key={p}
              className="relative flex min-h-11 cursor-pointer items-center justify-center rounded-lg text-sm font-bold text-muted-foreground has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:checked]:shadow-piece has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/60"
            >
              <input
                type="radio"
                name={`${id}-provider`}
                value={p}
                aria-label={PROVIDER_LABELS[p]}
                checked={provider === p}
                onChange={() => pickProvider(p)}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              {PROVIDER_PRODUCTS[p]}
            </label>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {savedKey ? (
          <div data-saved-key className="flex flex-wrap items-center gap-3 rounded-xl border border-border/60 px-4 py-3">
            <Check aria-hidden="true" className="size-5 shrink-0 text-accent" />
            <p className="flex-1 text-sm">
              <span className="block text-xs text-muted-foreground">{t("saved")}</span>
              <span className="whitespace-nowrap font-mono">{maskKey(savedKey)}</span>
            </p>
            <Button type="button" variant="outline" onClick={onForgetKey} className="ml-auto">
              {t("forget")}
            </Button>
          </div>
        ) : (
          <form onSubmit={saveKey} className="flex gap-2">
            <label htmlFor={`${id}-key`} className="sr-only">
              {t("keyLabel", { provider })}
            </label>
            <input
              id={`${id}-key`}
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder={KEY_PLACEHOLDERS[provider]}
              value={draftKey}
              onChange={(e) => setDraftKey(e.target.value)}
              className={fieldClass}
            />
            <Button type="submit" disabled={!canSaveKey}>
              {t("save")}
            </Button>
          </form>
        )}
        <p className="flex gap-2 text-sm text-muted-foreground">
          <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent" />
          <span>
            {t("explanation", { provider })}{" "}
            <a
              href={CREATE_KEY_URLS[provider]}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-primary underline underline-offset-4"
            >
              {t("createKey", { provider })}
            </a>
          </span>
        </p>
        {provider === "google" && (
          <p className="text-sm text-muted-foreground">{t("geminiFreeTier")}</p>
        )}
      </div>

      <div
        role="radiogroup"
        aria-labelledby={`${id}-model`}
        className="space-y-2"
      >
        <h3 id={`${id}-model`} className="text-sm font-bold">
          {t("model")}
        </h3>
        {options.map((m) => (
          <div
            key={m.id}
            className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 border-b border-border/40 text-sm"
          >
            <label className="flex min-h-11 items-center gap-3 font-bold">
              <input
                type="radio"
                name={`${id}-model`}
                value={m.id}
                checked={!otherChecked && model === m.id}
                onChange={() => {
                  setOtherChecked(false);
                  onModelChange(m.id);
                }}
                aria-describedby={`${id}-${m.id}-cost`}
                className="size-4 accent-primary"
              />
              <span>{m.label}</span>
            </label>
            <span id={`${id}-${m.id}-cost`} className="tabular-nums text-accent">
              {t("cost", { price: m.costUsd })}
            </span>
          </div>
        ))}
        <label className="flex min-h-11 items-center gap-3 text-sm font-bold">
          <input
            type="radio"
            name={`${id}-model`}
            value={OTHER}
            checked={otherChecked}
            onChange={() => setOtherChecked(true)}
            className="size-4 accent-primary"
          />
          <span>{t("other")}</span>
        </label>
        {otherChecked && (
          <form onSubmit={useOther} className="flex gap-2 pl-7">
            <label htmlFor={`${id}-other`} className="sr-only">
              {t("modelName")}
            </label>
            <input
              id={`${id}-other`}
              autoComplete="off"
              spellCheck={false}
              placeholder={MODEL_PLACEHOLDERS[provider]}
              value={otherName}
              onChange={(e) => setOtherName(e.target.value)}
              className={fieldClass}
            />
            <Button type="submit" variant="outline" disabled={!canUseOther}>
              {t("use")}
            </Button>
          </form>
        )}
        <p className="text-xs text-muted-foreground">
          {t("costNote")}
        </p>
      </div>
    </section>
  );
}
