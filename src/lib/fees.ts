import { joinedBy } from "./format";
import type { MonthFee, Payment, Student } from "./types";

/**
 * A student's fee for one month:
 * - due = the student's monthly fee, or the amount paid when the payment was "adjusted";
 * - pending = due − paid (never negative); months before the student joined are not owed.
 */
export function monthFee(student: Pick<Student, "monthly_fee" | "created_at">, payment: Payment | null, year: number, month: number): MonthFee {
  if (payment) {
    const due = payment.adjusted ? payment.amount : student.monthly_fee;
    const pending = Math.max(due - payment.amount, 0);
    return { due, paid: payment.amount, pending, status: pending > 0 ? "partial" : "paid" };
  }
  if (!joinedBy(student.created_at, year, month)) return { due: 0, paid: 0, pending: 0, status: "not-joined" };
  return { due: student.monthly_fee, paid: 0, pending: student.monthly_fee, status: "unpaid" };
}

/** True when the student still owes something for the month (unpaid or partly paid). */
export const owes = (f: MonthFee | null) => !!f && (f.status === "unpaid" || f.status === "partial");
