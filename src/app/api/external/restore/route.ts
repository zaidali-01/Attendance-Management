import { gunzipSync } from "node:zlib";
import { handle, HttpError } from "@/lib/api";
import { setAuditActor } from "@/lib/audit-context";
import { assertBackupTicket } from "@/lib/backup";
import { getDb } from "@/lib/db";
import { restoreTables } from "@/lib/restore";

export const maxDuration = 300;

/**
 * Revert this portal to a full backup, sent by the Employee Attendance Portal (Settings › Backups, admin) as the
 * gzipped backup file. Needs a one-time "restore" ticket from that portal, checked with it.
 * The activity log and sign-ins are kept as they are.
 */
export const POST = handle(async (req: Request) => {
  await assertBackupTicket(req.headers.get("x-backup-ticket") ?? "", "restore");
  const by = (req.headers.get("x-restored-by") ?? "admin").slice(0, 100);
  setAuditActor({ id: null, username: by, role: "admin" });
  const raw = Buffer.from(await req.arrayBuffer());
  if (!raw.length || raw.length > 50_000_000) throw new HttpError(400, "The backup file is missing or too large");
  let dump: { app?: string; tables?: Record<string, unknown> };
  try {
    dump = JSON.parse(gunzipSync(raw).toString("utf8"));
  } catch {
    throw new HttpError(400, "The backup file could not be read");
  }
  if (dump.app !== "student-portal" || !dump.tables) throw new HttpError(400, "This is not a full backup of the Student Portal");
  const result = await restoreTables(await getDb(), dump.tables, ["audit_log", "sessions", "login_failures"]);
  return Response.json({ ok: true, ...result });
});
