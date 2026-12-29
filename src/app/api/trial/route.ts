import { NextRequest, NextResponse } from "next/server";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { sql } from "@/lib/db";
import { hashPassword, verifyPassword, isNewPasswordValid } from "@/lib/password";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const cookie = "hrm_trial_session";
const digest = (v: string) => createHash("sha256").update(v).digest("hex");
const reply = (data: object, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
const fail = (error: string, status = 400) => reply({ error }, status);
const clean = (v: unknown, max = 100) => typeof v === "string" ? v.trim().slice(0, max) : "";
const uuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

async function company(req: NextRequest) {
  const token = req.cookies.get(cookie)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const [c] = await sql`SELECT c.id, c.name, c.access_code, c.expires_at
    FROM hrm_trial_sessions s JOIN hrm_trial_companies c ON c.id = s.company_id
    WHERE s.token_hash = ${digest(token)} AND s.expires_at > now() AND c.expires_at > now()`;
  return c ?? null;
}

async function allowAuth(req: NextRequest) {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("Missing auth configuration");
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const key = createHmac("sha256", secret).update("trial-auth:" + ip).digest("hex");
  const [r] = await sql`INSERT INTO hrm_trial_rate_limits (key,hits,expires_at)
    VALUES (${key},1,now()+interval '15 minutes')
    ON CONFLICT (key) DO UPDATE SET
      hits = CASE WHEN hrm_trial_rate_limits.expires_at <= now() THEN 1 ELSE hrm_trial_rate_limits.hits+1 END,
      expires_at = CASE WHEN hrm_trial_rate_limits.expires_at <= now() THEN now()+interval '15 minutes' ELSE hrm_trial_rate_limits.expires_at END
    RETURNING hits`;
  return Number(r.hits) <= 12;
}

function setSession(res: NextResponse, token: string) {
  res.cookies.set(cookie, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 43200 });
  return res;
}

export async function GET(req: NextRequest) {
  try {
    const c = await company(req);
    if (!c) return fail("กรุณาเข้าสู่ระบบทดลอง หรือระยะทดลองหมดอายุแล้ว", 401);
    const [branches, employees, attendance, leaves] = await Promise.all([
      sql`SELECT id,name FROM hrm_trial_branches WHERE company_id=${c.id} ORDER BY name`,
      sql`SELECT id,branch_id,name,position FROM hrm_trial_employees WHERE company_id=${c.id} ORDER BY name LIMIT 500`,
      sql`SELECT a.employee_id,a.work_date,a.checked_at,e.name FROM hrm_trial_attendance a
        JOIN hrm_trial_employees e ON e.company_id=a.company_id AND e.id=a.employee_id
        WHERE a.company_id=${c.id} ORDER BY a.checked_at DESC LIMIT 100`,
      sql`SELECT l.id,l.employee_id,l.leave_date,l.reason,l.status,e.name FROM hrm_trial_leaves l
        JOIN hrm_trial_employees e ON e.company_id=l.company_id AND e.id=l.employee_id
        WHERE l.company_id=${c.id} ORDER BY l.leave_date DESC LIMIT 100`
    ]);
    return reply({ company: c, branches, employees, attendance, leaves });
  } catch { return fail("โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่", 500); }
}

export async function POST(req: NextRequest) {
  try {
    const origin = req.headers.get("origin");
    const host = req.headers.get("host");
    if (!origin || !host || new URL(origin).host !== host) return fail("คำขอไม่ถูกต้อง", 403);
    if (Number(req.headers.get("content-length") || 0) > 8192) return fail("ข้อมูลมีขนาดใหญ่เกินไป", 413);
    const b = await req.json();
    const action = clean(b.action);
    if (action === "register" || action === "login") {
      if (!(await allowAuth(req))) return fail("ลองหลายครั้งเกินไป กรุณารอ 15 นาที", 429);
      const password = typeof b.password === "string" ? b.password : "";
      if (action === "register") {
        const name = clean(b.name);
        if (!name || !isNewPasswordValid(password)) return fail("กรอกชื่อบริษัทและรหัสผ่านอย่างน้อย 8 ตัวอักษร");
        const id = randomUUID(), branch = randomUUID(), e1 = randomUUID(), e2 = randomUUID(), e3 = randomUUID();
        const access = randomBytes(8).toString("hex").toUpperCase();
        const hash = await hashPassword(password);
        const token = randomBytes(32).toString("hex");
        await sql.transaction([
          sql`INSERT INTO hrm_trial_companies (id,access_code,name,password_hash) VALUES (${id},${access},${name},${hash})`,
          sql`INSERT INTO hrm_trial_branches (id,company_id,name) VALUES (${branch},${id},'สำนักงานใหญ่')`,
          sql`INSERT INTO hrm_trial_employees (id,company_id,branch_id,name,position) VALUES
            (${e1},${id},${branch},'พนักงานตัวอย่าง 01','เจ้าหน้าที่ HR'),
            (${e2},${id},${branch},'พนักงานตัวอย่าง 02','พนักงานทั่วไป'),
            (${e3},${id},${branch},'พนักงานตัวอย่าง 03','หัวหน้างาน')`,
          sql`INSERT INTO hrm_trial_sessions (token_hash,company_id,expires_at) VALUES (${digest(token)},${id},now()+interval '12 hours')`
        ]);
        return setSession(reply({ ok: true, access_code: access }), token);
      }
      const access = clean(b.access_code, 32).toUpperCase();
      if (!/^[A-F0-9]{16}$/.test(access) || !password) return fail("รหัสบริษัทหรือรหัสผ่านไม่ถูกต้อง", 401);
      const [c] = await sql`SELECT id,password_hash FROM hrm_trial_companies WHERE access_code=${access} AND expires_at>now()`;
      if (!c || !(await verifyPassword(password, String(c.password_hash))).valid) return fail("รหัสบริษัทหรือรหัสผ่านไม่ถูกต้อง หรือหมดอายุแล้ว", 401);
      const token = randomBytes(32).toString("hex");
      await sql`INSERT INTO hrm_trial_sessions (token_hash,company_id,expires_at) VALUES (${digest(token)},${c.id},now()+interval '12 hours')`;
      return setSession(reply({ ok: true }), token);
    }
    if (action === "logout") {
      const token = req.cookies.get(cookie)?.value;
      if (token) await sql`DELETE FROM hrm_trial_sessions WHERE token_hash=${digest(token)}`;
      const res = reply({ ok: true });
      res.cookies.set(cookie, "", { path: "/", maxAge: 0, httpOnly: true, sameSite: "strict" });
      return res;
    }
    const c = await company(req);
    if (!c) return fail("กรุณาเข้าสู่ระบบทดลองอีกครั้ง", 401);
    if (action === "branch") {
      const name = clean(b.name);
      if (!name) return fail("กรุณากรอกชื่อสาขา");
      await sql`INSERT INTO hrm_trial_branches (id,company_id,name) VALUES (${randomUUID()},${c.id},${name})`;
    } else if (action === "employee") {
      const name = clean(b.name), position = clean(b.position), branch = clean(b.branch_id);
      if (!name || !position || !uuid(branch)) return fail("กรอกข้อมูลพนักงานให้ครบ");
      const rows = await sql`INSERT INTO hrm_trial_employees (id,company_id,branch_id,name,position)
        SELECT ${randomUUID()},${c.id},id,${name},${position} FROM hrm_trial_branches
        WHERE company_id=${c.id} AND id=${branch} RETURNING id`;
      if (!rows.length) return fail("ไม่พบสาขา");
    } else if (action === "attendance") {
      const employee = clean(b.employee_id);
      if (!uuid(employee)) return fail("กรุณาเลือกพนักงาน");
      const rows = await sql`INSERT INTO hrm_trial_attendance (company_id,employee_id,work_date)
        SELECT ${c.id},id,(now() AT TIME ZONE 'Asia/Bangkok')::date FROM hrm_trial_employees
        WHERE company_id=${c.id} AND id=${employee} ON CONFLICT DO NOTHING RETURNING employee_id`;
      if (!rows.length) return fail("ไม่พบพนักงานหรือมีการลงเวลาวันนี้แล้ว");
    } else if (action === "leave") {
      const employee = clean(b.employee_id), date = clean(b.date,10), reason = clean(b.reason,300);
      if (!uuid(employee) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !reason) return fail("กรอกข้อมูลการลาให้ครบ");
      const rows = await sql`INSERT INTO hrm_trial_leaves (id,company_id,employee_id,leave_date,reason)
        SELECT ${randomUUID()},${c.id},id,${date}::date,${reason} FROM hrm_trial_employees
        WHERE company_id=${c.id} AND id=${employee} RETURNING id`;
      if (!rows.length) return fail("ไม่พบพนักงาน");
    } else if (action === "review") {
      const id = clean(b.id), status = clean(b.status);
      if (!uuid(id) || !["approved","rejected"].includes(status)) return fail("ข้อมูลไม่ถูกต้อง");
      const rows = await sql`UPDATE hrm_trial_leaves SET status=${status}
        WHERE company_id=${c.id} AND id=${id} AND status='pending' RETURNING id`;
      if (!rows.length) return fail("ไม่พบคำขอที่รออนุมัติ");
    } else return fail("ไม่รองรับรายการนี้");
    return reply({ ok: true });
  } catch { return fail("ดำเนินการไม่สำเร็จ กรุณาตรวจสอบข้อมูลและลองใหม่", 500); }
}
