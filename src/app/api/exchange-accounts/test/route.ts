// ============================================================================
// 交易所账户连通性测试
// POST /api/exchange-accounts/test
// ============================================================================

import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase';
import { requireAuth, handleApiError } from '@/lib/api-helpers';
import { decrypt } from '@/lib/crypto';
import { createExchange } from '@/lib/exchanges';
import type { ExchangeId } from '@/lib/exchanges/types';

export async function POST(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();

    // 支持两种模式:
    // 1. 传 account_id: 从DB读已保存的key测试
    // 2. 传 exchange_name + api_key + api_secret: 直接用传入的key测试(绑定前预测试)
    const { account_id, exchange_name, api_key, api_secret, passphrase, test_net } = body;

    let exchangeId: ExchangeId;
    let credentials: { apiKey: string; apiSecret: string; passphrase?: string };
    let isTestnet = false;

    if (account_id) {
      // 从DB读取
      const supabase = getServiceClient();
      const { data, error } = await supabase
        .from('exchange_apis')
        .select('*')
        .eq('id', account_id)
        .eq('user_id', user.userId)
        .single();

      if (error || !data) {
        return NextResponse.json({ error: '账户不存在' }, { status: 404 });
      }

      exchangeId = data.exchange_name as ExchangeId;
      isTestnet = data.test_net || false;
      credentials = {
        apiKey: data.api_key,
        apiSecret: decrypt(data.api_secret_encrypted),
        passphrase: data.passphrase_encrypted ? decrypt(data.passphrase_encrypted) : undefined,
      };
    } else {
      // 直接用传入的参数测试
      if (!exchange_name || !api_key || !api_secret) {
        return NextResponse.json({ error: '请提供交易所名称、API Key 和 API Secret' }, { status: 400 });
      }
      exchangeId = exchange_name;
      isTestnet = test_net || false;
      credentials = {
        apiKey: api_key,
        apiSecret: api_secret,
        passphrase: passphrase || undefined,
      };
    }

    const startTime = Date.now();
    let result: {
      success: boolean;
      latency: number;
      exchange: string;
      balances?: { currency: string; total: number }[];
      permissions?: Record<string, boolean>;
      error?: string;
    };

    // 先用现货接口测试（门槛最低，只需读取权限）
    const spotExchange = createExchange({
      exchangeId,
      credentials,
      testnet: isTestnet,
      marketType: 'spot',
    });

    try {
      // 用现货接口验证 API Key 有效性
      const accountInfo = await spotExchange.getAccountInfo();
      const latency = Date.now() - startTime;

      // 提取前5个有余额的币种
      const topBalances = accountInfo.balances
        .filter((b) => b.total > 0)
        .sort((a, b) => (b.usdValue || b.total) - (a.usdValue || a.total))
        .slice(0, 5)
        .map((b) => ({ currency: b.currency, total: b.total }));

      result = {
        success: true,
        latency,
        exchange: exchangeId,
        balances: topBalances,
        permissions: {
          read: true,
          trade: true,
        },
      };

      // 尝试合约权限（可选，失败不影响绑定）
      const futuresExchange = createExchange({
        exchangeId,
        credentials,
        testnet: isTestnet,
        marketType: 'linear',
      });
      try {
        await futuresExchange.getPositions();
        result.permissions!.futures = true;
      } catch {
        result.permissions!.futures = false;
      } finally {
        try { await futuresExchange.dispose(); } catch { /* ignore */ }
      }
    } catch (err) {
      const latency = Date.now() - startTime;
      const message = err instanceof Error ? err.message : '连接失败';
        // ExchangeApiError 将错误码放在 .code 字段，message 只是描述文本
        const rawCode = (err instanceof Error && 'code' in err) ? String((err as { code: string }).code) : '';

        let detail: string;
        if (rawCode === '-2015') {
          // Invalid API-key, IP, or permissions — Key/Secret 不匹配，或 IP 未放行
          detail = `API Key 或 Secret 验证失败 (-2015)，请检查：\n1. Key 和 Secret 是否复制完整、无空格\n2. 币安后台 API 限制设置 → IP访问限制 → 选择"不限制"\n3. Key 是否已启用且未被删除`;
        } else if (rawCode === '-2014') {
          detail = `API Key 格式错误 (-2014)，请确认复制完整且无多余空格`;
        } else if (rawCode === '-1022') {
          detail = `API Secret 签名错误 (-1022)，请确认 Secret Key 复制正确、无多余空格`;
        } else if (rawCode === '-1021') {
          detail = '服务器时间不同步 (-1021)，请稍后重试';
        } else if (message.includes('Signing must be done server-side')) {
          detail = '签名错误，请联系管理员';
        } else if (
          message.includes('whitelist') ||
          message.includes('IP whitelist') ||
          message.includes('not in the IP whitelist') ||
          message.includes('ip not allow')
        ) {
          detail = `IP 白名单限制，请在交易所API设置中选择"不限制IP"`;
          } else if (rawCode === 'TIMEOUT' || message.includes('timeout') || message.includes('ETIMEDOUT') || message.includes('ECONNREFUSED') || message.includes('ENOTFOUND') || message.includes('aborted')) {
            detail = '连接超时，可能原因：\n1. 当前网络无法直连交易所（国内需使用代理）\n2. API Key 填写正确但服务器响应慢\n请检查网络后重试';
        } else {
          detail = `连接失败 (${rawCode || 'ERR'}): ${message}`;
        }

      result = {
        success: false,
        latency,
        exchange: exchangeId,
        error: detail,
        rawError: message,
      };
    } finally {
      try { await spotExchange.dispose(); } catch { /* ignore */ }
    }

    // 更新数据库中的最后测试时间
    if (account_id && result.success) {
      const supabase = getServiceClient();
      await supabase
        .from('exchange_apis')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', account_id);
    }

    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
