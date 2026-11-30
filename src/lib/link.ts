import "server-only";
import { HttpError } from "./api";

/**
 * Connection with the Employee Attendance Portal (a separate app, no shared key):
 * - the employee list (subject teachers) comes from its public directory of names;
 * - teachers are recognised by their own signed-in session there, which this portal checks with it.
 */
export function teacherPortalUrl(): string {
  return (process.env.TEACHER_PORTAL_URL ?? "https://academy-teacher-attendance.vercel.app").replace(/\/+$/, "");
}

export interface Employee {
  id: number;
  name: string;
  category: string;
}

/** Active employees from the Employee Attendance Portal. */
export async function fetchEmployees(): Promise<Employee[]> {
  let res: Response;
  try {
    res = await fetch(`${teacherPortalUrl()}/api/link/employees`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
  } catch {
    throw new HttpError(502, "Could not reach the Employee Attendance Portal to load teachers. Please try again in a moment.");
  }
  if (!res.ok) throw new HttpError(502, `The Employee Attendance Portal could not list teachers (${res.status}).`);
  return (await res.json()) as Employee[];
}

interface PortalUser {
  role: string;
  employeeId: number | null;
}

const cache = new Map<string, { user: PortalUser; until: number }>();

/**
 * Who is signed in to the Employee Attendance Portal with this session? The session is forwarded by that
 * portal and checked with it (/api/auth/me). Results are remembered for a minute to keep things fast.
 */
async function portalUserFromSession(token: string): Promise<PortalUser> {
  if (!token || token.length > 200) throw new HttpError(401, "Please sign in to the Employee Attendance Portal");
  const hit = cache.get(token);
  if (hit && hit.until > Date.now()) return hit.user;
  let res: Response;
  try {
    res = await fetch(`${teacherPortalUrl()}/api/auth/me`, {
      headers: { cookie: `aitp_session=${encodeURIComponent(token)}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new HttpError(502, "Could not reach the Employee Attendance Portal");
  }
  const data = (await res.json().catch(() => null)) as { user?: { role?: string; employeeId?: number | null } | null } | null;
  const u = data?.user;
  if (!u?.role) throw new HttpError(401, "Please sign in to the Employee Attendance Portal");
  const user = { role: u.role, employeeId: u.employeeId ?? null };
  if (cache.size > 500) cache.clear();
  cache.set(token, { user, until: Date.now() + 60_000 });
  return user;
}

/** The teacher (employee) signed in with this session. Only employee logins count. */
export async function teacherFromSession(token: string): Promise<number> {
  const user = await portalUserFromSession(token);
  if (user.role !== "employee" || !user.employeeId) throw new HttpError(403, "Only teacher (employee) logins can manage classes");
  return user.employeeId;
}

/** Throws unless this session belongs to the admin of the Employee Attendance Portal. */
export async function assertPortalAdmin(token: string): Promise<void> {
  const user = await portalUserFromSession(token);
  if (user.role !== "admin") throw new HttpError(403, "Only the admin of the Employee Attendance Portal can see the accounts");
}
