import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase";
import jwt from "jsonwebtoken";

function getUserId(req: Request): string | null {
  const auth = req.headers.get("authorization");
  if (!auth) return null;
  try {
    const decoded = jwt.verify(auth.replace("Bearer ", ""), process.env.JWT_SECRET!) as { userId: string };
    return decoded.userId;
  } catch { return null; }
}

async function requireAdmin(req: Request) {
  const userId = getUserId(req);
  if (!userId) return { error: "请先登录", status: 401 };
  const supabase = getServiceClient();
  const { data } = await supabase.from("users").select("is_admin").eq("id", userId).single();
  if (!data?.is_admin) return { error: "无管理员权限", status: 403 };
  return { userId };
}

export async function GET(req: Request) {
  const check = await requireAdmin(req);
  if ("error" in check) return NextResponse.json({ error: check.error }, { status: check.status });

  const { searchParams } = new URL(req.url);
  const action = searchParams.get("action");
  const supabase = getServiceClient();

  if (action === "users") {
    const { data } = await supabase.from("users")
      .select("id, email, username, membership_level, membership_expires_at, balance, is_admin, created_at")
      .order("created_at", { ascending: false });
    return NextResponse.json({ data });
  }

  if (action === "strategies") {
    const { data } = await supabase.from("strategies")
      .select("id, name, author_id, is_public, is_for_sale, price, rating, total_reviews, total_purchases, status, strategy_type, symbol, created_at")
      .order("created_at", { ascending: false });
    return NextResponse.json({ data });
  }

  if (action === "recharge_orders") {
    const { data } = await supabase.from("recharge_orders")
      .select("*, users!inner(email, username)")
      .order("created_at", { ascending: false });
    return NextResponse.json({ data });
  }

  if (action === "membership_plans") {
    const { data } = await supabase.from("membership_plans").select("*").order("price_monthly", { ascending: true });
    return NextResponse.json({ data });
  }

  if (action === "stats") {
    const [users, strategies, orders, recharges] = await Promise.all([
      supabase.from("users").select("id", { count: "exact", head: true }),
      supabase.from("strategies").select("id", { count: "exact", head: true }),
      supabase.from("orders").select("id", { count: "exact", head: true }),
      supabase.from("recharge_orders").select("id", { count: "exact", head: true }),
    ]);
    return NextResponse.json({
      data: {
        totalUsers: users.count || 0,
        totalStrategies: strategies.count || 0,
        totalOrders: orders.count || 0,
        totalRecharges: recharges.count || 0,
      },
    });
  }

  return NextResponse.json({ error: "未知操作" }, { status: 400 });
}

export async function POST(req: Request) {
  const check = await requireAdmin(req);
  if ("error" in check) return NextResponse.json({ error: check.error }, { status: check.status });

  const body = await req.json();
  const { action } = body;
  const supabase = getServiceClient();

  // Approve recharge
  if (action === "approve_recharge") {
    const { id, amount, user_id } = body;
    await supabase.from("recharge_orders").update({ status: "approved", admin_note: "已通过", updated_at: new Date().toISOString() }).eq("id", id);
    // Add balance
    const { data: user } = await supabase.from("users").select("balance").eq("id", user_id).single();
    const newBalance = (Number(user?.balance) || 0) + Number(amount);
    await supabase.from("users").update({ balance: newBalance, updated_at: new Date().toISOString() }).eq("id", user_id);
    // Create transaction
    await supabase.from("transactions").insert({ user_id, type: "recharge", amount, description: "充值审核通过", reference_id: id, status: "completed" });
    return NextResponse.json({ success: true });
  }

  // Reject recharge
  if (action === "reject_recharge") {
    const { id, reason } = body;
    await supabase.from("recharge_orders").update({ status: "rejected", admin_note: reason || "已拒绝", updated_at: new Date().toISOString() }).eq("id", id);
    return NextResponse.json({ success: true });
  }

  // Toggle strategy public/sale
  if (action === "update_strategy") {
    const { id, ...updates } = body;
    delete updates.action;
    await supabase.from("strategies").update({ ...updates, updated_at: new Date().toISOString() }).eq("id", id);
    return NextResponse.json({ success: true });
  }

  // Update user
  if (action === "update_user") {
    const { id, ...updates } = body;
    delete updates.action;
    await supabase.from("users").update({ ...updates, updated_at: new Date().toISOString() }).eq("id", id);
    return NextResponse.json({ success: true });
  }

  // Update membership plan
  if (action === "update_plan") {
    const { id, ...updates } = body;
    delete updates.action;
    await supabase.from("membership_plans").update(updates).eq("id", id);
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: "未知操作" }, { status: 400 });
}
