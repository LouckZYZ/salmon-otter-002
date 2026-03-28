const TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiJmMzk5NjQyOC01MDYwLTRkYzctOTA1NC0wMzkwNWZiNDRkYTQiLCJpYXQiOjE3NzA4MzU4NzIsImV4cCI6MTc3MTQ0MDY3Mn0.m4TwKj7WsE-m1UgBqM1WuRH7HZ-trx3qOM0NbsNRlwk';
const ID = 'a391edba-3037-4924-988f-f071523797db';

async function check() {
  const res = await fetch(`http://localhost:3000/api/backtest?id=${ID}`, {
    headers: { Authorization: `Bearer ${TOKEN}` }
  });
  const d = await res.json();
  console.log('Status:', d.status);
  console.log('Results:', JSON.stringify(d.results, null, 2));
  console.log('Metrics:', JSON.stringify(d.metrics, null, 2));
  console.log('Trades count:', d.trades?.length);
  console.log('Equity curve points:', d.equity_curve?.length);
  console.log('Strengths:', d.strengths);
  console.log('Weaknesses:', d.weaknesses);
}

setTimeout(() => check().catch(console.error), 10000);
