"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, Building2, CalendarDays, Check, Clock3, LogOut, Users, X } from "lucide-react";

type Company = { id: string; name: string; access_code: string; expires_at: string };
type Branch = { id: string; name: string };
type Employee = { id: string; branch_id: string; name: string; position: string };
type Attendance = { employee_id: string; name: string; work_date: string; checked_at: string };
type Leave = { id: string; name: string; leave_date: string; reason: string; status: string };
type Data = { company: Company; branches: Branch[]; employees: Employee[]; attendance: Attendance[]; leaves: Leave[] };
type Tab = "overview" | "people" | "attendance" | "leave";
const input = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";
const primary = "rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50";
const secondary = "rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50";
const panel = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const labels: Record<Tab,string> = { overview: "ภาพรวม", people: "พนักงานและสาขา", attendance: "ลงเวลา", leave: "การลา" };
const icons = { overview: <Clock3 size={18}/>, people: <Users size={18}/>, attendance: <CalendarDays size={18}/>, leave: <Check size={18}/> };
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const date = (v: string) => new Date(v).toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "medium" });
const time = (v: string) => new Date(v).toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" });

export default function TrialPage() {
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"register" | "login">("register");
  const [tab, setTab] = useState<Tab>("overview");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    const res = await fetch("/api/trial", { cache: "no-store" });
    if (res.status === 401) { setData(null); return; }
    const body = await res.json();
    if (!res.ok) throw new Error(body.error);
    setData(body);
  }, []);
  useEffect(() => {
    refresh().catch(() => {}).finally(() => setLoading(false));
  }, [refresh]);
  async function send(body: Record<string, string>) {
    setBusy(true); setMessage("");
    try {
      const res = await fetch("/api/trial", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "ดำเนินการไม่สำเร็จ");
      if (body.action === "logout") { setData(null); setTab("overview"); return true; }
      await refresh();
      setMessage(result.access_code ? "สร้างพื้นที่ทดลองแล้ว กรุณาเก็บรหัสบริษัท " + result.access_code : "ดำเนินการสำเร็จ");
      return true;
    } catch (e) { setMessage(e instanceof Error ? e.message : "เชื่อมต่อไม่สำเร็จ"); return false; }
    finally { setBusy(false); }
  }
  async function submit(e: FormEvent<HTMLFormElement>, action: string) {
    e.preventDefault();
    const form = e.currentTarget;
    const fields = Object.fromEntries(new FormData(form).entries()) as Record<string,string>;
    const ok = await send({ ...fields, action });
    if (ok && !["register","login"].includes(action)) form.reset();
  }
  if (loading) return <main className="p-8 text-center">กำลังโหลดพื้นที่ทดลอง...</main>;
  return <main className="min-h-screen bg-slate-50 text-slate-900">
    <header className="bg-[#132644] text-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
        <div className="flex items-center gap-3"><div className="rounded-xl bg-white/15 p-2"><Building2/></div><div><strong className="text-lg">GameWork HRM</strong><p className="text-xs text-slate-200">พื้นที่ทดลองใช้งาน</p></div></div>
        {data ? <button className="flex items-center gap-2 text-sm" disabled={busy} onClick={() => send({action:"logout"})}><LogOut size={17}/>ออกจากระบบ</button> :
          <a href="/" className="flex items-center gap-2 text-sm"><ArrowLeft size={17}/>กลับหน้าหลัก</a>}
      </div>
    </header>
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6">
      {message && <div role="status" className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950">{message}</div>}
      {!data ? <section className={panel + " mx-auto max-w-md space-y-4"}>
        <div><p className="text-xs font-semibold text-blue-700">GAMEWORK HRM TRIAL</p><h1 className="mt-1 text-2xl font-bold">{mode === "register" ? "เริ่มทดลองใช้ GameWork HRM" : "เข้าสู่พื้นที่ทดลอง"}</h1>
          <p className="mt-2 text-sm text-slate-600">ทดลอง 30 วัน พร้อมข้อมูลตัวอย่างแยกสำหรับบริษัทของคุณ</p></div>
        <div className="flex gap-2"><button className={mode === "register" ? primary : secondary} onClick={() => {setMode("register");setMessage("");}}>ลงทะเบียน</button>
          <button className={mode === "login" ? primary : secondary} onClick={() => {setMode("login");setMessage("");}}>เข้าสู่ระบบ</button></div>
        <form key={mode} className="space-y-3" onSubmit={e => submit(e,mode)}>
          <label className="block text-sm font-medium">{mode === "register" ? "ชื่อบริษัท" : "รหัสบริษัท"}
            <input className={input + " mt-1"} name={mode === "register" ? "name" : "access_code"} required maxLength={mode === "register" ? 100 : 16} autoComplete="off"/></label>
          <label className="block text-sm font-medium">รหัสผ่าน
            <input className={input + " mt-1"} type="password" name="password" required minLength={mode === "register" ? 8 : 1} autoComplete={mode === "register" ? "new-password" : "current-password"}/></label>
          <button className={primary + " w-full"} disabled={busy}>{busy ? "กำลังดำเนินการ..." : mode === "register" ? "สร้างพื้นที่ทดลอง" : "เข้าสู่ระบบ"}</button>
        </form>
        <p className="text-xs text-slate-500">กรุณาใช้ข้อมูลสมมติในการทดลอง เก็บรหัสบริษัทและรหัสผ่านไว้เพื่อกลับเข้าใช้งาน</p>
      </section> : <>
        <section className="rounded-2xl bg-[#132644] p-5 text-white">
          <p className="text-xs text-blue-200">พื้นที่บริษัท · {data.company.access_code}</p>
          <h1 className="mt-1 text-2xl font-bold">{data.company.name}</h1>
          <p className="mt-1 text-sm text-slate-200">ทดลองถึง {date(data.company.expires_at)}</p>
        </section>
        <nav className="flex flex-wrap gap-2" aria-label="เมนูพื้นที่ทดลอง">
          {(Object.keys(labels) as Tab[]).map(t => <button key={t} className={(tab === t ? primary : secondary) + " flex items-center gap-2"} onClick={() => {setTab(t);setMessage("");}}>{icons[t]}{labels[t]}</button>)}
        </nav>
        {tab === "overview" && <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[["พนักงาน",data.employees.length],["สาขา",data.branches.length],["รายการลงเวลาล่าสุด",data.attendance.length],["รออนุมัติลา",data.leaves.filter(l => l.status === "pending").length]].map(([label,n]) =>
            <div className={panel} key={label}><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-3xl font-bold text-blue-800">{n}</p></div>)}
          <div className={panel + " sm:col-span-2 lg:col-span-4"}><h2 className="font-bold">เริ่มทดลองใช้งาน</h2><p className="mt-2 text-sm text-slate-600">เพิ่มสาขาและพนักงาน จากนั้นทดลองบันทึกเวลาหรือส่งคำขอลา และดูผลการอนุมัติในแต่ละเมนู</p></div>
        </section>}
        {tab === "people" && <section className="grid gap-4 md:grid-cols-2">
          <div className={panel}><h2 className="mb-3 font-bold">เพิ่มสาขา</h2><form className="space-y-3" onSubmit={e => submit(e,"branch")}><input className={input} name="name" placeholder="ชื่อสาขา" required maxLength={100}/><button className={primary} disabled={busy}>เพิ่มสาขา</button></form>
            <ul className="mt-4 divide-y divide-slate-100">{data.branches.map(b => <li key={b.id} className="py-2 text-sm">{b.name}</li>)}</ul></div>
          <div className={panel}><h2 className="mb-3 font-bold">เพิ่มพนักงาน</h2><form className="space-y-3" onSubmit={e => submit(e,"employee")}>
            <input className={input} name="name" placeholder="ชื่อพนักงานสมมติ" required maxLength={100}/>
            <input className={input} name="position" placeholder="ตำแหน่ง" required maxLength={100}/>
            <select className={input} name="branch_id" required>{data.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
            <button className={primary} disabled={busy}>เพิ่มพนักงาน</button></form></div>
          <div className={panel + " md:col-span-2"}><h2 className="font-bold">รายชื่อพนักงาน</h2><ul className="mt-2 divide-y divide-slate-100">{data.employees.map(e => <li key={e.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><strong>{e.name}</strong><span className="text-slate-500">{e.position} · {data.branches.find(b => b.id === e.branch_id)?.name}</span></li>)}</ul></div>
        </section>}
        {tab === "attendance" && <section className={panel}><h2 className="mb-3 font-bold">ทดลองบันทึกเวลาเข้างาน</h2>
          <form className="flex flex-wrap gap-3" onSubmit={e => submit(e,"attendance")}><select className={input + " sm:w-72"} name="employee_id" required>{data.employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select><button className={primary} disabled={busy}>บันทึกเวลา</button></form>
          <ul className="mt-4 divide-y divide-slate-100">{data.attendance.map(a => <li key={a.employee_id + a.work_date} className="flex justify-between gap-2 py-3 text-sm"><strong>{a.name}</strong><span>{date(a.checked_at)} {time(a.checked_at)}</span></li>)}</ul>
          {!data.attendance.length && <p className="mt-4 text-sm text-slate-500">ยังไม่มีรายการลงเวลา</p>}</section>}
        {tab === "leave" && <section className={panel}><h2 className="mb-3 font-bold">ทดลองคำขอลา</h2>
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={e => submit(e,"leave")}>
            <select className={input} name="employee_id" required>{data.employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
            <input className={input} type="date" name="date" defaultValue={today()} required/>
            <input className={input} name="reason" placeholder="เหตุผลการลา" maxLength={300} required/>
            <button className={primary} disabled={busy}>ส่งคำขอลา</button></form>
          <ul className="mt-4 divide-y divide-slate-100">{data.leaves.map(l => <li key={l.id} className="space-y-2 py-3 text-sm"><p><strong>{l.name}</strong> · {l.leave_date.slice(0,10)} · {l.reason}</p>
            {l.status === "pending" ? <div className="flex gap-2"><button className={primary} disabled={busy} onClick={() => send({action:"review",id:l.id,status:"approved"})}><Check size={14} className="mr-1 inline"/>อนุมัติ</button>
              <button className={secondary} disabled={busy} onClick={() => send({action:"review",id:l.id,status:"rejected"})}><X size={14} className="mr-1 inline"/>ไม่อนุมัติ</button></div> : <span className="text-slate-600">{l.status === "approved" ? "อนุมัติแล้ว" : "ไม่อนุมัติ"}</span>}</li>)}</ul>
        </section>}
      </>}
    </div>
  </main>;
}
