// ============================================================================
// 策略 CRUD API - GET(列表/详情) / POST(创建) / PUT(更新) / DELETE(删除)
// ============================================================================

import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase';
import { requireAuth, verifyAuth, apiErrorResponse, getSearchParam } from '@/lib/api-helpers';
import { encrypt, decrypt } from '@/lib/crypto';

// --- GET: 查询策略 ---
// ?id=xxx           → 单个策略详情（含解密代码，需所有者/已购买）
// ?scope=mine       → 我的策略列表
// ?scope=market     → 策略市场（公开/在售）
// ?scope=purchased  → 我已购买的策略
// ?search=xxx       → 搜索
// ?tags=a,b         → 标签筛选
// ?sort=rating|purchases|created_at  → 排序
// ?page=1&limit=20  → 分页
export async function GET(request: Request) {
  try {
    const supabase = getServiceClient();
    const id = getSearchParam(request, 'id');

    // --- 单个策略详情 ---
    if (id) {
      const user = verifyAuth(request);

      const { data: strategy, error } = await supabase
        .from('strategies')
        .select('*, users!strategies_author_id_fkey(username, avatar_url)')
        .eq('id', id)
        .single();

      if (error || !strategy) {
        return NextResponse.json({ error: '策略不存在' }, { status: 404 });
      }

      const isOwner = user?.userId === strategy.author_id;

      // 检查是否已购买
      let hasPurchased = false;
      if (user && !isOwner) {
        const { data: purchase } = await supabase
          .from('strategy_purchases')
          .select('id')
          .eq('buyer_id', user.userId)
          .eq('strategy_id', id)
          .eq('is_active', true)
          .limit(1)
          .maybeSingle();
        hasPurchased = !!purchase;
      }

      // 解密代码（仅所有者或已购买者可见）
      let code: string | null = null;
      if (isOwner || hasPurchased || strategy.is_public) {
        try {
          code = decrypt(strategy.code_encrypted);
        } catch {
          code = strategy.code_encrypted; // 如果未加密（旧数据），直接返回
        }
      }

      return NextResponse.json({
        ...strategy,
        code_encrypted: undefined,
        code,
        is_owner: isOwner,
        has_purchased: hasPurchased,
      });
    }

    // --- 策略列表 ---
    const scope = getSearchParam(request, 'scope') || 'market';
    const search = getSearchParam(request, 'search');
    const tags = getSearchParam(request, 'tags');
    const sort = getSearchParam(request, 'sort') || 'created_at';
    const page = parseInt(getSearchParam(request, 'page') || '1');
    const limit = parseInt(getSearchParam(request, 'limit') || '20');
    const offset = (page - 1) * limit;

    let query = supabase
      .from('strategies')
      .select('id, name, description, language, is_public, is_for_sale, price, tags, rating, total_reviews, total_purchases, backtest_results, created_at, updated_at, symbol, timeframe, leverage, strategy_type, config, exchange, status, use_count, win_rate, monthly_return, max_drawdown, direction, stop_loss, take_profit, trailing_stop, position_size, margin_mode, rules, author_id, source, category_id, original_strategy_id, users!strategies_author_id_fkey(username, avatar_url)', { count: 'exact' });

    if (scope === 'mine') {
      const user = requireAuth(request);
      query = query.eq('author_id', user.userId);
    } else if (scope === 'purchased') {
      const user = requireAuth(request);
      // 子查询: 获取已购买的策略ID
      const { data: purchases } = await supabase
        .from('strategy_purchases')
        .select('strategy_id')
        .eq('buyer_id', user.userId)
        .eq('is_active', true);
      const purchasedIds = (purchases || []).map(p => p.strategy_id);
      if (purchasedIds.length === 0) {
        return NextResponse.json({ strategies: [], total: 0, page, limit });
      }
      query = query.in('id', purchasedIds);
    } else {
      // market: 公开或在售
      query = query.or('is_public.eq.true,is_for_sale.eq.true');
    }

    // 搜索
    if (search) {
      query = query.or(`name.ilike.%${search}%,description.ilike.%${search}%`);
    }

    // 标签筛选
    if (tags) {
      const tagList = tags.split(',');
      query = query.overlaps('tags', tagList);
    }

    // 排序
    const sortField = sort === 'rating' ? 'rating' : sort === 'purchases' ? 'total_purchases' : sort === 'use_count' ? 'use_count' : 'created_at';
    query = query.order(sortField, { ascending: false });

    // 分页
    query = query.range(offset, offset + limit - 1);

    const { data: strategies, error, count } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Add is_owner / has_purchased for each strategy in market scope
      const currentUser = verifyAuth(request);
      let purchasedIds = new Set<string>();
      if (currentUser && scope === 'market') {
        const { data: purchases } = await supabase
          .from('strategy_purchases')
          .select('strategy_id')
          .eq('buyer_id', currentUser.userId)
          .eq('is_active', true);
        purchasedIds = new Set((purchases || []).map(p => p.strategy_id));
      }

      return NextResponse.json({
        strategies: (strategies || []).map(s => ({
          ...s,
          code_encrypted: undefined,
          is_owner: currentUser ? s.author_id === currentUser.userId : false,
          has_purchased: purchasedIds.has(s.id) || (currentUser ? s.author_id === currentUser.userId : false),
        })),
        total: count || 0,
        page,
        limit,
      });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

// --- POST: 创建策略 ---
export async function POST(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();

    const {
      name, description, language, code, is_public, is_for_sale, price,
      tags, symbol, timeframe, leverage, strategy_type, config, exchange,
      direction, stop_loss, take_profit, trailing_stop, position_size,
      margin_mode, rules,
    } = body;

    if (!name?.trim()) {
      return NextResponse.json({ error: '策略名称不能为空' }, { status: 400 });
    }
    if (!code?.trim()) {
      return NextResponse.json({ error: '策略代码不能为空' }, { status: 400 });
    }

    // 加密代码存储
    const codeEncrypted = encrypt(code);

    const supabase = getServiceClient();
    const { data, error } = await supabase
      .from('strategies')
      .insert({
        author_id: user.userId,
        name: name.trim(),
        description: description || null,
        language: language || 'python',
        code_encrypted: codeEncrypted,
        is_public: is_public || false,
        is_for_sale: is_for_sale || false,
        price: price || 0,
        tags: tags || [],
        symbol: symbol || 'BTCUSDT',
        timeframe: timeframe || '5m',
        leverage: leverage || 10,
        strategy_type: strategy_type || 'indicator',
        config: config || {},
        exchange: exchange || 'binance',
        status: 'draft',
        direction: direction || 'both',
        stop_loss: stop_loss ?? 2.0,
        take_profit: take_profit ?? 5.0,
        trailing_stop: trailing_stop || false,
        position_size: position_size ?? 10.0,
        margin_mode: margin_mode || 'isolated',
        rules: rules || [],
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // 创建初始版本记录
    await supabase.from('strategy_versions').insert({
      strategy_id: data.id,
      version: 1,
      code_encrypted: codeEncrypted,
      changelog: '初始版本',
    });

    return NextResponse.json({
      ...data,
      code_encrypted: undefined,
      code,
    }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

// --- PUT: 更新策略 ---
export async function PUT(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();
    const { id, code, ...updates } = body;

    if (!id) {
      return NextResponse.json({ error: '缺少策略ID' }, { status: 400 });
    }

    const supabase = getServiceClient();

    // 验证所有权
      const { data: existing } = await supabase
        .from('strategies')
        .select('id, author_id, source')
        .eq('id', id)
        .single();

      if (!existing || existing.author_id !== user.userId) {
        return NextResponse.json({ error: '无权修改此策略' }, { status: 403 });
      }

      // 采用的策略不允许公开分享或出售
      if (existing.source === 'adopted') {
        if (updates.is_public === true || updates.is_for_sale === true) {
          return NextResponse.json({ error: '采用的策略不可公开分享或出售' }, { status: 403 });
        }
      }

    // 构建更新字段
    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
    const allowedFields = [
      'name', 'description', 'language', 'is_public', 'is_for_sale', 'price',
      'tags', 'symbol', 'timeframe', 'leverage', 'strategy_type', 'config',
      'exchange', 'status', 'direction', 'stop_loss', 'take_profit',
      'trailing_stop', 'position_size', 'margin_mode', 'rules',
    ];
    for (const field of allowedFields) {
      if (updates[field] !== undefined) {
        updateData[field] = updates[field];
      }
    }

    // 如果更新了代码，加密并创建新版本
    if (code !== undefined) {
      updateData.code_encrypted = encrypt(code);

      // 获取最新版本号
      const { data: latestVersion } = await supabase
        .from('strategy_versions')
        .select('version')
        .eq('strategy_id', id)
        .order('version', { ascending: false })
        .limit(1)
        .maybeSingle();

      const newVersion = (latestVersion?.version || 0) + 1;

      await supabase.from('strategy_versions').insert({
        strategy_id: id,
        version: newVersion,
        code_encrypted: updateData.code_encrypted as string,
        changelog: updates.changelog || `版本 ${newVersion}`,
      });
    }

    const { data, error } = await supabase
      .from('strategies')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      ...data,
      code_encrypted: undefined,
      code: code !== undefined ? code : undefined,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

// --- DELETE: 删除策略 ---
export async function DELETE(request: Request) {
  try {
    const user = requireAuth(request);
    const url = new URL(request.url);
    const id = url.searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: '缺少策略ID' }, { status: 400 });
    }

    const supabase = getServiceClient();

    // 验证所有权
    const { data: existing } = await supabase
      .from('strategies')
      .select('id, author_id')
      .eq('id', id)
      .single();

    if (!existing || existing.author_id !== user.userId) {
      return NextResponse.json({ error: '无权删除此策略' }, { status: 403 });
    }

    // 删除版本记录
    await supabase.from('strategy_versions').delete().eq('strategy_id', id);

    // 删除策略
    const { error } = await supabase.from('strategies').delete().eq('id', id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
