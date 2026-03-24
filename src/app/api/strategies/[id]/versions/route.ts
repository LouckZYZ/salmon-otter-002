// ============================================================================
// 策略版本管理 API - GET(版本列表) / POST(回滚到指定版本)
// ============================================================================

import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase';
import { requireAuth, apiErrorResponse } from '@/lib/api-helpers';
import { encrypt, decrypt } from '@/lib/crypto';

interface RouteContext {
  params: Promise<{ id: string }>;
}

// --- GET: 获取版本列表 ---
export async function GET(request: Request, context: RouteContext) {
  try {
    const user = requireAuth(request);
    const { id: strategyId } = await context.params;
    const supabase = getServiceClient();

    // 验证所有权或已购买
    const { data: strategy } = await supabase
      .from('strategies')
      .select('author_id')
      .eq('id', strategyId)
      .single();

    if (!strategy) {
      return NextResponse.json({ error: '策略不存在' }, { status: 404 });
    }

    const isOwner = strategy.author_id === user.userId;

    if (!isOwner) {
      const { data: purchase } = await supabase
        .from('strategy_purchases')
        .select('id')
        .eq('buyer_id', user.userId)
        .eq('strategy_id', strategyId)
        .eq('is_active', true)
        .limit(1)
        .maybeSingle();

      if (!purchase) {
        return NextResponse.json({ error: '无权查看版本历史' }, { status: 403 });
      }
    }

    const { data: versions, error } = await supabase
      .from('strategy_versions')
      .select('id, version, changelog, created_at')
      .eq('strategy_id', strategyId)
      .order('version', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ versions: versions || [] });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

// --- POST: 回滚到指定版本 ---
export async function POST(request: Request, context: RouteContext) {
  try {
    const user = requireAuth(request);
    const { id: strategyId } = await context.params;
    const body = await request.json();
    const { version } = body;

    if (!version) {
      return NextResponse.json({ error: '缺少版本号' }, { status: 400 });
    }

    const supabase = getServiceClient();

    // 验证所有权
    const { data: strategy } = await supabase
      .from('strategies')
      .select('author_id')
      .eq('id', strategyId)
      .single();

    if (!strategy || strategy.author_id !== user.userId) {
      return NextResponse.json({ error: '无权操作此策略' }, { status: 403 });
    }

    // 获取目标版本的代码
    const { data: targetVersion } = await supabase
      .from('strategy_versions')
      .select('code_encrypted')
      .eq('strategy_id', strategyId)
      .eq('version', version)
      .single();

    if (!targetVersion) {
      return NextResponse.json({ error: '目标版本不存在' }, { status: 404 });
    }

    // 获取最新版本号
    const { data: latestVersion } = await supabase
      .from('strategy_versions')
      .select('version')
      .eq('strategy_id', strategyId)
      .order('version', { ascending: false })
      .limit(1)
      .single();

    const newVersion = (latestVersion?.version || 0) + 1;

    // 创建新版本（回滚记录）
    await supabase.from('strategy_versions').insert({
      strategy_id: strategyId,
      version: newVersion,
      code_encrypted: targetVersion.code_encrypted,
      changelog: `回滚到版本 ${version}`,
    });

    // 更新策略的代码
    await supabase
      .from('strategies')
      .update({
        code_encrypted: targetVersion.code_encrypted,
        updated_at: new Date().toISOString(),
      })
      .eq('id', strategyId);

    // 解密返回代码
    let code: string;
    try {
      code = decrypt(targetVersion.code_encrypted);
    } catch {
      code = targetVersion.code_encrypted;
    }

    return NextResponse.json({
      success: true,
      version: newVersion,
      code,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
