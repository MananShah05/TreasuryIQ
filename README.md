# TreasuryIQ

Independent educational treasury intelligence prototype inspired by enterprise banking workflows. Not affiliated with Oracle or a replica of any proprietary product.

## Run locally (Windows, macOS, Linux)

Requires Python 3.10+.

```bash
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn app:app --reload
```

Open http://localhost:8000. Interactive API documentation: http://localhost:8000/docs. Synthetic positions are seeded automatically. Delete treasury.db while the server is stopped to reset the demo.

Docker alternative: `docker build -t treasuryiq .` then `docker run --rm -p 8000:8000 -v treasuryiq-data:/data treasuryiq`.

## React frontend

FastAPI serves the compiled React dashboard from `static/`. On Windows with the virtual environment installed, double-click `Start-TreasuryIQ.cmd`. Restart any older server to load the new preview endpoint.

The checked-in bundle runs without Node or a CDN. For development, install Node.js, run `npm install` in the project root, edit `frontend/main.jsx`, then run `npm run build` and refresh. CSS lives in `static/style.css`.

Select a currency in Overview to filter Positions. Stress lab sends debounced requests to `POST /api/scenario/preview` without changing the audit trail. Save scenario records a run through `POST /api/scenario`. Assistant queries also record a run.

## Implemented modules

- Balance sheet dashboard, assets, liabilities, net assets and annual net interest proxy.
- Contractual maturity ladder and 30-day liquidity coverage proxy.
- Interest-rate duration sensitivity, foreign-currency translation and accelerated deposit runoff scenarios.
- Position entry with input validation, CSV export, persistent audit trail.
- Natural-language scenario assistant using a constrained rule parser, not an LLM. Try `Rates +200 bps, withdrawals 15%, FX -5%`.
- REST API and generated OpenAPI documentation.

## Architecture

```mermaid
flowchart TD
 UI[React 19 dashboard] --> API[FastAPI REST endpoints]
 API --> V[Pydantic validation]
 V --> E[Deterministic treasury calculation engine]
 V --> DB[(SQLite positions and audit)]
 E --> DB
 Q[Rule-based query parser] --> E
```

## Data and methodology

All amounts are synthetic INR-equivalent millions, including foreign-currency positions. Rate is annual percent, maturity is days and duration is modified duration in years. The simplified model uses principal-only contractual maturity flows; it does not forecast coupon schedules, behavioral cash flows or stochastic market paths.

- Net assets = assets minus liabilities.
- Annual interest proxy = sum(asset amount × rate) minus sum(liability amount × rate).
- Duration valuation impact = sum(-signed position value × duration × rate shock / 10,000). This is a first-order approximation, not a full repricing model.
- FX translation impact = net non-INR exposure × common FX shock. Positive shock means foreign currency strengthens against INR.
- Liquidity ladder = initial liquid asset stock + cumulative contractual inflows minus outflows. Liquid assets are excluded from maturity inflows to avoid double counting. Deposit runoff accelerates a percentage of deposits maturing after 30 days into the first bucket; demand deposits are already fully included there. Deposit runoff assumption shown includes all deposits, including demand deposits already due.
- Coverage proxy = liquid stock / positive 30-day net outflow × 100. This is NOT Basel III LCR; no regulatory haircuts, inflow caps or eligibility rules are modeled.
- FX translation is applied before duration sensitivity; rate and FX impacts are shown separately, not added to liquidity.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | /api/dashboard | Baseline metrics |
| GET/POST | /api/positions | List/add positions |
| POST | /api/scenario | Run validated shocks |
| POST | /api/copilot | Parse supported natural-language scenarios |
| GET | /api/audit | Recent audit events |
| GET | /api/export | Position CSV |

## Tests

```bash
pip install httpx
python -m unittest discover -s tests -v
```

Five automated tests cover baseline totals, shock behavior, API validation, assistant parsing/audit and CSV export. The tests use a temporary database.

## Oracle migration and limitations

`oracle/schema.sql` contains an optional Oracle table and PL/SQL duration-shock procedure. It is illustrative, not tested on Oracle Database or connected to the application. The running stack is Python/FastAPI/SQLite/React 19. Java/Spring Boot, Next.js, SOAP/XML integration, LLM agents, authentication, production security, true forecasting and regulatory calculations are future work. Do not expose this demo to untrusted networks; it has no authentication. Audit records are not tamper-proof. Monetary calculations use floating point for simulation, not ledger accounting.

## Resume wording (after running and understanding the project)

**TreasuryIQ — Bank Treasury & Risk Intelligence Platform** | Python, FastAPI, SQL, React, Docker
- Built a synthetic bank balance-sheet analytics prototype with maturity-gap analysis, liquidity monitoring, duration-based interest-rate sensitivity and FX stress testing.
- Implemented validated REST APIs, a rule-based scenario query assistant, persistent audit logs and CSV reporting.

## Interview demonstration

1. Explain why bank treasury differs from investment portfolio analytics.
2. Show baseline assets, liabilities and the maturity ladder.
3. Run +200 bps, 15% deposit runoff and -5% FX shocks; explain each calculation and why deposit acceleration affects liquidity.
4. Repeat through the query assistant and inspect the audit trail.
5. Discuss limitations and how Oracle SQL/PLSQL, role-based access and production-grade models could extend the prototype.
