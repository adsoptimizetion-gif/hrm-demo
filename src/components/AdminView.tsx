"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Building2,
  MapPin,
  UserPlus,
  Users,
  Navigation,
  ExternalLink,
  Pencil,
  Check,
  Briefcase,
} from "lucide-react";
import { Branch, ROLE_LABELS, Role } from "@/lib/helpers";

interface AdminUserRow {
  id: number;
  employee_code: string;
  username: string;
  full_name: string;
  role: Role;
  department: string;
  department_id: number | null;
  position_id: number | null;
  position?: string | null;
  branch_id: number | null;
  branch_name?: string;
  base_salary: number;
  commission_per_part: number;
  is_active: boolean;
  photo_data?: string | null;
}

interface DepartmentRow { id: number; name: string; is_active: boolean }
interface PositionRow { id: number; name: string; department_id: number; department_name?: string; is_active: boolean }

interface Props {
  onBranchesChange: (branches: Branch[]) => void;
  notify: (msg: string) => void;
}

async function optimizePhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("ไม่สามารถเตรียมรูปภาพได้");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let quality = 0.78;
  let data = canvas.toDataURL("image/jpeg", quality);
  while (data.length > 320_000 && quality > 0.4) { quality -= 0.1; data = canvas.toDataURL("image/jpeg", quality); }
  if (data.length > 350_000) throw new Error("รูปมีขนาดใหญ่เกินไป กรุณาเลือกรูปที่เล็กลง");
  return data;
}

export default function AdminView({ onBranchesChange, notify }: Props) {
  const [subTab, setSubTab] = useState<"branches" | "users" | "organization">("branches");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [positions, setPositions] = useState<PositionRow[]>([]);
  const [newDepartmentName, setNewDepartmentName] = useState("");
  const [newPositionName, setNewPositionName] = useState("");
  const [newPositionDepartment, setNewPositionDepartment] = useState("");
  const [loadingGps, setLoadingGps] = useState(false);

  // ฟอร์มสาขา + พิกัด Lat/Lng
  const [branchForm, setBranchForm] = useState({
    id: "" as string | number,
    branch_code: "",
    branch_name: "",
    lat: "13.7563",
    lng: "100.5018",
    radius_meters: "1000",
    image_data: "",
  });

  // ฟอร์มพนักงาน
  const [userForm, setUserForm] = useState({
    id: "" as string | number,
    employee_code: "",
    username: "",
    password: "",
    full_name: "",
    photo_data: "",
    role: "staff" as Role,
    department_id: "",
    position_id: "",
    branch_id: "",
    base_salary: "15000",
    commission_per_part: "300",
  });

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/admin");
      if (!res.ok) return;
      const data = await res.json();
      setBranches(data.branches || []);
      setUsers(data.users || []);
      setDepartments(data.departments || []);
      setPositions(data.positions || []);
      onBranchesChange(data.branches || []);
      if (!userForm.branch_id && data.branches?.[0]?.id) {
        setUserForm((prev) => ({ ...prev, branch_id: String(data.branches[0].id) }));
      }
      if (!userForm.department_id && data.departments?.[0]?.id) {
        setUserForm((prev) => ({ ...prev, department_id: String(data.departments[0].id) }));
      }
      if (!newPositionDepartment && data.departments?.[0]?.id) {
        setNewPositionDepartment(String(data.departments[0].id));
      }
    } catch {
      // ignore
    }
  }, [onBranchesChange, userForm.branch_id, userForm.department_id, newPositionDepartment]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function fillCurrentLocation() {
    if (!navigator.geolocation) {
      notify("เบราว์เซอร์นี้ไม่รองรับการดึงพิกัด GPS");
      return;
    }
    setLoadingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBranchForm((prev) => ({
          ...prev,
          lat: pos.coords.latitude.toFixed(6),
          lng: pos.coords.longitude.toFixed(6),
        }));
        setLoadingGps(false);
        notify("ดึงค่าละติจูด / ลองจิจูด ปัจจุบันสำเร็จ");
      },
      () => {
        setLoadingGps(false);
        notify("ไม่สามารถดึงพิกัดได้ กรุณาอนุญาตสิทธิ์ Location หรือพิมพ์ตัวเลขเอง");
      },
      { enableHighAccuracy: true }
    );
  }

  async function handleSaveBranch(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_branch", ...branchForm }),
    });
    const data = await res.json();
    if (!res.ok) return notify(data.error || "บันทึกสาขาไม่สำเร็จ");

    notify(`บันทึกข้อมูลสาขา ${data.branch.branch_name} เรียบร้อย`);
    setBranchForm({
      id: "",
      branch_code: "",
      branch_name: "",
      lat: "13.7563",
      lng: "100.5018",
      radius_meters: "1000",
      image_data: "",
    });
    loadData();
  }

  async function handleSaveDepartment(e: React.FormEvent) {
    e.preventDefault();
    const name = newDepartmentName.trim();
    if (!name) return notify("กรุณากรอกชื่อแผนก");
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_department", name }),
    });
    const data = await res.json();
    if (!res.ok) return notify(data.error || "เพิ่มแผนกไม่สำเร็จ");
    notify(`เพิ่มแผนก ${data.department.name} เรียบร้อย`);
    setNewDepartmentName("");
    await loadData();
  }

  async function handleSavePosition(e: React.FormEvent) {
    e.preventDefault();
    const name = newPositionName.trim();
    if (!name || !newPositionDepartment) return notify("กรุณากรอกชื่อตำแหน่งและเลือกแผนก");
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_position", name, department_id: newPositionDepartment }),
    });
    const data = await res.json();
    if (!res.ok) return notify(data.error || "เพิ่มตำแหน่งไม่สำเร็จ");
    notify(`เพิ่มตำแหน่ง ${data.position.name} เรียบร้อย`);
    setNewPositionName("");
    await loadData();
  }

  async function handleSaveUser(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_user", ...userForm }),
    });
    const data = await res.json();
    if (!res.ok) return notify(data.error || "บันทึกพนักงานไม่สำเร็จ");

    notify(`บันทึกบัญชีพนักงาน ${data.user.full_name} เรียบร้อย`);
    setUserForm({
      id: "",
      employee_code: "",
      username: "",
      password: "",
      full_name: "",
      photo_data: "",
      role: "staff",
      department_id: departments[0] ? String(departments[0].id) : "",
      position_id: "",
      branch_id: String(branches[0]?.id || ""),
      base_salary: "15000",
      commission_per_part: "300",
    });
    loadData();
  }

  return (
    <div className="space-y-6">
      {/* แถบสลับเมนูย่อยในหน้าแอดมิน */}
      <div aria-label="จัดการ HR" className="max-w-full bg-white rounded-2xl border border-slate-200/80 p-1.5 inline-flex flex-nowrap gap-1.5 overflow-x-auto shadow-2xs">
        <button
          onClick={() => setSubTab("branches")}
          className={`px-5 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 transition cursor-pointer ${
            subTab === "branches"
              ? "bg-[#122546] text-white shadow-xs"
              : "text-slate-600 hover:bg-sky-50 hover:text-[#122546]"
          }`}
        >
          <Building2 className="w-4 h-4" />
          ตั้งค่าสาขา &amp; พิกัดละติจูด/ลองจิจูด
        </button>
        <button
          onClick={() => setSubTab("users")}
          className={`px-5 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 transition cursor-pointer ${
            subTab === "users"
              ? "bg-[#122546] text-white shadow-xs"
              : "text-slate-600 hover:bg-sky-50 hover:text-[#122546]"
          }`}
        >
          <Users className="w-4 h-4" />
          ตั้งยูเซอร์พนักงาน &amp; กำหนดสิทธิ์ ({users.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab("organization")}
          className={`min-h-11 rounded-xl px-4 py-2 text-sm font-semibold flex items-center gap-2 transition cursor-pointer ${
            subTab === "organization"
              ? "bg-[#122546] text-white shadow-xs"
              : "text-slate-600 hover:bg-sky-50 hover:text-[#122546]"
          }`}
        >
          <Briefcase className="w-4 h-4" />
          แผนกและตำแหน่ง ({departments.length}/{positions.length})
        </button>
      </div>

      {/* ========================================= */}
      {/* 1. จัดการข้อมูลสาขา + พิกัดละติจูด/ลองจิจูด  */}
      {/* ========================================= */}
      {subTab === "branches" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSaveBranch}
            className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-800">
                  {branchForm.id ? "แก้ไขข้อมูลสาขา" : "เพิ่มสาขาใหม่ & พิกัดเช็กอิน"}
                </h3>
                <p className="text-xs text-slate-500">
                  ระบุตัวเลข Latitude / Longitude เพื่อใช้ตรวจรัศมีเช็กอิน
                </p>
              </div>
              <MapPin className="w-5 h-5 text-[#122546]" />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  รหัสสาขา
                </label>
                <input
                  required
                  placeholder="เช่น HQ, RANGSIT"
                  value={branchForm.branch_code}
                  onChange={(e) =>
                    setBranchForm({ ...branchForm, branch_code: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:border-[#122546] outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  ชื่อสาขา
                </label>
                <input
                  required
                  placeholder="เช่น สาขารังสิต"
                  value={branchForm.branch_name}
                  onChange={(e) =>
                    setBranchForm({ ...branchForm, branch_name: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:border-[#122546] outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-white text-[#1764e8] ring-1 ring-slate-200">{branchForm.image_data ? <img src={branchForm.image_data} alt="ตัวอย่างรูปสาขา" className="h-full w-full object-cover" /> : <Building2 className="h-7 w-7" />}</div>
              <label className="flex-1 text-sm font-semibold text-slate-700">รูปสาขา <span className="block text-xs font-normal text-slate-500">เลือกรูปสาขา ระบบย่อรูปให้อัตโนมัติ</span><input type="file" accept="image/*" onChange={async (e) => { const file=e.target.files?.[0]; if(!file)return; try { const image=await optimizePhoto(file); setBranchForm((f)=>({...f,image_data:image})); } catch { notify("เตรียมรูปสาขาไม่สำเร็จ กรุณาเลือกรูปอื่น"); } }} className="mt-2 block w-full text-xs" /></label>
              {branchForm.image_data && <button type="button" onClick={()=>setBranchForm((f)=>({...f,image_data:""}))} className="rounded-lg border px-3 py-2 text-xs">ลบรูป</button>}
            </div>

            <div className="bg-sky-50/60 border border-sky-100 rounded-xl p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#122546]">
                  พิกัด GPS ของสาขา
                </span>
                <button
                  type="button"
                  onClick={fillCurrentLocation}
                  disabled={loadingGps}
                  className="text-xs font-semibold text-[#122546] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  {loadingGps ? "กำลังดึงพิกัด..." : "ดึงพิกัดที่ฉันยืนอยู่ตอนนี้"}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    ละติจูด (Latitude)
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    placeholder="13.756300"
                    value={branchForm.lat}
                    onChange={(e) =>
                      setBranchForm({ ...branchForm, lat: e.target.value })
                    }
                    className="w-full bg-white px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs focus:border-[#122546] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    ลองจิจูด (Longitude)
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    placeholder="100.501800"
                    value={branchForm.lng}
                    onChange={(e) =>
                      setBranchForm({ ...branchForm, lng: e.target.value })
                    }
                    className="w-full bg-white px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs focus:border-[#122546] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  รัศมีอนุญาตให้เช็กอิน (เมตร)
                </label>
                <input
                  type="number"
                  min="50"
                  step="50"
                  required
                  value={branchForm.radius_meters}
                  onChange={(e) =>
                    setBranchForm({ ...branchForm, radius_meters: e.target.value })
                  }
                  className="w-full bg-white px-3 py-2 rounded-lg border border-slate-200 text-sm focus:border-[#122546] outline-none"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 py-2.5 bg-[#2c4874] hover:bg-[#20385e] text-white font-semibold rounded-xl text-sm shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {branchForm.id ? "อัปเดตสาขา" : "บันทึกข้อมูลสาขา"}
              </button>
              {branchForm.id && (
                <button
                  type="button"
                  onClick={() =>
                    setBranchForm({
                      id: "",
                      branch_code: "",
                      branch_name: "",
                      lat: "13.7563",
                      lng: "100.5018",
                      radius_meters: "1000",
                      image_data: "",
                    })
                  }
                  className="px-4 py-2.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
              )}
            </div>
          </form>

          {/* ตารางรายชื่อสาขาทั้งหมด */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
            <div className="px-6 py-4 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-800">
                รายการสาขาและพิกัดเช็กอินทั้งหมด ({branches.length} สาขา)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-sky-50/70 text-[#122546] text-xs uppercase border-b border-sky-100">
                    <th className="py-3.5 px-4">รหัส</th>
                    <th className="py-3.5 px-4">ชื่อสาขา</th>
                    <th className="py-3.5 px-4">ละติจูด (Lat) / ลองจิจูด (Lng)</th>
                    <th className="py-3.5 px-4 text-center">รัศมีเช็กอิน</th>
                    <th className="py-3.5 px-4 text-center">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {branches.map((b) => (
                    <tr key={b.id} className="hover:bg-sky-50/30 transition">
                      <td className="py-3.5 px-4"><span className="inline-flex items-center gap-2"><span className="grid h-10 w-10 place-items-center overflow-hidden rounded-xl bg-blue-50 text-blue-700">{b.image_data ? <img src={b.image_data} alt="" className="h-full w-full object-cover" /> : <Building2 className="h-4 w-4" />}</span><span className="font-mono text-xs font-bold text-[#122546]">{b.branch_code}</span></span></td>
                      <td className="py-3.5 px-4 font-semibold text-slate-800">
                        {b.branch_name}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-600">
                        {b.lat !== null && b.lng !== null ? (
                          <div className="flex items-center gap-2">
                            <span>
                              {b.lat}, {b.lng}
                            </span>
                            <a
                              href={`https://www.google.com/maps?q=${b.lat},${b.lng}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[#122546] hover:underline inline-flex items-center gap-0.5"
                              title="เปิดดูหมุดใน Google Maps"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        ) : (
                          <span className="text-slate-400">ยังไม่ระบุพิกัด</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span className="px-2.5 py-1 rounded-full bg-teal-50 text-teal-700 text-xs font-semibold">
                          {b.radius_meters.toLocaleString()} ม.
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() =>
                            setBranchForm({
                              id: b.id,
                              branch_code: b.branch_code,
                              branch_name: b.branch_name,
                              lat: String(b.lat ?? ""),
                              lng: String(b.lng ?? ""),
                              radius_meters: String(b.radius_meters ?? 1000),
                              image_data: b.image_data || "",
                            })
                          }
                          className="px-3 py-1.5 rounded-lg border border-sky-200 text-[#122546] hover:bg-sky-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" /> แก้ไขพิกัด
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================= */}
      {/* 2. จัดการยูเซอร์พนักงาน & สิทธิ์การใช้งาน      */}
      {/* ========================================= */}
      {subTab === "users" && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveUser}
            className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-[#122546]" />
                {userForm.id ? "แก้ไขข้อมูลพนักงาน" : "สร้างยูเซอร์ใหม่ให้พนักงาน"}
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <input
                required
                placeholder="รหัสพนักงาน เช่น EMP-005"
                value={userForm.employee_code}
                onChange={(e) =>
                  setUserForm({ ...userForm, employee_code: e.target.value })
                }
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-[#122546] outline-none"
              />
              <input
                required
                placeholder="Username สำหรับล็อกอิน"
                value={userForm.username}
                onChange={(e) =>
                  setUserForm({ ...userForm, username: e.target.value })
                }
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-[#122546] outline-none"
              />
              <input
                required={!userForm.id}
                placeholder={
                  userForm.id ? "รหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)" : "ตั้งรหัสผ่าน"
                }
                value={userForm.password}
                onChange={(e) =>
                  setUserForm({ ...userForm, password: e.target.value })
                }
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-[#122546] outline-none"
              />
              <input
                required
                placeholder="ชื่อ - นามสกุลจริง"
                value={userForm.full_name}
                onChange={(e) =>
                  setUserForm({ ...userForm, full_name: e.target.value })
                }
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:border-[#122546] outline-none"
              />

              <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full bg-blue-100 text-blue-700">{userForm.photo_data ? <img src={userForm.photo_data} alt="ตัวอย่างรูปพนักงาน" className="h-full w-full object-cover" /> : <Users className="h-6 w-6" />}</div>
                <label className="flex-1 text-sm font-semibold text-slate-700">รูปพนักงาน <span className="block text-xs font-normal text-slate-500">เลือกรูปโปรไฟล์ ระบบย่อรูปให้อัตโนมัติ</span><input type="file" accept="image/*" onChange={async (e) => { const file=e.target.files?.[0]; if(!file)return; try { const photo=await optimizePhoto(file); setUserForm((f)=>({...f,photo_data:photo})); } catch { notify("เตรียมรูปพนักงานไม่สำเร็จ กรุณาเลือกรูปอื่น"); } }} className="mt-2 block w-full text-xs" /></label>
                {userForm.photo_data && <button type="button" onClick={()=>setUserForm((f)=>({...f,photo_data:""}))} className="rounded-lg border px-3 py-2 text-xs">ลบรูป</button>}
              </div>

              <select
                value={userForm.role}
                onChange={(e) =>
                  setUserForm({ ...userForm, role: e.target.value as Role })
                }
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:border-[#122546] outline-none"
              >
                <option value="staff">พนักงาน / ช่าง (Staff)</option>
                <option value="supervisor">หัวหน้างาน (Supervisor)</option>
                <option value="branch_manager">ผู้จัดการสาขา (Manager)</option>
                <option value="admin">แอดมิน (Admin)</option>
                <option value="owner">เจ้าของระบบ (Owner)</option>
              </select>

              <select
                value={userForm.department_id}
                onChange={(e) => setUserForm({ ...userForm, department_id: e.target.value, position_id: "" })}
                required
                aria-label="แผนกพนักงาน"
                className="min-h-11 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#122546] outline-none"
              >
                <option value="">เลือกแผนก</option>
                {departments.filter((department) => department.is_active).map((department) => (
                  <option key={department.id} value={String(department.id)}>{department.name}</option>
                ))}
              </select>
              <select
                value={userForm.position_id}
                onChange={(e) => setUserForm({ ...userForm, position_id: e.target.value })}
                aria-label="ตำแหน่งพนักงาน"
                className="min-h-11 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#122546] outline-none"
              >
                <option value="">ไม่ระบุตำแหน่ง</option>
                {positions.filter((position) => String(position.department_id) === userForm.department_id && position.is_active).map((position) => (
                  <option key={position.id} value={String(position.id)}>{position.name}</option>
                ))}
              </select>

              <select
                value={userForm.branch_id}
                onChange={(e) =>
                  setUserForm({ ...userForm, branch_id: e.target.value })
                }
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:border-[#122546] outline-none"
              >
                {branches.map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    สาขา: {b.branch_name}
                  </option>
                ))}
              </select>

              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-[#2c4874] hover:bg-[#20385e] text-white font-semibold rounded-xl text-sm shadow-xs transition cursor-pointer"
                >
                  {userForm.id ? "อัปเดตยูเซอร์" : "บันทึกยูเซอร์"}
                </button>
                {userForm.id && (
                  <button
                    type="button"
                    onClick={() =>
                      setUserForm({
                        id: "",
                        employee_code: "",
                        username: "",
                        password: "",
                        full_name: "",
                        photo_data: "",
                        role: "staff",
                        department_id: departments[0] ? String(departments[0].id) : "",
                        position_id: "",
                        branch_id: String(branches[0]?.id || ""),
                        base_salary: "15000",
                        commission_per_part: "300",
                      })
                    }
                    className="px-3 py-2.5 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                )}
              </div>
            </div>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-sky-50/70 text-[#122546] text-xs uppercase border-b border-sky-100">
                    <th className="py-3.5 px-4">รหัส</th>
                    <th className="py-3.5 px-4">Username</th>
                    <th className="py-3.5 px-4">ชื่อ - นามสกุล</th>
                    <th className="py-3.5 px-4">ระดับสิทธิ์</th>
                    <th className="py-3.5 px-4">แผนก / สถานี</th>
                    <th className="py-3.5 px-4">สาขาที่สังกัด</th>
                    <th className="py-3.5 px-4 text-center">แก้ไข</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-sky-50/30 transition">
                      <td className="py-3.5 px-4 font-mono text-xs font-bold text-[#122546]">
                        {u.employee_code}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs">{u.username}</td>
                      <td className="py-3.5 px-4 font-semibold text-slate-800"><span className="inline-flex items-center gap-2"><span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-blue-100 text-blue-700">{u.photo_data ? <img src={u.photo_data} alt="" className="h-full w-full object-cover" /> : <Users className="h-4 w-4" />}</span>{u.full_name}</span></td>
                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-1 rounded-full bg-sky-50 text-[#122546] text-xs font-semibold">
                          {ROLE_LABELS[u.role]}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        {u.department} / {u.position || "ไม่ระบุ"}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-slate-700">
                        {u.branch_name || "-"}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() =>
                            setUserForm({
                              id: u.id,
                              employee_code: u.employee_code,
                              username: u.username,
                              password: "",
                              full_name: u.full_name,
                              photo_data: u.photo_data || "",
                              role: u.role,
                              department_id: String(u.department_id || departments[0]?.id || ""),
                              position_id: String(u.position_id || ""),
                              branch_id: String(u.branch_id || ""),
                              base_salary: String(u.base_salary || 0),
                              commission_per_part: String(
                                u.commission_per_part || 0
                              ),
                            })
                          }
                          className="px-3 py-1 rounded-lg border border-sky-200 text-[#122546] hover:bg-sky-50 text-xs font-semibold cursor-pointer"
                        >
                          แก้ไข
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {subTab === "organization" && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#122546]">จัดการแผนก</h2>
                <p className="mt-1 text-sm text-slate-500">เพิ่มแผนกที่ใช้จัดกลุ่มพนักงานในองค์กร</p>
              </div>
              <Building2 className="h-5 w-5 text-[#1764e8]" />
            </div>
            <form onSubmit={handleSaveDepartment} className="flex flex-col gap-3 rounded-2xl bg-slate-50 p-4 sm:flex-row">
              <input
                value={newDepartmentName}
                onChange={(e) => setNewDepartmentName(e.target.value)}
                placeholder="เช่น ฝ่ายบุคคล, แผนกช่างสี"
                aria-label="ชื่อแผนกใหม่"
                className="min-h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              />
              <button type="submit" className="min-h-11 rounded-xl bg-[#122546] px-5 py-2 text-sm font-semibold text-white hover:bg-[#20385e]">
                เพิ่มแผนก
              </button>
            </form>
            <ul className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-200">
              {departments.map((department) => (
                <li key={department.id} className="flex min-h-12 items-center justify-between gap-3 px-4 py-3">
                  <span className="font-medium text-slate-800">{department.name}</span>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-[#1764e8]">ใช้งาน</span>
                </li>
              ))}
              {departments.length === 0 && <li className="px-4 py-6 text-sm text-slate-500">ยังไม่มีแผนก</li>}
            </ul>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#122546]">จัดการตำแหน่ง</h2>
                <p className="mt-1 text-sm text-slate-500">ตำแหน่งจะผูกอยู่กับแผนกที่เลือก</p>
              </div>
              <Briefcase className="h-5 w-5 text-[#1764e8]" />
            </div>
            <form onSubmit={handleSavePosition} className="space-y-3 rounded-2xl bg-slate-50 p-4">
              <select
                value={newPositionDepartment}
                onChange={(e) => setNewPositionDepartment(e.target.value)}
                aria-label="เลือกแผนกสำหรับตำแหน่ง"
                required
                className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">เลือกแผนก</option>
                {departments.filter((department) => department.is_active).map((department) => (
                  <option key={department.id} value={String(department.id)}>{department.name}</option>
                ))}
              </select>
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  value={newPositionName}
                  onChange={(e) => setNewPositionName(e.target.value)}
                  placeholder="เช่น HR Officer, หัวหน้าช่าง"
                  aria-label="ชื่อตำแหน่งใหม่"
                  className="min-h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                />
                <button type="submit" disabled={!departments.length} className="min-h-11 rounded-xl bg-[#122546] px-5 py-2 text-sm font-semibold text-white hover:bg-[#20385e] disabled:cursor-not-allowed disabled:opacity-50">
                  เพิ่มตำแหน่ง
                </button>
              </div>
            </form>
            <ul className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-200">
              {positions.filter((position) => String(position.department_id) === newPositionDepartment).map((position) => (
                <li key={position.id} className="flex min-h-12 items-center justify-between gap-3 px-4 py-3">
                  <span className="font-medium text-slate-800">{position.name}</span>
                  <span className="text-xs text-slate-500">{position.department_name}</span>
                </li>
              ))}
              {!positions.some((position) => String(position.department_id) === newPositionDepartment) && <li className="px-4 py-6 text-sm text-slate-500">แผนกนี้ยังไม่มีตำแหน่ง</li>}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}