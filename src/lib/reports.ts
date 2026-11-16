import "server-only";
import { autoRatings, SUBJECTS, type MonthlyReport, type Rating, type SubjectReport, type TestResult } from "./academics";
import { tally } from "./attendance";
import type { Sql } from "./db";
import { monthEndOf, monthStartOf } from "./format";
import type { DayStatus } from "./types";

type ReportStudent = { id: number; name: string; class_name: string; roll_no: string | null; subjects: string[] };

const order = (s: string) => {
  const i = (SUBJECTS as readonly string[]).indexOf(s);
  return i === -1 ? 99 : i;
};

/** Monthly reports (academics, punctuality & regularity, behaviour) for the given students. */
export async function buildReports(sql: Sql, students: ReportStudent[], year: number, month: number): Promise<MonthlyReport[]> {
  if (students.length === 0) return [];
  const ids = students.map((s) => s.id);
  const classes = [...new Set(students.map((s) => s.class_name))];
  const start = monthStartOf(year, month);
  const end = monthEndOf(year, month);

  const [progress, reviews, tests, marks, days, teachers] = await Promise.all([
    sql<{ student_id: number; subject: string; rating: Rating | null; comment: string | null }[]>`
      select student_id, subject, rating, comment from subject_progress
      where student_id = any(${ids}) and year = ${year} and month = ${month}`,
    sql<{ student_id: number; behavior_rating: Rating | null; behavior_comment: string | null; punctuality_rating: Rating | null; regularity_rating: Rating | null }[]>`
      select student_id, behavior_rating, behavior_comment, punctuality_rating, regularity_rating from monthly_reviews
      where student_id = any(${ids}) and year = ${year} and month = ${month}`,
    sql<{ id: number; class_name: string; subject: string; title: string; test_date: string; total_marks: number }[]>`
      select id, class_name, subject, title, test_date, total_marks::float8 as total_marks from tests
      where class_name = any(${classes}) and test_date between ${start} and ${end}
      order by test_date, id`,
    sql<{ test_id: number; student_id: number; marks: number | null; absent: boolean }[]>`
      select m.test_id, m.student_id, m.marks::float8 as marks, m.absent from test_marks m
      join tests t on t.id = m.test_id
      where m.student_id = any(${ids}) and t.test_date between ${start} and ${end}`,
    sql<{ student_id: number; status: DayStatus }[]>`
      select student_id, status from daily_attendance where student_id = any(${ids}) and day between ${start} and ${end}`,
    sql<{ class_name: string; subject: string; teacher_name: string }[]>`
      select class_name, subject, teacher_name from subject_teachers where class_name = any(${classes})`,
  ]);

  return students.map((st) => {
    const mine = progress.filter((p) => p.student_id === st.id);
    const myMarks = new Map(marks.filter((m) => m.student_id === st.id).map((m) => [m.test_id, m]));
    const myTests = tests.filter((t) => t.class_name === st.class_name && (st.subjects.includes(t.subject) || myMarks.has(t.id)));
    // The student's subjects, plus any subject that already has a rating or a test this month.
    const subjects = [...new Set([...st.subjects, ...mine.map((p) => p.subject), ...myTests.map((t) => t.subject)])].sort((a, b) => order(a) - order(b));
    const subjectReports: SubjectReport[] = subjects.map((subject) => {
      const p = mine.find((x) => x.subject === subject);
      return {
        subject,
        teacher: teachers.find((x) => x.class_name === st.class_name && x.subject === subject)?.teacher_name ?? null,
        rating: p?.rating ?? null,
        comment: p?.comment ?? null,
        tests: myTests
          .filter((t) => t.subject === subject)
          .map((t): TestResult => ({
            id: t.id,
            title: t.title,
            test_date: t.test_date,
            total_marks: t.total_marks,
            marks: myMarks.get(t.id)?.marks ?? null,
            absent: myMarks.get(t.id)?.absent ?? false,
          })),
      };
    });
    const t = tally(days.filter((d) => d.student_id === st.id).map((d) => d.status));
    const auto = autoRatings(t);
    const r = reviews.find((x) => x.student_id === st.id);
    return {
      student: { id: st.id, name: st.name, class_name: st.class_name, roll_no: st.roll_no },
      year,
      month,
      start,
      end,
      subjects: subjectReports,
      attendance: t,
      // Always worked out from the attendance percentages.
      regularity: { rating: null, auto: auto.regularity },
      punctuality: { rating: null, auto: auto.punctuality, onTimePct: auto.onTimePct },
      behavior: { rating: r?.behavior_rating ?? null, comment: r?.behavior_comment ?? null },
    };
  });
}
