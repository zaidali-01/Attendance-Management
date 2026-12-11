import { handle, HttpError, parseMonth } from "@/lib/api";
import { assertBackupTicket, earliestMonth, fullDump, monthRecords } from "@/lib/backup";
import { getDb } from "@/lib/db";

export const maxDuration = 60;

/**
 * Data for the monthly Google Drive backup made by the Employee Attendance Portal (?kind=info|month|full).
 * Needs a one-time ticket from that portal (x-backup-ticket), checked with it.
 */
export const GET = handle(async (req: Request) => {
  const params = new URL(req.url).searchParams;
  const kind = params.get("kind");
  if (kind !== "info" && kind !== "month" && kind !== "full") throw new HttpError(400, "Unknown backup request");
  await assertBackupTicket(req.headers.get("x-backup-ticket") ?? "", kind);
  const sql = await getDb();
  if (kind === "info") return Response.json({ earliest: await earliestMonth(sql) });
  if (kind === "full") return Response.json(await fullDump(sql));
  const { year, month } = parseMonth(params);
  return Response.json(await monthRecords(sql, year, month));
});
