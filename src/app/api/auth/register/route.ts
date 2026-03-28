import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

export async function POST(req: Request) {
  try {
    const { email, username, password, code } = await req.json();
    if (!email || !username || !password || !code) {
      return NextResponse.json({ error: "请填写所有字段" }, { status: 400 });
    }

    const supabase = getServiceClient();

    // Verify email code
    const now = new Date().toISOString();
    const { data: verification } = await supabase
      .from("email_verifications")
      .select("*")
      .eq("email", email)
      .eq("code", code)
      .eq("type", "register")
      .eq("used", false)
      .gte("expires_at", now)
      .order("created_at", { ascending: false })
      .limit(1);

    if (!verification || verification.length === 0) {
      return NextResponse.json({ error: "验证码无效或已过期" }, { status: 400 });
    }

    // Check existing
    const { data: existing } = await supabase
      .from("users")
      .select("id")
      .or(`email.eq.${email},username.eq.${username}`)
      .limit(1);

    if (existing && existing.length > 0) {
      return NextResponse.json({ error: "邮箱或用户名已存在" }, { status: 400 });
    }

    const password_hash = await bcrypt.hash(password, 12);

    const { data: user, error } = await supabase
      .from("users")
      .insert({ email, username, password_hash })
      .select("id, email, username, avatar_url, membership_level, membership_expires_at, balance, is_admin")
      .single();

    if (error) {
      return NextResponse.json({ error: "注册失败: " + error.message }, { status: 500 });
    }

    // Mark code as used
    await supabase.from("email_verifications").update({ used: true }).eq("id", verification[0].id);

    const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET!, { expiresIn: "7d" });

    return NextResponse.json({ user, token });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "服务器错误";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
