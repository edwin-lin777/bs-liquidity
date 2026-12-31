import type { Metadata } from "next";
import { Contact, Legal, Section } from "../Legal";

export const metadata: Metadata = {
  title: "Privacy · BS Liquidity",
  description: "What BS Liquidity keeps about you and why.",
};

export default function PrivacyPage() {
  return (
    <Legal title="Privacy">
      <p>
        BS Liquidity lists equal highs and equal lows across 25 markets. This page says what the site keeps about you
        and why. The short version: nothing unless you sign in, and then only what is needed to sign you in and to
        send you the emails you asked for.
      </p>

      <Section title="If you do not sign in">
        <ul>
          <li>
            You can read the home page, this page and the terms without an account. Nothing about you is stored on
            our side.
          </li>
          <li>The board itself needs an account. Signing in is free.</li>
          <li>
            Your starred markets, and whether you closed the hint at the top of the board, are saved in your own
            browser. They never leave your device.
          </li>
          <li>
            Like any website, the company that hosts this one keeps short technical logs, such as your IP address
            and browser type, to run the site and keep it safe.
          </li>
        </ul>
      </Section>

      <Section title="If you sign in">
        <p>We keep:</p>
        <ul>
          <li>Your email address, an account number, and the time you joined.</li>
          <li>
            If you sign in with Google, Google also passes on your name and the address of your profile picture.
            They are kept with your sign-in record. The site does not show them or use them.
          </li>
          <li>The markets you picked.</li>
          <li>Your email choices: how often, which timeframes, and how clean a level must be.</li>
          <li>A record of the emails sent to you: the day, whether it went out, and any error.</li>
        </ul>
        <p>
          We never ask for a password and never store one. You sign in with Google, or with a link sent to your
          email.
        </p>
      </Section>

      <Section title="What we use it for">
        <ul>
          <li>To sign you in.</li>
          <li>To send you the emails you asked for.</li>
        </ul>
        <p>That is all. We do not sell your data, we do not show ads, and we do not share it for marketing.</p>
      </Section>

      <Section title="Who handles it for us">
        <p>A few companies do part of the work. Each one only gets what it needs for its part.</p>
        <ul>
          <li>Supabase stores the accounts, your picks and your choices, and runs the sign-in.</li>
          <li>Google runs the &ldquo;Continue with Google&rdquo; button.</li>
          <li>Resend delivers the emails.</li>
          <li>Vercel hosts the site.</li>
          <li>GitHub runs the program that builds and sends the emails.</li>
        </ul>
      </Section>

      <Section title="Cookies and tracking">
        <ul>
          <li>No advertising cookies, no tracking across other sites, and no analytics scripts.</li>
          <li>When you sign in, your browser remembers it so that you stay signed in.</li>
          <li>
            The &ldquo;Continue with Google&rdquo; button is run by Google and loads when you open the sign-in box. Google may
            set its own cookies there.
          </li>
        </ul>
      </Section>

      <Section title="Stopping emails and deleting your data">
        <ul>
          <li>
            To stop emails: open the board, press the emails button at the top, untick every market, and press
            &ldquo;Stop emails&rdquo;. Every email also has a link to that box.
          </li>
          <li>
            To delete your account and everything tied to it: write to <Contact /> from the address you signed up
            with. We delete it within 30 days.
          </li>
        </ul>
      </Section>

      <Section title="Children">
        <p>The site is not meant for children under 13, and we do not knowingly keep data about them.</p>
      </Section>

      <Section title="Changes">
        <p>If this page changes, the date at the top changes with it.</p>
      </Section>

      <Section title="Contact">
        <p>
          Questions about any of this: <Contact />
        </p>
      </Section>
    </Legal>
  );
}
