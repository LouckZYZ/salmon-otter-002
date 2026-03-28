// ============================================================================
// 交易所账户管理 API - CRUD + 连通性测试
// ============================================================================

import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase';
import { requireAuth, handleApiError, AuthError, clearExchangeCache } from '@/lib/api-helpers';
import { encrypt, decrypt, maskApiKey } from '@/lib/crypto';
import { createExchange } from '@/lib/exchanges';
import type { ExchangeId } from '@/lib/exchanges/types';

const VALID_EXCHANGES: ExchangeId[] = ['binance', 'okx', 'bybit', 'bitget', 'gate'];

// --- GET: 获取用户所有交易所账户 ---
export async function GET(request: Request) {
  try {
    const user = requireAuth(request);
    const supabase = getServiceClient();

    const { data, error } = await supabase
      .from('exchange_apis')
      .select('id, exchange_name, api_key, label, is_active, permissions, test_net, created_at, updated_at')
      .eq('user_id', user.userId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    // 遮蔽 api_key
    const accounts = (data || []).map((row) => ({
      ...row,
      api_key: maskApiKey(row.api_key),
    }));

    return NextResponse.json({ accounts });
  } catch (error) {
    return handleApiError(error);
  }
}

// --- POST: 绑定新的交易所账户 ---
export async function POST(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();

    const { exchange_name, api_key, api_secret, passphrase, label, test_net, permissions } = body;

    // 参数校验
    if (!exchange_name || !VALID_EXCHANGES.includes(exchange_name)) {
      return NextResponse.json(
        { error: `不支持的交易所，可选: ${VALID_EXCHANGES.join(', ')}` },
        { status: 400 }
      );
    }
    if (!api_key || !api_secret) {
      return NextResponse.json({ error: '请填写 API Key 和 API Secret' }, { status: 400 });
    }

    // OKX 和 Bitget 需要 passphrase
    if ((exchange_name === 'okx' || exchange_name === 'bitget') && !passphrase) {
      return NextResponse.json({ error: `${exchange_name.toUpperCase()} 需要填写 Passphrase` }, { status: 400 });
    }

    const supabase = getServiceClient();

    // 检查同交易所是否已有相同 API Key
    const { data: existing } = await supabase
      .from('exchange_apis')
      .select('id')
      .eq('user_id', user.userId)
      .eq('exchange_name', exchange_name)
      .eq('api_key', api_key)
      .limit(1);

    if (existing && existing.length > 0) {
      return NextResponse.json({ error: '该 API Key 已经绑定过了' }, { status: 409 });
    }

    // 加密存储
    const encryptedSecret = encrypt(api_secret);
    const encryptedPassphrase = passphrase ? encrypt(passphrase) : null;

    const { data, error } = await supabase
      .from('exchange_apis')
      .insert({
        user_id: user.userId,
        exchange_name,
        api_key,
        api_secret_encrypted: encryptedSecret,
        passphrase_encrypted: encryptedPassphrase,
        label: label || `${exchange_name.toUpperCase()} 账户`,
        test_net: test_net || false,
        permissions: permissions || { spot: true, futures: true, withdraw: false },
      })
      .select('id, exchange_name, api_key, label, is_active, permissions, test_net, created_at')
      .single();

    if (error) throw error;

    // 新绑定Key后清缓存
    clearExchangeCache(user.userId, exchange_name as ExchangeId);

    return NextResponse.json({
      account: { ...data, api_key: maskApiKey(data.api_key) },
      message: '交易所账户绑定成功',
    }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

// --- PUT: 更新交易所账户 ---
export async function PUT(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();
    const { id, label, is_active, permissions, api_secret, passphrase, test_net } = body;

    if (!id) {
      return NextResponse.json({ error: '缺少账户 ID' }, { status: 400 });
    }

    const supabase = getServiceClient();

    // 验证该账户属于当前用户
    const { data: account, error: fetchErr } = await supabase
      .from('exchange_apis')
      .select('id, user_id')
      .eq('id', id)
      .eq('user_id', user.userId)
      .single();

    if (fetchErr || !account) {
      return NextResponse.json({ error: '账户不存在' }, { status: 404 });
    }

    // 构建更新字段
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (label !== undefined) updates.label = label;
    if (is_active !== undefined) updates.is_active = is_active;
    if (permissions !== undefined) updates.permissions = permissions;
    if (test_net !== undefined) updates.test_net = test_net;
    if (api_secret) updates.api_secret_encrypted = encrypt(api_secret);
    if (passphrase) updates.passphrase_encrypted = encrypt(passphrase);

    const { data, error } = await supabase
      .from('exchange_apis')
      .update(updates)
      .eq('id', id)
      .select('id, exchange_name, api_key, label, is_active, permissions, test_net, created_at, updated_at')
      .single();

    if (error) throw error;

    // Key有修改，清除该用户的交易所缓存
    clearExchangeCache(user.userId);

    return NextResponse.json({
      account: { ...data, api_key: maskApiKey(data.api_key) },
      message: '更新成功',
    });
  } catch (error) {
    return handleApiError(error);
  }
}

// --- DELETE: 解绑交易所账户 ---
export async function DELETE(request: Request) {
  try {
    const user = requireAuth(request);
    const url = new URL(request.url);
    const id = url.searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: '缺少账户 ID' }, { status: 400 });
    }

    const supabase = getServiceClient();

    const { error } = await supabase
      .from('exchange_apis')
      .delete()
      .eq('id', id)
      .eq('user_id', user.userId);

    if (error) throw error;

    // 解绑后清除缓存
    clearExchangeCache(user.userId);

    return NextResponse.json({ message: '已解绑交易所账户' });
  } catch (error) {
    return handleApiError(error);
  }
}
