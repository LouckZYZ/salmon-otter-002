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

// GET: list user's recharge orders
export async function GET(req: Request) {
  const userId = getUserId(req);
  if (!userId) return NextResponse.json({ error: "请先登录" }, { status: 401 });

  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from("recharge_orders")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

// POST: create recharge order
export async function POST(req: Request) {
  const userId = getUserId(req);
  if (!userId) return NextResponse.json({ error: "请先登录" }, { status: 401 });

  const body = await req.json();
  const { amount, payment_method, tx_hash } = body;

  if (!amount || !payment_method) {
    return NextResponse.json({ error: "请填写金额和付款方式" }, { status: 400 });
  }

  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from("recharge_orders")
    .insert({ user_id: userId, amount, payment_method, tx_hash: tx_hash || null })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}
