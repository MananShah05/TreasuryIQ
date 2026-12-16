import Assistant from "./Assistant";
import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  LayoutDashboard,
  SlidersHorizontal,
  Landmark,
  History,
  MessageSquareText,
  Download,
  RefreshCw,
  Plus,
  ArrowUpDown,
  Search,
  X,
  Wallet,
  CircleDollarSign,
  Scale,
  Waves,
  ArrowRight,
  ChevronRight,
  ArrowUpRight,
  Check,
  RotateCcw,
  Send,
  Activity,
} from "lucide-react";

const fmt = (n) =>
  Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const money = (n) => (n < 0 ? "−" : "") + "₹" + fmt(Math.abs(n)) + "m";
const colors = ["#008d82", "#4b68d8", "#e8a63d", "#ae72cf"];
const pages = [
  ["Overview", LayoutDashboard],
  ["Positions", Landmark],
  ["Stress lab", SlidersHorizontal],
  ["Audit trail", History],
];
async function api(route, data, signal) {
  const r = await fetch("/api/" + route, {
    signal,
    ...(data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {}),
  });
  const body = await r.json();
  if (!r.ok)
    throw Error(
      Array.isArray(body.detail)
        ? body.detail.map((d) => d.loc.at(-1) + " " + d.msg).join(", ")
        : body.detail || "Request failed",
    );
  return body;
}
function Summary({ d }) {
  return (
    <div className="summary">
      {[
        [Wallet, "Total assets", d.assets, money(d.liquid_assets) + " liquid"],
        [
          Landmark,
          "Total liabilities",
          d.liabilities,
          fmt((d.liabilities / d.assets) * 100) + "% of assets",
        ],
        [
          Scale,
          "Net assets",
          d.equity,
          money(d.net_interest_income) + " annual net interest¹",
        ],
        [
          Waves,
          "30-day liquidity",
          d.liquidity_30d,
          d.coverage_proxy == null
            ? "No net outflow"
            : fmt(d.coverage_proxy) + "% coverage¹",
        ],
      ].map(([Icon, name, v, detail]) => (
        <div key={name}>
          <span>
            <Icon />
            {name}
          </span>
          <strong className={v < 0 ? "warn" : ""}>{money(v)}</strong>
          <small>{detail}</small>
        </div>
      ))}
    </div>
  );
}
function Ladder({ base, stress }) {
  const [hover, setHover] = useState(null);
  const [gap, setGap] = useState(false);
  const values = (d) =>
    gap
      ? d.buckets.map((b) => b.gap)
      : [d.liquid_assets, ...d.buckets.map((b) => b.cumulative)];
  const a = values(base),
    b = stress ? values(stress) : [],
    all = [0, ...a, ...b];
  const step = Math.max(
    1,
    Math.ceil((Math.max(...all) - Math.min(...all)) / 4 / 50) * 50,
  );
  const lo = Math.floor(Math.min(...all) / step) * step,
    hi = Math.max(lo + step, Math.ceil(Math.max(...all) / step) * step);
  const y = (v) => (100 * (hi - v)) / (hi - lo),
    x = (i) => (100 * i) / (a.length - 1);
  const points = (arr) => arr.map((v, i) => x(i) + "," + y(v)).join(" ");
  const names = [
    ...(gap ? [] : ["Opening"]),
    ...base.buckets.map((v) => v.bucket.replace(" days", "d")),
  ];
  return (
    <article className="ladder">
      <div className="row">
        <h2>Liquidity ladder</h2>
        <div className="toggle">
          {["Cumulative", "Net flow"].map((t, i) => (
            <button
              key={t}
              aria-pressed={gap === !!i}
              onClick={() => {
                setGap(!!i);
                setHover(null);
              }}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="legend">
        <i />
        Baseline{" "}
        {stress && (
          <>
            <i style={{ background: colors[1] }} />
            Scenario
          </>
        )}
        <small>INR millions</small>
      </div>
      <div className="plot" onMouseLeave={() => setHover(null)}>
        {Array.from(
          { length: Math.round((hi - lo) / step) + 1 },
          (_, i) => lo + i * step,
        ).map((v) => (
          <div
            className={"axis " + (v === 0 ? "zero" : "")}
            key={v}
            style={{ top: y(v) + "%" }}
          >
            <span>{fmt(v)}</span>
          </div>
        ))}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="fill" x2="0" y2="1">
              <stop stopColor="#16b3a1" stopOpacity=".26" />
              <stop offset="1" stopColor="#16b3a1" stopOpacity=".02" />
            </linearGradient>
          </defs>
          <polygon
            points={"0,100 " + points(a) + " 100,100"}
            fill="url(#fill)"
          />
          {[a, b].map(
            (arr, j) =>
              arr.length > 0 && (
                <polyline
                  key={j}
                  points={points(arr)}
                  stroke={colors[j]}
                  fill="none"
                  strokeWidth="2.8"
                  vectorEffect="non-scaling-stroke"
                  strokeLinejoin="round"
                />
              ),
          )}
        </svg>
        {names.map((name, i) => (
          <React.Fragment key={name}>
            {[a, b].map(
              (arr, j) =>
                arr.length > 0 && (
                  <span
                    key={j}
                    className="point"
                    style={{
                      left: x(i) + "%",
                      top: y(arr[i]) + "%",
                      borderColor: colors[j],
                    }}
                  />
                ),
            )}
            <button
              className="hit"
              aria-label={
                name +
                " baseline " +
                money(a[i]) +
                (stress ? " scenario " + money(b[i]) : "")
              }
              style={{ left: x(i) + "%" }}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              onClick={() => setHover(i)}
            >
              <span>{name}</span>
              {hover === i && (
                <b
                  style={{
                    left: i === 0 ? "50%" : "auto",
                    right: i === a.length - 1 ? "50%" : "auto",
                  }}
                >
                  {name}
                  <br />
                  Base {money(a[i])}
                  {stress && (
                    <>
                      <br />
                      Test {money(b[i])}
                    </>
                  )}
                </b>
              )}
            </button>
          </React.Fragment>
        ))}
      </div>
    </article>
  );
}
function Exposure({ d, filter }) {
  const [index, setIndex] = useState(null);
  const total = d.fx.reduce((s, v) => s + Math.abs(v.exposure), 0);
  let p = 0;
  const gradient = d.fx
    .map(({ exposure }, i) => {
      const start = p;
      p += (Math.abs(exposure) / (total || 1)) * 100;
      return colors[i] + " " + start + "% " + p + "%";
    })
    .join(",");
  const active = d.fx[index];
  return (
    <article>
      <h2>Currency exposure</h2>
      <p>Share of absolute net exposure</p>
      <div
        className="ring"
        style={{
          background: total ? "conic-gradient(" + gradient + ")" : "#eee",
        }}
      >
        <div>
          <small>{active?.currency || "Net total"}</small>
          <strong>{money(active?.exposure ?? d.equity)}</strong>
        </div>
      </div>
      {d.fx.map(({ currency, exposure }, i) => (
        <button
          className="currency"
          key={currency}
          onMouseEnter={() => setIndex(i)}
          onMouseLeave={() => setIndex(null)}
          onFocus={() => setIndex(i)}
          onBlur={() => setIndex(null)}
          onClick={() => filter(currency)}
        >
          <i style={{ background: colors[i] }} />
          {currency}
          <small>{fmt((Math.abs(exposure) / (total || 1)) * 100)}%</small>
          <b>{money(exposure)}</b>
          <ChevronRight />
        </button>
      ))}
    </article>
  );
}
function Positions({ rows, initial, add, compact, go }) {
  const [query, set] = useState(initial),
    [side, choose] = useState(""),
    [sort, order] = useState(["amount", -1]);
  const [key, dir] = sort;
  const visible = rows
    .filter(
      (p) =>
        (!side || side === p.side) &&
        (p.name + " " + p.currency)
          .toLowerCase()
          .includes(query.toLowerCase().trim()),
    )
    .sort(
      (a, b) =>
        dir *
        (typeof a[key] === "string"
          ? a[key].localeCompare(b[key])
          : a[key] - b[key]),
    );
  return (
    <article>
      <div className="row">
        <h2>
          {compact ? "Largest positions" : "Balance sheet"}{" "}
          <em>{visible.length}</em>
        </h2>
        {compact ? (
          <button className="link" onClick={go}>
            View all <ArrowRight />
          </button>
        ) : (
          <button className="primary" onClick={add}>
            <Plus />
            Add position
          </button>
        )}
      </div>
      {!compact && (
        <div className="tools">
          <label className="search">
            <Search />
            <input
              placeholder="Search name or currency"
              aria-label="Search positions"
              value={query}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <select
            aria-label="Side"
            value={side}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">All positions</option>
            <option value="asset">Assets</option>
            <option value="liability">Liabilities</option>
          </select>
        </div>
      )}
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {Object.entries({
                name: "Position",
                side: "Side",
                currency: "CCY",
                amount: "Amount",
                rate: "Rate",
                maturity: "Maturity",
                duration: "Duration",
              }).map(([k, label]) => (
                <th key={k}>
                  <button onClick={() => order([k, k === key ? -dir : 1])}>
                    {label}
                    {key === k ? dir === 1 ? " ↑" : " ↓" : <ArrowUpDown />}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.slice(0, compact ? 5 : visible.length).map((p) => (
              <tr key={p.id}>
                <td>
                  <b>{p.name}</b>
                </td>
                <td>
                  <span className={p.side}>{p.side}</span>
                </td>
                <td>{p.currency}</td>
                <td>
                  <b>{money(p.amount)}</b>
                </td>
                <td>{fmt(p.rate)}%</td>
                <td>{p.maturity}d</td>
                <td>{fmt(p.duration)}y</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!visible.length && (
        <p>No matching positions. Try another name or filter.</p>
      )}
    </article>
  );
}
const presets = {
  "Rate hike": [200, 15, -5],
  "Deposit flight": [0, 35, 0],
  "Rate cut": [-100, 0, 10],
  Baseline: [0, 0, 0],
};
function Lab({ base, reload }) {
  const [values, set] = useState(presets["Rate hike"]),
    [result, show] = useState(null),
    [error, fail] = useState(""),
    [busy, lock] = useState(false),
    [saved, mark] = useState(false);
  const [rate_bps, withdrawal_pct, fx_pct] = values;
  const data = { rate_bps, withdrawal_pct, fx_pct };
  useEffect(() => {
    const c = new AbortController();
    show(null);
    fail("");
    mark(false);
    const timer = setTimeout(
      () =>
        api("scenario/preview", data, c.signal)
          .then(show)
          .catch((e) => {
            if (!c.signal.aborted) fail(e.message);
          }),
      180,
    );
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [values, base]);
  async function save() {
    lock(true);
    try {
      show(await api("scenario", data));
      mark(true);
      await reload();
    } catch (e) {
      fail(e.message);
    } finally {
      lock(false);
    }
  }
  return (
    <div className="split lab">
      <article>
        <h2>Scenario inputs</h2>
        <p>Adjust assumptions to preview the impact.</p>
        <fieldset disabled={busy}>
          <div className="presets">
            {Object.entries(presets).map(([name, v]) => (
              <button
                key={name}
                aria-pressed={String(v) === String(values)}
                onClick={() => set(v)}
              >
                {name}
              </button>
            ))}
          </div>
          {["Interest rate shock", "Deposit runoff", "FX shock"].map(
            (label, i) => (
              <label className="slider" key={label}>
                <span className="row">
                  {label}
                  <b>
                    {i !== 1 && values[i] > 0 ? "+" : ""}
                    {values[i]}
                    {i ? "%" : " bps"}
                  </b>
                </span>
                <input
                  type="range"
                  min={[-1000, 0, -99][i]}
                  max={i ? 100 : 1000}
                  step={i ? 1 : 5}
                  value={values[i]}
                  onChange={(e) =>
                    set(
                      values.map((v, j) =>
                        i === j ? Number(e.target.value) : v,
                      ),
                    )
                  }
                />
              </label>
            ),
          )}
          <button
            className="primary wide"
            disabled={!result || saved}
            onClick={save}
          >
            <Check />
            {saved
              ? "Saved to audit trail"
              : busy
                ? "Saving…"
                : "Save scenario"}
          </button>
        </fieldset>
        {error && <p role="alert">{error}</p>}
      </article>
      <div className="stack">
        <Ladder base={base} stress={result} />
        <article aria-live="polite">
          {result ? (
            <>
              <h2>
                {result.liquidity_30d < 0
                  ? "30-day funding shortfall"
                  : "30-day liquidity surplus"}
              </h2>
              <p>
                {money(result.liquidity_30d - base.liquidity_30d)} change from
                baseline
              </p>
              <div className="metrics">
                {[
                  ["30-day balance", result.liquidity_30d],
                  ["Rate impact", result.rate_impact],
                  ["FX impact", result.fx_impact],
                  ["Deposit runoff¹", result.deposit_withdrawals],
                ].map(([l, v]) => (
                  <div key={l}>
                    <small>{l}</small>
                    <b className={v < 0 ? "negative" : ""}>{money(v)}</b>
                  </div>
                ))}
              </div>
              <p>
                ¹ Runoff covers all deposits. Only deposits due after 30 days
                move into the first bucket.
              </p>
            </>
          ) : (
            "Calculating preview…"
          )}
        </article>
      </div>
    </div>
  );
}
function PositionDialog({ close, refresh }) {
  const ref = useRef(null),
    [busy, lock] = useState(false),
    [error, fail] = useState(""),
    [side, set] = useState("asset");

  useEffect(() => {
    ref.current.showModal();
  }, []);
  async function submit(e) {
    e.preventDefault();
    lock(true);
    fail("");

    const data = Object.fromEntries(new FormData(e.target));
    try {
      for (const key of ["amount", "rate", "maturity", "duration"])
        data[key] = Number(data[key]);
      data.liquid = data.liquid === "on";
      await api("positions", data);
      close();
      await refresh();
    } catch (e) {
      fail(e.message);
    } finally {
      lock(false);
    }
  }
  return (
    <dialog
      ref={ref}
      onCancel={(e) => (busy ? e.preventDefault() : close())}
      aria-labelledby="title"
    >
      <div className="row">
        <h2 id="title">Add position</h2>
        <button disabled={busy} aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      <form onSubmit={submit}>
        <label>
          Position name
          <input name="name" maxLength="100" pattern=".*\S.*" required />
        </label>
        <div className="fields">
          <label>
            Side
            <select
              name="side"
              value={side}
              onChange={(e) => set(e.target.value)}
            >
              <option value="asset">Asset</option>
              <option value="liability">Liability</option>
            </select>
          </label>
          <label>
            Currency
            <select name="currency">
              {["INR", "USD", "EUR", "GBP"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          {Object.entries({
            amount: "INR equivalent (m)",
            rate: "Annual rate (%)",
            maturity: "Maturity (days)",
            duration: "Duration (years)",
          }).map(([k, l]) => (
            <label key={k}>
              {l}
              <input
                type="number"
                name={k}
                required
                min={k === "amount" ? 0.000001 : 0}
                max={{ rate: 100, maturity: 36500, duration: 100 }[k]}
                step={k === "maturity" ? 1 : "any"}
              />
            </label>
          ))}
        </div>
        {side === "asset" && (
          <label>
            <input type="checkbox" name="liquid" /> Liquid asset
          </label>
        )}

        {error && <p role="alert">{error}</p>}
        <button className="primary wide" disabled={busy}>
          <Send />
          {busy ? "Submitting…" : "Save position"}
        </button>
      </form>
    </dialog>
  );
}
function Audit({ logs }) {
  return (
    <article>
      <h2>Recent activity</h2>
      <p>Latest 100 entries · Local time</p>
      {!logs.length && <p>Save a scenario or add a position to see it here.</p>}
      {logs.map((l) => {
        const d = JSON.parse(l.details),
          s = d.inputs;
        return (
          <div className="log" key={l.id}>
            <Activity />
            <div>
              <b>{s ? "Scenario run" : "Position added"}</b>
              <p>
                {s
                  ? s.rate_bps +
                    " bps · " +
                    s.withdrawal_pct +
                    "% runoff · " +
                    s.fx_pct +
                    "% FX · 30-day balance " +
                    money(d.liquidity_30d) +
                    " · Rate impact " +
                    money(d.rate_impact)
                  : d.name +
                    " · " +
                    d.side +
                    " · " +
                    d.currency +
                    " · " +
                    money(d.amount)}
              </p>
            </div>
            <small>{new Date(l.timestamp).toLocaleString()}</small>
          </div>
        );
      })}
    </article>
  );
}
function App() {
  const [page, select] = useState(0),
    [filter, setFilter] = useState(""),
    [modal, open] = useState(""),
    [state, update] = useState(null),
    [logs, setLogs] = useState([]),
    [error, fail] = useState(""),
    [loading, load] = useState(false);
  const reload = () => api("audit").then(setLogs);
  async function refresh() {
    load(true);
    fail("");
    try {
      const [d, rows] = await Promise.all([
        api("dashboard"),
        api("positions"),
        reload(),
      ]);
      update({
        d,
        rows,
        time: new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      });
    } catch (e) {
      fail(e.message);
    } finally {
      load(false);
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  function go(i, q = "") {
    select(i);
    setFilter(q);
    window.scrollTo(0, 0);
  }
  const { d, rows, time } = state || {};
  return (
    <>
      <header>
        <div className="wrap top">
          <div className="brand">
            <Layers />
            Treasury<span>IQ</span>
          </div>
          <nav>
            {pages.map(([label, Icon], i) => (
              <button
                key={label}
                aria-current={page === i ? "page" : undefined}
                onClick={() => go(i)}
              >
                <Icon />
                {label}
              </button>
            ))}
          </nav>
          <button className="assistant" onClick={() => open("ask")}>
            <MessageSquareText />
            Assistant
          </button>
        </div>
      </header>
      <main key={page} className="wrap stack">
        <div className="row heading">
          <div>
            <div className="eyebrow">
              <i />
              Simulation workspace
            </div>
            <h1>
              {
                ["Treasury overview", "Positions", "Stress lab", "Audit trail"][
                  page
                ]
              }
            </h1>
          </div>
          <div className="tools">
            <small>{loading ? "Refreshing…" : time && "Updated " + time}</small>
            <button
              aria-label="Refresh data"
              disabled={loading}
              onClick={refresh}
            >
              <RefreshCw />
            </button>
            <a href="/api/export">
              <Download />
              Export CSV
            </a>
            {page === 0 && (
              <button className="primary" onClick={() => go(2)}>
                Stress test <ArrowUpRight />
              </button>
            )}
          </div>
        </div>
        {error && <p role="alert">{error} · Use refresh to retry.</p>}
        {d && (
          <>
            {page < 2 && <Summary d={d} />}
            {page === 0 && (
              <div className="split">
                <Ladder base={d} />
                <Exposure d={d} filter={(c) => go(1, c)} />
              </div>
            )}
            {page < 2 && (
              <Positions
                key={page + filter}
                initial={filter}
                rows={rows}
                compact={page === 0}
                go={() => go(1)}
                add={() => open("add")}
              />
            )}
            {page === 2 && <Lab base={d} reload={reload} />}
            {page === 3 && <Audit logs={logs} />}
          </>
        )}
        <footer>
          Demo data · INR millions · ¹ Interest and coverage are estimates for
          educational use. <a href="/docs">API docs ↗</a>
        </footer>
      </main>
      {modal === "ask" && (
        <Assistant api={api} close={() => open("")} reload={reload} />
      )}
      {modal === "add" && (
        <PositionDialog
          close={() => open("")}
          refresh={() => {
            go(1);
            return refresh();
          }}
        />
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
