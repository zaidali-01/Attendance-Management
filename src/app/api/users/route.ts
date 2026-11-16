import { handle, HttpError, isId, readJson } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hashPassword, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/password";
import { CREATABLE_ROLES } from "@/lib/permissions";
import type { UserAccount } from "@/lib/types";

/** All accounts (staff and student logins). Admin / Manager 1 only. */
export const GET = handle(async () => {
  await requireUser("settings");
  const sql = await getDb();
  const users = await sql<UserAccount[]>`
    select u.id, u.username, u.role, u.created_at, u.student_id, s.name as student_name, s.class_name as student_class
    from users u left join students s on s.id = u.student_id
    order by (u.student_id is not null), u.created_at`;
  return Response.json(users);
});

/** Create an account: { username, password, role, studentId? } (studentId is required for the Student role). */
export const POST = handle(async (req: Request) => {
  await requireUser("settings");
  const body = await readJson<{ username?: unknown; password?: unknown; role?: unknown; studentId?: unknown }>(req);
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) throw new HttpError(400, "Username: 3–30 letters, numbers, dots, dashes or underscores");
  if (typeof body.password !== "string" || body.password.length < MIN_PASSWORD_LENGTH || body.password.length > MAX_PASSWORD_LENGTH) {
    throw new HttpError(400, `Password must be ${MIN_PASSWORD_LENGTH}–${MAX_PASSWORD_LENGTH} characters`);
  }
  if (body.role === "admin") throw new HttpError(403, "New admin accounts cannot be created");
  const role = body.role as (typeof CREATABLE_ROLES)[number];
  if (!CREATABLE_ROLES.includes(role)) throw new HttpError(400, "Choose a role");
  let studentId: number | null = null;
  if (role === "student") {
    if (!isId(body.studentId)) throw new HttpError(400, "Choose which student this login is for");
    studentId = body.studentId;
  }

  const sql = await getDb();
  const [taken] = await sql`select 1 from users where lower(username) = ${username}`;
  if (taken) throw new HttpError(409, "That username is already taken");
  if (studentId) {
    const [student] = await sql`select 1 from students where id = ${studentId}`;
    if (!student) throw new HttpError(404, "Student not found");
    const [has] = await sql`select 1 from users where student_id = ${studentId}`;
    if (has) throw new HttpError(409, "This student already has a login");
  }
  const [user] = await sql<{ id: number }[]>`
    insert into users (username, password_hash, role, student_id) values (${username}, ${hashPassword(body.password)}, ${role}, ${studentId})
    returning id`;
  return Response.json(user, { status: 201 });
});
