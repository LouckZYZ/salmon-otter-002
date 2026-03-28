// ============================================================================
// 策略购买 API - POST(购买策略) - 乐观锁（CAS）保障一致性
// ============================================================================

import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase';
import { requireAuth, apiErrorResponse } from '@/lib/api-helpers';

interface RouteContext {
  params: Promise<{ id: string }>;
}

// --- POST: 购买策略 ---
export async function POST(request: Request, context: RouteContext) {
  try {
    const user = requireAuth(request);
    const { id: strategyId } = await context.params;
    const supabase = getServiceClient();

    // 1. 获取策略信息
    const { data: strategy } = await supabase
      .from('strategies')
      .select('id, author_id, is_for_sale, price, name, total_purchases')
      .eq('id', strategyId)
      .single();

    if (!strategy) {
      return NextResponse.json({ error: '策略不存在' }, { status: 404 });
    }
    if (strategy.author_id === user.userId) {
      return NextResponse.json({ error: '不能购买自己的策略' }, { status: 400 });
    }
    if (!strategy.is_for_sale) {
      return NextResponse.json({ error: '该策略未上架销售' }, { status: 400 });
    }

    const price = Number(strategy.price);
    if (price <= 0) {
      return NextResponse.json({ error: '策略价格异常' }, { status: 400 });
    }

    // 2. 检查是否已购买
    const { data: existingPurchase } = await supabase
      .from('strategy_purchases')
      .select('id')
      .eq('buyer_id', user.userId)
      .eq('strategy_id', strategyId)
      .eq('is_active', true)
      .limit(1)
      .maybeSingle();

    if (existingPurchase) {
      return NextResponse.json({ error: '已购买过此策略' }, { status: 400 });
    }

    // 3. 获取最新版本号
    const { data: latestVersion } = await supabase
      .from('strategy_versions')
      .select('version')
      .eq('strategy_id', strategyId)
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle();

    // 4. 读取买家余额
    const { data: buyer } = await supabase
      .from('users')
      .select('balance')
      .eq('id', user.userId)
      .single();

    if (!buyer || Number(buyer.balance) < price) {
      return NextResponse.json({
        error: '余额不足',
        required: price,
        balance: buyer?.balance || 0,
      }, { status: 400 });
    }

    const oldBuyerBalance = Number(buyer.balance);
    const newBuyerBalance = oldBuyerBalance - price;

    // 5. CAS 扣款：只有余额仍等于读取值时才更新（防止并发扣款）
    const { data: deductedRows } = await supabase
      .from('users')
      .update({ balance: newBuyerBalance, updated_at: new Date().toISOString() })
      .eq('id', user.userId)
      .eq('balance', oldBuyerBalance)
      .select('id');

    if (!deductedRows || deductedRows.length === 0) {
      return NextResponse.json({
        error: '操作冲突，请重试（余额已被其他操作修改）',
      }, { status: 409 });
    }

    // 6. 加款卖家 (90%) + 管理员 (10%)
      const adminFeePct = 10;
      const adminFee = Math.round(price * adminFeePct) / 100;
      const sellerAmount = price - adminFee;

      const { data: seller } = await supabase
        .from('users')
        .select('balance')
        .eq('id', strategy.author_id)
        .single();

      if (!seller) {
        // 回滚买家
        await supabase.from('users')
          .update({ balance: oldBuyerBalance })
          .eq('id', user.userId);
        return NextResponse.json({ error: '卖家账户异常' }, { status: 500 });
      }

      const { error: creditErr } = await supabase
        .from('users')
        .update({
          balance: Number(seller.balance) + sellerAmount,
          updated_at: new Date().toISOString(),
        })
        .eq('id', strategy.author_id);

      if (creditErr) {
        await supabase.from('users')
          .update({ balance: oldBuyerBalance })
          .eq('id', user.userId);
        return NextResponse.json({ error: '卖家加款失败' }, { status: 500 });
      }

      // 7. 管理员手续费 - 加到管理员账户
      const { data: adminUser } = await supabase
        .from('users')
        .select('id, balance')
        .eq('is_admin', true)
        .limit(1)
        .maybeSingle();

      if (adminUser && adminFee > 0) {
        await supabase.from('users')
          .update({ balance: Number(adminUser.balance) + adminFee, updated_at: new Date().toISOString() })
          .eq('id', adminUser.id);
      }

    // 8. 创建购买记录
    const { data: purchase, error: purchaseErr } = await supabase
      .from('strategy_purchases')
      .insert({
        buyer_id: user.userId,
        strategy_id: strategyId,
        price_paid: price,
        version: latestVersion?.version || 1,
      })
      .select()
      .single();

    if (purchaseErr) {
      // 回滚双方余额
      await supabase.from('users')
        .update({ balance: oldBuyerBalance })
        .eq('id', user.userId);
      await supabase.from('users')
        .update({ balance: Number(seller.balance) })
        .eq('id', strategy.author_id);
      return NextResponse.json({ error: '创建购买记录失败' }, { status: 500 });
    }

    // 8. 更新购买计数
    await supabase
      .from('strategies')
      .update({ total_purchases: (strategy.total_purchases || 0) + 1 })
      .eq('id', strategyId);

    return NextResponse.json({
      success: true,
      purchase_id: purchase.id,
      strategy_name: strategy.name,
      price_paid: price,
      remaining_balance: newBuyerBalance,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
