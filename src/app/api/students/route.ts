import { handle, parseMonth, readJson } from "@/lib/api";
import { requireStaff } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { monthFee } from "@/lib/fees";
import { parseStudent, STUDENT_COLUMNS, type StudentInput } from "@/lib/students";
import type { Payment, Student, StudentWithPayment } from "@/lib/types";

/** All students. With ?year=&month= each one includes that month's payment and fee status. */
export const GET = handle(async (req: Request) => {
  await requireStaff();
  const params = new URL(req.url).searchParams;
  const sql = await getDb();
  const students = await sql<Student[]>`
    select ${sql.unsafe(STUDENT_COLUMNS)} from students
    order by case when class_name ~ '^\\d+$' then class_name::int else 99 end, nullif(regexp_replace(roll_no, '\\D', '', 'g'), '')::bigint nulls last, name`;

  if (!params.has("month")) return Response.json(students.map((s): StudentWithPayment => ({ ...s, payment: null, fee: null })));
  const { year, month } = parseMonth(params);
  const rows = await sql<Payment[]>`select * from fee_payments where year = ${year} and month = ${month}`;
  const payments = new Map(rows.map((p) => [p.student_id, p]));
  return Response.json(
    students.map((s): StudentWithPayment => {
      const payment = payments.get(s.id) ?? null;
      return { ...s, payment, fee: monthFee(s, payment, year, month) };
    }),
  );
});

/** Add a student. (Their login is created separately by an admin in Settings > Users.) */
export const POST = handle(async (req: Request) => {
  await requireStaff();
  const s = parseStudent(await readJson(req)) as StudentInput;
  const sql = await getDb();
  const [row] = await sql<Student[]>`
    insert into students (name, class_name, roll_no, monthly_fee, admission_form, subjects)
    values (${s.name}, ${s.class_name}, ${s.roll_no}, ${s.monthly_fee}, ${s.admission_form}, ${s.subjects})
    returning ${sql.unsafe(STUDENT_COLUMNS)}`;
  return Response.json(row, { status: 201 });
});
