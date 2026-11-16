import { handle, HttpError, isId, parseMonth, readJson } from "@/lib/api";
import { requireStaff } from "@/lib/auth";
import { autoRatings, isRating, isSubject, type ProgressSheet, type Rating } from "@/lib/academics";
import { tally } from "@/lib/attendance";
import { getDb } from "@/lib/db";
import { monthEndOf, monthStartOf } from "@/lib/format";
import { CLASSES, type ClassName, type DayStatus } from "@/lib/types";

/** One class's progress for a month (?class=&year=&month=): ratings, comments, behaviour and attendance. */
export const GET = handle(async (req: Request) => {
  await requireStaff();
  const params = new URL(req.url).searchParams;
  const { year, month } = parseMonth(params);
  const cls = params.get("class");
  if (!CLASSES.includes(cls as ClassName)) throw new HttpError(400, "Choose a class");
  const sql = await getDb();
  const students = await sql<{ id: number; name: string; roll_no: string | null; subjects: string[] }[]>`
    select id, name, roll_no, subjects from students where class_name = ${cls}
    order by nullif(regexp_replace(roll_no, '\\D', '', 'g'), '')::bigint nulls last, name`;
  const ids = students.map((s) => s.id);
  const [progress, reviews, days] = await Promise.all([
    sql<{ student_id: number; subject: string; rating: Rating | null; comment: string | null }[]>`
      select student_id, subject, rating, comment from subject_progress where student_id = any(${ids}) and year = ${year} and month = ${month}`,
    sql<{ student_id: number; behavior_rating: Rating | null; behavior_comment: string | null; punctuality_rating: Rating | null; regularity_rating: Rating | null }[]>`
      select student_id, behavior_rating, behavior_comment, punctuality_rating, regularity_rating from monthly_reviews
      where student_id = any(${ids}) and year = ${year} and month = ${month}`,
    sql<{ student_id: number; status: DayStatus }[]>`
      select student_id, status from daily_attendance where student_id = any(${ids}) and day between ${monthStartOf(year, month)} and ${monthEndOf(year, month)}`,
  ]);
  const res: ProgressSheet = {
    year,
    month,
    students: students.map((s) => {
      const t = tally(days.filter((d) => d.student_id === s.id).map((d) => d.status));
      const a = autoRatings(t);
      const r = reviews.find((x) => x.student_id === s.id);
      return {
        ...s,
        ratings: Object.fromEntries(progress.filter((p) => p.student_id === s.id).map((p) => [p.subject, { rating: p.rating, comment: p.comment }])),
        review: r ? { behavior_rating: r.behavior_rating, behavior_comment: r.behavior_comment, punctuality_rating: r.punctuality_rating, regularity_rating: r.regularity_rating } : null,
        attendance: t,
        auto: { regularity: a.regularity, punctuality: a.punctuality },
      };
    }),
  };
  return Response.json(res);
});

const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const rating = (v: unknown, label: string): Rating | null => {
  if (v === null || v === undefined || v === "") return null;
  if (!isRating(v)) throw new HttpError(400, `${label} must be from 1 (Very Bad) to 5 (Excellent)`);
  return v;
};

/** Save one student's month: { studentId, year, month, subjects: [{ subject, rating, comment }], review: {...} }. */
export const PUT = handle(async (req: Request) => {
  await requireStaff();
  const body = await readJson<{
    studentId?: unknown;
    year?: unknown;
    month?: unknown;
    subjects?: { subject: unknown; rating: unknown; comment: unknown }[];
    review?: { behavior_rating?: unknown; behavior_comment?: unknown };
  }>(req);
  const { year, month } = parseMonth(new URLSearchParams({ year: String(body.year), month: String(body.month) }));
  if (!isId(body.studentId)) throw new HttpError(400, "Choose a student");
  const studentId = body.studentId;
  const subjects = Array.isArray(body.subjects) ? body.subjects : [];
  if (subjects.length > 30) throw new HttpError(400, "Too many subjects");
  const rows = subjects.map((s) => {
    if (!s || !isSubject(s.subject)) throw new HttpError(400, "Unknown subject");
    return { student_id: studentId, year, month, subject: s.subject, rating: rating(s.rating, s.subject), comment: text(s.comment, 300) };
  });
  const r = body.review ?? {};
  const review = {
    behavior_rating: rating(r.behavior_rating, "Behaviour"),
    behavior_comment: text(r.behavior_comment, 300),
  };

  const sql = await getDb();
  const [exists] = await sql`select 1 from students where id = ${studentId}`;
  if (!exists) throw new HttpError(404, "Student not found");
  await sql.begin(async (tx) => {
    const empty = rows.filter((x) => x.rating == null && !x.comment).map((x) => x.subject);
    const keep = rows.filter((x) => x.rating != null || x.comment);
    if (empty.length) await tx`delete from subject_progress where student_id = ${studentId} and year = ${year} and month = ${month} and subject = any(${empty})`;
    if (keep.length) {
      await tx`
        insert into subject_progress ${tx(keep, "student_id", "year", "month", "subject", "rating", "comment")}
        on conflict (student_id, year, month, subject) do update set rating = excluded.rating, comment = excluded.comment`;
    }
    await tx`
      insert into monthly_reviews (student_id, year, month, behavior_rating, behavior_comment)
      values (${studentId}, ${year}, ${month}, ${review.behavior_rating}, ${review.behavior_comment})
      on conflict (student_id, year, month) do update set
        behavior_rating = excluded.behavior_rating, behavior_comment = excluded.behavior_comment, updated_at = now()`;
  });
  return Response.json({ ok: true });
});
