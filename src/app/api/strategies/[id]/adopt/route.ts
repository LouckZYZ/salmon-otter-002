// 采用(复制)公开策略到我的策略列表
import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase';
import { requireAuth, apiErrorResponse } from '@/lib/api-helpers';
import { decrypt, encrypt } from '@/lib/crypto';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = requireAuth(request);
    const { id } = await params;
    const supabase = getServiceClient();

    // 获取原始策略
    const { data: original, error } = await supabase
      .from('strategies')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !original) {
      return NextResponse.json({ error: '策略不存在' }, { status: 404 });
    }

    // 必须是公开的
    if (!original.is_public) {
      return NextResponse.json({ error: '该策略未公开，不可采用' }, { status: 403 });
    }

    // 不能采用自己的策略
    if (original.author_id === user.userId) {
      return NextResponse.json({ error: '不能采用自己的策略' }, { status: 400 });
    }

    // 检查是否已采用过
    const { data: existing } = await supabase
      .from('strategies')
      .select('id')
      .eq('author_id', user.userId)
      .eq('name', `${original.name} (采用)`)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ error: '您已采用过该策略' }, { status: 400 });
    }

    // 复制策略到用户自己的策略列表
    let codeEncrypted = original.code_encrypted;
    try {
      // 先解密再重新加密（用当前key）
      const code = decrypt(original.code_encrypted);
      codeEncrypted = encrypt(code);
    } catch {
      // 如果解密失败，直接复制
    }

    const { data: newStrategy, error: insertError } = await supabase
      .from('strategies')
      .insert({
        author_id: user.userId,
        name: `${original.name} (采用)`,
        description: original.description,
        language: original.language,
        code_encrypted: codeEncrypted,
        is_public: false,
        is_for_sale: false,
        price: 0,
        tags: [...(original.tags || []), '采用'],
        symbol: original.symbol,
        timeframe: original.timeframe,
        leverage: original.leverage,
        strategy_type: original.strategy_type,
        config: original.config,
        exchange: original.exchange,
          status: 'draft',
          source: 'adopted',
          original_strategy_id: original.id,
          direction: original.direction,
        stop_loss: original.stop_loss,
        take_profit: original.take_profit,
        trailing_stop: original.trailing_stop,
        position_size: original.position_size,
        margin_mode: original.margin_mode,
        rules: original.rules,
      })
      .select()
      .single();

    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    // 增加原策略的使用次数
    await supabase.rpc('increment_use_count', { strategy_id: id }).catch(() => {
      // 如果rpc不存在，直接更新
      supabase.from('strategies').update({ use_count: (original.use_count || 0) + 1 }).eq('id', id);
    });

    return NextResponse.json({
      success: true,
      strategy: { ...newStrategy, code_encrypted: undefined },
    }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
