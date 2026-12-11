import "server-only";
import type { Sql } from "./db";
import { monthFee } from "./fees";
import { CLASSES, classLabel, type MonthFee, type Payment, type Student } from "./types";

/** Every student's fee for one month (students who had not joined yet are left out), with class totals. */
export async function monthFees(sql: Sql, year: number, month: number) {
  const [students, payments] = await Promise.all([
    sql<Student[]>`select id, name, class_name, roll_no, monthly_fee, admission_form, created_at from students`,
    sql<Payment[]>`select * from fee_payments where year = ${year} and month = ${month}`,
  ]);
  const byStudent = new Map(payments.map((p) => [p.student_id, p]));
  const rows: { student: Student; fee: MonthFee; payment: Payment | null }[] = students
    .map((s) => ({ student: s, payment: byStudent.get(s.id) ?? null, fee: monthFee(s, byStudent.get(s.id) ?? null, year, month) }))
    .filter((r) => r.fee.status !== "not-joined");
  const classes = CLASSES.map((c) => {
    const list = rows.filter((r) => r.student.class_name === c).map((r) => r.fee);
    return {
      class_name: c,
      label: classLabel(c),
      students: list.length,
      paid: list.filter((f) => f.status === "paid").length,
      expected: list.reduce((a, f) => a + f.due, 0),
      collected: list.reduce((a, f) => a + f.paid, 0),
      pending: list.reduce((a, f) => a + f.pending, 0),
    };
  }).filter((c) => c.students > 0);
  const sum = (k: "expected" | "collected" | "pending") => classes.reduce((a, c) => a + c[k], 0);
  const summary = {
    year,
    month,
    classes,
    collected: sum("collected"),
    expected: sum("expected"),
    pending: sum("pending"),
    byMethod: {
      online: payments.filter((p) => p.method === "online").reduce((a, p) => a + p.amount, 0),
      cash: payments.filter((p) => p.method === "cash").reduce((a, p) => a + p.amount, 0),
    },
  };
  return { rows, summary };
}
