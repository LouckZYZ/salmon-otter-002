const TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiJmMzk5NjQyOC01MDYwLTRkYzctOTA1NC0wMzkwNWZiNDRkYTQiLCJpYXQiOjE3NzA4MzU4NzIsImV4cCI6MTc3MTQ0MDY3Mn0.m4TwKj7WsE-m1UgBqM1WuRH7HZ-trx3qOM0NbsNRlwk';

async function test() {
  // GET list
  console.log('=== GET /api/backtest ===');
  let res = await fetch('http://localhost:3000/api/backtest', {
    headers: { Authorization: `Bearer ${TOKEN}` }
  });
  console.log(res.status, await res.json());

  // POST create backtest with inline code
  console.log('\n=== POST /api/backtest (SMA crossover) ===');
  res = await fetch('http://localhost:3000/api/backtest', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${TOKEN}`,
    },
    body: JSON.stringify({
      symbol: 'BTC/USDT',
      timeframe: '1h',
      exchange: 'binance',
      start_date: '2025-12-01',
      end_date: '2026-01-01',
      initial_capital: 10000,
      leverage: 1,
      fee_rate: 0.0004,
      code: `
function onBar(klines, idx, position, { closes }) {
  if (idx < 30) return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
  const fast = sma(closes, 10);
  const slow = sma(closes, 30);
  const prevFast = sma(closes.slice(0, -1), 10);
  const prevSlow = sma(closes.slice(0, -1), 30);
  if (crossover(fast, slow, prevFast, prevSlow) && position.side === 'flat') {
    return { action: 'long', price: klines[idx].close, timestamp: klines[idx].timestamp, reason: 'SMA golden cross' };
  }
  if (crossunder(fast, slow, prevFast, prevSlow) && position.side === 'long') {
    return { action: 'close', price: klines[idx].close, timestamp: klines[idx].timestamp, reason: 'SMA death cross' };
  }
  return { action: 'none', price: klines[idx].close, timestamp: klines[idx].timestamp };
}
      `,
    }),
  });
  console.log(res.status, await res.json());
}

test().catch(console.error);
