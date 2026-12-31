"use client";

// Google's own "Continue with Google" button. Google draws it and opens its own popup, then hands back
// a signed token. Nobody is sent to another page, so the Supabase address never shows.
// Beside the button, Google's one-click prompt ("Continue as ...") is shown to anyone whose browser
// already knows their Google account. It is the short way in. The button is the way in for everyone else.
import { useEffect, useRef } from "react";

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
const SCRIPT = "https://accounts.google.com/gsi/client";

/** False until web/.env.local, or Vercel, holds the Google Client ID. */
export const HAS_GOOGLE_BUTTON = Boolean(CLIENT_ID);

type GoogleId = {
  initialize: (options: {
    client_id: string;
    nonce: string;
    callback: (reply: { credential: string }) => void;
    context: "signin";
    use_fedcm_for_prompt: boolean;
    itp_support: boolean;
    cancel_on_tap_outside: boolean;
  }) => void;
  renderButton: (box: HTMLElement, look: Record<string, string | number>) => void;
  prompt: () => void;
  cancel: () => void;
};

declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

type Handlers = { onToken: (token: string, nonce: string) => void; onError: (error: unknown) => void };

// Google's script may be set up only once per page, so the newest handlers are kept here for it to call.
let handlers: Handlers = { onToken: () => {}, onError: () => {} };
let ready: Promise<void> | null = null;

// A one-time random value. Google gets its fingerprint and Supabase gets the value,
// which proves the token was made for this page and not copied from elsewhere.
async function makeNonce() {
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce));
  const fingerprint = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return { nonce, fingerprint };
}

function loadScript() {
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Google sign-in could not load. Check your connection or an ad blocker."));
    document.head.append(script);
  });
}

function setUp() {
  ready ??= (async () => {
    const [{ nonce, fingerprint }] = await Promise.all([makeNonce(), loadScript()]);
    window.google!.accounts.id.initialize({
      client_id: CLIENT_ID!,
      nonce: fingerprint,
      callback: (reply) => handlers.onToken(reply.credential, nonce),
      context: "signin",
      // The browser draws the one-click prompt itself. Chrome accepts no other way.
      use_fedcm_for_prompt: true,
      // Safari and Firefox get the one-click prompt too.
      itp_support: true,
      // The sign-in box cannot be closed, so a stray click should not close the prompt either.
      cancel_on_tap_outside: false,
    });
  })();
  return ready;
}

export default function GoogleButton({ width, onToken, onError }: Handlers & { width: number }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    handlers = { onToken, onError };
  });

  useEffect(() => {
    let gone = false;
    setUp()
      .then(() => {
        if (gone || !box.current) return;
        window.google!.accounts.id.renderButton(box.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          logo_alignment: "center",
          width,
        });
        window.google!.accounts.id.prompt();
      })
      .catch((error) => {
        ready = null;
        handlers.onError(error);
      });
    return () => {
      gone = true;
      window.google?.accounts.id.cancel();
    };
  }, [width]);

  return <div className="gsi" ref={box} />;
}
