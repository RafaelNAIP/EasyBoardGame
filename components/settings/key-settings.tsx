"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { maskKey } from "@/lib/ui/key-storage";
import { MODEL_OPTIONS, isClaudeModelName } from "@/lib/ui/models";

export interface KeySettingsProps {
  /** The saved key (only shown masked), or null when there is none. */
  savedKey: string | null;
  model: string;
  onSaveKey: (key: string) => void;
  onForgetKey: () => void;
  onModelChange: (model: string) => void;
}

const CREATE_KEY_URL = "https://console.anthropic.com/settings/keys";
const OTHER = "outro";

const fieldClass =
  "min-h-11 min-w-0 flex-1 rounded-xl border border-primary bg-muted px-4 py-2.5 text-base text-foreground placeholder:text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60";

/**
 * F10 · bring your own key: paste the Anthropic key (kept only in this browser)
 * and pick the model. Presentation only: storage lives in ChatScreen.
 */
export function KeySettings({
  savedKey,
  model,
  onSaveKey,
  onForgetKey,
  onModelChange,
}: KeySettingsProps) {
  const id = useId();
  const [draftKey, setDraftKey] = useState("");
  const inList = MODEL_OPTIONS.some((m) => m.id === model);
  const [otherChecked, setOtherChecked] = useState(!inList);
  const [otherName, setOtherName] = useState(inList ? "" : model);
  const canSaveKey = draftKey.trim() !== "";
  const canUseOther = isClaudeModelName(otherName.trim());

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

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="w-full space-y-5 rounded-2xl border border-border bg-card p-4 text-left"
    >
      <div className="space-y-3">
        <h2 id={`${id}-title`} className="text-base font-semibold">
          Chave e modelo
        </h2>
        {savedKey ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm">
              Chave salva:{" "}
              <span className="font-mono">{maskKey(savedKey)}</span>
            </p>
            <Button type="button" variant="outline" onClick={onForgetKey}>
              Esquecer chave
            </Button>
          </div>
        ) : (
          <form onSubmit={saveKey} className="flex gap-2">
            <label htmlFor={`${id}-key`} className="sr-only">
              Sua chave da Anthropic
            </label>
            <input
              id={`${id}-key`}
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder="sk-ant-…"
              value={draftKey}
              onChange={(e) => setDraftKey(e.target.value)}
              className={fieldClass}
            />
            <Button type="submit" disabled={!canSaveKey}>
              Salvar chave
            </Button>
          </form>
        )}
        <p className="text-sm text-muted-foreground">
          A chave fica salva só neste navegador. Ela vai junto de cada pergunta
          para o nosso servidor, que a repassa à Anthropic e não guarda. As
          perguntas são cobradas na sua conta da Anthropic.{" "}
          <a
            href={CREATE_KEY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent underline underline-offset-4"
          >
            Criar uma chave no Console da Anthropic
          </a>
        </p>
      </div>

      <div
        role="radiogroup"
        aria-labelledby={`${id}-model`}
        className="space-y-2"
      >
        <h3 id={`${id}-model`} className="text-sm font-semibold">
          Modelo
        </h3>
        {MODEL_OPTIONS.map((m) => (
          <div
            key={m.id}
            className="flex min-h-11 flex-wrap items-center gap-x-3 text-sm"
          >
            <label className="flex min-h-11 items-center gap-3">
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
            <span id={`${id}-${m.id}-cost`} className="text-muted-foreground">
              {m.cost}
            </span>
          </div>
        ))}
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input
            type="radio"
            name={`${id}-model`}
            value={OTHER}
            checked={otherChecked}
            onChange={() => setOtherChecked(true)}
            className="size-4 accent-primary"
          />
          <span>Outro</span>
        </label>
        {otherChecked && (
          <form onSubmit={useOther} className="flex gap-2 pl-7">
            <label htmlFor={`${id}-other`} className="sr-only">
              Nome do modelo
            </label>
            <input
              id={`${id}-other`}
              autoComplete="off"
              spellCheck={false}
              placeholder="claude-…"
              value={otherName}
              onChange={(e) => setOtherName(e.target.value)}
              className={fieldClass}
            />
            <Button type="submit" variant="outline" disabled={!canUseOther}>
              Usar
            </Button>
          </form>
        )}
        <p className="text-xs text-muted-foreground">
          Custo de uma consulta. Uma aula &quot;do zero&quot; custa várias vezes
          mais.
        </p>
      </div>
    </section>
  );
}
