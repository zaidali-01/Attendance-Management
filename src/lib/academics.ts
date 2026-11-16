// Subjects, ratings and the monthly report shape. Shared by the server and the browser.
import type { Tally } from "./attendance";

export const SUBJECTS = [
  "Math",
  "English",
  "Physics",
  "Chemistry",
  "Biology",
  "Computer",
  "Statistics",
  "Urdu",
  "Pak Studies",
  "Islamiat",
  "Tarjuma",
] as const;
export type Subject = (typeof SUBJECTS)[number];

export const isSubject = (s: unknown): s is Subject => typeof s === "string" && (SUBJECTS as readonly string[]).includes(s);

/** 1 = Very Bad … 5 = Excellent */
export type Rating = 1 | 2 | 3 | 4 | 5;
export const RATINGS: Rating[] = [1, 2, 3, 4, 5];
export const RATING_LABEL: Record<Rating, string> = { 1: "Very Bad", 2: "Poor", 3: "Medium", 4: "Good", 5: "Excellent" };
export const RATING_COLOR: Record<Rating, string> = { 1: "#E5232A", 2: "#F5921E", 3: "#FBCF1F", 4: "#A4CB3A", 5: "#3BB04A" };

export const isRating = (v: unknown): v is Rating => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 5;

/** Turns a percentage into a rating (95%+ Excellent, 85%+ Good, 75%+ Medium, 60%+ Poor, else Very Bad). */
export function ratingFromPct(pct: number | null): Rating | null {
  if (pct == null) return null;
  if (pct >= 95) return 5;
  if (pct >= 85) return 4;
  if (pct >= 75) return 3;
  if (pct >= 60) return 2;
  return 1;
}

/** Regularity = attendance % ; punctuality = share of attended days that were on time. */
export function autoRatings(t: Tally): { regularity: Rating | null; punctuality: Rating | null; onTimePct: number | null } {
  const onTimePct = t.attended ? Math.round((t.present / t.attended) * 1000) / 10 : null;
  return { regularity: ratingFromPct(t.pct), punctuality: ratingFromPct(onTimePct), onTimePct };
}

export interface TestResult {
  id: number;
  title: string;
  test_date: string;
  total_marks: number;
  marks: number | null;
  absent: boolean;
}

export interface SubjectReport {
  subject: string;
  teacher: string | null;
  rating: Rating | null;
  comment: string | null;
  tests: TestResult[];
}

export interface MonthlyReport {
  student: { id: number; name: string; class_name: string; roll_no: string | null };
  year: number;
  month: number;
  start: string;
  end: string;
  subjects: SubjectReport[];
  attendance: Tally;
  regularity: { rating: Rating | null; auto: Rating | null };
  punctuality: { rating: Rating | null; auto: Rating | null; onTimePct: number | null };
  behavior: { rating: Rating | null; comment: string | null };
}

/** The rating to show: the coordinator's choice, or the one worked out from attendance. */
export const shownRating = (r: { rating: Rating | null; auto: Rating | null }) => r.rating ?? r.auto;

export function testPct(t: TestResult): number | null {
  return t.marks == null || t.absent ? null : Math.round((t.marks / t.total_marks) * 1000) / 10;
}

export interface Test {
  id: number;
  class_name: string;
  subject: string;
  title: string;
  test_date: string;
  total_marks: number;
  /** Students with marks (or absent) entered. */
  marked: number;
  /** Students in the class who study the subject. */
  students: number;
  average: number | null;
}

export interface TestDetail extends Test {
  roster: { id: number; name: string; roll_no: string | null; marks: number | null; absent: boolean }[];
}

/** One class's monthly progress sheet: who is done and what was entered. */
export interface ProgressSheet {
  year: number;
  month: number;
  students: {
    id: number;
    name: string;
    roll_no: string | null;
    subjects: string[];
    ratings: Record<string, { rating: Rating | null; comment: string | null }>;
    review: { behavior_rating: Rating | null; behavior_comment: string | null; punctuality_rating: Rating | null; regularity_rating: Rating | null } | null;
    attendance: Tally;
    auto: { regularity: Rating | null; punctuality: Rating | null };
  }[];
}

export interface SubjectTeacherRow {
  class_name: string;
  subject: string;
  students: number;
  teacher_id: number | null;
  teacher_name: string | null;
}

/** One class + subject for one month: each student's rating/comment and the month's tests. */
export interface SubjectSheet {
  class_name: string;
  subject: string;
  year: number;
  month: number;
  teacher_name: string | null;
  students: { id: number; name: string; roll_no: string | null; rating: Rating | null; comment: string | null }[];
  tests: Test[];
}

/** A teacher's class + subject, as listed in the Employee Attendance Portal. */
export interface TeacherClass {
  class_name: string;
  subject: string;
  students: number;
  /** Students rated this month. */
  rated: number;
  /** Tests this month. */
  tests: number;
}
