import React, { useEffect, useRef, useState } from "react";
import {
  X,
  MessageSquareText,
  ArrowRight,
  LoaderCircle,
  CircleCheck,
  TriangleAlert,
  ChevronDown,
  History,
  Equal,
} from "lucide-react";

const examples = {
  "Combined shock": "Rates +200 bps, withdrawals 15%, FX -5%",
  "Deposit run": "Withdrawals 35%",
  "Rate cut": "Rates -100 bps",
  Baseline: "Liquidity summary",
};
const number = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
function amount(value, sign = false) {
  const prefix = value < 0 ? "−" : sign && value > 0 ? "+" : "";
  const n = Math.abs(value);
  return (
    prefix +
    "₹" +
    (n > 0 && n < 0.01 ? number.format(n * 1e6) : number.format(n) + "m")
  );
}

export function Analysis({ data }) {
  const { inputs, result } = data;
  const { inflow, outflow } = result.buckets[0];
  const cash = result.liquidity_30d;
  const short = cash < 0;
  const Icon = short ? TriangleAlert : cash > 0 ? CircleCheck : Equal;
  const label = short
    ? "Funding shortfall"
    : cash > 0
      ? "Cash surplus"
      : "Break-even";
  const signed = (n) => (n > 0 ? "+" : "") + n;
  return (
    <section className="analysis" aria-label="Scenario results">
      <div
        className={"finding " + (short ? "short" : cash === 0 ? "even" : "")}
      >
        <div className="finding-heading">
          <Icon />
          {label} over 30 days
        </div>
        <strong>{amount(Math.abs(cash))}</strong>
        <p>
          {short
            ? "Payments due exceed available cash and incoming funds."
            : cash > 0
              ? "This much cash remains after all modeled payments."
              : "Available funds cover payments with no cash left over."}
        </p>
        <details>
          <summary>
            How this is calculated <ChevronDown />
          </summary>
          <dl>
            <div>
              <dt>Liquid assets</dt>
              <dd>{amount(result.liquid_assets)}</dd>
            </div>
            <div>
              <dt>Incoming cash</dt>
              <dd>{amount(inflow, true)}</dd>
            </div>
            <div>
              <dt>Payments due</dt>
              <dd>{amount(-outflow, true)}</dd>
            </div>
            <div>
              <dt>Closing balance</dt>
              <dd>{amount(cash)}</dd>
            </div>
          </dl>
        </details>
      </div>
      <div className="valuation">
        <h3>Estimated change in value</h3>
        <dl>
          <div>
            <dt>
              Interest rates <small>{signed(inputs.rate_bps)} bps</small>
            </dt>
            <dd>{amount(result.rate_impact, true)}</dd>
          </div>
          <div>
            <dt>
              Foreign exchange <small>{signed(inputs.fx_pct)}%</small>
            </dt>
            <dd>{amount(result.fx_impact, true)}</dd>
          </div>
        </dl>
        <p>
          These estimates measure changes in value. Don’t add them to the cash
          balance.
        </p>
      </div>
      <div className="assumptions">
        Deposit withdrawals modeled at {inputs.withdrawal_pct}%. ₹1m = ₹10 lakh.
        100 bps = 1 percentage point.
      </div>
    </section>
  );
}

export default function Assistant({ api, close, reload }) {
  const dialog = useRef(null);
  const [question, setQuestion] = useState(examples["Combined shock"]);
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  function edit(next) {
    setQuestion(next);
    setData(null);
    setError("");
  }
  async function submit(e) {
    e.preventDefault();
    if (!question.trim() || busy || data) return;
    setBusy(true);
    setError("");
    try {
      setData(await api("copilot", { question }));
      try {
        await reload();
      } catch {
        setError(
          "Analysis saved. Refresh the dashboard to update the audit trail.",
        );
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      className="assistant-panel"
      ref={dialog}
      aria-labelledby="assistant-title"
      onCancel={close}
    >
      <div className="panel-head">
        <span>
          <MessageSquareText />
        </span>
        <h2 id="assistant-title">Treasury assistant</h2>
        <button onClick={close} aria-label="Close assistant">
          <X />
        </button>
      </div>
      <div className="panel-body">
        <form onSubmit={submit}>
          <label htmlFor="scenario-text">What would you like to test?</label>
          <div className="prompt">
            <input
              id="scenario-text"
              value={question}
              disabled={busy}
              onChange={(e) => edit(e.target.value)}
              required
              placeholder="Try withdrawals 25%"
            />
            <button
              className="primary"
              disabled={busy || !question.trim() || !!data}
            >
              {busy ? (
                <>
                  <LoaderCircle className="spin" />
                  Analyzing
                </>
              ) : data ? (
                <>
                  <CircleCheck />
                  Analyzed
                </>
              ) : (
                <>
                  Analyze <ArrowRight />
                </>
              )}
            </button>
          </div>
          <div className="examples">
            {Object.entries(examples).map(([name, text]) => (
              <button
                type="button"
                disabled={busy}
                key={name}
                aria-pressed={question === text}
                onClick={() => edit(text)}
              >
                {name}
              </button>
            ))}
          </div>
        </form>
        {error && <p role="alert">{error}</p>}
        <div aria-live="polite" aria-busy={busy}>
          {data ? (
            <Analysis data={data} />
          ) : (
            <p className="guide">
              Choose an example or enter changes to interest rates, deposit
              withdrawals or foreign exchange (FX).
            </p>
          )}
        </div>
      </div>
      <div className="panel-foot">
        <History />
        Rule-based simulation · Each analysis is saved to the audit trail.
      </div>
    </dialog>
  );
}
