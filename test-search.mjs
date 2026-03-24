// Test PEPE
let res = await fetch('http://localhost:3000/api/exchange/market/symbols?exchange=binance&query=PEPE');
let json = await res.json();
console.log('PEPE:', json.data?.length, 'results -', json.data?.map(s=>s.symbol).join(', '));

// Test TRUMP
res = await fetch('http://localhost:3000/api/exchange/market/symbols?exchange=binance&query=TRUMP');
json = await res.json();
console.log('TRUMP:', json.data?.length, 'results -', json.data?.map(s=>s.symbol).join(', '));

// Test klines for searched symbol
res = await fetch('http://localhost:3000/api/exchange/market/klines?exchange=binance&symbol=1000PEPE/USDT&interval=1h&limit=5');
json = await res.json();
console.log('PEPE klines:', json.data?.length, 'candles, last close:', json.data?.[json.data.length-1]?.close);
