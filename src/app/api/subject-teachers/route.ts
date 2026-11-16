import { handle, HttpError, readJson } from "@/lib/api";
import { requireStaff } from "@/lib/auth";
import { isSubject, SUBJECTS, type SubjectTeacherRow } from "@/lib/academics";
import { getDb } from "@/lib/db";
import { CLASSES, type ClassName } from "@/lib/types";

/** Subjects of a class (?class=) with how many students take each and who teaches it. */
export const GET = handle(async (req: Request) => {
  await requireStaff();
  const cls = new URL(req.url).searchParams.get("class");
  if (!CLASSES.includes(cls as ClassName)) throw new HttpError(400, "Choose a class");
  const sql = await getDb();
  const [counts, assigned] = await Promise.all([
    sql<{ subject: string; n: number }[]>`select unnest(subjects) as subject, count(*)::int as n from students where class_name = ${cls} group by 1`,
    sql<{ subject: string; teacher_id: number; teacher_name: string }[]>`select subject, teacher_id, teacher_name from subject_teachers where class_name = ${cls}`,
  ]);
  const rows: SubjectTeacherRow[] = SUBJECTS.map((subject) => {
    const a = assigned.find((x) => x.subject === subject);
    return { class_name: cls!, subject, students: counts.find((c) => c.subject === subject)?.n ?? 0, teacher_id: a?.teacher_id ?? null, teacher_name: a?.teacher_name ?? null };
  });
  return Response.json(rows);
});

/** Set or clear the teacher of a class's subject: { class_name, subject, teacherId, teacherName }. */
export const PUT = handle(async (req: Request) => {
  await requireStaff();
  const body = await readJson<{ class_name?: unknown; subject?: unknown; teacherId?: unknown; teacherName?: unknown }>(req);
  if (!CLASSES.includes(body.class_name as ClassName)) throw new HttpError(400, "Choose a class");
  if (!isSubject(body.subject)) throw new HttpError(400, "Unknown subject");
  const sql = await getDb();
  if (body.teacherId == null) {
    await sql`delete from subject_teachers where class_name = ${body.class_name as string} and subject = ${body.subject}`;
    return Response.json({ ok: true });
  }
  const id = Number(body.teacherId);
  const name = typeof body.teacherName === "string" ? body.teacherName.trim().slice(0, 120) : "";
  if (!Number.isInteger(id) || id <= 0 || !name) throw new HttpError(400, "Choose a teacher");
  await sql`
    insert into subject_teachers (class_name, subject, teacher_id, teacher_name) values (${body.class_name as string}, ${body.subject}, ${id}, ${name})
    on conflict (class_name, subject) do update set teacher_id = excluded.teacher_id, teacher_name = excluded.teacher_name`;
  return Response.json({ ok: true });
});
