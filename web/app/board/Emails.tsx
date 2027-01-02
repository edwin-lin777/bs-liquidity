"use client";

// The sign-in box and the "Email settings" dialog: sign in, pick markets, done. Source: design/board-desk.html.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import {
  CLEAN_SCORE,
  saveEmailMarkets,
  saveEmailSettings,
  sendSignInLink,
  signInWithGoogle,
  signInWithGoogleToken,
  signOut,
} from "@/lib/account";
import type { Account, Clean, EmailSettings } from "@/lib/account";
import type { Level, Market, MarketStatus, Timeframe } from "@/lib/data";
import GoogleButton, { HAS_GOOGLE_BUTTON } from "./GoogleButton";
import MarketIcon from "./MarketIcon";
import { store } from "./stored";
import { GROUPS, TF_LABEL, TIMEFRAMES, byKey, formatPrice, inUnits, levelId, mergeTimeframes, sideClass, sideText } from "./helpers";

/** Set when the email choices should open once the visitor is signed in: they followed the link in an email, or they are leaving the page to sign in. */
export const EMAILS_PENDING_KEY = "bs-liquidity.emails-pending";

// The same number the real email shows, LEVELS_PER_MARKET in job/emails.py.
const LEVELS_PER_MARKET = 2;

// "Email me a link" only reaches strangers once Resend is Supabase's mail sender (EMAIL_LOGIN_SETUP.md, step 7).
// Until then it is hidden, so nobody is left waiting for an email that never comes. Then set this to true.
const EMAIL_LINK_WORKS = false;

export type EmailStep = "sign" | "markets" | "done";

const WIDTH: Record<EmailStep, string> = { sign: "440px", markets: "760px", done: "620px" };

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

const CLEAN: [Clean, string][] = [
  ["super", "Super clean"],
  ["decent", "Decently clean"],
  ["kinda", "Kinda clean"],
];

const count = (n: number) => `${n} ${n === 1 ? "market" : "markets"}`;
const said = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong. Try again.");

export default function Emails({
  start,
  wall,
  logo,
  markets,
  levels,
  status,
  starred,
  saved,
  savedSettings,
  account,
  sample,
  onSaved,
  onClose,
}: {
  start: EmailStep;
  /** True while the board is locked behind this box. Then it cannot be closed. */
  wall: boolean;
  logo: ReactNode;
  markets: Market[];
  /** Already ranked, best first. */
  levels: Level[];
  status: MarketStatus[];
  starred: string[];
  /** The picks already saved, if any. */
  saved: string[];
  savedSettings: EmailSettings;
  account: Account | null;
  /** True while the board runs on made-up data. Then nothing here signs in or saves. */
  sample: boolean;
  onSaved: (picks: string[], settings: EmailSettings) => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState(start);
  const [picked, setPicked] = useState(() => (saved.length ? saved : starred));
  // Off is saved as neither "when" choice, which job/emails.py reads as no email. Here the choice is kept, so
  // switching back on shows one.
  const [settings, setSettings] = useState(() =>
    savedSettings.daily || savedSettings.new_levels ? savedSettings : { ...savedSettings, daily: true },
  );
  const [on, setOn] = useState(() => !saved.length || savedSettings.daily || savedSettings.new_levels);
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // Someone who never saved a market is asked a plain question, not shown a settings page.
  const firstTime = !saved.length;

  // Move focus into the dialog when a step opens, but not on every tick of a market.
  useEffect(() => {
    box.current?.querySelector<HTMLElement>(".gbtn, .chip, .pri")?.focus({ preventScroll: true });
  }, [step]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const go = (next: EmailStep) => {
    setNote("");
    setStep(next);
  };

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    setNote("");
    try {
      await work();
    } catch (error) {
      setNote(said(error));
    }
    setBusy(false);
  };

  const withGoogle = () => {
    if (sample) return go("markets");
    // This way of signing in leaves the page, so the email question has to be remembered for the way back.
    store(EMAILS_PENDING_KEY, "1");
    attempt(signInWithGoogle);
  };

  // Once this succeeds the board hears about it, takes this box down and asks a new member about emails.
  const withGoogleToken = (token: string, nonce: string) => attempt(() => signInWithGoogleToken(token, nonce));

  const withLink = () => {
    if (sample) return go("markets");
    const address = email.trim();
    if (!address.includes("@")) return setNote("Enter your email address.");
    store(EMAILS_PENDING_KEY, "1");
    attempt(async () => {
      await sendSignInLink(address);
      setNote("Check your inbox for the sign-in link.");
    });
  };

  const save = () =>
    attempt(async () => {
      const choices = on ? settings : { ...settings, daily: false, new_levels: false };
      // Someone who never had emails and leaves them off saves no markets, so no welcome email goes out.
      const kept = on || saved.length ? picked : [];
      if (!sample) {
        await saveEmailMarkets(kept);
        await saveEmailSettings(choices);
      }
      onSaved(kept, choices);
      go("done");
    });

  const toggle = (symbols: string[], on: boolean) =>
    setPicked((now) => (on ? [...now, ...symbols.filter((s) => !now.includes(s))] : now.filter((s) => !symbols.includes(s))));

  // One or the other, never both: nobody gets more than one email a day.
  const everyDay = settings.daily || !settings.new_levels;
  const setWhen = (daily: boolean) => setSettings((now) => ({ ...now, daily, new_levels: !daily }));
  const toggleTimeframe = (tf: Timeframe) =>
    setSettings((now) => {
      const on = now.timeframes.includes(tf);
      if (on && now.timeframes.length === 1) return now;
      return { ...now, timeframes: on ? now.timeframes.filter((x) => x !== tf) : TIMEFRAMES.filter((x) => x === tf || now.timeframes.includes(x)) };
    });
  const wanted = (level: Level) => settings.timeframes.includes(level.timeframe) && level.score >= CLEAN_SCORE[settings.clean];

  const groups = GROUPS.map(([value]) => value).filter((group) => markets.some((m) => m.market_group === group));
  const pickedMarkets = markets.filter((m) => picked.includes(m.symbol));
  const statusOf = byKey(status, "market");
  const marketOf = byKey(markets, "symbol");
  // The same price on two timeframes counts once, as in the table and in the real email.
  const rows = pickedMarkets.flatMap((m) =>
    mergeTimeframes(levels.filter((level) => level.market === m.symbol && wanted(level)), marketOf)
      .slice(0, LEVELS_PER_MARKET)
      .map((row) => row.level),
  );
  const names = pickedMarkets.map((m) => m.symbol);
  const noteLine = (note || sample) && (
    <p className="note" role="status">
      {note || "Preview only. Nothing is saved until the board is joined to Supabase."}
    </p>
  );

  return (
    <div
      className="veil"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ob" ref={box} role="dialog" aria-modal="true" aria-label={step === "sign" ? "Sign in" : "Email settings"} style={{ "--w": WIDTH[step] } as CSSProperties}>
        {step === "sign" && (
          <>
            <span className="word">
              {logo}
              <span>BS Liquidity</span>
            </span>
            <div>
              <h2>Sign in to open the board</h2>
              <p>It is free, and it takes one step.</p>
            </div>
            {HAS_GOOGLE_BUTTON && !sample ? (
              <GoogleButton width={384} onToken={withGoogleToken} onError={(error) => setNote(said(error))} />
            ) : (
              <button type="button" className="gbtn" aria-disabled={busy} onClick={withGoogle}>
                <GoogleLogo />
                Continue with Google
              </button>
            )}
            {EMAIL_LINK_WORKS && (
              <>
                <div className="or">or</div>
                <form
                  className="mail"
                  onSubmit={(e) => {
                    e.preventDefault();
                    withLink();
                  }}
                >
                  <input type="email" placeholder="you@example.com" aria-label="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
                  <button type="submit" className="pri" aria-disabled={busy}>
                    Email me a link
                  </button>
                </form>
              </>
            )}
            <p className="fine">
              By signing in you agree to the <a href="/terms">terms</a> and the <a href="/privacy">privacy page</a>.
            </p>
            {wall ? (
              <Link className="skip" href="/">
                Back to the home page
              </Link>
            ) : (
              <button type="button" className="skip" onClick={onClose}>
                Not now
              </button>
            )}
          </>
        )}

        {step === "markets" && (
          <>
            {firstTime ? (
              <div>
                <h2>Want the cleanest levels by email?</h2>
                <p>
                  Pick the markets you trade and we email you their cleanest equal highs and lows. Never more than one
                  email a day. You can change or stop this any time from the cog at the top right.
                  {starred.length > 0 && " Your starred markets are ticked."}
                </p>
              </div>
            ) : (
              <>
                <div>
                  <h2>Email settings</h2>
                  <p>Pick the markets, then how you want the emails. Never more than one email a day.</p>
                </div>
                <button type="button" className="sw" role="switch" aria-checked={on} onClick={() => setOn(!on)}>
                  <span>
                    <b>Email notifications</b>
                    <small>{on ? "On" : "Off. Your markets are kept for when you turn them back on."}</small>
                  </span>
                  <i />
                </button>
              </>
            )}
            <div className={on ? "set" : "set off"} inert={!on}>
              {groups.map((group) => {
                const list = markets.filter((m) => m.market_group === group).map((m) => m.symbol);
                const all = list.every((symbol) => picked.includes(symbol));
                return (
                  <div className="grp" key={group}>
                    <div className="gname">
                      <span>{group}</span>
                      <button type="button" onClick={() => toggle(list, !all)}>
                        {all ? "None" : "All"}
                      </button>
                    </div>
                    <div className="chips">
                      {markets
                        .filter((m) => m.market_group === group)
                        .map((m) => (
                          <button
                            type="button"
                            className="chip"
                            key={m.symbol}
                            aria-pressed={picked.includes(m.symbol)}
                            onClick={() => toggle([m.symbol], !picked.includes(m.symbol))}
                          >
                            <MarketIcon symbol={m.symbol} />
                            {m.symbol}
                            {!m.name.includes(" / ") && <small>{m.name}</small>}
                          </button>
                        ))}
                    </div>
                  </div>
                );
              })}
              <div className="opts">
                <div className="grp">
                  <div className="gname">
                    <span>When</span>
                  </div>
                  <div className="chips">
                    <button type="button" className="chip one" aria-pressed={everyDay} onClick={() => setWhen(true)}>
                      Every day
                    </button>
                    <button type="button" className="chip one" aria-pressed={!everyDay} onClick={() => setWhen(false)}>
                      Only when a new level appears
                    </button>
                  </div>
                </div>
                <div className="grp">
                  <div className="gname">
                    <span>Timeframes</span>
                  </div>
                  <div className="chips">
                    {TIMEFRAMES.map((tf) => (
                      <button type="button" className="chip" key={tf} aria-pressed={settings.timeframes.includes(tf)} onClick={() => toggleTimeframe(tf)}>
                        {TF_LABEL[tf]}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grp">
                  <div className="gname">
                    <span>How clean</span>
                  </div>
                  <div className="chips">
                    {CLEAN.map(([value, label]) => (
                      <button
                        type="button"
                        className="chip one"
                        key={value}
                        aria-pressed={settings.clean === value}
                        onClick={() => setSettings((now) => ({ ...now, clean: value }))}
                      >
                        {label}
                        <small>{CLEAN_SCORE[value] ? `score ${CLEAN_SCORE[value]}+` : "every level"}</small>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <p className="fine">Every level gets a score out of 100. Cleaner means its touches line up more exactly.</p>
              {!everyDay && settings.timeframes.includes("15m") && (
                <p className="fine">The email goes out once a day, so a new 15m level can be gone before you read it.</p>
              )}
            </div>
            {account && (
              <p className="who">
                Signed in as {account.email}.
                <button type="button" className="skip" onClick={() => attempt(signOut).then(onClose)}>
                  Sign out
                </button>
              </p>
            )}
            <div className="dock">
              {noteLine}
              <div className="foot">
                <span className="cntm">{!on ? "Emails off" : picked.length ? count(picked.length) : "Pick at least one market"}</span>
                <button type="button" className="skip" onClick={onClose}>
                  {firstTime ? "Skip" : "Cancel"}
                </button>
                {/* A first-timer with nothing picked has nothing to start. Later, saving no markets is how emails stop. */}
                <button type="button" className="pri" aria-disabled={busy || (firstTime && !picked.length)} onClick={save}>
                  {firstTime ? "Start emails" : "Save"}
                </button>
              </div>
            </div>
          </>
        )}

        {step === "done" && (
          <>
            {!on ? (
              <div>
                <h2>Emails are off</h2>
                <p>{saved.length ? "Your markets are kept. Turn emails back on any time from the cog at the top right." : "You can turn them on any time from the cog at the top right."}</p>
              </div>
            ) : picked.length ? (
              <>
                <div>
                  <h2>Emails are on</h2>
                  <p>
                    {count(picked.length)}.{" "}
                    {everyDay ? "One email every day." : "One email on days when a new level appears."}{" "}
                    {rows.length ? "These are the levels that count right now." : "No level on these markets is that clean right now."}
                  </p>
                </div>
                <div className="mail-preview">
                  <div className="mhead">
                    <small>BS Liquidity</small>
                    <b>
                      {everyDay ? "Cleanest levels today: " : "New levels on: "}
                      {names.slice(0, 4).join(", ")}
                      {names.length > 4 && ` and ${names.length - 4} more`}
                    </b>
                  </div>
                  {rows.map((level) => {
                    const market = marketOf[level.market];
                    const away = inUnits(market, level.price - statusOf[level.market].last_price, "signed");
                    return (
                      <div className="mrow" key={levelId(level)}>
                        <MarketIcon symbol={market.symbol} />
                        <b>{market.symbol}</b>
                        <span className="tf">{TF_LABEL[level.timeframe]}</span>
                        <span className={sideClass(level)}>{sideText(level)}</span>
                        <span className="n">{formatPrice(market, level.price)}</span>
                        <span className="n aw">
                          {away.text}
                          {away.unit && <u>{away.unit}</u>}
                        </span>
                        <em>{level.score}</em>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div>
                <h2>No markets picked</h2>
                <p>Emails are off.</p>
              </div>
            )}
            <div className="dock">
              {noteLine}
              <div className="foot">
                <span className="cntm" />
                <button type="button" className="skip" onClick={() => go("markets")}>
                  {!on ? "Change settings" : picked.length ? "Change markets" : "Pick markets"}
                </button>
                <button type="button" className="pri" onClick={onClose}>
                  Done
                </button>
              </div>
            </div>
          </>
        )}

        {step === "sign" && noteLine}
      </div>
    </div>
  );
}
