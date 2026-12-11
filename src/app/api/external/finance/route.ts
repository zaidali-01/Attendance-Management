import { handle, parseMonth } from "@/lib/api";
import { getDb } from "@/lib/db";
import { monthFees } from "@/lib/fee-summary";
import { assertPortalAdmin } from "@/lib/link";

/**
 * Student fees for one month (?year=&month=), for the accounts in the Employee Attendance Portal.
 * Only for that portal's admin: their session (x-teacher-session) is checked with that portal.
 * Fees count for the month they are for (e.g. November's fee is November revenue, whenever it was paid).
 */
export const GET = handle(async (req: Request) => {
  await assertPortalAdmin(req.headers.get("x-teacher-session") ?? "");
  const { year, month } = parseMonth(new URL(req.url).searchParams);
  return Response.json((await monthFees(await getDb(), year, month)).summary);
});
