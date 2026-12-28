# BS Liquidity: rules for Claude Code

BS Liquidity shows equal highs and equal lows across 25 markets and four timeframes on one page. Read `PLAN.md` before doing anything. It holds every decision made so far.

More context is in the `notes` folder. Read the one that matches the task:

| File | Read it when |
|---|---|
| `notes/DESIGN.md` | Touching anything in `web/`: colours, fonts, logo, landing page |
| `notes/BOARD.md` | Building the board |
| `notes/HISTORY.md` | Unsure why something was decided, or about to suggest a change |

## How to work with Edwin

1. Plan first. Propose the plan and wait. Write no code until Edwin says go.
2. Build one function at a time. After each function, stop and wait for him to read it.
3. Never build ahead. If the next step seems obvious, still ask.
4. When a decision in `PLAN.md` is marked open, ask him. Do not pick for him.
5. If something in `PLAN.md` looks wrong or will not work, say so before building around it.

## How to explain code

- Show the code, say what it is for in plain words, then explain the syntax. In that order.
- Flag anything that would look strange to someone new to the tool, and say why it exists.
- Keep it short. No line-by-line walls.
- When you say something works, run it and show the output.

## Code style

- Comments stay sparse. One-line doc comment only where a decision is not obvious.
- Plain names that match `PLAN.md` (for example `find_pivots`, `group_levels`).
- Numbers that may change (pivot bars each side, the 0.4 ± multiplier, score weights, retry count) are named settings at the top of `scan.py`, not buried in functions.
- The maths functions (`find_pivots` to `score_level`) take data in and return data out. No internet and no database inside them.
- Every maths function gets tests in `job/tests/test_levels.py`. Run them and show the result.

## Writing style

- Plain words. No em dashes.
- Tables for comparisons.

## Which files are which

| Path | Side | Edwin reads it? |
|---|---|---|
| `job/` | Backend, the Python script | Yes, every line |
| `supabase/migrations/` | Backend, the database tables | Yes |
| `.github/workflows/scan.yml` | Backend, the 15-minute timer | Yes |
| `web/` | Frontend, Next.js | No. Only needs to know which files they are |

Frontend files that matter: `web/app/page.tsx` (landing page), `web/app/board/page.tsx` (the board), `web/lib/supabase.ts` (reads from Supabase).

## Frontend rule

Do not redesign the board or the landing page. Both designs are approved and saved (links in `PLAN.md`). Copy from the saved source.

## Commands and safety

- This is a Windows PC using PowerShell.
- `npm` commands run inside `web`, never at the top of the repo.
- Never commit `.env`, keys, or `node_modules`.
- Commit and push only when Edwin asks.
- Do not sign up for services, create accounts, or change settings on GitHub, Vercel, Supabase or Resend. Tell Edwin what to click.
