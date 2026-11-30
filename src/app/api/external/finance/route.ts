import { handle, parseMonth } from "@/lib/api";
import { getDb } from "@/lib/db";
import { monthFee } from "@/lib/fees";
import { assertPortalAdmin } from "@/lib/link";
import { CLASSES, classLabel, type Payment, type Student } from "@/lib/types";

/**
 * Student fees for one month (?year=&month=), for the accounts in the Employee Attendance Portal.
 * Only for that portal's admin: their session (x-teacher-session) is checked with that portal.
 * Fees count for the month they are for (e.g. November's fee is November revenue, whenever it was paid).
 */
export const GET = handle(async (req: Request) => {
  await assertPortalAdmin(req.headers.get("x-teacher-session") ?? "");
  const { year, month } = parseMonth(new URL(req.url).searchParams);
  const sql = await getDb();
  const [students, payments] = await Promise.all([
    sql<Student[]>`select id, name, class_name, roll_no, monthly_fee, admission_form, created_at from students`,
    sql<Payment[]>`select * from fee_payments where year = ${year} and month = ${month}`,
  ]);
  const byStudent = new Map(payments.map((p) => [p.student_id, p]));
  const classes = CLASSES.map((c) => {
    const rows = students
      .filter((s) => s.class_name === c)
      .map((s) => monthFee(s, byStudent.get(s.id) ?? null, year, month))
      .filter((f) => f.status !== "not-joined");
    return {
      class_name: c,
      label: classLabel(c),
      students: rows.length,
      paid: rows.filter((f) => f.status === "paid").length,
      expected: rows.reduce((a, f) => a + f.due, 0),
      collected: rows.reduce((a, f) => a + f.paid, 0),
      pending: rows.reduce((a, f) => a + f.pending, 0),
    };
  }).filter((c) => c.students > 0);
  const sum = (k: "expected" | "collected" | "pending") => classes.reduce((a, c) => a + c[k], 0);
  return Response.json({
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
  });
});
