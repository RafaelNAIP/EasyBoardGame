"use client";

import { useEffect, useMemo, useState } from "react";
import {
  accountClient,
  announceSignedOut,
  sharedAccount,
  SIGN_IN_REQUEST,
  type Account,
  type AccountClient,
  type Provider,
} from "@/lib/ui/account-client";
import { AccountMenu } from "./account-menu";

export interface AccountButtonProps {
  /** The /api/auth calls (a fake in stories and tests). */
  client?: AccountClient;
  /** Leaves the site for the provider's sign-in page. */
  navigate?: (url: string) => void;
  /** Who is signed in, read by the server with the page: shown at once, with no request. */
  initial?: Account;
}

/**
 * Phase C5 · the header's account corner wired to the API. Uses the account the server sent with
 * the page when there is one; otherwise loads it in the browser, showing nothing meanwhile or when
 * the login is off.
 */
export function AccountButton({
  client,
  navigate = (url) => window.location.assign(url),
  initial,
}: AccountButtonProps) {
  const api = useMemo(() => client ?? accountClient(), [client]);
  const [account, setAccount] = useState<Account>(initial ?? { status: "off" });
  const [error, setError] = useState<"signIn" | "signOut">();
  const [signInRequest, setSignInRequest] = useState(0);

  // A star clicked while signed out asks the header to open the sign-in choice.
  useEffect(() => {
    const onRequest = () => setSignInRequest((n) => n + 1);
    window.addEventListener(SIGN_IN_REQUEST, onRequest);
    return () => window.removeEventListener(SIGN_IN_REQUEST, onRequest);
  }, []);

  const fromServer = initial !== undefined;
  useEffect(() => {
    if (fromServer) return;
    let alive = true;
    // Without an injected client, the page-wide answer shared with the catalog (one request).
    void (client ? api.load() : sharedAccount()).then(
      (a) => alive && setAccount(a),
    );
    return () => {
      alive = false;
    };
  }, [api, client, fromServer]);

  async function signIn(provider: Provider) {
    setError(undefined);
    try {
      // Comes back to the page the person was on.
      navigate(
        await api.signIn(
          provider,
          window.location.pathname + window.location.search,
        ),
      );
    } catch {
      setError("signIn");
    }
  }

  async function signOut() {
    setError(undefined);
    try {
      await api.signOut();
      setAccount({ status: "signed-out" });
      announceSignedOut();
    } catch {
      setError("signOut");
    }
  }

  return (
    <AccountMenu
      account={account}
      onSignIn={signIn}
      onSignOut={signOut}
      error={error}
      signInRequest={signInRequest}
    />
  );
}
