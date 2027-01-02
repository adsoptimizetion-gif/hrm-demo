"use client";

import React, { useEffect, useState } from "react";
import { getBangkokDate } from "@/lib/helpers";
import { Building2, CalendarDays, CheckCircle2, Clock3, MapPin, UserRound, Users, CalendarCheck, ArrowRight } from "lucide-react";
import OvertimePanel from "@/components/OvertimePanel";
import HrCalendar from "@/components/HrCalendar";
import HrEmployment from "@/components/HrEmployment";
import AttendanceExceptions from "@/components/AttendanceExceptions";


interface BranchItem {
  id: number;
  branch_code: string;
  branch_name: string;
  lat: number;
  lng: number;
  radius_meters: number;
  image_data?: string | null;
}

type MonthRow = { id: number; user_id: number; branch_id: number; full_name: string; photo_data?: string | null; work_date: string; check_in_at: string | null; check_out_at: string | null; status: string };
interface HrState {
  outsideRequests: { id: number; full_name: string; work_date: string; requested_at: string; distance_meters: number; radius_meters: number; reason: string; state: "pending" | "approved" | "rejected" }[];
  month: string;
  monthly: MonthRow[];
  currentUser: {
    id: number;
    username: string;
    employee_code?: string;
    full_name: string;
    role: string;
    department: string;
    branch_id: number | null;
    photo_data?: string | null;
  };
  canManage: boolean;
  date: string;
  branches: BranchItem[];
  attendance: Array<{
    id: number;
    work_date: string;
    user_id: number;
    branch_id: number;
    check_in_at: string | null;
    check_out_at: string | null;
    full_name: string;
    photo_data?: string | null;
    status: string;
    entry_mode: string;
    distance_meters: number | null;
    reason: string | null;
    device_id: string | null;
  }>;
  leaveRequests: Array<{
    id: number;
    full_name: string;
    leave_type: string;
    start_date: string;
    end_date: string;
    reason: string;
    status: string;
  }>;
  staffList: Array<{
    id: number;
    employee_code: string;
    username: string;
    full_name: string;
    role: string;
    department: string;
    photo_data?: string | null;
  }>;
  myAttendance: Array<{ id: number; work_date: string; check_in_at: string | null; check_out_at: string | null; status: string }>;
  loginLogs: Array<{
    id: number;
    username: string;
    device_id: string | null;
    account_count: number;
    logged_in_at: string;
  }>;
}

const attendanceLabels: Record<string, string> = { present: "มาทำงาน", late: "มาสาย", leave: "ลาอนุมัติแล้ว", leave_pending: "ลารออนุมัติ", absent: "ขาดงาน" };
const bangkokTime = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" });
function formatTime(value: string | null) {
  return value ? bangkokTime.format(new Date(value)) : "—";
}

export default function AttendancePanel({ management = false, navigationTab }: { management?: boolean; navigationTab?: string }) {

  const [outside, setOutside] = useState<{ lat: number; lng: number; distance: number; radius: number; branch: string } | null>(null);
  const [outsideReason, setOutsideReason] = useState("");
  const [outsideBusy, setOutsideBusy] = useState(false);
  const [clockNow, setClockNow] = useState<Date | null>(null);
  useEffect(() => {
    const updateClock = () => setClockNow(new Date());
    updateClock();
    const timer = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(timer);
  }, []);
  const [tab, setTab] = useState("history");
  useEffect(() => { if (management && navigationTab) setTab(navigationTab); }, [management, navigationTab]);
  const [approvalCounts, setApprovalCounts] = useState({ leave: 0, outside: 0, overtime: 0 });
  useEffect(() => {
    if (!management) return;
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await fetch("/api/hr/approval-counts", { cache: "no-store", signal: controller.signal });
        if (response.ok) {
          const counts = await response.json();
          if (!controller.signal.aborted) setApprovalCounts({
            leave: Number(counts.leave) || 0,
            outside: Number(counts.outside) || 0,
            overtime: Number(counts.overtime) || 0,
          });
        }
      } catch { /* Keep the last confirmed counts until the next refresh. */ }
    }
    void refresh();
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [management]);
  const [branch, setBranch] = useState("");
  const [employee, setEmployee] = useState("");
  const [month, setMonth] = useState(() => getBangkokDate().slice(0, 7));
  const [monthStatus, setMonthStatus] = useState("");
  const [date, setDate] = useState(getBangkokDate);
  const [attendanceRevision, setAttendanceRevision] = useState(0);
  const [hrData, setHrData] = useState<HrState | null>(null);
  const [message, setMessage] = useState("");

  const [selectedBranchId, setSelectedBranchId] = useState("");
  const [branchRadius, setBranchRadius] = useState("1000");

  const [manualUserId, setManualUserId] = useState("");
  const [manualStatus, setManualStatus] = useState<"present" | "late" | "leave" | "absent">("present");
  const [manualDate, setManualDate] = useState(getBangkokDate);
  const [manualIn, setManualIn] = useState("");
  const [manualOut, setManualOut] = useState("");
  const [manualReason, setManualReason] = useState("");

  const [leaveType, setLeaveType] = useState("sick");
  const [startDate, setStartDate] = useState(getBangkokDate());
  const [endDate, setEndDate] = useState(getBangkokDate());
  const [leaveReason, setLeaveReason] = useState("");

  async function loadHr() {
    const res = await fetch(`/api/hr?date=${date}&month=${month}&view=${management ? "management" : "personal"}`, { cache: "no-store" });
    if (res.status === 401) {
      setHrData(null);
      return;
    }
    if (!res.ok) setMessage("โหลดข้อมูลลงเวลาไม่สำเร็จ");
    if (res.ok) {
      const json: HrState = await res.json();
      setHrData(json);
      setAttendanceRevision((previous) => previous + 1);
      if (json.staffList?.length && !manualUserId) {
        setManualUserId(String(json.staffList[0].id));
      }
      if (json.branches?.length && !selectedBranchId) {
        const defaultB = json.branches[0];
        setSelectedBranchId(String(defaultB.id));
        setBranchRadius(String(defaultB.radius_meters));
      }
    }
  }

  useEffect(() => {
    loadHr().catch(() => setMessage("โหลดข้อมูลลงเวลาไม่สำเร็จ"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, month, management]);

  async function handleCheckout() {
    try {
      const res = await fetch("/api/hr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "check_out" }),
      });
      const data = await res.json();
      setMessage(res.ok ? "เช็กเอาต์เรียบร้อย" : data.error);
      if (res.ok) await loadHr();
    } catch {
      setMessage("เชื่อมต่อระบบลงเวลาไม่สำเร็จ");
    }
  }

  const [locating, setLocating] = useState(false);

  async function handleGpsCheckin() {
    setMessage("");
    setOutside(null);
    if (!navigator.geolocation) {
      setMessage("อุปกรณ์นี้ไม่รองรับ GPS กรุณาแจ้ง Manager/HR ลงเวลาด้วยมือ");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
        const res = await fetch("/api/hr", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "gps_checkin",
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          }),
        });
        const data = await res.json();
        if (data.outside) {
          setOutside({ lat: pos.coords.latitude, lng: pos.coords.longitude, distance: data.distance_meters,
            radius: data.radius_meters, branch: data.branch_name || "สาขาของบัญชี" });
        }
        setMessage(
          res.ok
            ? data.duplicate ? `เช็กอินไว้แล้ว เวลา ${formatTime(data.record.check_in_at)}` : `เช็กอินสำเร็จที่ ${data.branch_name || "สาขาของบัญชี"} (ระยะห่าง ${data.distance_meters} ม. / รัศมีที่ตั้งไว้ ${data.radius_meters} ม.)`
            : data.error
        );
        if (res.ok) await loadHr();
        } catch {
          setMessage("เชื่อมต่อระบบไม่สำเร็จ กรุณาตรวจประวัติก่อนเช็กอินซ้ำ");
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setMessage("ไม่สามารถดึงพิกัด GPS ได้ กรุณาอนุญาตตำแหน่งหรือแจ้ง Manager/HR ลงเวลาด้วยมือ");
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    );
  }

  async function submitOutside(data: Record<string, unknown>, success: string) {
    setOutsideBusy(true);
    try {
      const response = await fetch("/api/hr", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      const result = await response.json();
      setMessage(response.ok ? success : result.error);
      if (response.ok) {
        setOutside(null);
        setOutsideReason("");
        await loadHr();
      }
    } catch {
      setMessage("เชื่อมต่อระบบไม่สำเร็จ กรุณาตรวจสถานะก่อนลองใหม่");
    } finally {
      setOutsideBusy(false);
    }
  }

  async function handleSaveRadius(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    const res = await fetch("/api/hr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_branch_radius",
        branch_id: Number(selectedBranchId),
        radius_meters: Number(branchRadius),
      }),
    });
    const data = await res.json();
    setMessage(res.ok ? `อัปเดตรัศมีสาขาเป็น ${data.branch.radius_meters} เมตรแล้ว` : data.error);
    await loadHr();
  }

  async function handleManualAttendance(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    const res = await fetch("/api/hr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "manual_attendance",
        user_id: Number(manualUserId),
        status: manualStatus,
        work_date: manualDate,
        check_in_time: manualIn,
        check_out_time: manualOut,
        reason: manualReason,
      }),
    });
    const data = await res.json();
    setMessage(res.ok ? "บันทึกการลงเวลาด้วยมือเรียบร้อย" : data.error);
    if (res.ok) setManualReason("");
    await loadHr();
  }

  async function handleRequestLeave(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    const res = await fetch("/api/hr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "request_leave",
        leave_type: leaveType,
        start_date: startDate,
        end_date: endDate,
        reason: leaveReason,
      }),
    });
    const data = await res.json();
    setMessage(res.ok ? "ส่งคำขอลาเรียบร้อย รอการอนุมัติ" : data.error);
    if (res.ok) setLeaveReason("");
    await loadHr();
  }

  async function handleReviewLeave(leaveId: number, decision: "approved" | "rejected") {
    setMessage("");
    const res = await fetch("/api/hr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "review_leave", leave_id: leaveId, decision }),
    });
    const data = await res.json();
    setMessage(res.ok ? "อัปเดตสถานะคำขอลาแล้ว" : data.error);
    await loadHr();
  }

  if (!hrData) return <p role="status">{message || "กำลังโหลดข้อมูลลงเวลา…"}</p>;

  if (management && !hrData.canManage) return <p>คุณไม่มีสิทธิ์จัดการ HR</p>;
  const matches = (row: { branch_id: number; user_id: number }) =>
    (!branch || String(row.branch_id) === branch) && (!employee || String(row.user_id) === employee);
  const sharedDevices = new Set(hrData.loginLogs.filter((log) => log.account_count > 1).map((log) => log.device_id));
  const monthly = (hrData.month === month ? hrData.monthly : []).filter(matches);
  const todayDate = getBangkokDate();
  const todayAttendance = hrData.myAttendance.find((row) => row.work_date.slice(0, 10) === todayDate);
  const teamRows = (hrData.attendance || []).filter((row) => !branch || String(row.branch_id) === branch);
  const teamStats = {
    present: teamRows.filter((row) => row.status === "present").length,
    late: teamRows.filter((row) => row.status === "late").length,
    absent: teamRows.filter((row) => row.status === "absent").length,
    leave: teamRows.filter((row) => row.status === "leave" || row.status === "leave_pending").length,
  };
  const pendingLeaves = (hrData.leaveRequests || []).filter((row) => row.status === "pending").slice(0, 3);
  const currentTime = clockNow
    ? new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(clockNow)
    : "--:--:--";
  const currentDate = clockNow
    ? new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(clockNow)
    : "";

  return (
    <div className="space-y-5 pb-4">
      {!management && (
        <section id="mobile-profile" className="flex items-center gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-blue-100 text-blue-800 ring-1 ring-blue-100">
            {hrData.currentUser.photo_data ? <img src={hrData.currentUser.photo_data} alt={hrData.currentUser.full_name} className="h-full w-full object-cover" /> : <UserRound className="h-8 w-8" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-slate-500">สวัสดี, วันนี้ทำงานราบรื่นนะครับ</p>
            <h1 className="mt-0.5 truncate text-xl font-bold tracking-tight text-[#122546]">{hrData.currentUser.full_name}</h1>
            <p className="mt-0.5 text-xs text-slate-500">{hrData.currentUser.employee_code || hrData.currentUser.username} · {hrData.currentUser.department}</p>
          </div>
          <div className="hidden h-10 w-10 place-items-center rounded-xl bg-slate-50 text-[#1764e8] sm:grid"><ArrowRight className="h-5 w-5" /></div>
        </section>
      )}
      {!management && (
        <section id="mobile-checkin" className="scroll-mt-24 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="grid gap-4 p-4 sm:p-6 lg:grid-cols-[1.15fr_0.85fr]">
            <div className="rounded-2xl bg-gradient-to-br from-blue-50 via-white to-slate-50 p-5 text-center sm:p-7">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#1764e8] shadow-sm">
                <Clock3 className="h-6 w-6" />
              </div>
              <p className="text-sm font-semibold text-slate-600">{currentDate}</p>
              <p aria-live="off" className="mt-2 text-4xl font-bold tracking-tight text-[#122546] sm:text-5xl">{currentTime}</p>
              <button
                type="button"
                onClick={handleGpsCheckin}
                disabled={locating || Boolean(todayAttendance?.check_in_at)}
                className="mt-5 flex min-h-[68px] w-full items-center justify-center gap-3 rounded-2xl bg-[#1764e8] px-5 py-4 text-lg font-bold text-white shadow-md shadow-blue-900/15 transition hover:bg-blue-700 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-blue-300 disabled:cursor-not-allowed disabled:bg-slate-400 disabled:shadow-none"
              >
                <MapPin className="h-6 w-6 shrink-0" />
                <span>{locating ? "กำลังตรวจตำแหน่ง…" : todayAttendance?.check_in_at ? `เช็กอินแล้ว · ${formatTime(todayAttendance.check_in_at)}` : "เช็กอินเข้างาน"}</span>
              </button>
              <p className="mt-3 flex items-center justify-center gap-2 text-xs text-slate-500">
                <MapPin className="h-4 w-4 shrink-0" />
                ตรวจสอบตำแหน่ง GPS เมื่อแตะเช็กอิน
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-blue-50 text-[#1764e8]">{hrData.branches.find((item) => item.id === hrData.currentUser.branch_id)?.image_data ? <img src={hrData.branches.find((item) => item.id === hrData.currentUser.branch_id)?.image_data || ""} alt="" className="h-full w-full object-cover" /> : <Building2 className="h-5 w-5" />}</span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-500">สาขาที่สังกัด</p>
                  <p className="mt-1 break-words font-semibold text-slate-800">{hrData.branches.find((item) => item.id === hrData.currentUser.branch_id)?.branch_name ?? "ยังไม่ได้กำหนดสาขา"}</p>
                </div>
              </div>
              <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-xs font-medium text-slate-500">เวลาเข้างานวันนี้</p>
                  <p className="mt-1 flex items-center gap-2 font-semibold text-slate-800">
                    {todayAttendance?.check_in_at ? <><CheckCircle2 className="h-4 w-4 text-emerald-600" />{formatTime(todayAttendance.check_in_at)}</> : <><Clock3 className="h-4 w-4 text-slate-400" />ยังไม่ได้เช็กอิน</>}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-xs font-medium text-slate-500">เวลาออกงาน</p>
                  <p className="mt-1 font-semibold text-slate-800">{todayAttendance?.check_out_at ? formatTime(todayAttendance.check_out_at) : todayAttendance?.check_in_at ? "ยังไม่ได้เช็กเอาต์" : "—"}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCheckout}
                disabled={!todayAttendance?.check_in_at || Boolean(todayAttendance?.check_out_at)}
                className="min-h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-400"
              >
                เช็กเอาต์
              </button>
            </div>
          </div>
        </section>
      )}
      {message && <p role="status" className="rounded-lg border border-slate-200 bg-white p-3 text-sm">{message}</p>}
      {management && tab === "profile" && <section className="mx-auto max-w-3xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="bg-[#132644] p-6 text-white sm:p-8"><p className="text-sm text-blue-100">My Profile</p><h1 className="mt-1 text-2xl font-bold">ข้อมูลผู้ใช้งาน</h1></div>
        <div className="-mt-2 flex flex-col items-center gap-4 p-6 sm:flex-row sm:p-8">
          <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-3xl bg-blue-100 text-blue-800 ring-4 ring-white shadow">{hrData.currentUser.photo_data ? <img src={hrData.currentUser.photo_data} alt={hrData.currentUser.full_name} className="h-full w-full object-cover" /> : <UserRound className="h-11 w-11" />}</div>
          <div className="text-center sm:text-left"><h2 className="text-xl font-bold text-[#132644]">{hrData.currentUser.full_name}</h2><p className="text-sm text-slate-500">{hrData.currentUser.employee_code || hrData.currentUser.username}</p><p className="mt-1 text-sm font-medium text-blue-700">{hrData.currentUser.department} · {hrData.currentUser.role}</p></div>
        </div>
        <div className="grid gap-3 px-6 pb-7 sm:grid-cols-2 sm:px-8"><div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs text-slate-500">สาขา</p><div className="mt-2 flex items-center gap-3"><span className="grid h-12 w-12 place-items-center overflow-hidden rounded-xl bg-blue-100 text-blue-700">{hrData.branches.find((b)=>b.id===hrData.currentUser.branch_id)?.image_data?<img src={hrData.branches.find((b)=>b.id===hrData.currentUser.branch_id)?.image_data||""} alt="" className="h-full w-full object-cover"/>:<Building2 className="h-5 w-5"/>}</span><strong>{hrData.branches.find((b)=>b.id===hrData.currentUser.branch_id)?.branch_name||"ยังไม่ได้กำหนด"}</strong></div></div><div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs text-slate-500">สถานะวันนี้</p><strong className="mt-2 block text-lg">{todayAttendance?.check_in_at?formatTime(todayAttendance.check_in_at):"ยังไม่ได้เช็กอิน"}</strong></div></div>
      </section>}
      {management && tab === "history" && <div className="flex items-center justify-between rounded-3xl bg-[#132644] px-5 py-5 text-white shadow-lg shadow-slate-900/10 sm:px-7">
        <div><p className="text-sm font-medium text-blue-100">Manager Overview</p><h1 className="mt-1 text-2xl font-bold">ภาพรวมทีมวันนี้</h1><p className="mt-1 text-sm text-blue-100">{currentDate || todayDate} · {teamRows.length} คนในทีม</p></div>
        <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-white/15 text-white">{hrData.currentUser.photo_data ? <img src={hrData.currentUser.photo_data} alt="" className="h-full w-full object-cover" /> : <Users className="h-7 w-7" />}</div>
      </div>}
      {management && tab === "history" && <div className="flex flex-wrap gap-2">
        {["admin", "owner"].includes(hrData.currentUser.role) && <select aria-label="กรองสาขา" value={branch} onChange={(e) => { setBranch(e.target.value); setEmployee(""); }} className="rounded border p-2">
          <option value="">ทุกสาขา</option>{hrData.branches.map((item) => <option key={item.id} value={item.id}>{item.branch_name}</option>)}
        </select>}
        <select aria-label="กรองพนักงาน" value={employee} onChange={(e) => setEmployee(e.target.value)} className="rounded border p-2">
          <option value="">พนักงานทั้งหมด</option>{[...new Map([...hrData.attendance, ...hrData.monthly].filter((row) => !branch || String(row.branch_id) === branch).map((row) => [row.user_id, row.full_name])).entries()].map(([id,name]) =>
            <option key={id} value={id}>{name}</option>)}
        </select>
      </div>}
      {management && tab === "history" && <section aria-label="สถิติการเข้างานวันนี้" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {label:"มาทำงาน",count:teamStats.present,style:"bg-sky-50 text-sky-800",icon:"👥"},
          {label:"มาสาย",count:teamStats.late,style:"bg-amber-50 text-amber-800",icon:"◷"},
          {label:"ขาดงาน",count:teamStats.absent,style:"bg-rose-50 text-rose-800",icon:"×"},
          {label:"ลางาน",count:teamStats.leave,style:"bg-violet-50 text-violet-800",icon:"▣"},
        ].map((item)=><article key={item.label} className={`rounded-2xl border border-white p-4 shadow-sm ${item.style}`}><span className="text-2xl">{item.icon}</span><strong className="mt-2 block text-2xl font-bold">{item.count}</strong><span className="text-sm font-medium">{item.label}</span></article>)}
      </section>}
      {management && tab === "history" && <section className="grid gap-4 xl:grid-cols-[1fr_1.2fr]">
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex items-center justify-between"><div><h2 className="text-lg font-bold text-[#132644]">Pending Leave Requests ({pendingLeaves.length})</h2><p className="text-sm text-slate-500">คำขอลาที่รอการพิจารณา</p></div><button type="button" onClick={()=>setTab("leave")} className="rounded-xl px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50">ดูทั้งหมด <ArrowRight className="inline h-4 w-4" /></button></div>
          <div className="divide-y divide-slate-100">{pendingLeaves.map((lr)=><div key={lr.id} className="flex items-center gap-3 py-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700"><CalendarCheck className="h-5 w-5" /></span><div className="min-w-0 flex-1"><p className="truncate font-semibold text-slate-800">{lr.full_name}</p><p className="text-xs text-slate-500">{lr.leave_type} · {lr.start_date.slice(0,10)} – {lr.end_date.slice(0,10)}</p></div><button type="button" onClick={()=>handleReviewLeave(lr.id,"approved")} className="min-h-10 rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white">อนุมัติ</button></div>)}
            {!pendingLeaves.length && <p className="py-6 text-center text-sm text-slate-500">ไม่มีคำขอรออนุมัติ</p>}
          </div>
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex items-center justify-between"><div><h2 className="text-lg font-bold text-[#132644]">Team Attendance</h2><p className="text-sm text-slate-500">รายชื่อทีมและสถานะลงเวลาวันนี้</p></div><button type="button" onClick={()=>setTab("employment")} className="rounded-xl p-2 text-blue-700 hover:bg-blue-50" aria-label="ดูรายชื่อทีม"><ArrowRight className="h-5 w-5" /></button></div>
          <div className="divide-y divide-slate-100">{teamRows.slice(0,5).map((person)=><div key={person.user_id} className="flex items-center gap-3 py-3"><span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-sky-100 text-sky-800">{person.photo_data ? <img src={person.photo_data} alt="" className="h-full w-full object-cover" /> : <UserRound className="h-5 w-5" />}</span><div className="min-w-0 flex-1"><p className="truncate font-semibold text-slate-800">{person.full_name}</p><p className="text-xs text-slate-500">{formatTime(person.check_in_at)} – {formatTime(person.check_out_at)}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">{attendanceLabels[person.status] || person.status}</span></div>)}
            {!teamRows.length && <p className="py-6 text-center text-sm text-slate-500">ยังไม่มีข้อมูลทีม</p>}
          </div>
        </div>
      </section>}
      {(!management || tab === "history") && <section id={management ? undefined : "mobile-history"} className="scroll-mt-24 space-y-3 rounded-xl border bg-white p-4 sm:p-5">
        <h2 className="font-semibold">สรุปประจำเดือน{management ? " · คน-วัน" : ""}</h2>
        <input type="month" aria-label="เดือนสรุป" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="rounded border p-2" />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{Object.entries(attendanceLabels).filter(([key]) => key !== "leave_pending").map(([key,label]) => {
          const colors:Record<string,string>={present:"border-sky-100 bg-sky-50 text-sky-900",late:"border-amber-100 bg-amber-50 text-amber-900",absent:"border-rose-100 bg-rose-50 text-rose-900",leave:"border-violet-100 bg-violet-50 text-violet-900"};
          return <button key={key} type="button" aria-pressed={monthStatus === key} onClick={() => setMonthStatus(monthStatus === key ? "" : key)}
            className={`min-h-24 rounded-2xl border p-3 text-left transition hover:-translate-y-0.5 ${colors[key] || "border-slate-100 bg-slate-50"} ${monthStatus===key?"ring-2 ring-blue-500":""}`}><strong className="block text-2xl font-bold">{monthly.filter((row) => row.status === key).length}</strong><span className="mt-1 block text-sm font-medium">{label}</span></button>;
        })}</div>
        {monthStatus && <ul className="space-y-1 text-sm">{monthly.filter((row) => row.status === monthStatus).map((row) =>
          <li key={row.id}><button type="button" className="underline" onClick={() => setDate(row.work_date)}>{row.work_date}</button>
            {" · "}{row.full_name} · {formatTime(row.check_in_at)} – {formatTime(row.check_out_at)}</li>)}</ul>}
      </section>}
      {management && <nav aria-label="จัดการ HR" className="sticky top-[64px] z-30 -mx-3 flex flex-nowrap gap-2 overflow-x-auto border-y border-slate-200 bg-white/95 p-2 backdrop-blur sm:static sm:mx-0 sm:flex-wrap sm:rounded-xl sm:border sm:p-3">
        {[["history","วันนี้และประวัติ"],["exceptions","ตรวจสอบเวลา"],["leave","อนุมัติลา"],["manual","ลงเวลาด้วยมือ"],["radius","รัศมีเช็กอินสาขา"],["devices","Device ID"],["outside","เช็กอินนอกสถานที่"],["overtime","เวลาทำงานและ OT"],["calendar","ปฏิทิน"],["employment","พนักงาน"],["annual","รายงานประจำปี"],["profile","โปรไฟล์"]].map(([key,label]) =>
          <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}
            className={`rounded-lg px-3 py-2 text-sm ${tab === key ? "bg-[#122546] text-white" : "bg-slate-50"}`}>{label}{key === "leave" && approvalCounts.leave > 0 && <span
              aria-label={`${approvalCounts.leave} คำขอรออนุมัติ`}
              className="ml-2 inline-block rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-slate-950 motion-safe:animate-pulse">
              {approvalCounts.leave}
            </span>}</button>)}
      </nav>}
      {management && <section aria-label="สรุปคำขออนุมัติ" className="grid gap-3 md:grid-cols-3">
        {[
          {key:"leave",label:"คำขอลา",count:approvalCounts.leave},
          {key:"outside",label:"เช็กอินนอกสถานที่",count:approvalCounts.outside},
          {key:"overtime",label:"คำขอ OT",count:approvalCounts.overtime},
        ].map((item) => <button key={item.key} type="button" onClick={() => setTab(item.key)}
          className={`flex items-center justify-between rounded-xl border p-4 text-left shadow-sm transition hover:shadow ${item.count ? "border-amber-300 bg-amber-50 text-amber-950" : "border-slate-200 bg-white text-slate-700"}`}>
          <span><strong className="block">{item.label}</strong><span className="text-xs">{item.count ? "รอการอนุมัติ" : "ไม่มีรายการรออนุมัติ"}</span></span>
          <span className={`grid h-9 min-w-9 place-items-center rounded-full px-2 text-sm font-bold ${item.count ? "bg-amber-500 text-white" : "bg-slate-100"}`}>{item.count}</span>
        </button>)}
      </section>}
      {management && hrData.loginLogs.some((log) => log.account_count > 1) && (
        <section role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-red-900">
          <strong>พบหลายบัญชีใช้ Device ID เดียวกัน</strong>
          <button type="button" className="ml-3 underline" onClick={() => setTab("devices")}>ตรวจสอบอุปกรณ์</button>
        </section>
      )}
      {(!management || tab === "overtime") && <OvertimePanel management={management} />}
      {management && tab === "calendar" && <HrCalendar management />}
      {management && tab === "exceptions" && <AttendanceExceptions />}
      {management && (tab === "history" || tab === "annual") && <button type="button" onClick={()=>setTab("exceptions")} className="flex min-h-12 w-full items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-left text-sm font-semibold text-[#122546]">ตรวจสอบความผิดปกติการลงเวลา <ArrowRight className="h-4 w-4" /></button>}
      {management && (tab === "employment" || tab === "annual") && <HrEmployment key={tab} report={tab === "annual"} />}
      {management && tab === "devices" && (
        <section className="space-y-3 overflow-x-auto rounded-xl border bg-white p-5">
          <h2 className="font-semibold">อุปกรณ์ที่ใช้เข้าสู่ระบบ</h2>
          <p className="text-sm text-slate-600">การเข้าสู่ระบบล่าสุดของแต่ละบัญชีต่อ Device ID ใน 30 วันที่ผ่านมา</p>
          {hrData.loginLogs.length ? (
            <table className="w-full min-w-[550px] text-left text-sm">
              <thead><tr><th className="p-2">บัญชี</th><th className="p-2">Device ID</th><th className="p-2">เข้าระบบล่าสุด (เวลาไทย)</th><th className="p-2">สถานะ</th></tr></thead>
              <tbody>{hrData.loginLogs.map((log) => (
                <tr key={log.id} className={log.account_count > 1 ? "border-t bg-red-50 text-red-900" : "border-t"}>
                  <td className="p-2">{log.username}</td>
                  <td className="break-all p-2 font-mono text-xs">{log.device_id?.trim() || "—"}</td>
                  <td className="p-2">{new Date(log.logged_in_at).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}</td>
                  <td className="p-2">{log.account_count > 1 ? `ตรวจสอบ · ใช้ร่วม ${log.account_count} บัญชี` : log.device_id?.trim() ? "ไม่พบ ID ซ้ำ" : "ไม่มี Device ID"}</td>
                </tr>
              ))}</tbody>
            </table>
          ) : <p className="text-sm text-slate-500">ยังไม่มีประวัติการเข้าสู่ระบบ</p>}
        </section>
      )}
      {(!management || tab === "outside") && (
        <section className="space-y-3 rounded-xl border bg-white p-5">
          <h2 className="font-semibold">คำขอเช็กอินนอกสถานที่</h2>
          {outside && !management && (
            <form className="space-y-2" onSubmit={(e) => {
              e.preventDefault();
              if (!outsideBusy) void submitOutside({ action: "request_outside_checkin", lat: outside.lat, lng: outside.lng, reason: outsideReason }, "ส่งคำขอแล้ว รอผู้จัดการอนุมัติ");
            }}>
              <p>สาขาที่ใช้ตรวจ: {outside.branch} · ระยะห่าง {outside.distance} ม. · รัศมี {outside.radius} ม.</p>
              <textarea aria-label="เหตุผลที่เช็กอินนอกสถานที่" required maxLength={500} value={outsideReason}
                onChange={(e) => setOutsideReason(e.target.value)} className="block w-full rounded border p-2" placeholder="ระบุเหตุผล" />
              <button disabled={outsideBusy || !outsideReason.trim()} className="rounded bg-[#122546] px-3 py-2 text-white disabled:opacity-50">ส่งคำขออนุมัติ</button>
            </form>
          )}
          {(hrData.outsideRequests ?? []).map((item) => (
            <article key={item.id} className="space-y-2 rounded-lg border p-3 text-sm">
              <p><strong>{item.full_name}</strong> · {item.work_date} {formatTime(item.requested_at)} · {item.distance_meters} / {item.radius_meters} ม.</p>
              <p>{item.reason} · {item.state === "pending" ? "รออนุมัติ" : item.state === "approved" ? "อนุมัติแล้ว" : "ไม่อนุมัติ"}</p>
              {management && item.state === "pending" && <div className="flex gap-2">
                <button disabled={outsideBusy} type="button" className="rounded border px-3 py-1"
                  onClick={() => submitOutside({ action: "review_outside_checkin", id: item.id, decision: "approved" }, "อนุมัติและบันทึกเวลาแล้ว")}>อนุมัติ</button>
                <button disabled={outsideBusy} type="button" className="rounded border px-3 py-1"
                  onClick={() => submitOutside({ action: "review_outside_checkin", id: item.id, decision: "rejected" }, "ไม่อนุมัติคำขอแล้ว")}>ไม่อนุมัติ</button>
              </div>}
            </article>
          ))}
          {!outside && !(hrData.outsideRequests ?? []).length && <p className="text-sm text-slate-500">ยังไม่มีคำขอ</p>}
        </section>
      )}
      {management && tab === "history" && <section className="space-y-4 rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#122546] text-white">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
            </div>
            <div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Attendance log</p><h2 className="text-lg font-bold text-slate-900">ประวัติการลงเวลา</h2><p className="text-xs text-slate-500">ตรวจเวลาเข้า–ออกและสถานะของทีม</p></div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input aria-label="วันที่ลงเวลา" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-700" />
            <button type="button" onClick={() => setDate(getBangkokDate())} className="h-10 rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-200">วันนี้</button>
            {hrData.date === date && <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">{hrData.attendance.filter(matches).length} คน</span>}
          </div>
        </div>
        {hrData.date !== date ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">กำลังโหลดข้อมูล…</p> : <>
          <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 md:block">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500"><tr>
                <th className="px-4 py-3">พนักงาน</th><th className="px-4 py-3">เข้างาน</th><th className="px-4 py-3">เลิกงาน</th><th className="px-4 py-3">สถานะ</th><th className="px-4 py-3">Device ID</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">{hrData.attendance.filter(matches).map((row) => {
                const label = attendanceLabels[row.status] ?? row.status ?? "ยังไม่ลงเวลา";
                const tone = row.status === "present" ? "bg-emerald-50 text-emerald-700" : row.status === "late" ? "bg-amber-50 text-amber-700" : row.status === "leave" ? "bg-indigo-50 text-indigo-700" : row.status === "absent" ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-600";
                return <tr key={row.user_id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-semibold text-slate-800">{row.full_name}</td>
                  <td className="px-4 py-3 font-mono tabular-nums text-slate-700">{formatTime(row.check_in_at)}</td>
                  <td className="px-4 py-3 font-mono tabular-nums text-slate-700">{formatTime(row.check_out_at)}</td>
                  <td className="px-4 py-3"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>{label}</span></td>
                  <td className={sharedDevices.has(row.device_id) ? "max-w-[240px] break-all bg-rose-50 px-4 py-3 font-mono text-xs text-rose-800" : "max-w-[240px] break-all px-4 py-3 font-mono text-xs text-slate-500"}>
                    {row.device_id?.trim() || "—"}{sharedDevices.has(row.device_id) && <span className="ml-2 font-sans font-semibold">พบใช้ร่วมหลายบัญชี</span>}
                  </td>
                </tr>;
              })}</tbody>
            </table>
          </div>
          <div className="space-y-3 md:hidden">{hrData.attendance.filter(matches).map((row) => {
            const label = attendanceLabels[row.status] ?? row.status ?? "ยังไม่ลงเวลา";
            const tone = row.status === "present" ? "bg-emerald-50 text-emerald-700" : row.status === "late" ? "bg-amber-50 text-amber-700" : row.status === "leave" ? "bg-indigo-50 text-indigo-700" : row.status === "absent" ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-600";
            const shared = sharedDevices.has(row.device_id);
            return <article key={row.user_id} className={`rounded-2xl border p-4 ${shared ? "border-rose-200 bg-rose-50/40" : "border-slate-200 bg-white"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-bold text-slate-600">{row.full_name.trim().slice(0,1)}</span>
                  <span className="truncate font-semibold text-slate-900">{row.full_name}</span>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${tone}`}>{label}</span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-slate-50 p-3"><span className="block text-[10px] font-medium text-slate-400">เวลาเข้างาน</span><span className="mt-1 block font-mono text-base font-bold tabular-nums text-slate-800">{formatTime(row.check_in_at)}</span></div>
                <div className="rounded-xl bg-slate-50 p-3"><span className="block text-[10px] font-medium text-slate-400">เวลาออกงาน</span><span className="mt-1 block font-mono text-base font-bold tabular-nums text-slate-800">{formatTime(row.check_out_at)}</span></div>
              </div>
              <div className="mt-3 border-t border-slate-100 pt-3 text-[10px] text-slate-500"><span className="font-semibold text-slate-600">Device ID</span><span className="ml-2 break-all font-mono">{row.device_id?.trim() || "—"}</span>
                {shared && <p className="mt-2 rounded-lg bg-rose-100 px-3 py-2 font-semibold text-rose-800">พบใช้อุปกรณ์ร่วมหลายบัญชี</p>}
              </div>
            </article>;
          })}</div>
          {hrData.date === date && !hrData.attendance.filter(matches).length && <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">ไม่มีประวัติการลงเวลาในวันที่เลือก</p>}
        </>}
      </section>}
      {!management && <HrCalendar management={false} attendanceRevision={attendanceRevision} />}
        <div className="space-y-6">
          <section className="grid md:grid-cols-2 gap-6">
            {!management && <form id="mobile-leave" onSubmit={handleRequestLeave} className="scroll-mt-24 bg-white p-4 sm:p-5 rounded-xl shadow-sm space-y-3">
              <h2 className="font-bold text-slate-800">ยื่นคำขอลางาน</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <select
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value)}
                  className="border rounded-lg px-3 py-2 text-sm"
                >
                  <option value="sick">ลาป่วย</option>
                  <option value="personal">ลากิจ</option>
                  <option value="annual">ลาพักร้อน</option>
                </select>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
              <input
                placeholder="เหตุผลการลา"
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
              <button className="bg-slate-800 text-white px-4 py-2 rounded-lg text-sm">
                ส่งคำขอลา
              </button>
            </form>}

            {management && (tab === "radius" || tab === "manual") && (
              <div className="space-y-6">
                {tab === "radius" && <form onSubmit={handleSaveRadius} className="bg-white p-5 rounded-xl shadow-sm space-y-3">
                  <h2 className="font-bold text-slate-800">กำหนดรัศมีเช็กอินของสาขา (เมตร)</h2>
                  <div className="flex gap-2">
                    <select
                      value={selectedBranchId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setSelectedBranchId(id);
                        const found = hrData.branches.find((b) => String(b.id) === id);
                        if (found) setBranchRadius(String(found.radius_meters));
                      }}
                      className="border rounded-lg px-3 py-2 text-sm flex-1"
                    >
                      {hrData.branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.branch_code} — {b.branch_name} (ปัจจุบัน {b.radius_meters} ม.)
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={branchRadius}
                      onChange={(e) => setBranchRadius(e.target.value)}
                      className="border rounded-lg px-3 py-2 text-sm w-32"
                    />
                    <button className="bg-sky-600 hover:bg-sky-700 text-white px-4 py-2 rounded-lg text-sm">
                      บันทึกรัศมี
                    </button>
                  </div>
                </form>}

                {tab === "manual" && <form onSubmit={handleManualAttendance} className="bg-white p-5 rounded-xl shadow-sm space-y-3">
                  <h2 className="font-bold text-slate-800">ลงเวลาด้วยมือ (Manager / HR เท่านั้น)</h2>
                  <select
                    value={manualUserId}
                    onChange={(e) => setManualUserId(e.target.value)}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  >
                    {hrData.staffList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.employee_code} — {s.full_name} ({s.role})
                      </option>
                    ))}
                  </select>
                  <select
                    value={manualStatus}
                    onChange={(e) => setManualStatus(e.target.value as "present" | "late" | "leave" | "absent")}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="present">มาทำงาน</option>
                    <option value="late">มาสาย</option>
                    <option value="leave">ลา</option>
                    <option value="absent">ขาดงาน</option>
                  </select>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <label className="text-xs">วันที่<input required type="date" value={manualDate} onChange={(e) => setManualDate(e.target.value)} className="block w-full rounded-lg border border-slate-200 p-2" /></label>
                    <label className="text-xs">เวลาเข้า<input type="time" value={manualIn} onChange={(e) => setManualIn(e.target.value)} className="block w-full rounded-lg border border-slate-200 p-2" /></label>
                    <label className="text-xs">เวลาออก<input type="time" value={manualOut} onChange={(e) => setManualOut(e.target.value)} className="block w-full rounded-lg border border-slate-200 p-2" /></label>
                  </div>
                  <input
                    required
                    placeholder="ระบุเหตุผลที่ลงเวลาด้วยมือ (บังคับ)"
                    value={manualReason}
                    onChange={(e) => setManualReason(e.target.value)}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                  <button className="bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-lg text-sm">
                    บันทึกเวลาด้วยมือ
                  </button>
                </form>}
              </div>
            )}
          </section>

          {(!management || tab === "leave") && <section className="bg-white p-5 rounded-xl shadow-sm space-y-3">
            <h2 className="font-bold text-slate-800">รายการคำขอลา</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b text-slate-500">
                    <th className="py-2">พนักงาน</th>
                    <th>ประเภท</th>
                    <th>วันที่</th>
                    <th>เหตุผล</th>
                    <th>สถานะ</th>
                    {management && <th>จัดการ</th>}
                  </tr>
                </thead>
                <tbody>
                  {hrData.leaveRequests.map((lr) => (
                    <tr key={lr.id} className="border-b">
                      <td className="py-2">{lr.full_name}</td>
                      <td>{lr.leave_type}</td>
                      <td>
                        {lr.start_date.slice(0, 10)} ถึง {lr.end_date.slice(0, 10)}
                      </td>
                      <td>{lr.reason}</td>
                      <td>{lr.status}</td>
                      {management && (
                        <td className="space-x-2">{lr.status === "pending" && <>
                          <button
                            onClick={() => handleReviewLeave(lr.id, "approved")}
                            className="px-2.5 py-1 bg-emerald-600 text-white rounded text-xs"
                          >
                            อนุมัติ
                          </button>
                          <button
                            onClick={() => handleReviewLeave(lr.id, "rejected")}
                            className="px-2.5 py-1 bg-rose-600 text-white rounded text-xs"
                          >
                            ไม่อนุมัติ
                          </button>
                        </>}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>}
        </div>
    </div>
  );
}
