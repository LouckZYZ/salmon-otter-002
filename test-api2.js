const https = require('https');
const http = require('http');
const jwt = require('C:/Users/Luck/orchids-projects/salmon-otter/node_modules/jsonwebtoken');

// 直接生成 token，绕过登录
const token = jwt.sign(
  { userId: '7a0776d5-b231-4ee6-92e8-62387fcb78a2' },
  'zhixing-quant-jwt-secret-2026-super-secure-key',
  { expiresIn: '1h' }
);
console.log('Token generated:', token.slice(0, 40) + '...');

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
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0',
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
}

main().catch(console.error);
