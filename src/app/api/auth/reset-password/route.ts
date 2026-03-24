import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase";
import bcrypt from "bcryptjs";

export async function POST(req: Request) {
  try {
    const { email, code, newPassword } = await req.json();
    if (!email || !code || !newPassword) {
      return NextResponse.json({ error: "请填写所有字段" }, { status: 400 });
    }

    const supabase = getServiceClient();

    // Verify code
    const now = new Date().toISOString();
    const { data: verification } = await supabase
      .from("email_verifications")
      .select("*")
      .eq("email", email)
      .eq("code", code)
      .eq("type", "reset")
      .eq("used", false)
      .gte("expires_at", now)
      .order("created_at", { ascending: false })
      .limit(1);

    if (!verification || verification.length === 0) {
      return NextResponse.json({ error: "验证码无效或已过期" }, { status: 400 });
    }

    // Update password
    const password_hash = await bcrypt.hash(newPassword, 12);
    const { error } = await supabase
      .from("users")
      .update({ password_hash, updated_at: now })
      .eq("email", email);

    if (error) {
      return NextResponse.json({ error: "密码重置失败" }, { status: 500 });
    }

    // Mark code as used
    await supabase
      .from("email_verifications")
      .update({ used: true })
      .eq("id", verification[0].id);

    return NextResponse.json({ success: true });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "服务器错误";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
