// Types and constants shared by the server and the browser.

export const SESSION_COOKIE = "aisp_session";

export interface SessionUser {
  id: number;
  username: string;
  role: string;
  /** Set for student logins. */
  studentId: number | null;
}

export const CLASSES = ["9", "10", "11", "12", "other"] as const;
export type ClassName = (typeof CLASSES)[number];

export function classLabel(c: string): string {
  return c === "other" ? "Other" : `Class ${c}`;
}

/** "9" -> "9th", for places that already say "Class". */
export function classShort(c: string): string {
  return c === "other" ? "Other" : `${c}th`;
}

export const DAY_STATUSES = ["present", "late", "absent", "holiday"] as const;
export type DayStatus = (typeof DAY_STATUSES)[number];
export const STATUS_LABEL: Record<DayStatus, string> = { present: "Present", late: "Late", absent: "Absent", holiday: "Holiday" };

/** One student's mark for one day. */
export interface DayMark {
  student_id: number;
  day: string; // YYYY-MM-DD
  status: DayStatus;
}

export const PAYMENT_METHODS = ["online", "cash"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const METHOD_LABEL: Record<PaymentMethod, string> = { online: "Online", cash: "Cash" };

export interface Payment {
  id: number;
  student_id: number;
  year: number;
  month: number; // 1–12
  amount: number;
  method: PaymentMethod;
  paid_on: string; // YYYY-MM-DD
  note: string | null;
  /** That month's fee was changed to the amount paid. */
  adjusted: boolean;
}

export type FeeStatus = "paid" | "partial" | "unpaid" | "not-joined";

/** One student's fee for one month, worked out on the server (see lib/fees.ts). */
export interface MonthFee {
  /** The fee for that month (the student's fee, or the amount paid when adjusted). */
  due: number;
  paid: number;
  /** Still owed for that month. */
  pending: number;
  status: FeeStatus;
}

export interface Student {
  id: number;
  name: string;
  class_name: ClassName;
  roll_no: string | null;
  monthly_fee: number;
  admission_form: boolean;
  created_at: string;
  subjects: string[];
}

/** A student with the payment for the month that was asked for (null = unpaid). */
export interface StudentWithPayment extends Student {
  payment: Payment | null;
  fee: MonthFee | null;
}

export interface WeeklyRecord {
  id: number;
  student_id: number;
  start_date: string;
  end_date: string;
  total_days: number;
  present_days: number;
}

export interface StudentDetail extends Student {
  payments: Payment[];
  attendance: WeeklyRecord[];
  login: { id: number; username: string } | null;
}

export interface Settings {
  /** Challan fee for 9th / 10th (printed on every challan of those classes, whatever the student's own fee is). */
  matricFee: number;
  /** Challan fee for 1st / 2nd year (11th / 12th). */
  interFee: number;
  /** Challan fee for "Other". */
  otherFee: number;
  /** Last day of the month to pay (shown on the challan). */
  dueDay: number;
  lateFine: number;
  /** Students without fee cannot attend classes after this day of the month. */
  noClassAfterDay: number;
  contactNumber: string;
  /** Next month's challan made available to students before the 1st ("YYYY-MM"), or null. */
  challanEarlyMonth: string | null;
}

export const DEFAULT_SETTINGS: Settings = {
  matricFee: 13000,
  interFee: 13000,
  otherFee: 13000,
  dueDay: 5,
  lateFine: 500,
  noClassAfterDay: 6,
  contactNumber: "0336-4447628",
  challanEarlyMonth: null,
};

/**
 * Can students get the challan for this month? Every month goes live on its 1st; the next month can be
 * made live earlier by the academy (Challans page).
 */
export function isChallanLive(settings: Settings, year: number, month: number, now: { year: number; month: number }): boolean {
  const idx = year * 12 + month;
  const cur = now.year * 12 + now.month;
  if (idx <= cur) return true;
  return idx === cur + 1 && settings.challanEarlyMonth === `${year}-${String(month).padStart(2, "0")}`;
}

/** The challan fee for a class (9th/10th, 1st/2nd year, or Other). */
export function challanFeeFor(settings: Settings, className: string): number {
  if (className === "9" || className === "10") return settings.matricFee;
  if (className === "11" || className === "12") return settings.interFee;
  return settings.otherFee;
}

export interface DashboardResponse {
  year: number;
  month: number;
  totalStudents: number;
  byClass: Record<string, number>;
  paidCount: number;
  unpaidCount: number;
  collected: number;
  expected: number;
  byMethod: Record<PaymentMethod, number>;
  formsPending: number;
  feeNotSet: number;
  unpaid: (Pick<Student, "id" | "name" | "class_name" | "roll_no" | "monthly_fee" | "created_at"> & { pending: number; status: FeeStatus })[];
  recentPayments: (Payment & { name: string; class_name: ClassName })[];
  /** Attendance marked for ?today= (the browser's date). */
  today: { day: string; present: number; late: number; absent: number; holiday: number; marked: number } | null;
}

export interface UserAccount {
  id: number;
  username: string;
  role: string;
  created_at: string;
  /** For student logins. */
  student_id: number | null;
  student_name: string | null;
  student_class: string | null;
}
