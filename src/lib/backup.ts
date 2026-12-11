import "server-only";
import { HttpError } from "./api";
import { RATING_LABEL, type Rating } from "./academics";
import type { Sql } from "./db";
import { monthFees } from "./fee-summary";
import { monthEndOf, monthStartOf } from "./format";
import { teacherPortalUrl } from "./link";
import { richToText } from "./rich-text";

/**
 * Monthly backups are made by the Employee Attendance Portal (it holds the Google Drive connection).
 * It asks this portal for data with a one-time ticket, which this portal checks with that portal
 * (only it can issue tickets), so no shared key is needed.
 */
export async function assertBackupTicket(ticket: string, purpose: string): Promise<void> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(ticket)) throw new HttpError(401, "A backup ticket is required");
  let res: Response;
  try {
    res = await fetch(`${teacherPortalUrl()}/api/backup/ticket?t=${encodeURIComponent(ticket)}&purpose=${encodeURIComponent(purpose)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new HttpError(502, "Could not reach the Employee Attendance Portal");
  }
  if (!res.ok) throw new HttpError(403, "This backup ticket is not valid");
}

/** The first month that has any records here ("YYYY-MM"), or null. */
export async function earliestMonth(sql: Sql): Promise<string | null> {
  const [row] = await sql<{ ym: string | null }[]>`
    select min(ym) as ym from (
      select min(to_char(make_date(year, month, 1), 'YYYY-MM')) as ym from fee_payments
      union all select min(to_char(day, 'YYYY-MM')) from daily_attendance
      union all select min(to_char(start_date, 'YYYY-MM')) from weekly_attendance
      union all select min(to_char(test_date, 'YYYY-MM')) from tests
      union all select min(to_char(make_date(year, month, 1), 'YYYY-MM')) from subject_progress
      union all select min(to_char(created_at, 'YYYY-MM')) from students
    ) x`;
  return row?.ym ?? null;
}

/** Everything recorded for one month, in plain readable form. */
export async function monthRecords(sql: Sql, year: number, month: number) {
  const start = monthStartOf(year, month);
  const end = monthEndOf(year, month);
  const [fees, attendance, tests, progress, reviews] = await Promise.all([
    monthFees(sql, year, month),
    sql<{ name: string; class_name: string; roll_no: string | null; day: string; status: string }[]>`
      select s.name, s.class_name, s.roll_no, a.day, a.status from daily_attendance a join students s on s.id = a.student_id
      where a.day between ${start} and ${end} order by s.class_name, s.name, a.day`,
    sql<{ class_name: string; subject: string; title: string; test_date: string; total_marks: string; name: string; roll_no: string | null; marks: string | null; absent: boolean }[]>`
      select t.class_name, t.subject, t.title, t.test_date, t.total_marks, s.name, s.roll_no, m.marks, m.absent
      from tests t join test_marks m on m.test_id = t.id join students s on s.id = m.student_id
      where t.test_date between ${start} and ${end} order by t.test_date, t.class_name, t.subject, s.name`,
    sql<{ name: string; class_name: string; subject: string; rating: Rating | null; comment: string | null }[]>`
      select s.name, s.class_name, p.subject, p.rating, p.comment from subject_progress p join students s on s.id = p.student_id
      where p.year = ${year} and p.month = ${month} order by s.class_name, s.name, p.subject`,
    sql<{ name: string; class_name: string; behavior_rating: Rating | null; behavior_comment: string | null }[]>`
      select s.name, s.class_name, r.behavior_rating, r.behavior_comment from monthly_reviews r join students s on s.id = r.student_id
      where r.year = ${year} and r.month = ${month} order by s.class_name, s.name`,
  ]);
  const rating = (r: Rating | null) => (r ? RATING_LABEL[r] : null);
  return {
    year,
    month,
    feeSummary: fees.summary,
    students: fees.rows.map(({ student: s, fee, payment: p }) => ({
      name: s.name,
      class_name: s.class_name,
      roll_no: s.roll_no,
      monthly_fee: s.monthly_fee,
      due: fee.due,
      paid: fee.paid,
      pending: fee.pending,
      status: fee.status,
      method: p?.method ?? null,
      paid_on: p?.paid_on ?? null,
      note: p?.note ?? null,
    })),
    attendance,
    tests: tests.map((t) => ({ ...t, total_marks: Number(t.total_marks), marks: t.marks == null ? null : Number(t.marks) })),
    progress: progress.map((p) => ({ ...p, rating: rating(p.rating), comment: p.comment ? richToText(p.comment) : null })),
    behaviour: reviews.map((r) => ({
      name: r.name,
      class_name: r.class_name,
      rating: rating(r.behavior_rating),
      comment: r.behavior_comment ? richToText(r.behavior_comment) : null,
    })),
  };
}

/** A full copy of every table (except sign-in sessions and failed-login counters). */
export async function fullDump(sql: Sql) {
  const tables = await sql<{ table_name: string }[]>`
    select table_name from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE' and table_name not in ('sessions', 'login_failures')
    order by table_name`;
  const out: Record<string, unknown[]> = {};
  for (const { table_name } of tables) out[table_name] = await sql.unsafe(`select * from "${table_name.replace(/"/g, "")}"`);
  return { app: "student-portal", createdAt: new Date().toISOString(), tables: out };
}
