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

async function isAdmin(userId: string): Promise<boolean> {
  const supabase = getServiceClient();
  const { data } = await supabase.from("users").select("is_admin").eq("id", userId).single();
  return data?.is_admin === true;
}

// GET: anyone can read public config
export async function GET() {
  const supabase = getServiceClient();
  const { data, error } = await supabase.from("system_config").select("key, value, description");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const config: Record<string, string> = {};
  data?.forEach((row: { key: string; value: string }) => { config[row.key] = row.value; });
  return NextResponse.json({ data: config });
}

// PUT: admin only
export async function PUT(req: Request) {
  const userId = getUserId(req);
  if (!userId) return NextResponse.json({ error: "请先登录" }, { status: 401 });
  if (!(await isAdmin(userId))) return NextResponse.json({ error: "无权限" }, { status: 403 });

  const body = await req.json();
  const supabase = getServiceClient();

  const updates = Object.entries(body).map(([key, value]) =>
    supabase.from("system_config").upsert({ key, value: String(value), updated_at: new Date().toISOString() })
  );

  await Promise.all(updates);
  return NextResponse.json({ success: true });
}
