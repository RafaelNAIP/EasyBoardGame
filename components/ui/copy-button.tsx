"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "./button";

export interface CopyButtonProps {
  /** Texto copiado, exatamente como está. */
  text: string;
  label?: string;
}

const RESET_MS = 2000;

/**
 * Copia um texto para a área de transferência. Avisa "Copiado!" (também para leitor de tela)
 * e volta ao rótulo em 2 s. Se o navegador não deixar copiar, mostra um aviso para copiar à mão.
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
      // Sem área de transferência (navegador antigo ou página sem HTTPS), cai no catch.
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
