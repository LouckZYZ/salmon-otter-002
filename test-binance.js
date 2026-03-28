const crypto = require('crypto');
const https = require('https');

const apiKey = 'w1EjkJ1gKpBRW9h0POUWMNWfuMTh1OSlh5h1rqcvwlHAyGesN8h3NmbZnQKvLv58';
const secret = 'JAxLGiIdlx22m4xoM1jjkjtRXYfxPDNW3GEzPzK1oOiss9c1DKBCTJ8ZyP1KHRZd';

const timestamp = Date.now();
const query = 'timestamp=' + timestamp;
const sig = crypto.createHmac('sha256', secret).update(query).digest('hex');

// 先测现货账户
const url = 'https://api.binance.com/api/v3/account?' + query + '&signature=' + sig;
console.log('Testing URL:', url.split('?')[0]);
console.log('Timestamp:', timestamp);

const req = https.get(url, { headers: { 'X-MBX-APIKEY': apiKey } }, (res) => {
  let data = '';
  res.on('data', d => data += d);
  res.on('end', () => {
    console.log('HTTP Status:', res.statusCode);
    console.log('Response:', data);
    try {
      const parsed = JSON.parse(data);
      if (parsed.code) {
        console.log('Error Code:', parsed.code);
        console.log('Error Msg:', parsed.msg);
      }
    } catch(e) {}
  });
});
req.on('error', e => console.log('Network ERROR:', e.message));
