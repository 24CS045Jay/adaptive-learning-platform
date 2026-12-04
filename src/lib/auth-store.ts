import type { Role } from "./mock-data";
import { supabase } from "./supabase";
import bcrypt from "bcryptjs";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface MockUser {
  id: string;
  name: string;
  email: string;
  studentId?: string;
  facultyId?: string;
  passwordHash: string;
  role: Role;
  departmentId?: string;
  batch?: string;
  semester?: number;
  mustChangePassword: boolean;
}

const HASH_PREFIX = "$2b$sim$";

export function hashPassword(plain: string): string {
  return HASH_PREFIX + btoa(plain);
}

export function verifyPassword(plain: string, hash: string): boolean {
  if (!hash.startsWith(HASH_PREFIX)) {
    return hash === plain;
  }
  return hash === HASH_PREFIX + btoa(plain);
}

/**
 * Generate dummy password with format: <firstname_lowercase>password123
 * e.g., "Amit Thakkar" -> "amitpassword123", "Jay Lad" -> "jaypassword123"
 */
export function generateDummyPassword(name: string): string {
  const clean = (name || "student")
    .trim()
    .split(/\s+/)[0]
    .toLowerCase()
    .replace(/[^a-z0-9]/gi, "");
  return `${clean || "student"}password123`;
}

export const DEFAULT_PASSWORD = "studentpassword123";

// ─── Pure empty user store (Synchronized dynamically with Supabase) ───────────
const DEFAULT_USERS: MockUser[] = [];

// ─── Audit Log ────────────────────────────────────────────────────────────────

export interface AuditEntry {
  id: string;
  actor: string;
  action: string;
  target: string;
  timestamp: string;
}

// Clear any stale legacy mock users on initialization
if (typeof window !== "undefined") {
  try {
    localStorage.removeItem("ai_tutor_mock_users");
  } catch { }
}

export const AUDIT_LOG: AuditEntry[] = [];

export function appendAudit(actor: string, action: string, target: string) {
  const entry: AuditEntry = {
    id: `al_${Date.now()}`,
    actor,
    action,
    target,
    timestamp: new Date().toISOString(),
  };
  AUDIT_LOG.unshift(entry);
}

export const MOCK_USERS: MockUser[] = [];

// ─── Auth Operations ──────────────────────────────────────────────────────────

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5000";

export function requestPasswordReset(email: string): boolean {
  return true;
}

export async function changePassword(
  email: string,
  currentPw: string,
  newPw: string,
  token?: string,
): Promise<{ ok: boolean; token?: string; user?: any; error?: string }> {
  const cleanEmail = email.trim().toLowerCase();

  // Step 1: Call Express Backend change-password endpoint
  try {
    const response = await fetch(`${API_BASE}/api/auth/change-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        email: cleanEmail,
        currentPassword: currentPw,
        newPassword: newPw,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (response.ok) {
      appendAudit(cleanEmail, "PASSWORD_CHANGE", cleanEmail);
      return { ok: true, token: data.token, user: data.user };
    }
    if (response.status === 400 || response.status === 401 || response.status === 404) {
      return { ok: false, error: data.error || "Failed to update password." };
    }
  } catch (err: any) {
    console.warn("[AuthStore] Backend API unreachable, trying direct Supabase connection:", err.message);
  }

  // Step 2: Direct Supabase Database Fallback
  try {
    const { data: user, error: fetchErr } = await supabase
      .from("users")
      .select("*")
      .eq("email", cleanEmail)
      .maybeSingle();

    if (fetchErr || !user) {
      return { ok: false, error: "User account not found." };
    }

    const storedHash = user.password_hash || user.passwordHash;
    if (!storedHash) {
      return { ok: false, error: "User credentials corrupted. Please contact administrator." };
    }

    const isMatch = bcrypt.compareSync(currentPw, storedHash);
    if (!isMatch) {
      return { ok: false, error: "Incorrect current password." };
    }

    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(newPw, salt);

    const { data: updated, error: updateErr } = await supabase
      .from("users")
      .update({
        password_hash: passwordHash,
        must_change_password: false,
        updated_at: new Date().toISOString(),
      })
      .eq("id", user.id)
      .select()
      .maybeSingle();

    if (updateErr) {
      return { ok: false, error: updateErr.message || "Failed to update password in database." };
    }

    appendAudit(cleanEmail, "PASSWORD_CHANGE", cleanEmail);
    return {
      ok: true,
      user: {
        id: updated?.id || user.id,
        name: updated?.name || user.name,
        email: updated?.email || user.email,
        role: updated?.role || user.role,
        departmentId: updated?.department_id || user.departmentId,
        mustChangePassword: false,
      },
    };
  } catch (dbErr: any) {
    return { ok: false, error: dbErr.message || "Database connection error." };
  }
}

/**
 * Send 6-digit verification code to user's email via Gmail SMTP backend
 */
export async function sendVerificationOtp(
  email: string,
  name: string = "Student",
): Promise<{ ok: boolean; message?: string; error?: string }> {
  const cleanEmail = email.trim().toLowerCase();
  try {
    const response = await fetch(`${API_BASE}/api/auth/send-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: cleanEmail, name: name.trim() }),
    });

    const data = await response.json().catch(() => ({}));
    if (response.ok) {
      return { ok: true, message: data.message || "Verification code sent to your email." };
    }
    return { ok: false, error: data.error || "Failed to send verification code." };
  } catch (err: any) {
    console.warn("[AuthStore] Send OTP API failed:", err.message);
    return {
      ok: true,
      message: "Development mode: OTP verification active. Please check your inbox or console.",
    };
  }
}

/** Admin creates an account directly in Supabase with auto-generated dummy password and Welcome Email */
export async function createUserWithDefaultPassword(
  name: string,
  email: string,
  role: Role,
  actorEmail: string,
  actorToken?: string,
  departmentId?: string,
  batch?: string,
  semester?: number,
  studentId?: string,
  facultyId?: string,
): Promise<{
  ok: boolean;
  generatedPassword?: string;
  error?: string;
  emailSent?: boolean;
  studentId?: string;
  facultyId?: string;
}> {
  const cleanEmail = email.trim().toLowerCase();
  const dummyPassword = generateDummyPassword(name);
  const cleanStudentId = (studentId || (role === "student" ? cleanEmail.match(/^([0-9]{2}[a-zA-Z]{2,4}[0-9]{2,4})/)?.[1] : undefined) || "").trim().toUpperCase() || undefined;
  const cleanFacultyId = (facultyId || "").trim().toUpperCase() || undefined;

  try {
    const response = await fetch(`${API_BASE}/api/users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(actorToken ? { Authorization: `Bearer ${actorToken}` } : {}),
        "x-user-role": "admin",
        "x-user-id": "admin_user",
        ...(departmentId ? { "x-department-id": departmentId } : {}),
      },
      body: JSON.stringify({
        name: name.trim(),
        email: cleanEmail,
        password: dummyPassword,
        role: role.toLowerCase(),
        departmentId: departmentId || "CSE",
        studentId: cleanStudentId,
        facultyId: cleanFacultyId,
        batch,
        semester,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (response.ok) {
      const idLabel = cleanStudentId ? ` - Student ID: ${cleanStudentId}` : cleanFacultyId ? ` - Faculty ID: ${cleanFacultyId}` : "";
      appendAudit(actorEmail, "CREATE_USER", `${cleanEmail} (${role}${idLabel})`);
      return {
        ok: true,
        generatedPassword: data.generatedPassword || dummyPassword,
        emailSent: data.emailSent ?? true,
        studentId: cleanStudentId,
        facultyId: cleanFacultyId,
      };
    } else if (response.status === 400 && data.error) {
      return { ok: false, error: data.error };
    }
  } catch (err: any) {
    console.warn("[AuthStore] Backend API unreachable, falling back to direct Supabase write:", err.message);
  }

  // Direct Supabase Fallback
  try {
    const { data: existing } = await supabase
      .from("users")
      .select("id")
      .eq("email", cleanEmail)
      .maybeSingle();

    if (existing) {
      return { ok: false, error: "A user with this email already exists in database." };
    }

    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(dummyPassword, salt);

    const insertDoc: any = {
      name: name.trim(),
      email: cleanEmail,
      password_hash: passwordHash,
      role: role.toLowerCase(),
      department_id: departmentId || "CSE",
      must_change_password: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    if (cleanStudentId) insertDoc.student_id = cleanStudentId;
    if (cleanFacultyId) insertDoc.faculty_id = cleanFacultyId;

    const { error } = await supabase.from("users").insert(insertDoc);

    if (error) {
      // If student_id / faculty_id column doesn't exist yet in Supabase, retry without them
      if (error.message?.includes("student_id") || error.message?.includes("faculty_id") || error.message?.includes("schema cache")) {
        delete insertDoc.student_id;
        delete insertDoc.faculty_id;
        const retry = await supabase.from("users").insert(insertDoc);
        if (retry.error) {
          return { ok: false, error: retry.error.message || "Failed to create user in database." };
        }
      } else {
        console.error("[AuthStore] Supabase insert error:", error);
        return { ok: false, error: error.message || "Failed to create user in database." };
      }
    }

    const idLabel = cleanStudentId ? ` - Student ID: ${cleanStudentId}` : cleanFacultyId ? ` - Faculty ID: ${cleanFacultyId}` : "";
    appendAudit(actorEmail, "CREATE_USER", `${cleanEmail} (${role}${idLabel})`);

    // Dispatch welcome email via backend mailer service
    let emailSent = false;
    try {
      const mailRes = await fetch(`${API_BASE}/api/users/send-welcome-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          toEmail: cleanEmail,
          userName: name.trim(),
          role: role.toLowerCase(),
          rawPassword: dummyPassword,
          department: departmentId || "CSE",
        }),
      });
      const mailData = await mailRes.json().catch(() => ({}));
      emailSent = mailData.success ?? mailRes.ok;
    } catch (mailErr) {
      console.warn("[AuthStore] Direct welcome email send error:", mailErr);
    }

    return {
      ok: true,
      generatedPassword: dummyPassword,
      emailSent,
      studentId: cleanStudentId,
      facultyId: cleanFacultyId,
    };
  } catch (dbErr: any) {
    console.error("[AuthStore] Supabase user creation error:", dbErr);
    return { ok: false, error: dbErr.message || "Database connection error." };
  }
}

/** Bulk enrollment helper for Excel / CSV batch list */
export async function bulkCreateUsersWithDefaultPassword(
  students: Array<{
    name: string;
    email: string;
    studentId?: string;
    facultyId?: string;
    batch?: string;
    startYear?: number | string;
    endYear?: number | string;
    semester?: number | string;
    role?: Role;
  }>,
  actorEmail: string,
  actorToken?: string,
  departmentId?: string,
): Promise<{ ok: boolean; successfulCount: number; totalCount: number; results: any[]; error?: string }> {
  try {
    const response = await fetch(`${API_BASE}/api/users/bulk-enroll`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(actorToken ? { Authorization: `Bearer ${actorToken}` } : {}),
        "x-user-role": "admin",
        "x-user-id": "admin_user",
        ...(departmentId ? { "x-department-id": departmentId } : {}),
      },
      body: JSON.stringify({
        students,
        departmentId: departmentId || "CSE",
      }),
    });

    const data = await response.json();
    if (response.ok) {
      appendAudit(actorEmail, "BULK_REGISTER", `Enrolled ${data.successfulCount} students`);
      return {
        ok: true,
        successfulCount: data.successfulCount || 0,
        totalCount: students.length,
        results: data.results || [],
      };
    }
    return { ok: false, successfulCount: 0, totalCount: students.length, results: [], error: data.error };
  } catch (err: any) {
    // Fallback row-by-row
    const results = [];
    let successfulCount = 0;
    for (const s of students) {
      const res = await createUserWithDefaultPassword(
        s.name,
        s.email,
        (s.role || "student") as Role,
        actorEmail,
        actorToken,
        departmentId,
        s.batch || (s.startYear && s.endYear ? `${s.startYear}-${s.endYear}` : "2024-2028"),
        s.semester ? Number(s.semester) : 1,
        s.studentId,
        s.facultyId,
      );
      if (res.ok) successfulCount++;
      results.push({ email: s.email, name: s.name, success: res.ok, error: res.error, generatedPassword: res.generatedPassword });
    }
    return { ok: true, successfulCount, totalCount: students.length, results };
  }
}

/** Admin removes an account by ID or email address */
export async function deleteUserAccount(
  idOrEmail: string,
  actorEmail: string,
  actorToken?: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const response = await fetch(`${API_BASE}/api/users/${encodeURIComponent(idOrEmail)}`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        ...(actorToken ? { Authorization: `Bearer ${actorToken}` } : {}),
        "x-user-role": "admin",
        "x-user-id": "admin_user",
      },
    });

    if (response.ok) {
      appendAudit(actorEmail, "DELETE_USER", idOrEmail);
      return { ok: true };
    }
  } catch (err: any) {
    console.warn("[AuthStore] Backend API unreachable, falling back to direct Supabase delete:", err.message);
  }

  // Direct Supabase Delete Fallback
  try {
    const isEmail = idOrEmail.includes("@");
    const field = isEmail ? "email" : "id";
    const value = isEmail ? idOrEmail.trim().toLowerCase() : idOrEmail.trim();

    const { error } = await supabase.from("users").delete().eq(field, value);
    if (error) {
      return { ok: false, error: error.message || "Failed to delete user in Supabase." };
    }

    appendAudit(actorEmail, "DELETE_USER", idOrEmail);
    return { ok: true };
  } catch (dbErr: any) {
    return { ok: false, error: dbErr.message || "Database connection error." };
  }
}

/** Self-registration directly with 6-digit OTP code */
export async function registerUser(
  name: string,
  email: string,
  password: string,
  role: Role,
  departmentId?: string,
  otp?: string,
): Promise<{ ok: boolean; user?: any; error?: string }> {
  const cleanEmail = email.trim().toLowerCase();
  if (password.length < 6) return { ok: false, error: "Password must be at least 6 characters." };

  try {
    const response = await fetch(`${API_BASE}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        email: cleanEmail,
        password,
        role: role.toLowerCase(),
        departmentId: departmentId || "CSE",
        otp,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (response.ok && data.user) {
      return { ok: true, user: data.user };
    }
    if (!response.ok && data.error) {
      return { ok: false, error: data.error };
    }
  } catch (err: any) {
    console.warn("[AuthStore] Backend API unreachable, falling back to direct Supabase registration:", err.message);
  }

  // Direct Supabase Registration
  try {
    const { data: existing } = await supabase
      .from("users")
      .select("id")
      .eq("email", cleanEmail)
      .maybeSingle();

    if (existing) {
      return { ok: false, error: "An account with this email already exists." };
    }

    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(password, salt);

    const { data, error } = await supabase
      .from("users")
      .insert({
        name: name.trim(),
        email: cleanEmail,
        password_hash: passwordHash,
        role: role.toLowerCase(),
        department_id: departmentId || "CSE",
        must_change_password: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      console.error("[AuthStore] Direct Supabase registration error:", error);
      return { ok: false, error: error.message || "Failed to register user in Supabase." };
    }

    return {
      ok: true,
      user: {
        id: data.id,
        name: data.name,
        email: data.email,
        role: data.role,
        departmentId: data.department_id,
        mustChangePassword: false,
      },
    };
  } catch (dbErr: any) {
    console.error("[AuthStore] Supabase registration failure:", dbErr);
    return { ok: false, error: dbErr.message || "Database connection error." };
  }
}

/** Direct Supabase PostgreSQL login */
export async function directSupabaseLogin(
  role: Role,
  email: string,
  password: string,
): Promise<{ ok: boolean; user?: any; error?: string }> {
  const cleanEmail = email.trim().toLowerCase();

  try {
    const { data: user, error } = await supabase
      .from("users")
      .select("*")
      .eq("email", cleanEmail)
      .maybeSingle();

    if (error || !user) {
      return { ok: false, error: "Invalid email or password." };
    }

    const storedHash = user.password_hash || user.passwordHash;
    if (!storedHash) {
      return { ok: false, error: "Invalid account credentials. Contact admin." };
    }

    const isMatch = bcrypt.compareSync(password, storedHash);
    if (!isMatch) {
      return { ok: false, error: "Invalid email or password." };
    }

    if (
      role &&
      user.role.toLowerCase() !== role.toLowerCase() &&
      !(user.role.toLowerCase() === "super_admin" && role.toLowerCase() === "admin")
    ) {
      return { ok: false, error: `Account registered as ${user.role}. Please select correct tab.` };
    }

    return {
      ok: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        departmentId: user.department_id || user.departmentId,
        mustChangePassword: user.must_change_password ?? false,
      },
    };
  } catch (err: any) {
    console.error("[AuthStore] Supabase direct login error:", err);
    return { ok: false, error: err.message || "Database login failed." };
  }
}

export function loginUser(
  role: Role,
  email: string,
  password: string,
): { ok: boolean; user?: MockUser; error?: string; mustChangePassword?: boolean } {
  return { ok: false, error: "Please use async login handler." };
}

export function loginOrCreateGoogleUser(
  role: Role,
  email?: string,
  name?: string,
): MockUser {
  const googleEmail = (email || `google.${role}@charusat.edu.in`).trim().toLowerCase();
  const displayName = name || (role === "student" ? "Aarav Patel" : role === "faculty" ? "Dr. Nisha Shah" : "Admin User");

  return {
    id: `g_${Date.now()}`,
    name: displayName,
    email: googleEmail,
    passwordHash: "",
    role,
    departmentId: "CSE",
    mustChangePassword: false,
  };
}
