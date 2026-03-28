// AI合约策略 - 持久化存储每个合约的AI分析策略、历史和自我学习数据
import { NextResponse } from 'next/server';
import { getServiceClient } from '@/lib/supabase';
import { requireAuth, apiErrorResponse } from '@/lib/api-helpers';

// GET: 获取用户的AI合约策略列表
export async function GET(request: Request) {
  try {
    const user = requireAuth(request);
    const url = new URL(request.url);
    const symbol = url.searchParams.get('symbol');
    const supabase = getServiceClient();

    let query = supabase
      .from('ai_contract_strategies')
      .select('*')
      .eq('user_id', user.userId)
      .order('updated_at', { ascending: false });

    if (symbol) {
      query = query.eq('symbol', symbol);
    }

    const { data, error } = await query;
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ strategies: data || [] });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

// POST: 保存/更新AI分析结果到数据库
export async function POST(request: Request) {
  try {
    const user = requireAuth(request);
    const body = await request.json();
    const { symbol, analysis, error_entry } = body;

    if (!symbol) {
      return NextResponse.json({ error: '缺少symbol参数' }, { status: 400 });
    }

    const supabase = getServiceClient();

    // Check if strategy exists for this symbol
    const { data: existing } = await supabase
      .from('ai_contract_strategies')
      .select('id, analysis_history, error_log, strategy_data, total_trades, win_trades, total_pnl')
      .eq('user_id', user.userId)
      .eq('symbol', symbol)
      .maybeSingle();

    if (existing) {
      // Update existing
      const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };

      if (analysis) {
        // Append to analysis_history (keep last 50)
        const history = Array.isArray(existing.analysis_history) ? existing.analysis_history : [];
        history.unshift({ ...analysis, timestamp: Date.now() });
        if (history.length > 50) history.length = 50;
        updates.analysis_history = history;
        updates.strategy_data = {
          ...(existing.strategy_data || {}),
          last_analysis: analysis,
          trend: analysis.trend,
          action: analysis.action,
          confidence: analysis.confidence,
        };
        updates.last_analysis_at = new Date().toISOString();
      }

      if (error_entry) {
        const errors = Array.isArray(existing.error_log) ? existing.error_log : [];
        errors.unshift({ ...error_entry, timestamp: Date.now() });
        if (errors.length > 30) errors.length = 30;
        updates.error_log = errors;
      }

      const { data, error } = await supabase
        .from('ai_contract_strategies')
        .update(updates)
        .eq('id', existing.id)
        .select()
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ strategy: data });
    } else {
      // Insert new
      const insertData: Record<string, unknown> = {
        user_id: user.userId,
        symbol,
        strategy_data: analysis ? { last_analysis: analysis, trend: analysis.trend, action: analysis.action, confidence: analysis.confidence } : {},
        analysis_history: analysis ? [{ ...analysis, timestamp: Date.now() }] : [],
        error_log: error_entry ? [{ ...error_entry, timestamp: Date.now() }] : [],
        last_analysis_at: analysis ? new Date().toISOString() : null,
      };

      const { data, error } = await supabase
        .from('ai_contract_strategies')
        .insert(insertData)
        .select()
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ strategy: data }, { status: 201 });
    }
  } catch (error) {
    return apiErrorResponse(error);
  }
}
