from pathlib import Path
import sqlite3, json, os, re, csv, io, tempfile
from contextlib import contextmanager
from datetime import datetime, timezone
from fastapi import FastAPI, HTTPException, Query, Body
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
ROOT=Path(__file__).parent
DB=Path(os.environ.get('TREASURY_DB',str(Path(tempfile.gettempdir())/'treasury.db') if os.environ.get('VERCEL') else str(ROOT/'treasury.db')))
app=FastAPI(title='TreasuryIQ',version='1.0.0')
@contextmanager
def db():
    c=sqlite3.connect(DB); c.row_factory=sqlite3.Row
    try:
        with c: yield c
    finally: c.close()
def init():
    with db() as c:
        c.executescript('''CREATE TABLE IF NOT EXISTS positions(id INTEGER PRIMARY KEY, name TEXT NOT NULL, side TEXT CHECK(side IN ('asset','liability')), currency TEXT, amount REAL CHECK(amount>0), rate REAL, maturity INTEGER CHECK(maturity>=0), duration REAL CHECK(duration>=0), liquid INTEGER CHECK(liquid IN (0,1))); CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, timestamp TEXT, action TEXT, details TEXT);''')
        if not c.execute('SELECT 1 FROM positions LIMIT 1').fetchone():
            c.executemany('INSERT INTO positions(name,side,currency,amount,rate,maturity,duration,liquid) VALUES(?,?,?,?,?,?,?,?)',[
            ('Cash reserves','asset','INR',180,0,0,0,1),('Government bonds','asset','INR',320,7.1,365,3.8,1),('Retail loans','asset','INR',480,9.2,730,2.4,0),('Corporate loans','asset','USD',150,6.5,180,1.2,0),('Interbank placement','asset','EUR',70,3.5,30,.08,0),('Demand deposits','liability','INR',420,2.5,0,0,0),('Term deposits','liability','INR',350,6.8,180,.5,0),('Wholesale funding','liability','USD',120,5.2,30,.08,0),('Long term debt','liability','INR',200,7.5,1095,2.6,0)])
init()
class Scenario(BaseModel):
    rate_bps:float=Field(0,ge=-1000,le=1000,allow_inf_nan=False)
    withdrawal_pct:float=Field(0,ge=0,le=100,allow_inf_nan=False)
    fx_pct:float=Field(0,ge=-99,le=100,allow_inf_nan=False)
class Position(BaseModel):
    name:str=Field(min_length=1,max_length=100)
    side:str
    currency:str
    amount:float=Field(gt=0,allow_inf_nan=False)
    rate:float=Field(ge=0,le=100,allow_inf_nan=False)
    maturity:int=Field(ge=0,le=36500)
    duration:float=Field(ge=0,le=100,allow_inf_nan=False)
    liquid:bool=False
def log(c,action,details): c.execute('INSERT INTO audit(timestamp,action,details) VALUES(?,?,?)',(datetime.now(timezone.utc).isoformat(),action,json.dumps(details)))
def positions():
    with db() as c:return [dict(r) for r in c.execute('SELECT * FROM positions ORDER BY id')]
def calculate(rows,s):
    assets=liabilities=income=expense=liquid=rate_impact=fx_impact=withdrawals=0
    buckets={k:{'bucket':k,'inflow':0,'outflow':0} for k in ['0–30 days','31–90 days','91–365 days','365+ days']}; fx={}
    for p in rows:
        a=p['amount']; sign=1 if p['side']=='asset' else -1; foreign=p['currency']!='INR'; adjusted=a*(1+s.fx_pct/100 if foreign else 1)
        fx[p['currency']]=fx.get(p['currency'],0)+sign*a
        fx_impact+=sign*(adjusted-a); rate_impact-=sign*adjusted*p['duration']*s.rate_bps/10000
        if sign==1: assets+=adjusted; income+=adjusted*p['rate']/100; liquid+=adjusted if p['liquid'] else 0
        else: liabilities+=adjusted; expense+=adjusted*p['rate']/100; withdrawals+=adjusted*s.withdrawal_pct/100 if 'deposit' in p['name'].lower() else 0
        m=p['maturity']; k='0–30 days' if m<=30 else '31–90 days' if m<=90 else '91–365 days' if m<=365 else '365+ days'
        # Liquid assets are counted as available stock, not again as maturity inflows.
        if not (sign==1 and p['liquid']): buckets[k]['inflow' if sign==1 else 'outflow']+=adjusted
        # Accelerated withdrawals only for deposits outside the first bucket.
        if sign==-1 and 'deposit' in p['name'].lower() and m>30:
            w=adjusted*s.withdrawal_pct/100; buckets[k]['outflow']-=w; buckets['0–30 days']['outflow']+=w
    cumulative=liquid
    for b in buckets.values(): b['gap']=b['inflow']-b['outflow']; cumulative+=b['gap']; b['cumulative']=cumulative
    first=next(iter(buckets.values())); net=max(first['outflow']-first['inflow'],0)
    return dict(assets=assets,liabilities=liabilities,equity=assets-liabilities,net_interest_income=income-expense,liquid_assets=liquid,coverage_proxy=liquid/net*100 if net else None,liquidity_30d=first['cumulative'],rate_impact=rate_impact,fx_impact=fx_impact,deposit_withdrawals=withdrawals,buckets=list(buckets.values()),fx=[{'currency':k,'exposure':v} for k,v in fx.items()])
@app.get('/api/positions')
def get_positions():return positions()
@app.post('/api/positions',status_code=201)
def add_position(p:Position):
    if p.side not in ('asset','liability') or p.currency not in ('INR','USD','EUR','GBP') or (p.liquid and p.side!='asset'):raise HTTPException(422,'Invalid side, currency or liquid flag')
    with db() as c:
        cur=c.execute('INSERT INTO positions(name,side,currency,amount,rate,maturity,duration,liquid) VALUES(?,?,?,?,?,?,?,?)',tuple(p.model_dump().values())); log(c,'position_added',{'id':cur.lastrowid,**p.model_dump()});return {'id':cur.lastrowid}
@app.get('/api/dashboard')
def dashboard():return calculate(positions(),Scenario())
@app.post('/api/scenario/preview')
def preview(s:Scenario):
    return calculate(positions(),s)

@app.post('/api/scenario')
def scenario(s:Scenario):
    result=calculate(positions(),s)
    with db() as c:log(c,'scenario_run',{'inputs':s.model_dump(),'liquidity_30d':result['liquidity_30d'],'rate_impact':result['rate_impact']})
    return result
@app.get('/api/audit')
def audit():
    with db() as c:return [dict(r) for r in c.execute('SELECT * FROM audit ORDER BY id DESC LIMIT 100')]
@app.post('/api/copilot')
def copilot(payload:dict=Body(...)):
    q=str(payload.get('question','')).lower(); s={}; patterns={'rate_bps':r'([+-]?\d+(?:\.\d+)?)\s*(?:bps|basis points)','withdrawal_pct':r'(?:withdrawals?|deposit runoffs?)\s*(?:increase by|of|by|=)?\s*(\d+(?:\.\d+)?)\s*%','fx_pct':r'(?:fx|foreign currency)\s*(?:shock|change|by|=)?\s*([+-]?\d+(?:\.\d+)?)\s*%'}
    for k,pat in patterns.items():
        m=re.search(pat,q)
        if m:s[k]=float(m.group(1))
    if 'decrease' in q or 'fall' in q or 'cut' in q:
        if 'rate_bps' in s and s['rate_bps']>0:s['rate_bps']*=-1
    if not s and not any(k in q for k in ('liquidity','balance','exposure','interest','risk','summary')):raise HTTPException(400,'Try: rates +200 bps, withdrawals 15%, FX -5%; or liquidity summary.')
    try: inputs=Scenario(**s)
    except ValueError as e:raise HTTPException(422,'Scenario outside supported limits') from e
    r=scenario(inputs); return {'inputs':inputs.model_dump(),'result':r,'answer':f"30-day liquidity: ₹{r['liquidity_30d']:.2f}m; estimated rate valuation impact: ₹{r['rate_impact']:.2f}m; FX translation impact: ₹{r['fx_impact']:.2f}m. {'Funding shortfall indicated.' if r['liquidity_30d']<0 else 'No modeled 30-day shortfall.'} Review assumptions before acting.", 'method':'Rule-based parser; deterministic calculations; no LLM.'}
@app.get('/api/export')
def export():
    out=io.StringIO(); rows=positions(); w=csv.DictWriter(out,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows);return Response(out.getvalue(),media_type='text/csv',headers={'Content-Disposition':'attachment; filename=positions.csv'})
app.mount('/static',StaticFiles(directory=ROOT/'static'),name='static')
@app.get('/favicon.ico',include_in_schema=False)
def favicon():return FileResponse(ROOT/'static/favicon.ico',media_type='image/x-icon')
@app.get('/')
def home():return FileResponse(ROOT/'static/index.html')
