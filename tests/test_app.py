import os,tempfile,unittest
from pathlib import Path
_tmp=tempfile.TemporaryDirectory();os.environ['TREASURY_DB']=str(Path(_tmp.name)/'test.db')
from app import app,calculate,Scenario,positions
from fastapi.testclient import TestClient
class TreasuryTests(unittest.TestCase):
 def setUp(self):self.client=TestClient(app)
 def test_baseline(self):
  r=calculate(positions(),Scenario());self.assertAlmostEqual(r['assets'],1200);self.assertAlmostEqual(r['liabilities'],1090);self.assertEqual(r['rate_impact'],0)
 def test_shock(self):
  r=calculate(positions(),Scenario(rate_bps=200,withdrawal_pct=15));self.assertLess(r['rate_impact'],0);self.assertLess(r['liquidity_30d'],calculate(positions(),Scenario())['liquidity_30d'])
 def test_api(self):
  self.assertEqual(self.client.get('/').status_code,200);self.assertEqual(self.client.get('/api/dashboard').status_code,200);self.assertEqual(self.client.post('/api/scenario',json={'withdrawal_pct':101}).status_code,422)
 def test_live_preview_does_not_write_audit(self):
  inputs = {'rate_bps': 200, 'withdrawal_pct': 15, 'fx_pct': -5}
  before = self.client.get('/api/audit').json()
  preview = self.client.post('/api/scenario/preview', json=inputs)
  self.assertEqual(preview.status_code, 200)
  self.assertEqual(self.client.get('/api/audit').json(), before)
  saved = self.client.post('/api/scenario', json=inputs)
  self.assertEqual(preview.json(), saved.json())
  self.assertEqual(self.client.get('/api/audit').json()[0]['action'], 'scenario_run')
 def test_assistant(self):
  r=self.client.post('/api/copilot',json={'question':'rates +200 bps, withdrawals 15%, FX -5%'});self.assertEqual(r.status_code,200);self.assertEqual(r.json()['inputs'],{'rate_bps':200,'withdrawal_pct':15,'fx_pct':-5});self.assertTrue(self.client.get('/api/audit').json())
 def test_export(self):self.assertIn('Government bonds',self.client.get('/api/export').text)
if __name__=='__main__':unittest.main()
