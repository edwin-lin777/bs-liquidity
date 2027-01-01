import type { CSSProperties } from "react";
import Link from "next/link";
import LandingMotion from "./LandingMotion";
import "./landing.css";

const GITHUB_URL = "https://github.com/edwin-lin777/bs-liquidity";

function Mark({ ink, water }: { ink: string; water: string }) {
  return (
    <svg viewBox="0 0 48 48" width="32" height="32" aria-hidden="true">
      <path
        d="M24 17.5C21 11.5 13 7.5 4.5 8.5C7 16.5 14 22.5 20.5 24C20.5 28.5 19 32.5 16.5 36H31.5C29 32.5 27.5 28.5 27.5 24C34 22.5 41 16.5 43.5 8.5C35 7.5 27 11.5 24 17.5ZM16.5 36H31.5L32 42H16Z"
        fill={ink}
        stroke={ink}
        strokeWidth="1.6"
        strokeLinejoin="round"
        transform="translate(24 36) scale(.42) rotate(-12) translate(-24 -36)"
      />
      <path d="M10.53 34.5A14 14 0 0 0 37.47 34.5Z" fill={water} />
      <path
        d="M28.5 14.95C28.13 16.07 27 16.98 27 17.95A1.5 1.5 0 0 0 30 17.95C30 16.98 28.88 16.07 28.5 14.95Z"
        fill={water}
        transform="rotate(-20 28.5 17.8)"
      />
      <path
        d="M24 2.7C20.5 13.2 10 21.6 10 30.7A14 14 0 0 0 38 30.7C38 21.6 27.5 13.2 24 2.7Z"
        fill="none"
        stroke={ink}
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// The hero's picture of an inbox holding the new-levels emails. Sample data, worded the way job/emails.py words it.
const INBOX_NEW = [
  ["NQ", "1H", "EQH"],
  ["EURUSD", "4H", "EQH"],
  ["SI", "4H", "EQL"],
] as const;
const INBOX_OLDER = [
  ["Yesterday", "New level: GC 15m EQL", "GC 15m EQL 2,651.4 −8 ticks score 72"],
  ["Mon", "2 new levels: ES, GBPUSD", "ES 4H EQL 5,862.25 −31 handles score 74; GBPUSD 1H EQH 1.29650 +22 pips score 71"],
] as const;

// The cards stack as you scroll. --i is each card's place in the stack.
const place = (i: number) => ({ "--i": i }) as CSSProperties;

export default function Home() {
  return (
    <div className="lp">
      <div id="load" aria-hidden="true">
        <div className="mark">
          <Mark ink="#1c2024" water="#0090ff" />
        </div>
      </div>
      <div className="gauge" aria-hidden="true" />
      <canvas id="swim" aria-hidden="true" />

      <header className="nav">
        <div className="wrap">
          <a className="brand" href="#top">
            <Mark ink="#ffffff" water="#5aa2f5" />
            BS Liquidity
          </a>
          <nav className="links">
            <a href="#levels">Above and below</a>
            <a href="#markets">Markets</a>
            <a href="#features">Features</a>
          </nav>
          <div className="acts">
            <a className="btn ghost sm" href={GITHUB_URL} target="_blank" rel="noopener">
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <path
                  d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-3-5.4 3 1.1-6-4.5-4.2 6.1-.8z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                />
              </svg>
              Star on GitHub
            </a>
            <Link className="btn white sm" href="/board">
              Open the board
            </Link>
          </div>
        </div>
      </header>

      <section className="hero" id="top">
        <canvas id="pic" aria-hidden="true" />
        <canvas id="sea" aria-hidden="true" />
        <div className="wrap">
          <h1 className="nm in d1">Equal highs and lows</h1>
          <p className="cap in d2">25 markets, five timeframes, one page</p>
          <div className="cta in d3">
            <Link className="btn" href="/board">
              Open the board
            </Link>
          </div>
          <div className="wl in d3">
            <p className="up">
              <b>Buyside</b>
              <span>stops above equal highs</span>
            </p>
            <p className="px">
              <i>NQ 1H</i>21,467.75
            </p>
            <p className="dn">
              <b>Sellside</b>
              <span>stops below equal lows</span>
            </p>
          </div>
          <div
            className="mail in d3"
            role="img"
            aria-label="An inbox with an unread email from BS Liquidity: 3 new levels on NQ, EURUSD and SI"
          >
            <div className="mbar">
              <i />
              <i />
              <i />
              <b>Inbox</b>
              <span>1 new</span>
            </div>
            <div className="mrow new">
              <span className="mav">
                <Mark ink="#ffffff" water="#ffffff" />
              </span>
              <div className="mtx">
                <div className="mtop">
                  <b>BS Liquidity</b>
                  <span>now</span>
                </div>
                <div className="msj">3 new levels: NQ, EURUSD, SI</div>
                <div className="mpv">
                  NQ 1H EQH 21,612.50 +145 handles score 81; EURUSD 4H EQH 1.08420 +17 pips score 76 and 1 more
                </div>
                <div className="mlv">
                  {INBOX_NEW.map(([market, timeframe, side]) => (
                    <span key={market}>
                      <b>{market}</b>
                      {timeframe}
                      <em className={side === "EQH" ? "hi" : "lo"}>{side}</em>
                    </span>
                  ))}
                </div>
              </div>
            </div>
            {INBOX_OLDER.map(([when, subject, preview]) => (
              <div className="mrow" key={when}>
                <span className="mav">
                  <Mark ink="#ffffff" water="#ffffff" />
                </span>
                <div className="mtx">
                  <div className="mtop">
                    <b>BS Liquidity</b>
                    <span>{when}</span>
                  </div>
                  <div className="mpv">
                    <span className="msj">{subject}</span>
                    {preview}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="lv">
        <div className="bgw">
          <canvas id="cdl" aria-hidden="true" />
        </div>
        <section className="wrap dive" id="levels">
          <div className="stick">
            <div className="shell">
              <div
                className="card"
                id="ladder"
                data-step="1"
                role="img"
                aria-label="Levels around the current NQ price: three equal highs above and three equal lows below"
              >
                <div className="lhead">
                  <b>NQ</b>
                  <span className="mono mut">1h</span>
                  <span className="grow" />
                  <span className="mono mut">levels near price</span>
                </div>
                <div className="lrows">
                  <div className="lr hi o1">
                    <span className="mono px">21,705.00</span>
                    <span className="chip hi">EQH</span>
                    <span className="dots"><i /><i /></span>
                    <span className="mono mut dist">+237.25</span>
                  </div>
                  <div className="lr hi o2">
                    <span className="mono px">21,612.50</span>
                    <span className="chip hi">EQH</span>
                    <span className="dots"><i /><i /></span>
                    <span className="mono mut dist">+144.75</span>
                  </div>
                  <div className="lr hi o3">
                    <span className="mono px">21,480.25</span>
                    <span className="chip hi">EQH</span>
                    <span className="dots"><i /><i /><i /></span>
                    <span className="mono mut dist">+12.50</span>
                  </div>
                  <div className="lr now o4">
                    <span className="mono px">
                      <span className="p1">21,467.75</span>
                      <span className="p3">21,396.25</span>
                    </span>
                    <span className="nowline" />
                    <span className="mono">price</span>
                  </div>
                  <div className="lr lo sw o5">
                    <span className="mono px">21,402.50</span>
                    <span className="chip lo">EQL</span>
                    <span className="dots"><i /><i /></span>
                    <span className="mono mut">
                      <span className="dist">-65.25</span>
                      <span className="swl">swept</span>
                    </span>
                  </div>
                  <div className="lr lo o6">
                    <span className="mono px">21,318.00</span>
                    <span className="chip lo">EQL</span>
                    <span className="dots"><i /><i /><i /></span>
                    <span className="mono mut dist">-149.75</span>
                  </div>
                  <div className="lr lo o7">
                    <span className="mono px">21,244.75</span>
                    <span className="chip lo">EQL</span>
                    <span className="dots"><i /><i /></span>
                    <span className="mono mut dist">-223.00</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="steps">
            <div className="step on" data-s="1">
              <h2>Equal highs</h2>
              <p className="mut">Buy stops sit above them.</p>
            </div>
            <div className="step" data-s="2">
              <h2>Equal lows</h2>
              <p className="mut">Sell stops sit below them.</p>
            </div>
            <div className="step" data-s="3">
              <h2>Swept</h2>
              <p className="mut">Price took the level, so it comes off the list.</p>
            </div>
          </div>
        </section>
      </div>

      <section className="mk" id="markets" aria-label="Markets covered">
        <p className="sr">
          Forex: EURUSD, GBPUSD, USDJPY, USDCHF, AUDUSD, USDCAD, NZDUSD. Crosses: EURGBP, EURJPY, GBPJPY, AUDJPY,
          EURAUD, CADJPY. Indices: NQ, ES, YM, RTY, FDAX. Commodities: gold, silver, crude oil, natural gas. Crypto:
          Bitcoin, Ether, Solana.
        </p>
        <div className="wrap">
          <p className="eye">25 markets</p>
          <div className="tick" aria-hidden="true">
            <div className="track" id="tk1" data-speed="46" />
          </div>
        </div>
      </section>

      <section className="feat" id="features">
        <div className="wrap">
          <div className="fhead">
            <h2>On the board</h2>
            <div className="picks" role="group" aria-label="Jump to a feature">
              <button type="button" aria-pressed="false">Tolerance</button>
              <button type="button" aria-pressed="false">Search</button>
              <button type="button" aria-pressed="false">Status</button>
              <button type="button" aria-pressed="false">Chart</button>
            </div>
          </div>
          <div className="pile" id="pile">
            <div className="ps" style={place(0)}>
              <article className="glow fc">
                <div className="hd">
                  <span className="no">01</span>
                  <h3 id="tolh">3 touches line up</h3>
                </div>
                <div className="demo">
                  <div className="tol" id="tol" aria-hidden="true">
                    <div className="bandz" />
                    <div className="lvl" />
                  </div>
                  <div className="ctl">
                    <label htmlFor="tolr">Tolerance</label>
                    <input id="tolr" type="range" min="1" max="10" step="1" defaultValue="4" />
                    <output id="tolo" htmlFor="tolr">± 4 pips</output>
                  </div>
                </div>
                <p>The board sets the ± for each market. Drag to see what it does.</p>
                <i className="veil" />
              </article>
            </div>
            <div className="ps" style={place(1)}>
              <article className="glow fc">
                <div className="hd">
                  <span className="no">02</span>
                  <h3>Search</h3>
                </div>
                <div className="demo">
                  <div className="ask" role="img" aria-label="Search box cycling through example searches">
                    <span id="type" />
                    <span className="caret" />
                  </div>
                  <div className="hits" id="hits" aria-hidden="true" />
                </div>
                <p>Type a symbol to see only that market.</p>
                <i className="veil" />
              </article>
            </div>
            <div className="ps" style={place(2)}>
              <article className="glow fc">
                <div className="hd">
                  <span className="no">03</span>
                  <h3>Status</h3>
                </div>
                <div className="demo" id="status">
                  <div className="st">
                    <b>NQ <span className="mono tf">1h</span></b>
                    <span className="mono">21,480.25</span>
                    <span className="pill">untouched</span>
                  </div>
                  <div className="st">
                    <b>EURUSD <span className="mono tf">4h</span></b>
                    <span className="mono">1.0842</span>
                    <span className="pill">untouched</span>
                  </div>
                  <div className="st">
                    <b>GC <span className="mono tf">15m</span></b>
                    <span className="mono">2,651.4</span>
                    <span className="pill">untouched</span>
                  </div>
                </div>
                <p>Each level is tracked as untouched, tapped or swept. The board lists untouched and tapped ones.</p>
                <i className="veil" />
              </article>
            </div>
            <div className="ps" style={place(3)}>
              <article className="glow fc">
                <div className="hd">
                  <span className="no">04</span>
                  <h3>Chart</h3>
                </div>
                <div className="demo">
                  <svg className="mini" id="mini" role="img" aria-label="A small chart with a line across three equal highs" />
                  <div className="jump">
                    <div className="lv">
                      <b>NQ <span className="mono tf" style={{ fontWeight: 400, color: "#a9b8cf" }}>1h EQH</span></b>
                      <span className="mono">21,480.25</span>
                    </div>
                    <button type="button" id="copy">Copy level</button>
                    <button type="button">Open chart</button>
                  </div>
                </div>
                <p>Copy the level or open it in TradingView.</p>
                <i className="veil" />
              </article>
            </div>
            <div className="pend" />
          </div>
        </div>
      </section>

      <section className="floor" id="cta">
        <canvas id="bedpic" aria-hidden="true" />
        <canvas id="bed" aria-hidden="true" />
        <div className="wrap">
          <h2 className="rv">BS Liquidity</h2>
          <div className="cta rv" style={{ justifyContent: "center" }}>
            <Link className="btn white" href="/board">
              Open the board
            </Link>
            <a className="btn ghost" href={GITHUB_URL} target="_blank" rel="noopener">
              Star on GitHub
            </a>
          </div>
          <p className="mono rv" style={{ fontSize: 12, letterSpacing: ".04em", color: "var(--soft)" }}>
            Free and open source
          </p>
        </div>
      </section>
      <footer style={{ background: "var(--deep)", color: "#fff" }}>
        <div className="wrap foot">
          <span style={{ fontWeight: 600 }}>BS Liquidity</span>
          <span className="mono" style={{ display: "flex", gap: 18, fontSize: 12, color: "var(--soft)" }}>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </span>
          <span className="mono" style={{ fontSize: 12, color: "var(--soft)" }}>
            Sample data shown
          </span>
        </div>
      </footer>

      <LandingMotion />
    </div>
  );
}
