"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import {
  accountClient,
  AccountError,
  announceSignedOut,
  requestSignIn,
  type AccountClient,
  type Profile,
} from "@/lib/ui/account-client";
import {
  favoritesClient,
  type FavoritesClient,
} from "@/lib/ui/favorites-client";

export interface AccountViewProps {
  /** Login on in the server. Off: explains it and makes no request. */
  loginEnabled: boolean;
  /** The /api/auth calls (a fake in stories and tests). */
  client?: AccountClient;
  /** The /api/favoritos calls, to count the favorites. */
  favorites?: FavoritesClient;
  /** "Entrar" clicked; by default opens the header's sign-in choice. */
  onSignInRequest?: () => void;
}

type State = { status: "loading" } | Profile | { status: "deleted" };

/** One titled section, exposed as a named region (heading = its accessible name). */
function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="space-y-4 rounded-2xl bg-card p-5 text-card-foreground shadow-piece"
    >
      <h2 id={id} className="text-lg font-extrabold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * Phase C6 · /conta: what the site keeps about the person, "Sair" and "Excluir minha conta" (LGPD).
 * Deleting goes through Better Auth, which accepts it only with a recent sign-in (no password).
 */
export function AccountView({
  loginEnabled,
  client,
  favorites,
  onSignInRequest = requestSignIn,
}: AccountViewProps) {
  const t = useTranslations("accountPage");
  const locale = useLocale();
  const api = useMemo(() => client ?? accountClient(), [client]);
  const favApi = useMemo(
    () => favorites ?? favoritesClient(locale),
    [favorites, locale],
  );
  const [state, setState] = useState<State>(
    loginEnabled ? { status: "loading" } : { status: "off" },
  );
  const [favoriteCount, setFavoriteCount] = useState<number | "unknown">();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"sessionExpired" | "failed">();
  const deleteRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);

  useEffect(() => {
    if (!loginEnabled) return;
    let alive = true;
    void (async () => {
      const profile = await api.loadProfile();
      if (!alive) return;
      setState(profile);
      if (profile.status !== "signed-in") return;
      const load = await favApi.list();
      if (alive)
        setFavoriteCount(load.status === "ok" ? load.ids.length : "unknown");
    })();
    return () => {
      alive = false;
    };
  }, [api, favApi, loginEnabled]);

  // Opening the confirmation focuses the safe choice; closing it returns to the delete button.
  useEffect(() => {
    if (confirming) cancelRef.current?.focus();
    else if (wasConfirming.current) deleteRef.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);

  async function signOut() {
    setError(undefined);
    try {
      await api.signOut();
      announceSignedOut();
      setState({ status: "signed-out" });
    } catch {
      setError("failed");
    }
  }

  async function deleteAccount() {
    setError(undefined);
    setBusy(true);
    try {
      await api.deleteAccount();
      announceSignedOut();
      setState({ status: "deleted" });
    } catch (err) {
      setError(
        err instanceof AccountError && err.code === "session_expired"
          ? "sessionExpired"
          : "failed",
      );
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-4 pt-8 pb-[max(2rem,env(safe-area-inset-bottom))] md:px-6 md:pt-12">
      <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">
        {t("title")}
      </h1>

      {state.status === "off" && (
        <p className="text-muted-foreground">{t("off")}</p>
      )}

      {state.status === "signed-out" && (
        <div className="space-y-4">
          <p className="text-muted-foreground">{t("signedOut")}</p>
          <Button onClick={onSignInRequest}>{t("signIn")}</Button>
        </div>
      )}

      {state.status === "deleted" && (
        <div className="space-y-4">
          <p
            role="status"
            className="rounded-xl bg-card p-4 text-card-foreground shadow-piece"
          >
            {t("deleted")}
          </p>
          <Link
            href="/"
            className="font-bold text-accent underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
          >
            {t("backToCatalog")}
          </Link>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="space-y-3 rounded-xl bg-card p-4 text-sm text-destructive shadow-piece"
        >
          <p>{t(error)}</p>
          {error === "sessionExpired" && (
            <Button size="sm" onClick={onSignInRequest}>
              {t("signIn")}
            </Button>
          )}
        </div>
      )}

      {state.status === "signed-in" && (
        <>
          <Section title={t("storedTitle")}>
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
              <dt className="font-bold">{t("name")}</dt>
              <dd className="break-words">{state.name}</dd>
              <dt className="font-bold">{t("email")}</dt>
              <dd className="break-words">{state.email}</dd>
              <dt className="font-bold">{t("photo")}</dt>
              <dd>{state.image ? t("photoStored") : t("photoNone")}</dd>
              <dt className="font-bold">{t("favorites")}</dt>
              <dd>
                {favoriteCount === "unknown"
                  ? t("favoritesUnknown")
                  : favoriteCount !== undefined &&
                    t("favoritesCount", { count: favoriteCount })}
              </dd>
            </dl>
            <p className="text-sm text-muted-foreground">{t("storedNote")}</p>
          </Section>

          <Section title={t("actionsTitle")}>
            {confirming ? (
              <div className="space-y-4">
                <p className="font-bold text-destructive">
                  {t("deleteConfirm")}
                </p>
                <div className="flex flex-wrap gap-3">
                  <Button
                    ref={cancelRef}
                    variant="outline"
                    onClick={() => setConfirming(false)}
                    disabled={busy}
                  >
                    {t("deleteNo")}
                  </Button>
                  <Button
                    onClick={() => void deleteAccount()}
                    disabled={busy}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    {t("deleteYes")}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-3">
                <Button variant="outline" onClick={() => void signOut()}>
                  {t("signOut")}
                </Button>
                <Button
                  ref={deleteRef}
                  variant="outline"
                  onClick={() => setConfirming(true)}
                  className="border-destructive text-destructive hover:bg-muted"
                >
                  {t("delete")}
                </Button>
              </div>
            )}
          </Section>
        </>
      )}
    </main>
  );
}
