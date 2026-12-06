import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { setSession,verifyPassword } from "@/lib/auth";
export const runtime="nodejs";
export async function POST(req:Request){try{const body=await req.json();const email=String(body.email||"").trim().toLowerCase(),password=String(body.password||"");const rows=await sql`SELECT id,password_hash,account_status FROM user_accounts WHERE email=${email} AND account_status='active' LIMIT 1`;const account=rows[0] as {id:string,password_hash:string}|undefined;if(!account||!verifyPassword(password,account.password_hash))return NextResponse.json({error:"อีเมลหรือรหัสผ่านไม่ถูกต้อง"}, {status:401});await setSession(account.id);await sql`UPDATE user_accounts SET last_login_at=now() WHERE id=${account.id}`;return NextResponse.json({ok:true});}catch(e){console.error(e);return NextResponse.json({error:"เข้าสู่ระบบไม่สำเร็จ"}, {status:500});}}
