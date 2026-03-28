// 完整模拟平台调用链
import crypto from 'crypto';

const API_KEY = 'w1EjkJ1gKpBRW9h0POUWMNWfuMTh1OSlh5h1rqcvwlHAyGesN8h3NmbZnQKvLv58';
const API_SECRET = 'JAxLGiIdlx22m4xoM1jjkjtRXYfxPDNW3GEzPzK1oOiss9c1DKBCTJ8ZyP1KHRZd';

async function getServerTime() {
  const res = await fetch('https://api.binance.com/api/v3/time');
  const d = await res.json();
  return d.serverTime;
}

async function getAccountInfo() {
  const serverTime = await getServerTime();
  const recvWindow = 10000;
  const params = new URLSearchParams({
    timestamp: String(serverTime),
    recvWindow: String(recvWindow),
  });
  const signature = crypto.createHmac('sha256', API_SECRET).update(params.toString()).digest('hex');
  const url = `https://api.binance.com/api/v3/account?${params}&signature=${signature}`;
  
  console.log('URL:', url);
  const res = await fetch(url, {
    headers: { 'X-MBX-APIKEY': API_KEY }
  });
  const text = await res.text();
  console.log('HTTP Status:', res.status);
  console.log('Raw Response:', text.slice(0, 500));
  return JSON.parse(text);
}

try {
  const data = await getAccountInfo();
  if (data.code) {
    console.log('\n❌ Binance Error Code:', data.code);
    console.log('❌ Binance Error Msg:', data.msg);
  } else {
    console.log('\n✅ SUCCESS - balances count:', data.balances?.length);
    const nonZero = data.balances?.filter(b => Number(b.free) > 0 || Number(b.locked) > 0);
    console.log('Non-zero balances:', nonZero?.slice(0, 5));
  }
} catch(e) {
  console.log('Exception:', e.message);
}
