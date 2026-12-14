import { handle, HttpError } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

const PAGE = 50;
const isYmd = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);

/** Settings › Activity log (admin only): newest first, 50 at a time; ?user= &q= &from= &to= &before=<id>. */
export const GET = handle(async (req: Request) => {
  const user = await requireUser();
  if (user.role !== "admin") throw new HttpError(403, "Only the admin can see the activity log");
  const p = new URL(req.url).searchParams;
  const who = p.get("user")?.slice(0, 100) || null;
  const q = (p.get("q") ?? "").trim().slice(0, 100);
  const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const from = isYmd(p.get("from"));
  const to = isYmd(p.get("to"));
  const before = Number(p.get("before")) || null;

  const sql = await getDb();
  const rows = await sql`
    select id, at, username, role, method, path, action, target, changes, details, ip
    from audit_log
    where (${who}::text is null or username = ${who})
      and (${q} = '' or action ilike ${like} or coalesce(target, '') ilike ${like} or username ilike ${like}
           or changes::text ilike ${like} or details::text ilike ${like})
      and (${from}::date is null or at >= (${from}::date)::timestamp at time zone 'Asia/Karachi')
      and (${to}::date is null or at < (${to}::date + 1)::timestamp at time zone 'Asia/Karachi')
      and (${before}::bigint is null or id < ${before})
    order by id desc
    limit ${PAGE + 1}`;
  // Every login of this portal (even before it has done anything), plus anyone else in the log (e.g. teachers from the other portal).
  const users = before
    ? null
    : await sql`
        select username, role from (
          select username, role from users
          union
          select username, (array_agg(role order by at desc))[1] from audit_log
          where username not in (select username from users)
          group by username
        ) u
        order by lower(username)`;
  return Response.json({ entries: rows.slice(0, PAGE), more: rows.length > PAGE, users });
});
