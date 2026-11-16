import "server-only";
import { isId, HttpError } from "./api";
import { isRating, type Rating, type SubjectSheet, type Test, type TestDetail } from "./academics";
import type { Sql } from "./db";
import { monthEndOf, monthStartOf } from "./format";
import { cleanComment } from "./rich-text";

/** A formatted comment from a request, cleaned for saving (null when empty). */
export function commentField(value: unknown, label = "Comment"): string | null {
  try {
    return cleanComment(value, label);
  } catch (e) {
    throw new HttpError(400, (e as Error).message);
  }
}

const rollOrder = "nullif(regexp_replace(roll_no, '\\D', '', 'g'), '')::bigint nulls last, name";

/** Tests for a class (and optionally one subject) in a month, with how many marks are entered. */
export async function listTests(sql: Sql, opts: { year: number; month: number; cls?: string | null; subject?: string | null }): Promise<Test[]> {
  return sql<Test[]>`
    select t.id, t.class_name, t.subject, t.title, t.test_date, t.total_marks::float8 as total_marks,
      (select count(*)::int from test_marks m where m.test_id = t.id and (m.marks is not null or m.absent)) as marked,
      (select count(*)::int from students s where s.class_name = t.class_name and t.subject = any(s.subjects)) as students,
      (select round(avg(m.marks / t.total_marks * 100), 1)::float8 from test_marks m where m.test_id = t.id and m.marks is not null and not m.absent) as average
    from tests t
    where t.test_date between ${monthStartOf(opts.year, opts.month)} and ${monthEndOf(opts.year, opts.month)}
      ${opts.cls ? sql`and t.class_name = ${opts.cls}` : sql``}
      ${opts.subject ? sql`and t.subject = ${opts.subject}` : sql``}
    order by t.test_date desc, t.id desc`;
}

/** A test with every student of the class who studies that subject, and their marks. */
export async function getTestDetail(sql: Sql, id: number): Promise<TestDetail> {
  const [test] = await sql<Omit<TestDetail, "roster" | "marked" | "students" | "average">[]>`
    select id, class_name, subject, title, test_date, total_marks::float8 as total_marks from tests where id = ${id}`;
  if (!test) throw new HttpError(404, "Test not found");
  const roster = await sql<TestDetail["roster"]>`
    select s.id, s.name, s.roll_no, m.marks::float8 as marks, coalesce(m.absent, false) as absent
    from students s left join test_marks m on m.student_id = s.id and m.test_id = ${id}
    where s.class_name = ${test.class_name} and (${test.subject} = any(s.subjects) or m.test_id is not null)
    order by nullif(regexp_replace(s.roll_no, '\\D', '', 'g'), '')::bigint nulls last, s.name`;
  const scored = roster.filter((r) => r.marks != null && !r.absent);
  return {
    ...test,
    roster,
    marked: roster.filter((r) => r.marks != null || r.absent).length,
    students: roster.length,
    average: scored.length ? Math.round((scored.reduce((a, r) => a + (r.marks as number), 0) / scored.length / test.total_marks) * 1000) / 10 : null,
  };
}

/** Save marks: [{ studentId, marks, absent }]. Empty and not absent clears the entry. */
export async function saveTestMarks(sql: Sql, id: number, marks: unknown) {
  if (!Array.isArray(marks) || marks.length > 500) throw new HttpError(400, "Nothing to save");
  const [test] = await sql<{ total: number }[]>`select total_marks::float8 as total from tests where id = ${id}`;
  if (!test) throw new HttpError(404, "Test not found");
  const rows: { test_id: number; student_id: number; marks: number | null; absent: boolean }[] = [];
  const clear: number[] = [];
  for (const m of marks as { studentId: unknown; marks: unknown; absent: unknown }[]) {
    if (!m || !isId(m.studentId)) throw new HttpError(400, "Invalid student");
    const absent = m.absent === true;
    const value = m.marks === null || m.marks === "" || m.marks === undefined ? null : Number(m.marks);
    if (value != null && (!Number.isFinite(value) || value < 0 || value > test.total)) throw new HttpError(400, `Marks must be between 0 and ${test.total}`);
    if (value == null && !absent) clear.push(m.studentId);
    else rows.push({ test_id: id, student_id: m.studentId, marks: absent ? null : Math.round(value! * 100) / 100, absent });
  }
  await sql.begin(async (tx) => {
    if (clear.length) await tx`delete from test_marks where test_id = ${id} and student_id = any(${clear})`;
    if (rows.length) {
      await tx`
        insert into test_marks ${tx(rows, "test_id", "student_id", "marks", "absent")}
        on conflict (test_id, student_id) do update set marks = excluded.marks, absent = excluded.absent`;
    }
  });
  return { saved: rows.length, cleared: clear.length };
}

/** One class + subject for a month: students who take it, their rating/comment, and the month's tests. */
export async function getSubjectSheet(sql: Sql, cls: string, subject: string, year: number, month: number): Promise<SubjectSheet> {
  const [students, progress, [teacher], tests] = await Promise.all([
    sql<{ id: number; name: string; roll_no: string | null }[]>`
      select id, name, roll_no from students where class_name = ${cls} and ${subject} = any(subjects) order by ${sql.unsafe(rollOrder)}`,
    sql<{ student_id: number; rating: Rating | null; comment: string | null }[]>`
      select p.student_id, p.rating, p.comment from subject_progress p join students s on s.id = p.student_id
      where s.class_name = ${cls} and p.subject = ${subject} and p.year = ${year} and p.month = ${month}`,
    sql<{ teacher_name: string }[]>`select teacher_name from subject_teachers where class_name = ${cls} and subject = ${subject}`,
    listTests(sql, { year, month, cls, subject }),
  ]);
  return {
    class_name: cls,
    subject,
    year,
    month,
    teacher_name: teacher?.teacher_name ?? null,
    students: students.map((s) => {
      const p = progress.find((x) => x.student_id === s.id);
      return { ...s, rating: p?.rating ?? null, comment: p?.comment ?? null };
    }),
    tests,
  };
}

/** Save ratings/comments for one subject of a class: [{ studentId, rating, comment }]. Only students of that class who take the subject. */
export async function saveSubjectRatings(sql: Sql, cls: string, subject: string, year: number, month: number, entries: unknown) {
  if (!Array.isArray(entries) || entries.length > 300) throw new HttpError(400, "Nothing to save");
  const allowed = new Set(
    (await sql<{ id: number }[]>`select id from students where class_name = ${cls} and ${subject} = any(subjects)`).map((r) => r.id),
  );
  const keep: { student_id: number; year: number; month: number; subject: string; rating: Rating | null; comment: string | null }[] = [];
  const empty: number[] = [];
  for (const e of entries as { studentId: unknown; rating: unknown; comment: unknown }[]) {
    if (!e || !isId(e.studentId) || !allowed.has(e.studentId)) throw new HttpError(400, "A student is not in this class or subject");
    if (e.rating != null && e.rating !== "" && !isRating(e.rating)) throw new HttpError(400, "Ratings must be from 1 (Very Bad) to 5 (Excellent)");
    const rating = isRating(e.rating) ? e.rating : null;
    const comment = commentField(e.comment);
    if (rating == null && !comment) empty.push(e.studentId);
    else keep.push({ student_id: e.studentId, year, month, subject, rating, comment });
  }
  await sql.begin(async (tx) => {
    if (empty.length) await tx`delete from subject_progress where student_id = any(${empty}) and year = ${year} and month = ${month} and subject = ${subject}`;
    if (keep.length) {
      await tx`
        insert into subject_progress ${tx(keep, "student_id", "year", "month", "subject", "rating", "comment")}
        on conflict (student_id, year, month, subject) do update set rating = excluded.rating, comment = excluded.comment`;
    }
  });
  return { saved: keep.length };
}
