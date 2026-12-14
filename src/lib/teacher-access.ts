import "server-only";
import { HttpError } from "./api";
import { getDb, type Sql } from "./db";
import { teacherFromSession } from "./link";
import { setAuditActor } from "./audit-context";

/** For requests from the Employee Attendance Portal: works out the teacher from their own session there. */
export async function teacherRequest(req: Request): Promise<{ sql: Sql; teacherId: number }> {
  const teacherId = await teacherFromSession(req.headers.get("x-teacher-session") ?? "");
  const sql = await getDb();
  // For the activity log: the teacher, by the name they have here.
  const [t] = await sql<{ name: string }[]>`select teacher_name as name from subject_teachers where teacher_id = ${teacherId} limit 1`;
  setAuditActor({ id: null, username: t?.name ?? `Employee #${teacherId}`, role: "teacher" });
  return { sql, teacherId };
}

/** Throws 403 unless the teacher teaches this subject in this class. */
export async function assertTeaches(sql: Sql, teacherId: number, cls: unknown, subject: unknown) {
  const [row] = await sql`select 1 from subject_teachers where teacher_id = ${teacherId} and class_name = ${String(cls)} and subject = ${String(subject)}`;
  if (!row) throw new HttpError(403, "You are not the teacher of this subject for this class");
}

/** Throws 403 unless the test is for one of the teacher's class subjects. */
export async function assertTeachesTest(sql: Sql, teacherId: number, testId: number) {
  const [t] = await sql<{ class_name: string; subject: string }[]>`select class_name, subject from tests where id = ${testId}`;
  if (!t) throw new HttpError(404, "Test not found");
  await assertTeaches(sql, teacherId, t.class_name, t.subject);
}
