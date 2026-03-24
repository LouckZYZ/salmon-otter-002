import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase";
import { Resend } from "resend";

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

export async function POST(req: Request) {
  try {
    const { email, type = "register" } = await req.json();
    if (!email) return NextResponse.json({ error: "请输入邮箱" }, { status: 400 });

    const supabase = getServiceClient();

    // For register, check email not taken
    if (type === "register") {
      const { data: existing } = await supabase.from("users").select("id").eq("email", email).limit(1);
      if (existing && existing.length > 0) {
        return NextResponse.json({ error: "该邮箱已注册" }, { status: 400 });
      }
    }

    // For reset, check email exists
    if (type === "reset") {
      const { data: existing } = await supabase.from("users").select("id").eq("email", email).limit(1);
      if (!existing || existing.length === 0) {
        return NextResponse.json({ error: "该邮箱未注册" }, { status: 400 });
      }
    }

    // Rate limit: max 1 code per minute
    const oneMinAgo = new Date(Date.now() - 60000).toISOString();
    const { data: recent } = await supabase
      .from("email_verifications")
      .select("id")
      .eq("email", email)
      .gte("created_at", oneMinAgo)
      .limit(1);

    if (recent && recent.length > 0) {
      return NextResponse.json({ error: "发送过于频繁，请1分钟后再试" }, { status: 429 });
    }

    // Generate 6 digit code
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expires_at = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 min

    await supabase.from("email_verifications").insert({ email, code, type, expires_at });

    // Send real email via Resend
    if (resend) {
      const subject = type === "register" ? "注册验证码" : "密码重置验证码";
      try {
        await resend.emails.send({
          from: process.env.RESEND_FROM_EMAIL || "noreply@resend.dev",
          to: email,
          subject: `【阳明量化】${subject}`,
          html: `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 40px 20px;">
              <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: #8b5cf6; font-size: 24px; margin: 0;">阳明量化</h1>
                <p style="color: #888; font-size: 14px; margin-top: 8px;">AI智能量化交易平台</p>
              </div>
              <div style="background: #f8f9fa; border-radius: 12px; padding: 30px; text-align: center;">
                <p style="color: #333; font-size: 16px; margin: 0 0 20px;">您的${subject}是</p>
                <div style="background: #fff; border: 2px solid #8b5cf6; border-radius: 8px; padding: 15px; display: inline-block;">
                  <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #8b5cf6;">${code}</span>
                </div>
                <p style="color: #888; font-size: 13px; margin-top: 20px;">验证码有效期为 10 分钟，请尽快使用</p>
                <p style="color: #aaa; font-size: 12px; margin-top: 15px;">如非本人操作，请忽略此邮件</p>
              </div>
            </div>
          `,
        });
        console.log(`[EMAIL] Sent verification code to ${email} via Resend`);
        return NextResponse.json({ success: true, message: "验证码已发送到邮箱" });
      } catch (emailErr) {
        console.error(`[EMAIL ERROR]`, emailErr);
        // Fall back to dev mode if Resend fails
        return NextResponse.json({ success: true, message: "验证码已发送", _dev_code: code });
      }
    }

    // Dev mode: no Resend key configured, return code in response
    console.log(`[EMAIL CODE] ${email}: ${code} (type: ${type})`);
    return NextResponse.json({ success: true, message: "验证码已发送", _dev_code: code });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "服务器错误";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
