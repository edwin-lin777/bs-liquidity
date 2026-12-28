# BS Liquidity: how we got here

Exported 2026-12-28. This is the back-and-forth across the four chats in the project: what was tried, what Edwin liked, what he rejected and why. Read it so the same mistakes are not repeated.

The current state is in `PLAN.md`, `DESIGN.md` and `BOARD.md`. Where this file and those disagree, those win.

## The four chats

| Chat | What it covered |
|---|---|
| EQH/EQL actual page | The idea, the logo, the board |
| Frontend landing page design | The landing page |
| AI ad video automation research | Advertising videos |
| Backend | Hosting, stack, the script, the database, setup |

## What Edwin consistently wants

- Very little text. Nothing that reads as AI-made.
- No em dashes.
- Plain words. He asked what "Nearest", "Method", "Top score", "Closest to price", "Python job · hourly" and "alert check" meant. Labels like those were renamed or removed.
- Options shown as small working versions on one canvas he can pan and zoom. Once he picks one, show that one alone at full size.
- Design first, then build. No code before he says go.
- A realistic view, not a yes-man view.
- Calm motion. Every time animation was added he later asked for less.

## The idea (October 2026)

- Aggregate equal highs and equal lows across many markets and timeframes so traders do not open every chart.
- First unsure whether it should be a GitHub repo or a website. It became a website with a public repo.
- The difference from TradingView scripts: everything in one place, no script to load.
- Early tolerance idea was a fixed ±10 pips on forex and ±10 handles on futures. He agreed that finds too little on NQ and that defaults should be per market. This became the auto ± rule (0.4 x the 1H ATR).

## The first mockups

- The first mockup was rejected: too much text, looked AI-made.
- A backend was started too early in that chat and he rejected that too.
- He chose a light "Paper" style over dark terminal and slate options, then moved to the "Signal" layout with the Slate palette.

## The logo

- Several rounds were rejected as too AI-made.
- He asked for a more generic mark that resonates with people and does not force "BS Liquidity" into the shape.
- Liked the whale tail. Favourites were the tilted "Flick" tail with drops and the "Half full" tail inside a drop.
- Also explored: a magnet, a magnifier, and abstract marks ("Waterline", "Counterflow", "Labyrinth").
- Flick and Half full were combined with one water drop. That is "C1", which he kept.
- He disliked a solid filled-drop icon: the tail and water contrast felt uneasy and slapped on.
- Settled 2026-11-10: C1 logo, A1 app icon, A3 favicon.

## The board (2026-11-10)

- Of three layouts he chose "A": one ranked list with a detail panel on the right.
- Tight / Normal / Loose was replaced by a ± button, with a setting per group and an override per market.
- Sort buttons were removed. He suggested "cleanest structure" as the ranking idea and asked what "best quality" really means. That question is still open as the scoring weights.
- He asked how a new user would know what the ranking means. Answer: a one-time hint strip, a "?" by Score, and a plain reason line on every level.
- He questioned whether a "How it works" tab is needed. Tabs were removed. The app is one page.
- A / B / C grades were removed from the board and from every landing option.
- He said the board is fine for now and asked for it to be saved exactly.
- 2026-11-24: he said the board needs to look more professional. A rework was offered and is unanswered.

## The landing page

- Ten options were built on a canvas. He liked "05 Wall" (good for advertising), "06 Ledger" and "07 Depth".
- He asked for Depth to be remade with scroll-reactive pieces in the style of 21st.dev components, with hyphenate.ai as inspiration and reactive ASCII art.
- Depth, round by round:
  - The first hero's ASCII was too scattered to read. He wanted recognisable sea animals.
  - He disliked the brown on the "Buy-side above / Sell-side below" label.
  - 2026-11-11: animations had become too much. Blue and yellow was dropped for blue and red. He asked for ASCII candlesticks behind the ladder section and for colour to change smoothly between sections. He said twice he did not like the "On the board" cards section.
  - 2026-11-17: background candles should look like his TradingView candles. The whale came out of the hero (it looked off and he disliked its movement). He said he had been overdoing the hover reactions and wants just fish and sharks swimming slowly. The cards section was changed to arrive one at a time, and the sea floor was redrawn. He approved the page.
- 2026-11-23: he said the options felt playful and unique but not that professional. Four more professional themes were built in full: Chartroom, Wall, Sweep, Sheet. He liked them and kept them on the canvas.
- 2026-11-24: he decided to focus only on Depth. The hero was reworked because it looked too AI. Sales-style copy was removed. The animated landing-to-board transition felt too AI, so it became a plain fade.
- He asked for seven title designs because "BS" might be read as something else. No title is settled.

## Will it get users? (board chat)

- He asked for a blunt view. The estimate given was roughly 1 in 20 to 1 in 8 odds of reaching 1,000 weekly users. Reasons given: nothing shipped or tested with traders yet, free scanners already exist, and Yahoo data limits.
- His answer: the angle is easy access for people who follow ICT-style channels and are not technical enough to run a scanner. He decided to build it anyway.
- Plan discussed there: ship before advertising, measure returning users, and set a stop rule (under 50 weekly returning users after six weeks means it stays a resume piece).
- Target in his words: forex traders and swing trading. Advertising on Reddit, YouTube and Instagram.

## The backend (2026-11-23 to 2026-12-28)

- First ask: how to host it. Three options were compared on a canvas (Vercel + Supabase, all on Cloudflare, an always-on worker).
- He said to stop making canvases for a while and laid out his own idea: a Python script on a timer pulling from yfinance into a database, with a Next.js site reading from it.
- He added that it is also a resume project, so it should show building for many users.
- Charging: his idea was free for 3 markets and $5 a month for all 25. He then decided to build everything first and charge later.
- yfinance: an early reply said yfinance "has to go". He pushed back twice. Corrected position: it only matters once charging starts, and the real risk is being blocked. Launch free on yfinance and keep the fetch swappable.
- Email: other services were compared. He chose Resend. No Discord.
- He asked which system design concepts would show depth. His own example was exponential backoff with a max retry. Fourteen concepts were chosen, each tied to a part.
- The parts canvas went through several rounds: split into frontend and backend, plain names, concepts shown under each part, technical term first in bold.
- 2026-12-26: the timer changed from hourly to every 15 minutes. Users are the main goal, stars are a bonus.
- He simplified the picture to "frontend 3 files, then one Python script" after being shown a multi-file layout.
- The script was broken into 15 functions, the data flow was drawn, and the tables were laid out.
- 2026-12-27 and 28: accounts were split (GitHub personal, the rest on the BS Liquidity email), the repo was created, and the Next.js app was made in `web`.
- Setup snags worth remembering: the Supabase install was first run at the top level instead of in `web`, and `create-next-app` had made its own git repo inside `web`. Both were fixed.

## Advertising videos (separate from the app)

Edwin wants this run separately from the app, kept in Claude, with no GitHub for the video pipeline. It is not part of this repo. Details are in the Claude project docs: `video-pipeline.md`, `shorts-format.md`, `shorts-daily-plan.md`, `eqh-significance-research.md`, `youtube-daily-auto-videos-research.md`.

Short version of how it went:

- Started as funny storyline Reels in a blocky Roblox style, to test whether the idea gets traction. He wanted the whole loop automated with no manual editing.
- Higgsfield was researched, then dropped for Roblox Studio because he did not want paid credits spent on tests. A friend's "roblox-reel" format was taken in as reference.
- 2026-12-26: switched to short vertical videos drawn by code that show a market's equal highs on a chart. He liked the sample, then asked for a voice, a faster cut and "more dopamine".
- The free voice did not sound good. He connected ElevenLabs and picked the voice "Dan", read fast and energetic.
- He chose the brand's own recurring character (the whale) over movie clips and memes.
- The pitch he likes: instead of checking 25 charts, "we do it for you".
- Levels in videos use 2 touches. Each video names one reason the level matters.
- Made-up prices are fine for now. He would rather show no price at all than an "example data" label.
- He likes the videos short (about 15 seconds).
- Posting: YouTube, Instagram and TikTok accounts are connected through Buffer. The goal is 4 different videos a day, posted automatically.
- Videos say "coming soon". There is nothing to click yet.
