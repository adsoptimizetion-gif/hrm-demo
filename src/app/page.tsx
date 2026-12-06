"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Wrench, ShieldCheck, Building2, LogOut, Lock, CheckCircle2, Clock3, LayoutDashboard, CalendarDays, FileText } from "lucide-react";
import { AuthUser, Branch, ROLE_LABELS } from "@/lib/helpers";
import AttendancePanel from "@/components/AttendancePanel";
import AdminView from "@/components/AdminView";

type MainMenu = "checkin" | "hr" | "admin";

export default function HRMApp() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<string>("ALL");
  const [activeMenu, setActiveMenu] = useState<MainMenu>("checkin");
  const [toast, setToast] = useState<string | null>(null);

  // Login form
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/auth/login");
        const data = await res.json();
        if (res.ok && data.user) {
          setUser(data.user);
          setBranches(data.branches || []);
          setActiveMenu(["owner", "admin", "branch_manager", "supervisor"].includes(data.user.role) ? "hr" : "checkin");
          const canSeeAll = ["owner", "admin"].includes(data.user.role);
          setSelectedBranch(
            canSeeAll ? "ALL" : String(data.user.branch_id || "")
          );
        }
      } catch {
        // ignore
      } finally {
        setCheckingAuth(false);
      }
    })();
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError("");
    setLoginLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || "เข้าสู่ระบบไม่สำเร็จ");
        return;
      }
      const profile = await fetch("/api/auth/login", { cache: "no-store" });
      if (!profile.ok) {
        setLoginError("โหลดบัญชีหรือสาขาไม่สำเร็จ กรุณาลองอีกครั้ง");
        return;
      }
      const { user: signedInUser, branches: availableBranches } = await profile.json();
      setUser(signedInUser);
      setBranches(availableBranches);
      setActiveMenu(["owner", "admin", "branch_manager", "supervisor"].includes(signedInUser.role) ? "hr" : "checkin");
      const canSeeAll = ["owner", "admin"].includes(signedInUser.role);
      setSelectedBranch(canSeeAll ? "ALL" : String(signedInUser.branch_id ?? ""));
    } catch {
      setLoginError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setLoginLoading(false);
    }
  }

  async function handleLogout() {
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) throw new Error();
    } catch {
      notify("ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง");
      return;
    }
    setActiveMenu("checkin");
    setUser(null);
    setUsername("");
    setPassword("");
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8fafc]">
        <div className="text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#122546] text-white flex items-center justify-center mx-auto mb-3 shadow-sm">
            <Wrench className="w-6 h-6 animate-spin" />
          </div>
          <p className="text-sm font-medium text-slate-500">
            กำลังเตรียมระบบ HRM...
          </p>
        </div>
      </div>
    );
  }

  // หน้าเข้าสู่ระบบ โทน Clean Corporate Blue & Aqua
  if (!user) {
    return (
      <div className="min-h-screen bg-[#f5f7fa] flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm w-full max-w-md overflow-hidden">
          <div className="p-8 pb-6 text-center border-b border-slate-100">
            <div className="w-14 h-14 bg-[#122546] text-white rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-sm">
              <Wrench className="w-7 h-7" />
            </div>
            <h1 className="text-2xl font-bold tracking-wide text-slate-800">
              HRM
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              เข้าสู่ระบบบริหารงานบุคคล
            </p>
          </div>

          <form onSubmit={handleLogin} className="p-8 space-y-4">
            {loginError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-600 text-xs px-4 py-2.5 rounded-xl font-semibold">
                {loginError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                ชื่อผู้ใช้ (Username)
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-[#122546] outline-none text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                รหัสผ่าน (Password)
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-[#122546] outline-none text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full py-3 bg-[#122546] hover:bg-[#20385e] text-white font-bold rounded-xl shadow-sm transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Lock className="w-4 h-4" />
              {loginLoading ? "กำลังตรวจสอบ..." : "เข้าสู่ระบบ"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const isAdminOrOwner = user.role === "owner" || user.role === "admin";
  const canManageHr = isAdminOrOwner || ["branch_manager", "supervisor"].includes(user.role);
  const menus: { id: MainMenu; label: string; mobileLabel: string; icon: React.ReactNode; visible: boolean }[] = [
    { id: "checkin", label: "ลงเวลาของฉัน", mobileLabel: "ลงเวลา", icon: <Clock3 className="w-4 h-4" />, visible: true },
    { id: "hr", label: "จัดการ HR", mobileLabel: "ภาพรวม", icon: <LayoutDashboard className="w-4 h-4" />, visible: canManageHr },
    { id: "admin", label: "แอดมินหลังบ้าน", mobileLabel: "แอดมิน", icon: <ShieldCheck className="w-4 h-4" />, visible: isAdminOrOwner },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#f5f7fa] text-slate-800">
      {toast && <div role="status" className="fixed bottom-5 right-5 z-[200] bg-[#122546] text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-2 text-sm font-semibold"><CheckCircle2 className="w-4 h-4 text-[#122546] bg-white rounded-full shrink-0" /><span>{toast}</span></div>}
      <header className="bg-[#122546] text-white sticky top-0 z-50 shadow-xs">
        <div className="max-w-[1600px] mx-auto px-4 md:px-6 h-[64px] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3"><div className="bg-white/15 w-9 h-9 rounded-xl flex items-center justify-center"><Building2 className="w-5 h-5" /></div><div><h1 className="text-base md:text-lg font-bold tracking-wider leading-none">HRM</h1><p className="text-[11px] text-sky-100/80">ระบบบริหารงานบุคคล</p></div></div>
          <div className="flex items-center gap-3"><div className="hidden sm:flex flex-col text-right border-l border-white/20 pl-3"><span className="text-sm font-bold leading-tight">{user.full_name}</span><span className="text-[11px] text-sky-100">{ROLE_LABELS[user.role]} · {user.branch_name || "ทุกสาขา"}</span></div><button onClick={handleLogout} aria-label="ออกจากระบบ" title="ออกจากระบบ" className="p-2 rounded-xl hover:bg-white/15 transition cursor-pointer"><LogOut className="w-4 h-4" /></button></div>
        </div>
        <div className="hidden border-b border-slate-200 text-slate-600 md:block"><div className="max-w-[1600px] mx-auto px-4 md:px-6 flex items-center gap-1 overflow-x-auto">{menus.filter(m => m.visible).map(m => {const active = activeMenu === m.id; return <button key={m.id} onClick={() => setActiveMenu(m.id)} aria-current={active ? "page" : undefined} className={active ? "px-4 py-3 text-sm font-semibold flex items-center gap-2 whitespace-nowrap border-b-2 text-[#122546] border-[#122546] bg-sky-50/50" : "px-4 py-3 text-sm font-semibold flex items-center gap-2 whitespace-nowrap border-b-2 text-slate-600 border-transparent hover:text-[#122546] hover:bg-slate-50"}>{m.icon}<span>{m.label}</span></button>;})}</div></div>
      </header>
      <main id="hrm-main" className="flex-1 max-w-[1600px] w-full mx-auto p-3 pb-24 sm:p-4 sm:pb-24 md:p-6 md:pb-6">{activeMenu === "checkin" && <AttendancePanel key="personal" />}{activeMenu === "hr" && canManageHr && <AttendancePanel key="management" management />}{activeMenu === "admin" && isAdminOrOwner && <AdminView onBranchesChange={setBranches} notify={notify} />}</main>

      <nav aria-label="เมนูหลักบนมือถือ" className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white/95 px-2 pt-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur md:hidden">
        {canManageHr ? (
          <div className="mx-auto flex max-w-lg items-center justify-around gap-1">
            {menus.filter((menu) => menu.visible).map((menu) => {
              const active = activeMenu === menu.id;
              return <button key={menu.id} type="button" onClick={() => setActiveMenu(menu.id)} aria-current={active ? "page" : undefined} className={active ? "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl bg-[#122546] px-2 text-xs font-semibold text-white" : "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 text-xs font-semibold text-slate-500 active:bg-slate-100"}>
                {menu.icon}<span>{menu.mobileLabel}</span>
              </button>;
            })}
          </div>
        ) : (
          <div className="mx-auto grid max-w-lg grid-cols-3 gap-1">
            {[
              { id: "mobile-checkin", label: "ลงเวลา", icon: <Clock3 className="h-5 w-5" /> },
              { id: "mobile-leave", label: "ขอลา", icon: <CalendarDays className="h-5 w-5" /> },
              { id: "mobile-history", label: "ประวัติ", icon: <FileText className="h-5 w-5" /> },
            ].map((item) => <button key={item.id} type="button" onClick={() => document.getElementById(item.id)?.scrollIntoView({ behavior: "smooth", block: "start" })} className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-xs font-semibold text-slate-600 active:bg-slate-100">
              {item.icon}<span>{item.label}</span>
            </button>)}
          </div>
        )}
      </nav>
    </div>
  );
}
