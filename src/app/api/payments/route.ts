import { handle, HttpError, isId, parseId, parseMonth, readJson } from "@/lib/api";
import { requireStaff } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isValidYmd } from "@/lib/format";
import { PAYMENT_METHODS, type Payment, type PaymentMethod } from "@/lib/types";

/**
 * Record a student's payment for a month (or update it). With adjusted = true that month's fee becomes
 * the amount paid (nothing pending, no extra); otherwise any shortfall stays pending for that month.
 */
export const PUT = handle(async (req: Request) => {
  await requireStaff();
  const body = await readJson<{
    studentId: number;
    year: number;
    month: number;
    amount: number;
    method: string;
    paidOn: string;
    note?: string;
    adjusted?: boolean;
  }>(req);
  const { year, month } = parseMonth(new URLSearchParams({ year: String(body.year), month: String(body.month) }));
  if (!isId(body.studentId)) throw new HttpError(400, "Choose a student");
  if (!PAYMENT_METHODS.includes(body.method as PaymentMethod)) throw new HttpError(400, "Choose how the fee was paid: Online or Cash");
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) throw new HttpError(400, "Enter the amount paid");
  if (!isValidYmd(body.paidOn)) throw new HttpError(400, "Enter the date it was paid");
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 300) || null : null;

  const sql = await getDb();
  const [exists] = await sql`select 1 from students where id = ${body.studentId}`;
  if (!exists) throw new HttpError(404, "Student not found");
  const [row] = await sql<Payment[]>`
    insert into fee_payments (student_id, year, month, amount, method, paid_on, note, adjusted)
    values (${body.studentId}, ${year}, ${month}, ${Math.round(amount)}, ${body.method}, ${body.paidOn}, ${note}, ${body.adjusted === true})
    on conflict (student_id, year, month) do update set
      amount = excluded.amount, method = excluded.method, paid_on = excluded.paid_on, note = excluded.note, adjusted = excluded.adjusted
    returning *`;
  return Response.json(row);
});

/** Undo: mark the month as unpaid again. ?studentId=&year=&month= */
export const DELETE = handle(async (req: Request) => {
  await requireStaff();
  const params = new URL(req.url).searchParams;
  const { year, month } = parseMonth(params);
  const studentId = parseId(params.get("studentId"));
  const sql = await getDb();
  await sql`delete from fee_payments where student_id = ${studentId} and year = ${year} and month = ${month}`;
  return Response.json({ ok: true });
});
