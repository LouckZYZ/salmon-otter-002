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

export async function GET(req: Request) {
  const userId = getUserId(req);
  if (!userId) return NextResponse.json({ error: "请先登录" }, { status: 401 });

  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from("dca_plans")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

export async function POST(req: Request) {
  const userId = getUserId(req);
  if (!userId) return NextResponse.json({ error: "请先登录" }, { status: 401 });

  const body = await req.json();
  const { symbol, side, total_amount, interval_hours, num_orders, leverage } = body;

  if (!symbol || !total_amount || !num_orders) {
    return NextResponse.json({ error: "请填写必要参数" }, { status: 400 });
  }

  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from("dca_plans")
    .insert({
      user_id: userId,
      symbol,
      side: side || "buy",
      total_amount,
      interval_hours: interval_hours || 24,
      num_orders,
      leverage: leverage || 1,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

export async function DELETE(req: Request) {
  const userId = getUserId(req);
  if (!userId) return NextResponse.json({ error: "请先登录" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "缺少ID" }, { status: 400 });

  const supabase = getServiceClient();
  const { error } = await supabase
    .from("dca_plans")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
