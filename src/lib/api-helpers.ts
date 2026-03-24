// ============================================================================
// API 路由辅助函数 - JWT认证 + 交易所实例创建
// ============================================================================

import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { getServiceClient } from '@/lib/supabase';
import { createExchange } from '@/lib/exchanges';
import { decrypt } from '@/lib/crypto';
import type { ExchangeId, IExchange, MarketType } from '@/lib/exchanges/types';

// --- JWT 认证 ---

export interface AuthUser {
  userId: string;
}

export function verifyAuth(request: Request): AuthUser | null {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return null;

  const token = authHeader.slice(7);
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET!) as { userId: string };
    return { userId: payload.userId };
  } catch {
    return null;
  }
}

export function requireAuth(request: Request): AuthUser {
  const user = verifyAuth(request);
  if (!user) throw new AuthError('未登录或token过期');
  return user;
}

export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
  }
}

// --- 交易所实例工厂（从DB读取用户API Key） ---

// 内存缓存：避免每次请求都查Supabase（TTL 60秒）
const exchangeCache = new Map<string, { exchange: IExchange; fetchedAt: number }>();
const EXCHANGE_CACHE_TTL = 60_000; // 60秒

/**
 * 从数据库读取用户绑定的交易所API Key并创建实例
 * @param userId 用户ID
 * @param exchangeId 交易所ID
 * @param apiKeyId 可选, 指定某个API Key的ID
 * @param marketType 市场类型
 */
export async function getUserExchange(
  userId: string,
  exchangeId: ExchangeId,
  options?: {
    apiKeyId?: string;
    marketType?: MarketType;
    testnet?: boolean;
  }
): Promise<IExchange> {
  const cacheKey = `${userId}:${exchangeId}:${options?.apiKeyId ?? ''}:${options?.marketType ?? 'linear'}:${options?.testnet ?? false}`;
  const cached = exchangeCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < EXCHANGE_CACHE_TTL) {
    return cached.exchange;
  }

  const supabase = getServiceClient();

  let query = supabase
    .from('exchange_apis')
    .select('*')
    .eq('user_id', userId)
    .eq('exchange_name', exchangeId)
    .eq('is_active', true);

  if (options?.apiKeyId) {
    query = query.eq('id', options.apiKeyId);
  }
  if (options?.testnet !== undefined) {
    query = query.eq('test_net', options.testnet);
  }

  const { data, error } = await query.limit(1).single();

  if (error || !data) {
    throw new ExchangeKeyError(`未找到 ${exchangeId} 的API Key，请先绑定`);
  }

  // 解密 API Secret 和 Passphrase
  const exchange = createExchange({
    exchangeId,
    credentials: {
      apiKey: data.api_key,
      apiSecret: decrypt(data.api_secret_encrypted),
      passphrase: data.passphrase_encrypted ? decrypt(data.passphrase_encrypted) : undefined,
    },
    testnet: data.test_net || false,
    marketType: options?.marketType || 'linear',
  });

  exchangeCache.set(cacheKey, { exchange, fetchedAt: Date.now() });
  return exchange;
}

/** 清除指定用户的交易所实例缓存（绑定/修改Key后调用） */
export function clearExchangeCache(userId: string, exchangeId?: ExchangeId) {
  for (const key of exchangeCache.keys()) {
    if (key.startsWith(userId) && (!exchangeId || key.includes(`:${exchangeId}:`))) {
      exchangeCache.delete(key);
    }
  }
}

/**
 * 创建无认证的交易所实例（仅用于公开行情数据）
 * 使用缓存避免每次请求创建新实例
 */
const publicExchangeCache = new Map<string, IExchange>();

export function getPublicExchange(
  exchangeId: ExchangeId,
  marketType: MarketType = 'linear'
): IExchange {
  const key = `${exchangeId}:${marketType}`;
  let instance = publicExchangeCache.get(key);
  if (!instance) {
    instance = createExchange({ exchangeId, marketType, timeout: 5000 });
    publicExchangeCache.set(key, instance);
  }
  return instance;
}

export class ExchangeKeyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExchangeKeyError';
  }
}

// --- 统一错误处理 ---

export function handleApiError(error: unknown): NextResponse {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof ExchangeKeyError) {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }

  // ExchangeApiError
  if (error && typeof error === 'object' && 'code' in error && 'exchange' in error) {
    const e = error as { code: string; message: string; exchange: string; httpStatus?: number };
    return NextResponse.json(
      { error: e.message, code: e.code, exchange: e.exchange },
      { status: e.httpStatus || 502 }
    );
  }

  const message = error instanceof Error ? error.message : '服务器内部错误';
  return NextResponse.json({ error: message }, { status: 500 });
}

// --- 请求参数解析 ---

export function getSearchParam(request: Request, key: string): string | null {
  const url = new URL(request.url);
  return url.searchParams.get(key);
}

export function getRequiredParam(request: Request, key: string): string {
  const value = getSearchParam(request, key);
  if (!value) throw new ParamError(`缺少参数: ${key}`);
  return value;
}

export class ParamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ParamError';
  }
}

// 扩展 handleApiError 处理 ParamError
const _originalHandler = handleApiError;
export { _originalHandler };

// 重写 handleApiError 加入 ParamError
export function apiErrorResponse(error: unknown): NextResponse {
  if (error instanceof ParamError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return handleApiError(error);
}
