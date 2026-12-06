import { hashPassword, isNewPasswordValid } from "@/lib/password";
import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getSessionUser, isGlobalAdmin } from "@/lib/auth";

export async function GET() {
  try {
    const viewer = await getSessionUser();
    if (!viewer || !isGlobalAdmin(viewer.role)) {
      return NextResponse.json({ error: "สงวนสิทธิ์สำหรับผู้ดูแลระบบ" }, { status: 403 });
    }
    const branches = await sql`
      SELECT id, branch_code, branch_name, image_data, lat, lng, radius_meters, is_active
      FROM branches
      ORDER BY id ASC
    `;

    const users = await sql`
      SELECT
        u.id,
        u.employee_code,
        u.username,
        u.full_name,
        u.photo_data,
        u.role,
        COALESCE(d.name, u.department) AS department,
        u.department_id,
        u.position_id,
        p.name AS position,
        u.branch_id,
        b.branch_name,
        u.base_salary,
        u.commission_per_part,
        u.is_active
      FROM users u
      LEFT JOIN branches b ON b.id = u.branch_id
      LEFT JOIN hrm_departments d ON d.id = u.department_id
      LEFT JOIN hrm_positions p ON p.id = u.position_id
      ORDER BY u.id ASC
    `;

    const departments = await sql`
      SELECT id, name, is_active FROM hrm_departments ORDER BY name ASC
    `;
    const positions = await sql`
      SELECT p.id, p.name, p.department_id, d.name AS department_name, p.is_active
      FROM hrm_positions p
      JOIN hrm_departments d ON d.id = p.department_id
      ORDER BY d.name ASC, p.name ASC
    `;

    return NextResponse.json({ branches, users, departments, positions });
  } catch (err) {
    console.error("GET /api/admin error:", err);
    return NextResponse.json({ error: "โหลดข้อมูลแอดมินไม่สำเร็จ" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const viewer = await getSessionUser();
    if (!viewer || !isGlobalAdmin(viewer.role)) {
      return NextResponse.json({ error: "สงวนสิทธิ์สำหรับผู้ดูแลระบบ" }, { status: 403 });
    }
    const body = await req.json();

    // 1. บันทึก / แก้ไขข้อมูลสาขาและพิกัด Lat-Lng
    if (body.action === "save_branch") {
      const id = body.id ? Number(body.id) : null;
      const branchCode = String(body.branch_code || "").trim().toUpperCase();
      const branchName = String(body.branch_name || "").trim();
      const lat = body.lat !== "" && body.lat !== null ? Number(body.lat) : null;
      const lng = body.lng !== "" && body.lng !== null ? Number(body.lng) : null;
      const radiusMeters = Number(body.radius_meters || 1000);
      const imageData = body.image_data ? String(body.image_data) : null;
      if (imageData && (!/^data:image\/(jpeg|png|webp);base64,/.test(imageData) || imageData.length > 350_000)) return NextResponse.json({ error: "รูปสาขาต้องเป็น JPG, PNG หรือ WebP และมีขนาดไม่เกิน 250 KB" }, { status: 400 });
      const isActive = body.is_active !== false;

      if (!branchCode || !branchName) {
        return NextResponse.json(
          { error: "กรุณากรอกรหัสสาขาและชื่อสาขาให้ครบ" },
          { status: 400 }
        );
      }

      if (id) {
        const [updated] = await sql`
          UPDATE branches
          SET
            branch_code = ${branchCode},
            branch_name = ${branchName},
            lat = ${lat},
            lng = ${lng},
            radius_meters = ${radiusMeters},
            image_data = ${imageData},
            is_active = ${isActive}
          WHERE id = ${id}
          RETURNING *
        `;
        return NextResponse.json({ branch: updated });
      }

      const [created] = await sql`
        INSERT INTO branches (branch_code, branch_name, image_data, lat, lng, radius_meters, is_active)
        VALUES (${branchCode}, ${branchName}, ${imageData}, ${lat}, ${lng}, ${radiusMeters}, ${isActive})
        ON CONFLICT (branch_code) DO UPDATE SET
          branch_name = EXCLUDED.branch_name,
          lat = EXCLUDED.lat,
          lng = EXCLUDED.lng,
          radius_meters = EXCLUDED.radius_meters,
          image_data = EXCLUDED.image_data,
          is_active = EXCLUDED.is_active
        RETURNING *
      `;
      return NextResponse.json({ branch: created });
    }

    if (body.action === "save_department") {
      const id = body.id ? Number(body.id) : null;
      const name = String(body.name || "").trim();
      if (!name) return NextResponse.json({ error: "กรุณากรอกชื่อแผนก" }, { status: 400 });
      const [department] = id
        ? await sql`UPDATE hrm_departments SET name=${name}, is_active=true WHERE id=${id} RETURNING id, name, is_active`
        : await sql`INSERT INTO hrm_departments (name) VALUES (${name}) ON CONFLICT (name) DO UPDATE SET is_active=true RETURNING id, name, is_active`;
      return NextResponse.json({ department });
    }

    if (body.action === "save_position") {
      const id = body.id ? Number(body.id) : null;
      const name = String(body.name || "").trim();
      const departmentId = Number(body.department_id);
      if (!name || !departmentId) return NextResponse.json({ error: "กรุณากรอกชื่อตำแหน่งและเลือกแผนก" }, { status: 400 });
      const [department] = await sql`SELECT id FROM hrm_departments WHERE id=${departmentId} AND is_active=true`;
      if (!department) return NextResponse.json({ error: "ไม่พบแผนกที่เลือก" }, { status: 400 });
      const [position] = id
        ? await sql`UPDATE hrm_positions SET name=${name}, department_id=${departmentId}, is_active=true WHERE id=${id} RETURNING id, name, department_id, is_active`
        : await sql`INSERT INTO hrm_positions (name, department_id) VALUES (${name}, ${departmentId}) ON CONFLICT (department_id, name) DO UPDATE SET is_active=true RETURNING id, name, department_id, is_active`;
      return NextResponse.json({ position });
    }

    // บันทึก / แก้ไขยูเซอร์พนักงาน
    const id = body.id ? Number(body.id) : null;
    const employeeCode = String(body.employee_code || "").trim();
    const username = String(body.username || "").trim();
    const password = String(body.password || "").trim();
    const fullName = String(body.full_name || "").trim();
    const photoData = body.photo_data ? String(body.photo_data) : null;
    if (photoData && (!/^data:image\/(jpeg|png|webp);base64,/.test(photoData) || photoData.length > 350_000)) return NextResponse.json({ error: "รูปพนักงานต้องเป็น JPG, PNG หรือ WebP และมีขนาดไม่เกิน 250 KB" }, { status: 400 });
    const role = ["owner", "admin", "branch_manager", "supervisor", "staff"].includes(body.role)
      ? body.role
      : "staff";
    const departmentId = body.department_id ? Number(body.department_id) : null;
    const positionId = body.position_id ? Number(body.position_id) : null;
    const branchId = body.branch_id ? Number(body.branch_id) : null;
    const departmentRow = departmentId ? (await sql`SELECT id, name FROM hrm_departments WHERE id=${departmentId} AND is_active=true`)[0] : null;
    if (!departmentRow) return NextResponse.json({ error: "กรุณาเลือกแผนกที่ใช้งานอยู่" }, { status: 400 });
    const department = departmentRow.name as string;
    if (positionId) {
      const position = (await sql`SELECT id FROM hrm_positions WHERE id=${positionId} AND department_id=${departmentId} AND is_active=true`)[0];
      if (!position) return NextResponse.json({ error: "ตำแหน่งไม่ตรงกับแผนกที่เลือก" }, { status: 400 });
    }
    const baseSalary = Number(body.base_salary || 0);
    const commissionPerPart = Number(body.commission_per_part || 0);
    const isActive = body.is_active !== false;

    if (!employeeCode || !username || !fullName) {
      return NextResponse.json(
        { error: "กรุณากรอกรหัสพนักงาน, Username และชื่อ-สกุลให้ครบ" },
        { status: 400 }
      );
    }

    if (password && !isNewPasswordValid(password)) {
      return NextResponse.json({ error: "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร และไม่เกิน 1,024 ไบต์" }, { status: 400 });
    }
    const passwordHash = password ? await hashPassword(password) : null;

    if (id) {
      const [updated] = password
        ? await sql`
            UPDATE users
            SET
              employee_code = ${employeeCode},
              username = ${username},
              password_hash = ${passwordHash},
              full_name = ${fullName},
              photo_data = ${photoData},
              role = ${role},
              department = ${department},
              department_id = ${departmentId},
              position_id = ${positionId},
              branch_id = ${branchId},
              base_salary = ${baseSalary},
              commission_per_part = ${commissionPerPart},
              is_active = ${isActive}
            WHERE id = ${id}
            RETURNING id, employee_code, username, full_name, role, department, department_id, position_id, branch_id, is_active
          `
        : await sql`
            UPDATE users
            SET
              employee_code = ${employeeCode},
              username = ${username},
              full_name = ${fullName},
              photo_data = ${photoData},
              role = ${role},
              department = ${department},
              department_id = ${departmentId},
              position_id = ${positionId},
              branch_id = ${branchId},
              base_salary = ${baseSalary},
              commission_per_part = ${commissionPerPart},
              is_active = ${isActive}
            WHERE id = ${id}
            RETURNING id, employee_code, username, full_name, role, department, department_id, position_id, branch_id, is_active
          `;
      return NextResponse.json({ user: updated });
    }

    if (!password) {
      return NextResponse.json({ error: "กรุณาตั้งรหัสผ่านสำหรับพนักงานใหม่" }, { status: 400 });
    }

    const [created] = await sql`
      INSERT INTO users (
        employee_code, username, password_hash, full_name, photo_data, role,
        department, department_id, position_id, branch_id, base_salary, commission_per_part, is_active
      )
      VALUES (
        ${employeeCode}, ${username}, ${passwordHash}, ${fullName}, ${photoData}, ${role},
        ${department}, ${departmentId}, ${positionId}, ${branchId}, ${baseSalary}, ${commissionPerPart}, ${isActive}
      )
      RETURNING id, employee_code, username, full_name, role, department, department_id, position_id, branch_id, is_active
    `;

    return NextResponse.json({ user: created });
  } catch (err: unknown) {
    console.error("POST /api/admin error:", err);
    const msg =
      err instanceof Error && err.message.includes("unique")
        ? "รหัสพนักงานหรือ Username ซ้ำกับที่มีอยู่แล้ว"
        : "บันทึกข้อมูลไม่สำเร็จ";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}