const https = require('https');
const http = require('http');

async function post(url, data, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const body = JSON.stringify(data);
    const opts = {
      hostname: u.hostname,
      port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: u.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
        ...extraHeaders
      }
    };
    const mod = u.protocol === 'https:' ? https : http;
    const req = mod.request(opts, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => resolve({ status: res.statusCode, body: d }));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function main() {
  // 1. login - try different passwords
  for (const pwd of ['123456', 'admin123456', '123456789', 'password']) {
    const r = await post('http://localhost:3000/api/auth/login', { email: '1374809044@qq.com', password: pwd });
    if (r.status === 200) {
      const data = JSON.parse(r.body);
      const token = data.token;
      console.log('Login OK with password:', pwd);
      console.log('Token:', token.slice(0, 40) + '...');

      // 2. test binance key
      const testRes = await post(
        'http://localhost:3000/api/exchange-accounts/test',
        {
          exchange_name: 'binance',
          api_key: 'w1EjkJ1gKpBRW9h0POUWMNWfuMTh1OSlh5h1rqcvwlHAyGesN8h3NmbZnQKvLv58',
          api_secret: 'JAxLGiIdlx22m4xoM1jjkjtRXYfxPDNW3GEzPzK1oOiss9c1DKBCTJ8ZyP1KHRZd'
        },
        { Authorization: 'Bearer ' + token }
      );
      console.log('Test status:', testRes.status);
      console.log('Test response:', testRes.body);
      return;
    }
    console.log('Password', pwd, 'failed:', r.status, r.body.slice(0, 100));
  }
  console.log('All passwords failed');
}

main().catch(console.error);
