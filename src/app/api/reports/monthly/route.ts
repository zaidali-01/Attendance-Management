import { handle, HttpError, parseId, parseMonth } from "@/lib/api";
import { assertCanSeeStudent, requireStaff, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { buildReports } from "@/lib/reports";
import { CLASSES, type ClassName } from "@/lib/types";

type Row = { id: number; name: string; class_name: string; roll_no: string | null; subjects: string[] };

/**
 * Monthly progress report(s) for ?year=&month=: one ?studentId= (staff, or that student),
 * or a whole ?class= (staff only).
 */
export const GET = handle(async (req: Request) => {
  const params = new URL(req.url).searchParams;
  const { year, month } = parseMonth(params);
  const sql = await getDb();
  if (params.get("class")) {
    await requireStaff();
    const cls = params.get("class");
    if (!CLASSES.includes(cls as ClassName)) throw new HttpError(400, "Unknown class");
    const students = await sql<Row[]>`
      select id, name, class_name, roll_no, subjects from students where class_name = ${cls}
      order by nullif(regexp_replace(roll_no, '\\D', '', 'g'), '')::bigint nulls last, name`;
    return Response.json(await buildReports(sql, students, year, month));
  }
  const user = await requireUser();
  const id = parseId(params.get("studentId"));
  assertCanSeeStudent(user, id);
  const students = await sql<Row[]>`select id, name, class_name, roll_no, subjects from students where id = ${id}`;
  if (!students.length) throw new HttpError(404, "Student not found");
  const [report] = await buildReports(sql, students, year, month);
  return Response.json(report);
});
