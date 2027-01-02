import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, isGlobalAdmin, isManagerOrHR, type UserRole } from "@/lib/auth";
import { getBangkokDate } from "@/lib/helpers";
import { sql } from "@/lib/db";
import { selectShift, reviewAttendance, type ReviewRow, type ShiftWindow, type WeeklySchedule, type Punch } from "@/lib/attendance-exceptions";

export const dynamic = "force-dynamic";
const reply = (body: object, status = 200) => NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
function validDate(date:string) {
  return /^20\d{2}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date;
}
export async function GET(req: NextRequest) {
  try {
    const session = await getSessionUser();
    if (!session) return reply({error:"กรุณาเข้าสู่ระบบ"},401);
    // Do not trust old role/branch assignments in a signed cookie.
    const [actor] = await sql`SELECT role, branch_id FROM users WHERE id=${session.id} AND is_active=TRUE`;
    if (!actor || !isManagerOrHR(actor.role as UserRole)) return reply({error:"ไม่มีสิทธิ์ดูรายงานนี้"},403);
    const all = isGlobalAdmin(actor.role as UserRole);
    if (!all && actor.branch_id == null) return reply({error:"บัญชีนี้ยังไม่ได้กำหนดสาขา"},403);
    const now = Date.now(), today = getBangkokDate(new Date(now));
    const date = req.nextUrl.searchParams.get("date") || today;
    if (!validDate(date) || date > today) return reply({error:"กรุณาเลือกวันที่ไม่เกินวันนี้"},400);
    const rawBranch = req.nextUrl.searchParams.get("branch");
    const branch = rawBranch ? Number(rawBranch) : null;
    if (branch !== null && (!Number.isSafeInteger(branch) || branch <= 0)) return reply({error:"สาขาไม่ถูกต้อง"},400);
    if (!all && branch !== null && branch !== Number(actor.branch_id)) return reply({error:"ไม่มีสิทธิ์ดูสาขานี้"},403);

    const [schema] = await sql`SELECT to_regclass('public.hr_shift_assignments') IS NOT NULL AS daily,
      to_regclass('public.hr_work_schedules') IS NOT NULL AS weekly,
      to_regclass('public.hr_employment') IS NOT NULL AS employment,
      to_regclass('public.outside_checkin_requests') IS NOT NULL AS offsite`;
    const [staff, branches, punches, leave, holidays, daily, weekly, employment, offsite] = await Promise.all([
      sql`SELECT u.id,u.employee_code,u.full_name,u.branch_id,b.branch_name
        FROM users u LEFT JOIN branches b ON b.id=u.branch_id
        WHERE u.is_active=TRUE AND (${all} OR u.branch_id=${actor.branch_id}) AND (${branch}::int IS NULL OR u.branch_id=${branch})
        ORDER BY u.full_name,u.id`,
      sql`SELECT id,branch_name FROM branches WHERE is_active=TRUE AND (${all} OR id=${actor.branch_id}) ORDER BY branch_name`,
      sql`SELECT a.user_id,a.check_in_at,a.check_out_at,a.status,a.location_status
        FROM attendance a JOIN users u ON u.id=a.user_id AND u.branch_id IS NOT DISTINCT FROM a.branch_id
        WHERE u.is_active=TRUE AND a.work_date=${date}::date AND (${all} OR a.branch_id=${actor.branch_id})
        AND (${branch}::int IS NULL OR a.branch_id=${branch})`,
      sql`SELECT l.user_id,CASE WHEN bool_or(l.status='approved') THEN 'approved' ELSE 'pending' END AS status
        FROM leave_requests l JOIN users u ON u.id=l.user_id AND u.branch_id IS NOT DISTINCT FROM l.branch_id
        WHERE u.is_active=TRUE AND ${date}::date BETWEEN l.start_date AND l.end_date AND l.status IN ('pending','approved')
        AND (${all} OR l.branch_id=${actor.branch_id}) AND (${branch}::int IS NULL OR l.branch_id=${branch}) GROUP BY l.user_id`,
      sql`SELECT branch_id FROM holidays WHERE holiday_date=${date}::date AND (branch_id IS NULL OR ${all} OR branch_id=${actor.branch_id})
        AND (${branch}::int IS NULL OR branch_id IS NULL OR branch_id=${branch})`,
      schema.daily ? sql`SELECT s.user_id,s.branch_id,s.starts_at::text,s.ends_at::text,s.ends_next_day,
        COALESCE((to_jsonb(s)->>'is_day_off')::boolean,FALSE) AS is_day_off,s.late_grace_minutes
        FROM hr_shift_assignments s JOIN users u ON u.id=s.user_id AND u.branch_id=s.branch_id
        WHERE u.is_active=TRUE AND s.work_date=${date}::date AND (${all} OR s.branch_id=${actor.branch_id})
        AND (${branch}::int IS NULL OR s.branch_id=${branch})` : Promise.resolve([]),
      schema.weekly ? sql`SELECT DISTINCT ON (s.branch_id,s.user_id) s.branch_id,s.user_id,s.starts_at::text,
        s.ends_at::text,s.weekdays,s.late_grace_minutes,s.effective_from::text
        FROM hr_work_schedules s LEFT JOIN users u ON u.id=s.user_id AND u.branch_id=s.branch_id
        WHERE s.effective_from<=${date}::date AND (s.user_id IS NULL OR u.is_active=TRUE)
          AND (${all} OR s.branch_id=${actor.branch_id}) AND (${branch}::int IS NULL OR s.branch_id=${branch})
        ORDER BY s.branch_id,s.user_id,s.effective_from DESC` : Promise.resolve([]),
      schema.employment ? sql`SELECT e.user_id,e.started_on::text,e.ended_on::text FROM hr_employment e JOIN users u ON u.id=e.user_id
        WHERE u.is_active=TRUE AND (${all} OR u.branch_id=${actor.branch_id}) AND (${branch}::int IS NULL OR u.branch_id=${branch})` : Promise.resolve([]),
      schema.offsite ? sql`SELECT DISTINCT r.user_id FROM outside_checkin_requests r JOIN users u ON u.id=r.user_id AND u.branch_id=r.branch_id
        WHERE u.is_active=TRUE AND r.work_date=${date}::date AND r.state='pending' AND (${all} OR r.branch_id=${actor.branch_id})
        AND (${branch}::int IS NULL OR r.branch_id=${branch})` : Promise.resolve([]),
    ]);
    const punchBy = new Map(punches.map(p=>[Number(p.user_id),p as unknown as Punch]));
    const leaveBy = new Map(leave.map(l=>[Number(l.user_id),l.status as "pending"|"approved"]));
    const dailyBy = new Map(daily.map(s=>[Number(s.user_id),s as unknown as ShiftWindow]));
    const employmentBy = new Map(employment.map(e=>[Number(e.user_id),e]));
    const pending = new Set(offsite.map(o=>Number(o.user_id)));
    const rows: ReviewRow[] = staff.flatMap(u=>{
      const id = Number(u.id), branchId = u.branch_id == null ? null : Number(u.branch_id), employed = employmentBy.get(id);
      if (employed && (date < employed.started_on || (employed.ended_on && date > employed.ended_on))) return [];
      const assigned = dailyBy.get(id), punch = punchBy.get(id) ?? null;
      const shift = selectShift(date,id,branchId,assigned,weekly as unknown as WeeklySchedule[],holidays.some(h=>h.branch_id===null || Number(h.branch_id)===branchId));
      const check = reviewAttendance({date,now,shift,punch,leave:leaveBy.get(id) ?? null,offsitePending:pending.has(id),
        historyUnconfirmed:date<today && !assigned});
      return [{user_id:id,employee_code:String(u.employee_code),full_name:String(u.full_name),branch_id:branchId,branch_name:u.branch_name ?? null,
        work_date:date,shift,check_in_at:punch?.check_in_at ?? null,check_out_at:punch?.check_out_at ?? null,recorded_status:punch?.status ?? null,...check}];
    });
    return reply({date,branches,rows,asOf:new Date(now).toISOString(),scope:"active_current_branch"});
  } catch (cause) {
    console.error("Read attendance exceptions:",cause);
    return reply({error:"โหลดรายงานตรวจสอบเวลาไม่สำเร็จ"},500);
  }
}
