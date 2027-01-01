// Signing in, and the markets a user picked for the daily email. Browser only.
import type { Timeframe } from "./data";
import { db } from "./supabase";

/** `name` and `picture` come from Google. Someone who signed in by email link has neither. */
export type Account = { email: string; name: string | null; picture: string | null };

export type Clean = "super" | "decent" | "kinda";
export type EmailSettings = { daily: boolean; new_levels: boolean; timeframes: Timeframe[]; clean: Clean };

// Both match job/emails.py: START_SETTINGS and CLEAN_SCORE there.
export const START_SETTINGS: EmailSettings = {
  daily: true,
  new_levels: false,
  timeframes: ["15m", "1h", "4h", "1d", "1w"],
  clean: "decent",
};
/** The lowest score a level needs for each "how clean" choice. */
export const CLEAN_SCORE: Record<Clean, number> = { super: 60, decent: 50, kinda: 0 };

function client() {
  if (!db) throw new Error("Supabase is not set up");
  return db;
}

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

// Where Supabase sends the visitor back to. The address must be on the project's Redirect URLs list.
const backToBoard = () => window.location.origin + "/board";

/** A quick guess, before Supabase has answered: does this browser remember a sign-in? */
export function hasStoredSession() {
  try {
    return Object.keys(localStorage).some((key) => key.startsWith("sb-") && key.endsWith("-auth-token"));
  } catch {
    return false;
  }
}

/** Reports who is signed in, now and whenever it changes. Returns a function that stops the reports. */
export function watchAccount(onChange: (account: Account | null) => void) {
  if (!db) return () => {};
  // Supabase also reports every renewed sign-in token. Only a change of person is passed on. Passing on
  // every report made the board reload the email picks each time, and on a device whose clock runs an
  // hour ahead that reload renews the token again, round and round until Supabase says stop.
  let last: string | null | undefined;
  const { data } = db.auth.onAuthStateChange((_event, session) => {
    const email = session?.user.email ?? null;
    if (email === last) return;
    last = email;
    // What Google told Supabase about the person. The two spellings of each are both in use.
    const told = session?.user.user_metadata ?? {};
    const text = (value: unknown) => (typeof value === "string" && value ? value : null);
    onChange(
      email
        ? { email, name: text(told.full_name) ?? text(told.name), picture: text(told.avatar_url) ?? text(told.picture) }
        : null,
    );
  });
  return () => data.subscription.unsubscribe();
}

/** Signs in with the token Google's own button hands back. The visitor never leaves the board. */
export async function signInWithGoogleToken(token: string, nonce: string) {
  const { error } = await client().auth.signInWithIdToken({ provider: "google", token, nonce });
  check(error);
}

/** The older way, used only when no Google Client ID is set: leaves the page for Google, then comes back signed in. */
export async function signInWithGoogle() {
  const { error } = await client().auth.signInWithOAuth({ provider: "google", options: { redirectTo: backToBoard() } });
  check(error);
}

export async function sendSignInLink(email: string) {
  const { error } = await client().auth.signInWithOtp({ email, options: { emailRedirectTo: backToBoard() } });
  check(error);
}

export async function signOut() {
  const { error } = await client().auth.signOut();
  check(error);
}

/** The signed-in user's picks. The table only ever shows a user their own rows. */
export async function getEmailMarkets() {
  const { data, error } = await client().from("email_markets").select("market");
  check(error);
  return (data ?? []).map((row) => row.market as string);
}

export async function saveEmailMarkets(symbols: string[]) {
  const before = await getEmailMarkets();
  const removed = before.filter((symbol) => !symbols.includes(symbol));
  const added = symbols.filter((symbol) => !before.includes(symbol));
  if (removed.length) check((await client().from("email_markets").delete().in("market", removed)).error);
  // The table fills in user_id with whoever is signed in.
  if (added.length) check((await client().from("email_markets").insert(added.map((market) => ({ market })))).error);
}

/** The signed-in user's email choices, or the starting ones if they never saved any. */
export async function getEmailSettings() {
  const { data, error } = await client().from("email_settings").select("daily, new_levels, timeframes, clean").maybeSingle();
  check(error);
  return (data as EmailSettings | null) ?? START_SETTINGS;
}

export async function saveEmailSettings(settings: EmailSettings) {
  // One row per user. The table fills in user_id, and a second save changes the same row.
  check((await client().from("email_settings").upsert(settings, { onConflict: "user_id" })).error);
}
