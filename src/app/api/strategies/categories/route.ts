import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase";
import jwt from "jsonwebtoken";

function getUserId(req: Request): string | null {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  try {
    const decoded = jwt.verify(auth.slice(7), process.env.JWT_SECRET || "secret") as { userId: string };
    return decoded.userId;
  } catch { return null; }
}

// GET: list user's categories
export async function GET(req: Request) {
  const userId = getUserId(req);
  if (!userId) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from("strategy_categories")
    .select("*")
    .eq("user_id", userId)
    .order("sort_order", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ categories: data || [] });
}

// POST: create a new category
export async function POST(req: Request) {
  const userId = getUserId(req);
  if (!userId) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const { name, color } = await req.json();
  if (!name?.trim()) return NextResponse.json({ error: "分类名称不能为空" }, { status: 400 });

  const supabase = getServiceClient();
  const { data, error } = await supabase
    .from("strategy_categories")
    .insert({ user_id: userId, name: name.trim(), color: color || "#8b5cf6" })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ category: data });
}

// DELETE: delete a category
export async function DELETE(req: Request) {
  const userId = getUserId(req);
  if (!userId) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "缺少分类ID" }, { status: 400 });

  const supabase = getServiceClient();
  const { error } = await supabase
    .from("strategy_categories")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
