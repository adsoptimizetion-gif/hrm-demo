"use client";
import { useEffect, useState } from "react";
import { AlertCircle, CalendarClock, Download, RefreshCw } from "lucide-react";
import { csvLine, flagLabels, type Flag, type ReviewRow } from "@/lib/attendance-exceptions";
import { getBangkokDate } from "@/lib/helpers";

const field = "min-h-11 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm";
const stateLabels: Record<ReviewRow["state"],string> = {review:"ต้องตรวจสอบ",complete:"ลงเวลาครบ",waiting:"รอลงเวลา",working:"อยู่ระหว่างกะ",day_off:"วันหยุด",approved_leave:"ลาอนุมัติแล้ว"};
type Report = { date:string; branches:{id:number;branch_name:string}[]; rows:ReviewRow[]; asOf:string };
const formatTime = (value:string|null) => value ? new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Bangkok",hour:"2-digit",minute:"2-digit",hour12:false}).format(new Date(value)) : "—";
const shiftLabel = (row: ReviewRow) => row.shift ? row.shift.is_day_off ? "วันหยุด" : row.shift.starts_at.slice(0,5)+"–"+row.shift.ends_at.slice(0,5)+(row.shift.ends_next_day?" (+1 วัน)":"") : "ยังไม่กำหนด";
const punchLabel = (stamp: string | null, date: string) => stamp ? formatTime(stamp)+(getBangkokDate(new Date(stamp))!==date?" ("+getBangkokDate(new Date(stamp))+")":"") : "—";
const stats: {label:string;filter:Flag|"review"|"all"}[] = [
  {label:"ต้องตรวจสอบ",filter:"review"},{label:"มาสาย",filter:"late"},{label:"ออกก่อนกะ",filter:"early"},
  {label:"ไม่ลงเวลา",filter:"no_punch"},{label:"ไม่พบเวลาเข้า",filter:"missing_in"},{label:"ไม่พบเวลาออก",filter:"missing_out"},
];
export default function AttendanceExceptions() {
  const [date,setDate] = useState(getBangkokDate);
  const [branch,setBranch] = useState("");
  const [filter,setFilter] = useState<Flag|"review"|"all">("review");
  const [report,setReport] = useState<Report|null>(null);
  const [notice,setNotice] = useState("");
  const [revision,setRevision] = useState(0);
  const [busy,setBusy] = useState(true);
  const [branches,setBranches] = useState<Report["branches"]>([]);
  useEffect(()=>{
    const controller = new AbortController();
    const query = new URLSearchParams({date,...(branch?{branch}:{})});
    fetch("/api/hr/attendance-exceptions?"+query.toString(),{cache:"no-store",signal:controller.signal})
      .then(async response=>{
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "โหลดข้อมูลไม่สำเร็จ");
        if (!controller.signal.aborted) {setReport(body);setBranches(body.branches);setNotice("");}
      }).catch(error=>{if(!controller.signal.aborted){setReport(null);setNotice(error.message || "โหลดข้อมูลไม่สำเร็จ");}})
      .finally(()=>{if(!controller.signal.aborted)setBusy(false);});
    return ()=>controller.abort();
  },[date,branch,revision]);
  function invalidate() { setBusy(true); setReport(null); setNotice(""); }
  const rows = report?.rows ?? [];
  const visible = rows.filter(row=>filter==="all" || (filter==="review" ? row.flags.length>0 : row.flags.includes(filter)));
  const count = (key:Flag|"review"|"all") => rows.filter(r=>key==="all" || (key==="review"?r.flags.length>0:r.flags.includes(key))).length;
  function exportCsv() {
    if (!report || busy || !visible.length) return;
    const body = [
      csvLine(["วันที่ (ค.ศ.)","รหัสพนักงาน","ชื่อ","สาขา","กะ","เวลาเข้า (ไทย)","เวลาออก (ไทย)","สถานะตรวจสอบ","รายการต้องตรวจสอบ"]),
      ...visible.map(r=>csvLine([r.work_date,r.employee_code,r.full_name,r.branch_name??"",shiftLabel(r),punchLabel(r.check_in_at,r.work_date),punchLabel(r.check_out_at,r.work_date),stateLabels[r.state],r.flags.map(f=>flagLabels[f]).join("; ")])),
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob(["\ufeff",body],{type:"text/csv;charset=utf-8"}));
    const a = document.createElement("a");
    a.href=url; a.download="gamework-attendance-review-"+report.date+".csv"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
    <div className="flex gap-3"><div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#122546] text-white"><CalendarClock size={23}/></div><div>
      <h2 className="text-lg font-bold text-[#122546]">ตรวจสอบความผิดปกติการลงเวลา</h2>
      <p className="text-sm text-slate-500">เทียบเวลาเข้า–ออกกับกะที่ตั้งไว้ แยกรายการรออนุมัติ เพื่อให้ HR ตรวจสอบก่อนสรุปงวด</p>
    </div></div>
    <div className="rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
      <AlertCircle className="mr-1 inline h-4 w-4"/> รายงานเพื่อช่วยตรวจสอบเท่านั้น ไม่ตัดสินว่าขาดงานและไม่คำนวณเงินเดือน ใช้เฉพาะพนักงานที่ยังใช้งานอยู่ตามสาขาปัจจุบัน ข้อมูลย้อนหลังที่ไม่มีกะรายวันจะระบุว่าต้องตรวจสอบ กะที่ยังไม่สิ้นสุดจะไม่แจ้งว่าขาดเวลาออก
    </div>
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <label className="flex flex-col gap-1 text-xs font-semibold">วันที่<input type="date" className={field} max={getBangkokDate()} value={date} onChange={e=>{if(e.target.value && e.target.value!==date){invalidate();setDate(e.target.value);}}}/></label>
      <label className="flex flex-col gap-1 text-xs font-semibold">สาขา<select className={field} value={branch} onChange={e=>{invalidate();setBranch(e.target.value);}}>
        <option value="">ทุกสาขาที่มีสิทธิ์</option>{branches.map(b=><option key={b.id} value={b.id}>{b.branch_name}</option>)}
      </select></label>
      <label className="flex flex-col gap-1 text-xs font-semibold">สถานะ<select className={field} value={filter} onChange={e=>setFilter(e.target.value as Flag|"review"|"all")}>
        <option value="review">ต้องตรวจสอบทั้งหมด</option><option value="all">ทุกสถานะ</option>{Object.entries(flagLabels).map(([k,label])=><option key={k} value={k}>{label}</option>)}
      </select></label>
      <div className="flex items-end gap-2"><button type="button" className={field+" flex items-center gap-2"} disabled={busy} onClick={()=>{invalidate();setRevision(n=>n+1);}}><RefreshCw size={16}/>รีเฟรช</button>
        <button type="button" className="flex min-h-11 items-center gap-2 rounded-xl bg-[#122546] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={busy || !visible.length} onClick={exportCsv}><Download size={16}/>CSV</button></div>
    </div>
    {busy && <p role="status" className="text-sm text-slate-500">กำลังตรวจสอบกะและเวลา…</p>}
    {notice && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">{notice}</p>}
    {report && !busy && <>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">{stats.map(s=>
        <button key={s.filter} type="button" aria-pressed={filter===s.filter} onClick={()=>setFilter(filter===s.filter?"all":s.filter)} className={"rounded-xl border p-3 text-left text-slate-700 "+(filter===s.filter?"border-blue-500 bg-blue-50 ring-1 ring-blue-300":"border-slate-200 bg-white")}>
          <strong className="block text-2xl text-[#122546]">{count(s.filter)}</strong><span className="text-xs">{s.label}</span>
        </button>)}</div>
      <p className="text-xs text-slate-500">แสดง {visible.length} จาก {rows.length} คน · หนึ่งคนอาจมีหลายรายการที่ต้องตรวจสอบ · อัปเดต {formatTime(report.asOf)} น.</p>
      {!visible.length ? <div className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-600">{rows.length?"ไม่พบข้อมูลตามตัวกรอง":"ไม่พบพนักงานในขอบเขตที่เลือก"}</div> : <>
        <div className="hidden overflow-x-auto rounded-xl border border-slate-200 md:block"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-600"><tr>{["พนักงาน","สาขา","กะ","เข้า","ออก","สถานะตรวจสอบ"].map(h=><th key={h} scope="col" className="p-3">{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{visible.map(r=><tr key={r.user_id}><td className="p-3 font-semibold">{r.full_name}<span className="block text-xs font-normal text-slate-500">{r.employee_code}</span></td><td className="p-3">{r.branch_name??"ไม่ระบุ"}</td><td className="p-3">{shiftLabel(r)}</td><td className="p-3">{punchLabel(r.check_in_at,r.work_date)}</td><td className="p-3">{punchLabel(r.check_out_at,r.work_date)}</td><td className="p-3"><Badges row={r}/></td></tr>)}</tbody></table></div>
        <div className="space-y-2 md:hidden">{visible.map(r=><article key={r.user_id} className="space-y-2 rounded-xl border border-slate-200 p-3 text-sm"><p className="font-semibold">{r.full_name} <span className="text-xs font-normal text-slate-500">{r.employee_code}</span></p><p className="text-xs text-slate-500">{r.branch_name??"ไม่ระบุสาขา"} · กะ {shiftLabel(r)}</p><p>เข้า {punchLabel(r.check_in_at,r.work_date)} · ออก {punchLabel(r.check_out_at,r.work_date)}</p><Badges row={r}/></article>)}</div>
      </>}
      <p className="text-xs text-slate-500">ไฟล์ CSV เปิดใน Excel ได้ และมีเฉพาะรายการที่กรองอยู่ ณ ตอนดาวน์โหลด</p>
    </>}
  </section>;
}
function Badges({row}:{row:ReviewRow}){
  return <div className="flex flex-wrap gap-1.5">{row.flags.length?row.flags.map(f=><span key={f} className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">{flagLabels[f]}</span>):<span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700">{stateLabels[row.state]}</span>}</div>;
}
