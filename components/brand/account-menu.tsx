"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { Account, Provider } from "@/lib/ui/account-client";

export interface AccountMenuProps {
  account: Account;
  onSignIn: (provider: Provider) => void;
  onSignOut: () => void;
  /** Last action that failed, shown as an alert under the trigger. */
  error?: "signIn" | "signOut";
  /** Bumped to open the sign-in choice from elsewhere (a star clicked while signed out). */
  signInRequest?: number;
}

const PROVIDERS: { id: Provider; label: string }[] = [
  { id: "google", label: "Google" },
  { id: "github", label: "GitHub" },
];

/**
 * Phase C5 · the account corner of the header. Signed out: "Entrar" opens the Google / GitHub
 * choice. Signed in: the name's initial (no third-party photo: the CSP only allows our own images,
 * and it keeps Google/GitHub from seeing each visit) with a menu holding the name and "Sair".
 */
export function AccountMenu({
  account,
  onSignIn,
  onSignOut,
  error,
  signInRequest,
}: AccountMenuProps) {
  const t = useTranslations("account");
  if (account.status === "off") return null;

  const alert = error ? (
    <p
      role="alert"
      className="absolute right-0 top-full mt-2 w-64 rounded-lg bg-card p-3 text-sm text-destructive shadow-piece"
    >
      {t(error === "signIn" ? "signInFailed" : "signOutFailed")}
    </p>
  ) : null;

  if (account.status === "signed-out") {
    return (
      <Disclosure
        label={t("signInChoices")}
        openRequest={signInRequest}
        trigger={(props) => (
          <Button size="sm" {...props}>
            {t("signIn")}
          </Button>
        )}
        after={alert}
      >
        {PROVIDERS.map((p) => (
          <Button
            key={p.id}
            variant="ghost"
            className="w-full justify-start"
            onClick={() => onSignIn(p.id)}
          >
            {t("signInWith", { provider: p.label })}
          </Button>
        ))}
      </Disclosure>
    );
  }

  const initial = account.name.trim().charAt(0).toLocaleUpperCase() || "?";
  return (
    <Disclosure
      label={t("accountMenu")}
      trigger={(props) => (
        <button
          type="button"
          aria-label={t("accountOf", { name: account.name })}
          className="flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
          {...props}
        >
          <span
            aria-hidden
            className="flex size-9 items-center justify-center rounded-full bg-primary text-base font-extrabold text-primary-foreground shadow-piece"
          >
            {initial}
          </span>
        </button>
      )}
      after={alert}
    >
      <p className="truncate px-4 py-2 text-sm font-bold">{account.name}</p>
      <Button asChild variant="ghost" className="w-full justify-start">
        <Link href="/conta">{t("yourAccount")}</Link>
      </Button>
      <Button
        variant="ghost"
        className="w-full justify-start"
        onClick={onSignOut}
      >
        {t("signOut")}
      </Button>
    </Disclosure>
  );
}

interface TriggerProps {
  "aria-expanded": boolean;
  "aria-controls": string;
  onClick: () => void;
  ref: React.Ref<HTMLButtonElement>;
}

/** A button that shows a small panel below it; closes on Escape (focus back) or a click outside. */
function Disclosure({
  label,
  trigger,
  children,
  after,
  openRequest,
}: {
  label: string;
  trigger: (props: TriggerProps) => ReactNode;
  children: ReactNode;
  after?: ReactNode;
  /** Each new value opens the panel and focuses its first option. */
  openRequest?: number;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const focusFirst = useRef(false);

  useEffect(() => {
    if (!openRequest) return;
    focusFirst.current = true;
    setOpen(true);
  }, [openRequest]);

  useEffect(() => {
    if (!open || !focusFirst.current) return;
    focusFirst.current = false;
    panelRef.current?.querySelector("button")?.focus();
  }, [open, openRequest]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      {trigger({
        "aria-expanded": open,
        "aria-controls": id,
        onClick: () => setOpen((o) => !o),
        ref: triggerRef,
      })}
      <div
        ref={panelRef}
        id={id}
        role="group"
        aria-label={label}
        hidden={!open}
        className="absolute right-0 top-full z-20 mt-2 w-56 animate-piece-in rounded-xl bg-card p-1 text-card-foreground shadow-piece"
      >
        {open ? children : null}
      </div>
      {after}
    </div>
  );
}
