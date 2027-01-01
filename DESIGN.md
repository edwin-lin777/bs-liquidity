# BS Liquidity: design, as it stands

Exported 2026-12-28 from the board chat and the landing page chat. The board's own spec is in `BOARD.md`. How the design got here is in `HISTORY.md`.

Do not redesign anything here. These are approved or "fine for now".

## What things are called

- **Main page, home page, the board, the app page:** all the same thing. The one page of the app, with the ranked list of levels.
- **Landing page:** the page people see before they open the app. A separate design, called "Depth".
- **Logo:** "C1". **App icon:** "A1". **Favicon:** "A3".

## Rules for anything shown on the site

- Very little text.
- It must not look AI-generated. No cream + serif, no near-black + neon, no purple gradients, no Inter, not everything centred.
- No em dashes in any copy.
- No sales-style lines. Plain labels only. Lines Edwin called AI-sounding and had removed: "What's resting above. What's resting below.", "How it reads", "Two or more highs at the same price. Stops stack up just above them.", "Same idea, other side. Both sit on one ladder around price."
- No "Free and open source" strip at the top. It sounded like an ad.
- Motion stays calm and slow. Cursor reactions are minimal. Nothing big happens by itself.
- No letter grades (A / B / C) anywhere. Lists still run strongest first.
- No fake ticking prices. Show "updated X min ago".

## Look

- **Layout:** "Signal". Light, pill buttons, soft shadows.
- **Fonts:** Geist and Geist Mono. Radius 20 / 12.

### Palette (Slate), used on the board

| Role | Colour |
|---|---|
| Background | `#f9f9fb` |
| Panel | `#fff` |
| Row | `#f0f0f3` |
| Selected | `#e8e8ec` |
| Line | `#d9d9e0` |
| Ink | `#1c2024` |
| Muted | `#60646c` |
| Dim | `#b9bbc6` |
| EQH text / fill / bg / ink | `#ab6400` / `#ffc53d` / `#fff7c2` / `#4f3422` |
| EQL text / fill / bg / ink | `#0d74ce` / `#0090ff` / `#e6f4fe` / `#113264` |
| Button | `#1c2024` |

### Landing page colours

Blue and red. Blue and amber was dropped on 2026-11-11.

| Role | Colour |
|---|---|
| EQH (blue) fill / text / tint | `#1a7ff0` / `#0b62c4` / `#e3efff` |
| EQL (red) fill / text / tint | `#e5484d` / `#c62a2f` / `#ffe3e4` |
| Navy | `#13233f` |
| Deep | `#0b1424` |
| Background candles | pale green `#93cf9b`, pale red `#f29aa5` |

Decided 2026-12-31: the board and the emails show EQH in blue and EQL in red. The landing page was swapped to match on 2026-12-31: EQH blue, EQL red. The tolerance demo and the "tapped" pill on the feature cards keep their red, since neither stands for a side.

## Logo

"C1": a tilted whale tail inside a half-full drop, with one drop of water flicked up inside the outline. Ink `#1c2024` plus blue `#0090ff`.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><defs><clipPath id="c1"><path d="M24 2.7C20.5 13.2 10 21.6 10 30.7A14 14 0 0 0 38 30.7C38 21.6 27.5 13.2 24 2.7Z"/></clipPath></defs><path d="M24 17.5C21 11.5 13 7.5 4.5 8.5C7 16.5 14 22.5 20.5 24C20.5 28.5 19 32.5 16.5 36H31.5C29 32.5 27.5 28.5 27.5 24C34 22.5 41 16.5 43.5 8.5C35 7.5 27 11.5 24 17.5ZM16.5 36H31.5L32 42H16Z" fill="#1c2024" stroke="#1c2024" stroke-width="1.6" stroke-linejoin="round" transform="translate(24 36) scale(.42) rotate(-12) translate(-24 -36)"/><rect x="0" y="34.5" width="48" height="14" fill="#0090ff" clip-path="url(#c1)"/><path d="M28.5 14.95C28.13 16.07 27 16.98 27 17.95A1.5 1.5 0 0 0 30 17.95C30 16.98 28.88 16.07 28.5 14.95Z" fill="#0090ff" transform="rotate(-20 28.5 17.8)"/><path d="M24 2.7C20.5 13.2 10 21.6 10 30.7A14 14 0 0 0 38 30.7C38 21.6 27.5 13.2 24 2.7Z" fill="none" stroke="#1c2024" stroke-width="2.8" stroke-linejoin="round"/></svg>
```

**App icon (A1):** the same drawing in white on a blue `#0090ff` rounded tile. Set every `#1c2024` and `#0090ff` above to `#fff` and place it on the tile.

**Favicon (A3):** C1 with a thicker outline and without the flicked drop.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><defs><clipPath id="a3"><path d="M24 2.7C20.5 13.2 10 21.6 10 30.7A14 14 0 0 0 38 30.7C38 21.6 27.5 13.2 24 2.7Z"/></clipPath></defs><path d="M24 17.5C21 11.5 13 7.5 4.5 8.5C7 16.5 14 22.5 20.5 24C20.5 28.5 19 32.5 16.5 36H31.5C29 32.5 27.5 28.5 27.5 24C34 22.5 41 16.5 43.5 8.5C35 7.5 27 11.5 24 17.5ZM16.5 36H31.5L32 42H16Z" fill="#1c2024" stroke="#1c2024" stroke-width="1.6" stroke-linejoin="round" transform="translate(24 36) scale(.4) rotate(-12) translate(-24 -36)"/><rect x="0" y="34.5" width="48" height="14" fill="#0090ff" clip-path="url(#a3)"/><path d="M24 2.7C20.5 13.2 10 21.6 10 30.7A14 14 0 0 0 38 30.7C38 21.6 27.5 13.2 24 2.7Z" fill="none" stroke="#1c2024" stroke-width="3.8" stroke-linejoin="round"/></svg>
```

## Landing page: "Depth"

Approved 2026-11-17. On 2026-11-24 Edwin said to focus only on Depth and that he thinks he is sticking with it.

Sections, top to bottom:

1. **Hero.** A quiet ASCII sea. The waterline marks the current price, with the equal-high and equal-low lines at the right. Added 2026-12-31: a picture of an inbox holding the new-levels emails sits at the right, just above the waterline, on screens 1000 pixels wide and up. Edwin chose it as option B from `web/design/hero-email-options.html`. Its rows are sample data, worded like `job/emails.py`. A small ASCII fishing boat with a line in the water sits on the waterline between the Buyside label and the inbox, and rides the water up on scroll. Colour added the same day, at Edwin's word that the hero was too black and white: a faint blue wash below the waterline, orange (`#e07f1f`) on the boat's flag, stripe and float and on one school of fish, and a yellow (`#d39b00`) coat on the fisherman. Orange and yellow are decoration only. Red and blue still mean low and high. Two sharks and a few schools of fish drift across slowly. The only cursor effect is nearby fish easing aside.
2. **Ladder.** A sticky NQ card that changes over three scroll steps, with a still ASCII candlestick chart behind it. Candles are thin, green up and red down, like a TradingView chart. The chart marks the equal highs, then the equal lows, then the sweep.
3. **Markets.** A one-row marquee, right to left, with asset class pills and a mark, symbol and plain name per market. It slows under the cursor.
4. **On the board.** The heading and four tabs stay fixed on the left while four flat feature cards arrive one at a time on scroll. Demos: tolerance slider, typed search, status pills, a small candle chart with copy and open buttons.
5. **Sea-floor ending.** Sand and kelp as one dense ASCII picture, with slow bubbles and a few fish.

One page background deepens with scroll (off-white, pale blue, mid blue, navy, near-black) in place of separate section backgrounds.

### Changes after the approved copy (2026-11-24)

These were made on canvases, not on the separately saved Depth page:

- **Hero reworked.** Edwin said the old hero looked too AI. The new one is a small plain title, "Equal highs and lows", with Buyside and Sellside labels at the waterline and one "Open the board" button. He said it looks better.
- **Copy.** All sales-style lines were rewritten into plain labels.
- **Fish down the whole page.** He asked for fish visible while scrolling the entire page, and one whale added, so fish, sharks and a whale all swim. Not confirmed as approved.
- **Landing to board.** The animated transition felt too AI. A plain fade (about a quarter of a second) is what he chose.
- **Title.** He is not sure about "Buyside Sellside Liquidity" as the hero title. He worries "BS" can be read as something else. Not settled.

### Other landing themes (kept, not chosen)

Chartroom, Wall, Sweep and Sheet were built as full pages and kept on a canvas. Wall ("Stop opening 25 charts. Read one list.") is earmarked for advertising. None of these is the landing page.

## Build notes for Next.js

- The mockups are plain HTML, CSS and script with no libraries, so they port directly. Animated parts become client components.
- The mockups play motion even when the device asks for reduced motion. The real build should respect that setting.
- Scroll logic in the mockups uses scroll position.
- The board is mounted from its saved source. Copy it, do not rebuild it from a description.

## Where the source lives

Claude Code cannot open these links. Edwin needs to save the page source into the repo before the frontend step.

| What | Link |
|---|---|
| App board, saved copy of the approved page | https://claude.ai/artifact/11dmKgkQ2uuqh9jRbf2jRU |
| App board, working copy | https://claude.ai/artifact/BcQFjSqFG6XXvwCsiZ12Y1 |
| Landing page, Depth (approved 2026-11-17) | https://claude.ai/artifact/7SwLSwajNthtpqoo2KZCM8 |
| Landing canvas, five themes | https://claude.ai/artifact/NTrZyjt467rQRCcRbTxWF8 |
| Logo C1 with app icon and favicon | https://claude.ai/artifact/JqB5xBDBoVgfMfn4MmBEqS |
| Signal layout and board | https://claude.ai/artifact/PZd2gv9vjXXggxVr8fLesJ |
| Slate palette on the landing page | https://claude.ai/artifact/GCKCj5ZrbwCuUahoCfsajQ |
| Backend parts, steps and design concepts | https://claude.ai/artifact/H24ZwdNGnLRc3CgL2dTYbr |

The reworked hero and the landing-to-board fade are on separate canvases in the landing page chat ("Frontend landing page design"). Their links are not listed here.

## The board's look: "Desk" (2026-12-30)

The board no longer uses the Signal layout or the Slate palette above. Edwin chose "A, Desk" on 2026-12-30. Details are at the top of `BOARD.md`.

| Role | Colour |
|---|---|
| Background, panel | `#fff` |
| Chart background | `#f6f7f9` |
| Row hover / selected | `#f4f5f7` / `#edf0f4` |
| Line | `#e3e5e9` |
| Ink / muted / dim | `#15181c` / `#5d646d` / `#b3b8c0` |
| EQH text / EQL text | `#0b6bcb` (blue) / `#c62a2f` (red). Amber and blue until 2026-12-31 |

Corners are 6px on controls and 8px on the chart. Fonts are still Geist and Geist Mono.

## Still open

- The hero title.
- Whether the whale and whole-page fish stay.
- A phone layout for the board.
- A per-market page (for example /NQ), and whether a grid view becomes a second view.
