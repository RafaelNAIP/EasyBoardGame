"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "./button";

export interface CopyButtonProps {
  /** Text to copy, exactly as is. */
  text: string;
  label?: string;
}

const RESET_MS = 2000;

/**
 * Copies a text to the clipboard. Announces "Copiado!" (also to screen readers)
 * and goes back to the label after 2 s. If the browser won't allow copying, shows a notice to copy by hand.
 */
export function CopyButton({ text, label = "Copiar" }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), RESET_MS);
    return () => clearTimeout(t);
  }, [copied]);

  async function copy() {
    try {
      // No clipboard (old browser or a page without HTTPS) lands in the catch.
      await navigator.clipboard.writeText(text);
      setFailed(false);
      setCopied(true);
    } catch {
      setCopied(false);
      setFailed(true);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button variant="outline" onClick={copy}>
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        {copied ? "Copiado!" : label}
      </Button>
      <span role="status" className="sr-only">
        {copied ? "Copiado!" : ""}
      </span>
      {failed && (
        <p role="alert" className="text-sm text-destructive">
          Não consegui copiar. Selecione o texto e copie.
        </p>
      )}
    </div>
  );
}
