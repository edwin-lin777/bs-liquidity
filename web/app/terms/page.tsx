import type { Metadata } from "next";
import Link from "next/link";
import { Contact, Legal, Section } from "../Legal";

export const metadata: Metadata = {
  title: "Terms · BS Liquidity",
  description: "The terms for using BS Liquidity.",
};

export default function TermsPage() {
  return (
    <Legal title="Terms">
      <p>These are the terms for using BS Liquidity. By using the site you agree to them.</p>

      <Section title="What this is">
        <p>
          A free tool. A program reads public price data, finds equal highs and equal lows across 25 markets, scores
          them, and lists them on one page.
        </p>
      </Section>

      <Section title="Not financial advice">
        <ul>
          <li>Everything here is information only.</li>
          <li>Nothing on the site or in its emails is a recommendation to buy or sell anything.</li>
          <li>Trading carries risk, and you can lose money. What you do with this information is your own decision.</li>
        </ul>
      </Section>

      <Section title="The data can be late or wrong">
        <ul>
          <li>Prices come from Yahoo Finance. They can be delayed, incomplete, or different from your broker.</li>
          <li>The levels are found by a program following fixed rules. It makes mistakes.</li>
          <li>The board shows when it was last updated. Check a level on your own chart before you rely on it.</li>
        </ul>
      </Section>

      <Section title="No guarantee">
        <p>
          The site is provided as it is. It may be slow, wrong, changed or switched off at any time, without notice.
          As far as the law allows, we are not responsible for any loss that comes from using it or from not being
          able to use it.
        </p>
      </Section>

      <Section title="Your account">
        <ul>
          <li>You do not need an account to use the board. You need one only for emails.</li>
          <li>Keep your sign-in to yourself.</li>
          <li>
            Do not try to break the site, overload it, or copy its data in bulk by automated means. We may close
            accounts that do.
          </li>
        </ul>
      </Section>

      <Section title="Emails">
        <p>
          When you pick markets, you ask us to send you emails about them. You can stop them at any time from the
          emails button on the board, or from the link in any email.
        </p>
      </Section>

      <Section title="Your data">
        <p>
          What we keep about you and why is on the <Link href="/privacy">privacy page</Link>.
        </p>
      </Section>

      <Section title="Changes">
        <p>If these terms change, the date at the top changes with them.</p>
      </Section>

      <Section title="Contact">
        <p>
          Questions: <Contact />
        </p>
      </Section>
    </Legal>
  );
}
