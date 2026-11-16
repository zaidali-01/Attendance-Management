import { handle, parseMonth } from "@/lib/api";
import type { TeacherClass } from "@/lib/academics";
import { monthEndOf, monthStartOf } from "@/lib/format";
import { teacherRequest } from "@/lib/teacher-access";

/** The teacher's classes and subjects (?year=&month=), with this month's progress. */
export const GET = handle(async (req: Request) => {
  const params = new URL(req.url).searchParams;
  const { sql, teacherId } = await teacherRequest(req);
  const { year, month } = parseMonth(params);
  const rows = await sql<TeacherClass[]>`
    select st.class_name, st.subject,
      (select count(*)::int from students s where s.class_name = st.class_name and st.subject = any(s.subjects)) as students,
      (select count(*)::int from subject_progress p join students s on s.id = p.student_id
        where s.class_name = st.class_name and p.subject = st.subject and p.year = ${year} and p.month = ${month} and p.rating is not null) as rated,
      (select count(*)::int from tests t where t.class_name = st.class_name and t.subject = st.subject
        and t.test_date between ${monthStartOf(year, month)} and ${monthEndOf(year, month)}) as tests
    from subject_teachers st where st.teacher_id = ${teacherId}
    order by case when st.class_name ~ '^\\d+$' then st.class_name::int else 99 end, st.subject`;
  return Response.json(rows);
});
