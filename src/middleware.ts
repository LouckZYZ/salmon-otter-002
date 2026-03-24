import { NextResponse, type NextRequest } from 'next/server';

// ============================================================================
// Security Middleware - Anti-hack, Anti-crawl, Rate Limiting
// ============================================================================

// In-memory rate limiter (per IP)
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();
const API_RATE_LIMIT = 60;     // max requests per window
const API_RATE_WINDOW = 60000; // 1 minute window
const STATIC_RATE_LIMIT = 200; // higher limit for page requests

// Known bot user agents to block
const BOT_PATTERNS = [
  /scrapy/i, /crawl/i, /spider/i, /bot(?!.*(?:google|bing|yahoo|baidu|yandex|duckduck|slack|discord|telegram|whatsapp|twitter|facebook))/i,
  /wget/i, /curl/i, /httpie/i, /python-requests/i, /node-fetch/i, /axios/i,
  /headless/i, /phantom/i, /selenium/i, /puppeteer/i, /playwright/i,
  /httrack/i, /grab/i, /mechanize/i, /libwww/i,
];

// Suspicious path patterns
const SUSPICIOUS_PATHS = [
  /\.env/i, /\.git/i, /wp-admin/i, /wp-login/i, /phpmyadmin/i,
  /\.php$/i, /\.asp$/i, /\.aspx$/i, /\.jsp$/i,
  /admin\.php/i, /setup\.php/i, /install\.php/i,
  /\.sql$/i, /\.bak$/i, /\.backup$/i, /\.old$/i,
  /\.DS_Store/i, /thumbs\.db/i,
];

function getClientIp(request: NextRequest): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown';
}

function checkRateLimit(ip: string, isApi: boolean): boolean {
  const now = Date.now();
  const limit = isApi ? API_RATE_LIMIT : STATIC_RATE_LIMIT;
  const entry = rateLimitMap.get(ip);

  if (!entry || now > entry.resetTime) {
    rateLimitMap.set(ip, { count: 1, resetTime: now + API_RATE_WINDOW });
    return true;
  }

  entry.count++;
  return entry.count <= limit;
}

// Cleanup stale entries periodically
if (typeof setInterval !== 'undefined') {
  setInterval(() => {
    const now = Date.now();
    for (const [key, val] of rateLimitMap) {
      if (now > val.resetTime) rateLimitMap.delete(key);
    }
  }, 120000);
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const ip = getClientIp(request);
  const ua = request.headers.get('user-agent') || '';

  // Skip internal Next.js requests
  if (pathname.startsWith('/_next') || pathname.startsWith('/favicon')) {
    return NextResponse.next();
  }

  // 1. Block suspicious path probing (common hack attempts)
  if (SUSPICIOUS_PATHS.some(p => p.test(pathname))) {
    return new NextResponse('Not Found', { status: 404 });
  }

  // 2. Block known malicious bots/scrapers (allow search engines)
  if (BOT_PATTERNS.some(p => p.test(ua))) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  // 3. Rate limiting
  const isApi = pathname.startsWith('/api/');
  if (!checkRateLimit(ip, isApi)) {
    return NextResponse.json(
      { error: '请求过于频繁，请稍后再试' },
      {
        status: 429,
        headers: { 'Retry-After': '60' },
      }
    );
  }

  // 4. Block requests without user-agent (likely automated)
  if (!ua && isApi && !pathname.includes('/api/exchange/market/')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  // Build response with security headers
  const response = NextResponse.next();

  // Anti-sniffing / Anti-XSS headers
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-XSS-Protection', '1; mode=block');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  // Prevent MIME type sniffing
  response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');

  // Content Security Policy - prevent XSS and data injection
  response.headers.set('Content-Security-Policy',
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-eval' 'unsafe-inline'; " +
    "style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data: https: blob:; " +
    "font-src 'self' data:; " +
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.binance.com https://fapi.binance.com https://api.bybit.com; " +
    "frame-ancestors 'none';"
  );

  // Anti-crawl: no caching for API responses
  if (isApi) {
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    response.headers.set('Pragma', 'no-cache');
  }

  return response;
}

export const config = {
  matcher: [
    // Match all paths except static files
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
