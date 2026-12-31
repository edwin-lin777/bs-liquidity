// One small round icon per market, drawn here as SVG on a 20 by 20 grid and clipped to a circle by CSS.
// A currency pair shows two flags, the first currency in front. Everything else shows one picture.

const UNION_JACK = `<rect width="20" height="20" fill="#012169"/><path d="M0 0l20 20M20 0L0 20" stroke="#fff" stroke-width="4"/><path d="M0 0l20 20M20 0L0 20" stroke="#c8102e" stroke-width="1.5"/><path d="M10 0v20M0 10h20" stroke="#fff" stroke-width="6.4"/><path d="M10 0v20M0 10h20" stroke="#c8102e" stroke-width="3.8"/>`;

const euStars = Array.from({ length: 12 }, (_, k) => {
  const a = (k / 12) * 2 * Math.PI;
  return `<circle cx="${(10 + 5.6 * Math.sin(a)).toFixed(2)}" cy="${(10 - 5.6 * Math.cos(a)).toFixed(2)}" r=".85" fill="#ffcc00"/>`;
}).join("");

const FLAG: Record<string, string> = {
  us: `<rect width="20" height="20" fill="#fff"/><path d="M0 .8h20M0 3.9h20M0 7h20M0 10.1h20M0 13.2h20M0 16.3h20M0 19.4h20" stroke="#b22234" stroke-width="1.55"/><rect width="10.5" height="10.9" fill="#3c3b6e"/><path d="M2.2 2.4h.01M5.2 2.4h.01M8.2 2.4h.01M3.7 4.6h.01M6.7 4.6h.01M2.2 6.8h.01M5.2 6.8h.01M8.2 6.8h.01M3.7 9h.01M6.7 9h.01" stroke="#fff" stroke-width="1.1" stroke-linecap="round"/>`,
  eu: `<rect width="20" height="20" fill="#003399"/>${euStars}`,
  gb: UNION_JACK,
  jp: `<rect width="20" height="20" fill="#fff"/><circle cx="10" cy="10" r="4.6" fill="#bc002d"/>`,
  ch: `<rect width="20" height="20" fill="#da291c"/><path d="M8.3 4.8h3.4v3.5h3.5v3.4h-3.5v3.5H8.3v-3.5H4.8V8.3h3.5z" fill="#fff"/>`,
  ca: `<rect width="20" height="20" fill="#fff"/><rect width="5.4" height="20" fill="#d52b1e"/><rect x="14.6" width="5.4" height="20" fill="#d52b1e"/><path d="M10 5l.9 1.9 1.4-.5-.4 2.3 1.5-.7-.4 1.5 1.2.4-2.3 1.9.4 1.2-2-.4V15h-.6v-2.4l-2 .4.4-1.2-2.3-1.9 1.2-.4-.4-1.5 1.5.7-.4-2.3 1.4.5z" fill="#d52b1e"/>`,
  au: `<rect width="20" height="20" fill="#00247d"/><g transform="translate(1 1) scale(.46)">${UNION_JACK}</g><path d="M15 5.4h.01M17.2 9h.01M15 15.2h.01M12.9 10.2h.01" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M6 14.4h.01" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>`,
  nz: `<rect width="20" height="20" fill="#00247d"/><g transform="translate(1 1) scale(.46)">${UNION_JACK}</g><path d="M15 5.4h.01M17.2 9.2h.01M15 15.2h.01M12.9 10.4h.01" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path d="M15 5.4h.01M17.2 9.2h.01M15 15.2h.01M12.9 10.4h.01" stroke="#cc142b" stroke-width="1.6" stroke-linecap="round"/>`,
};

const badge = (background: string, text: string, size: number, ink = "#fff") =>
  `<rect width="20" height="20" fill="${background}"/><text x="10" y="${(10 + size * 0.36).toFixed(1)}" text-anchor="middle" style="font-family:var(--font-geist-sans),system-ui,sans-serif" font-weight="700" font-size="${size}" letter-spacing="-.3" fill="${ink}">${text}</text>`;

// An ingot seen from the front and a little above: lit top face, darker front, a shadow line under it.
const ingot = (background: string, top: string, front: string, edge: string) =>
  `<rect width="20" height="20" fill="${background}"/><path d="M5.4 5.2h9.2l1.7 3.5H3.7z" fill="${top}"/><path d="M3.7 8.7h12.6l1.5 5.6H2.2z" fill="${front}"/><path d="M2.2 14.3h15.6l.2 1.1H2z" fill="${edge}"/><path d="M3.7 8.7h12.6" stroke="${edge}" stroke-width=".5" opacity=".6"/><path d="M5.6 10.6h4.2M5.3 12.3h2.4" stroke="#fff" stroke-width=".9" stroke-linecap="round" opacity=".75"/>`;

const PICTURE: Record<string, string> = {
  NQ: badge("#0f9bb8", "100", 7.6),
  ES: badge("#d8324a", "500", 7.6),
  YM: badge("#2563c9", "30", 9.4),
  RTY: badge("#7a4fd0", "2K", 9.4),
  FDAX: badge("#17181c", "40", 9.4, "#ffce00"),
  GC: ingot("#fff4cf", "#ffe58a", "#f3b320", "#c98c00"),
  SI: ingot("#e9edf1", "#fbfcfd", "#a9b3bf", "#6f7a88"),
  CL: `<rect width="20" height="20" fill="#eceef1"/><g transform="translate(10 10) scale(1.2) translate(-10 -9.8)"><path d="M10 3.6c2.5 3.3 4.1 5.4 4.1 7.7a4.1 4.1 0 0 1-8.2 0c0-2.3 1.6-4.4 4.1-7.7z" fill="#1d2126"/><path d="M8 11.4c0 1.2.8 2.1 1.9 2.3" stroke="#fff" stroke-width=".9" stroke-linecap="round" fill="none" opacity=".75"/></g>`,
  NG: `<rect width="20" height="20" fill="#e6f1ff"/><g transform="translate(10 10) scale(1.22) translate(-10 -10.4)"><path d="M10.4 3.2c.5 2.4 3.4 4 3.4 7.6a3.8 3.8 0 0 1-7.6 0c0-1.6.7-2.7 1.6-3.6.1 1 .6 1.7 1.2 2-.3-2.1.3-4.2 1.4-6z" fill="#1f8fff"/><path d="M10 14.6a1.9 1.9 0 0 1-1.9-1.9c0-1 .8-1.7 1.9-3.1 1.1 1.4 1.9 2.1 1.9 3.1A1.9 1.9 0 0 1 10 14.6z" fill="#b5dcff"/></g>`,
  BTC: `<rect width="20" height="20" fill="#f7931a"/><g transform="rotate(13 10 10)"><text x="10" y="14.1" text-anchor="middle" style="font-family:var(--font-geist-sans),Arial,sans-serif" font-weight="800" font-size="11.5" fill="#fff">B</text><path d="M8.7 3.7v2.1M11 3.7v2.1M8.7 14.3v2.1M11 14.3v2.1" stroke="#fff" stroke-width="1.25"/></g>`,
  ETH: `<rect width="20" height="20" fill="#627eea"/><path d="M10 3.2l4.2 6.9L10 12.6 5.8 10.1z" fill="#fff" opacity=".95"/><path d="M10 3.2v9.4l4.2-2.5z" fill="#fff" opacity=".55"/><path d="M10 13.6l4.2-2.4L10 16.9 5.8 11.2z" fill="#fff" opacity=".9"/>`,
  SOL: `<rect width="20" height="20" fill="#0b0b10"/><defs><linearGradient id="sol-bars" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#9945ff"/><stop offset="1" stop-color="#14f195"/></linearGradient></defs><path d="M6.3 5.8h9.1l-1.7 1.8H4.6zM4.6 9.1h9.1l1.7 1.8H6.3zM6.3 12.4h9.1l-1.7 1.8H4.6z" fill="url(#sol-bars)"/>`,
};

// Which flag each currency code gets.
const CURRENCY: Record<string, string> = { USD: "us", EUR: "eu", GBP: "gb", JPY: "jp", CHF: "ch", CAD: "ca", AUD: "au", NZD: "nz" };

function Disc({ art }: { art: string }) {
  // The art is fixed markup written above, never anything a visitor typed.
  return (
    <span className="ic">
      <svg viewBox="0 0 20 20" dangerouslySetInnerHTML={{ __html: art }} />
    </span>
  );
}

export default function MarketIcon({ symbol, big = false }: { symbol: string; big?: boolean }) {
  const base = CURRENCY[symbol.slice(0, 3)];
  const quote = CURRENCY[symbol.slice(3, 6)];
  const pair = symbol.length === 6 && base && quote;
  return (
    <span className={"mkk" + (pair ? " pair" : "") + (big ? " big" : "")} aria-hidden="true">
      {pair ? (
        <>
          <Disc art={FLAG[base]} />
          <Disc art={FLAG[quote]} />
        </>
      ) : (
        // A market without its own picture gets its first letters on a plain badge.
        <Disc art={PICTURE[symbol] ?? badge("#5d646d", symbol.slice(0, 2), 9)} />
      )}
    </span>
  );
}
