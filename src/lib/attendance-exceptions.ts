/** A review-only view. Never changes attendance or calculates pay. */
export type ShiftWindow = { starts_at: string; ends_at: string; ends_next_day: boolean; late_grace_minutes: number; is_day_off: boolean };
export type WeeklySchedule = { starts_at: string; ends_at: string; weekdays: number[]; late_grace_minutes: number; user_id: number | null; branch_id: number; effective_from: string };
export type Punch = { check_in_at: string | null; check_out_at: string | null; status: string | null; location_status: string | null };
export type Flag = "late" | "early" | "missing_in" | "missing_out" | "no_punch" | "recorded_absent" | "pending_leave" | "pending_offsite" | "unknown_shift" | "day_off_punch" | "conflict" | "history_unconfirmed";
export const flagLabels: Record<Flag,string> = {
  late:"มาสาย", early:"ออกก่อนกะ", missing_in:"ไม่พบเวลาเข้า", missing_out:"ไม่พบเวลาออก",
  no_punch:"ยังไม่ลงเวลา (เลยเวลาเริ่มกะ)", recorded_absent:"บันทึกว่าขาดงาน", pending_leave:"ลารออนุมัติ",
  pending_offsite:"นอกสถานที่รออนุมัติ", unknown_shift:"ไม่พบกะที่กำหนด",
  day_off_punch:"ลงเวลาในวันหยุด", conflict:"ข้อมูลขัดกัน", history_unconfirmed:"กะย้อนหลังต้องตรวจสอบ",
};
export type ReviewRow = {
  user_id: number; employee_code: string; full_name: string; branch_id: number | null; branch_name: string | null;
  work_date: string; shift: ShiftWindow | null; check_in_at: string | null; check_out_at: string | null;
  recorded_status: string | null; flags: Flag[]; state: "review" | "complete" | "waiting" | "day_off" | "approved_leave" | "working";
};
export function selectShift(date: string, userId: number, branchId: number | null, daily: ShiftWindow | undefined, weekly: WeeklySchedule[], isHoliday: boolean): ShiftWindow | null {
  // Daily overrides are explicit, including fixed work on a public holiday.
  if (daily) return daily;
  if (isHoliday) return {starts_at:"00:00",ends_at:"00:01",ends_next_day:false,late_grace_minutes:0,is_day_off:true};
  const candidates = weekly.filter(s => s.branch_id === branchId && (s.user_id === userId || s.user_id === null) && s.effective_from <= date)
    .sort((a,b) => Number(b.user_id !== null) - Number(a.user_id !== null) || b.effective_from.localeCompare(a.effective_from));
  const s = candidates[0];
  if (!s) return null;
  const weekday = new Date(date + "T00:00:00Z").getUTCDay() || 7;
  return { starts_at:s.starts_at, ends_at:s.ends_at, ends_next_day:s.ends_at < s.starts_at, late_grace_minutes:s.late_grace_minutes, is_day_off:!s.weekdays.includes(weekday) };
}
function shiftInstant(date: string, time: string, nextDay = false) {
  return Date.parse(date + "T" + time.slice(0,5) + ":00+07:00") + (nextDay ? 86_400_000 : 0);
}
export function reviewAttendance(input: { date: string; now: number; shift: ShiftWindow | null; punch: Punch | null; leave: "pending" | "approved" | null; offsitePending: boolean; historyUnconfirmed: boolean }): Pick<ReviewRow,"flags"|"state"> {
  const {date,now,shift,punch,leave,offsitePending,historyUnconfirmed} = input;
  const flags: Flag[] = [];
  const checkIn = punch?.check_in_at ? Date.parse(punch.check_in_at) : NaN;
  const checkOut = punch?.check_out_at ? Date.parse(punch.check_out_at) : NaN;
  const hasIn = Number.isFinite(checkIn), hasOut = Number.isFinite(checkOut);
  const finish = (state: ReviewRow["state"]): Pick<ReviewRow,"flags"|"state"> => ({flags, state:flags.length ? "review":state});
  if (leave === "pending") flags.push("pending_leave");
  if (offsitePending || punch?.location_status === "out_of_range_pending") flags.push("pending_offsite");
  if (hasIn && hasOut && checkOut < checkIn) flags.push("conflict");
  if (leave === "approved" || punch?.status === "leave") {
    if (hasIn || hasOut) flags.push("conflict");
    return finish("approved_leave");
  }
  if (shift?.is_day_off || (!shift && punch?.status === "holiday")) {
    if (hasIn || hasOut) flags.push("day_off_punch");
    return finish("day_off");
  }
  if (punch?.status === "absent") {
    flags.push("recorded_absent");
    if (hasIn || hasOut) flags.push("conflict");
  }
  if (!hasIn && hasOut) flags.push("missing_in");
  if (!shift) {
    flags.push("unknown_shift");
    return finish(hasIn || hasOut ? "complete" : "waiting");
  }
  const start = shiftInstant(date, shift.starts_at);
  const end = shiftInstant(date, shift.ends_at, shift.ends_next_day);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    flags.push("unknown_shift");
    return finish("waiting");
  }
  // Historical branch/employment history is incomplete; do not infer absence
  // from a current roster with no confirmed daily assignment.
  if (historyUnconfirmed && !hasIn && !hasOut) {
    flags.push("history_unconfirmed");
    return finish("waiting");
  }
  const deadline = start + (Number(shift.late_grace_minutes) + 1) * 60_000;
  if (hasIn && checkIn >= deadline) flags.push("late");
  if (hasOut && checkOut < end) flags.push("early");
  // Pending requests require review first; don't classify missing check-in/absence from them.
  const pending = flags.includes("pending_leave") || flags.includes("pending_offsite");
  if (!hasIn && !hasOut && !pending && now >= Math.min(deadline,end) && !flags.includes("recorded_absent")) flags.push("no_punch");
  if (hasIn && !hasOut && now >= end && !pending) flags.push("missing_out");
  return finish(hasIn && hasOut ? "complete" : hasIn ? "working" : "waiting");
}
/** Quote CSV fields and prefix spreadsheet-formula starters, even after whitespace. */
export function csvCell(value: unknown): string {
  let field = String(value ?? "");
  if (/^\s*[=+\-@]/u.test(field) || /^[\t\r\n]/u.test(field)) field = "'" + field;
  return '"' + field.replace(/"/g, '""') + '"';
}
export const csvLine = (values: unknown[]) => values.map(csvCell).join(",");
