import "server-only";
import type { AuditActor, AuditContext } from "./audit-context";
import { currentUser } from "./auth";
import { getDb, type Sql } from "./db";
import { getSettings } from "./settings";

/*
 * The activity log: every change made in this portal, who made it and when (Settings › Activity log, admin only).
 * The same engine runs in the Employee Attendance Portal; only the part about this portal's pages differs.
 * handle() in lib/api.ts calls beforeChange() before a POST / PUT / DELETE runs and recordChange() after it succeeded,
 * so every route is covered without code of its own. Kept for two years.
 */

type Row = Record<string, unknown>;

/* ---------------- This portal: what each change is called, and which records it touches ---------------- */

const RULES: [method: string, path: RegExp, label: string][] = [
  ["POST", /^\/api\/auth\/login$/, "Signed in"],
  ["POST", /^\/api\/auth\/logout$/, "Signed out"],
  ["PUT", /^\/api\/auth\/password$/, "Changed their own password"],
  ["POST", /^\/api\/students$/, "Added a student"],
  ["PUT", /^\/api\/students\/\d+$/, "Edited a student"],
  ["DELETE", /^\/api\/students\/\d+$/, "Deleted a student"],
  ["PUT", /^\/api\/daily-attendance$/, "Marked attendance"],
  ["DELETE", /^\/api\/attendance\/\d+$/, "Deleted an old weekly attendance record"],
  ["PUT", /^\/api\/payments$/, "Recorded a fee payment"],
  ["DELETE", /^\/api\/payments$/, "Removed a fee payment (marked unpaid)"],
  ["PUT", /^\/api\/challan-release$/, "Changed the challan release"],
  ["PUT", /^\/api\/subject-teachers$/, "Changed a subject teacher"],
  ["PUT", /^\/api\/progress$/, "Saved progress and behaviour"],
  ["POST", /^\/api\/tests$/, "Added a test"],
  ["PUT", /^\/api\/tests\/\d+$/, "Edited a test"],
  ["DELETE", /^\/api\/tests\/\d+$/, "Deleted a test"],
  ["PUT", /^\/api\/tests\/\d+\/marks$/, "Entered test marks"],
  ["PUT", /^\/api\/settings$/, "Changed settings"],
  ["POST", /^\/api\/users$/, "Added a user login"],
  ["DELETE", /^\/api\/users\/\d+$/, "Deleted a user login"],
  ["PUT", /^\/api\/users\/\d+\/password$/, "Reset a user's password"],
  ["POST", /^\/api\/external\/teacher\/tests$/, "Added a test (teacher, from the Employee portal)"],
  ["PUT", /^\/api\/external\/teacher\/tests\/\d+$/, "Edited a test (teacher, from the Employee portal)"],
  ["DELETE", /^\/api\/external\/teacher\/tests\/\d+$/, "Deleted a test (teacher, from the Employee portal)"],
  ["PUT", /^\/api\/external\/teacher\/tests\/\d+\/marks$/, "Entered test marks (teacher, from the Employee portal)"],
  ["POST", /^\/api\/external\/restore$/, "Reverted this portal to a backup (from the Employee portal)"],
  ["PUT", /^\/api\/external\/teacher\/sheet$/, "Saved monthly ratings and comments (teacher, from the Employee portal)"],
];

/** Not people's changes. */
const IGNORE: RegExp[] = [];

/** Records whose state before the change is kept, so the log can show "before → after" (or what was deleted). */
const ENTITIES: { path: RegExp; load: (sql: Sql, id: number) => Promise<Row | undefined>; name: (r: Row) => string }[] = [
  {
    path: /^\/api\/students\/(\d+)$/,
    load: async (sql, id) => (await sql<Row[]>`select id, name, class_name, roll_no, monthly_fee, subjects from students where id = ${id}`)[0],
    name: (r) => String(r.name),
  },
  {
    path: /^\/api\/users\/(\d+)(?:\/password)?$/,
    load: async (sql, id) => (await sql<Row[]>`select id, username, role, student_id from users where id = ${id}`)[0],
    name: (r) => String(r.username),
  },
  {
    path: /^\/api\/(?:external\/teacher\/)?tests\/(\d+)$/,
    load: async (sql, id) => (await sql<Row[]>`select id, class_name, subject, title, test_date, total_marks from tests where id = ${id}`)[0],
    name: (r) => `${r.title} (${r.subject}, class ${r.class_name})`,
  },
  {
    path: /^\/api\/(?:external\/teacher\/)?tests\/(\d+)\/marks$/,
    load: async (sql, id) => (await sql<Row[]>`select id, class_name, subject, title from tests where id = ${id}`)[0],
    name: (r) => `${r.title} (${r.subject}, class ${r.class_name})`,
  },
  {
    path: /^\/api\/attendance\/(\d+)$/,
    load: async (sql, id) =>
      (await sql<Row[]>`select w.*, s.name as student from weekly_attendance w left join students s on s.id = w.student_id where w.id = ${id}`)[0],
    name: (r) => String(r.student ?? "Weekly record"),
  },
];

/** Other "before" states that are not looked up by an id in the address. */
async function specialBefore(sql: Sql, path: string, query: URLSearchParams, body: unknown): Promise<{ row: Row; name: string | null } | null> {
  if (path === "/api/settings" || path === "/api/challan-release") return { row: (await getSettings()) as unknown as Row, name: null };
  const b = (body ?? {}) as Row;
  if (path === "/api/payments") {
    const studentId = Number(b.studentId ?? query.get("studentId"));
    const year = Number(b.year ?? query.get("year"));
    const month = Number(b.month ?? query.get("month"));
    if (!Number.isInteger(studentId) || !Number.isInteger(year) || !Number.isInteger(month)) return null;
    const [p] = await sql<Row[]>`
      select amount, method, paid_on, note, adjusted from fee_payments where student_id = ${studentId} and year = ${year} and month = ${month}`;
    const [s] = await sql<Row[]>`select name from students where id = ${studentId}`;
    const name = s ? `${s.name} · ${MONTH_NAMES[month - 1] ?? month} ${year}` : null;
    return { row: p ?? { amount: null, method: null, paid_on: null, note: null, adjusted: null }, name };
  }
  if (path === "/api/daily-attendance" && Array.isArray(b.marks) && b.marks.length) {
    const marks = (b.marks as Row[]).filter((m) => Number.isInteger(Number(m.studentId)) && typeof m.day === "string");
    const days = [...new Set(marks.map((m) => String(m.day)))];
    const ids = [...new Set(marks.map((m) => Number(m.studentId)))];
    if (!ids.length) return null;
    const rows = await sql<{ name: string; day: string; status: string | null }[]>`
      select s.name, d.day::text as day, a.status
      from students s cross join unnest(${days}::date[]) as d(day)
      left join daily_attendance a on a.student_id = s.id and a.day = d.day
      where s.id = any(${ids})`;
    const row: Row = {};
    for (const r of rows) row[days.length > 1 ? `${r.name} (${r.day})` : r.name] = r.status ?? "not marked";
    return { row, name: null };
  }
  if (path === "/api/subject-teachers" && typeof b.class_name === "string" && typeof b.subject === "string") {
    const [r] = await sql<Row[]>`select teacher_name from subject_teachers where class_name = ${b.class_name} and subject = ${b.subject}`;
    return { row: { teacher: r?.teacher_name ?? "none" }, name: `${b.subject}, class ${b.class_name}` };
  }
  return null;
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Ids in a request that are shown with their name: key → [shown as, kind]. */
const NAMED_IDS: Record<string, [string, string]> = {
  studentId: ["student", "student"],
  student_id: ["student", "student"],
  teacherId: ["teacher", "teacher"],
};

async function lookupNames(sql: Sql, kind: string, ids: number[]): Promise<Map<number, string>> {
  const rows =
    kind === "student"
      ? await sql<{ id: number; name: string }[]>`select id, name from students where id = any(${ids})`
      : kind === "teacher"
        ? await sql<{ id: number; name: string }[]>`select distinct on (teacher_id) teacher_id as id, teacher_name as name from subject_teachers where teacher_id = any(${ids})`
        : [];
  return new Map(rows.map((r) => [r.id, r.name]));
}

/* ---------------- The engine (same in both portals) ---------------- */

export interface Before {
  path: string;
  body: unknown;
  query: URLSearchParams;
  row: Row | null;
  name: string | null;
  actor: AuditActor | null;
}

const SECRET = /pass|secret|token|hash|key$/i;
const KEEP_DAYS = 730;

/** Runs before a change: reads the request body and the record as it is now. Never throws. */
export async function beforeChange(req: Request): Promise<Before | null> {
  const url = new URL(req.url);
  const path = url.pathname;
  if (IGNORE.some((r) => r.test(path))) return null;
  const body = await readBody(req);
  const { row, name } = await loadRecord(path, url.searchParams, body);
  // Signing out: note who it was before the session is gone.
  const actor =
    path === "/api/auth/logout"
      ? await currentUser()
          .then((u) => (u ? { id: u.id, username: u.username, role: u.role } : null))
          .catch(() => null)
      : null;
  return { path, body, query: url.searchParams, row, name, actor };
}

/** The record a request is about (an employee, a user, the settings…), as it is right now. */
async function loadRecord(path: string, query: URLSearchParams, body: unknown): Promise<{ row: Row | null; name: string | null }> {
  try {
    const sql = await getDb();
    const entity = ENTITIES.find((e) => e.path.test(path));
    if (entity) {
      const r = await entity.load(sql, Number(path.match(entity.path)![1]));
      return r ? { row: r, name: entity.name(r) } : { row: null, name: null };
    }
    return (await specialBefore(sql, path, query, body)) ?? { row: null, name: null };
  } catch {
    // The log is best effort; the change itself goes ahead.
    return { row: null, name: null };
  }
}

async function readBody(req: Request): Promise<unknown> {
  if (!(req.headers.get("content-type") ?? "").includes("json")) return null;
  const text = await req
    .clone()
    .text()
    .catch(() => "");
  if (!text) return null;
  if (text.length > 2_000_000) return { note: "Large upload (not stored in the log)" };
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Runs after a change succeeded: writes one line to the activity log. Never throws. */
export async function recordChange(req: Request, ctx: AuditContext, before: Before | null, res: Response): Promise<void> {
  try {
    const url = new URL(req.url);
    const path = url.pathname;
    if (!before && !ctx.force) return;
    const resBody = await readResponse(res);
    let actor = ctx.actor ?? before?.actor ?? null;
    if (!actor && path === "/api/auth/login" && isObj(resBody) && typeof resBody.username === "string") {
      actor = { id: Number(resBody.id) || null, username: resBody.username, role: String(resBody.role ?? "") };
    }
    if (!actor) return; // not a person's change (e.g. a scheduled job)

    const sql = await getDb();
    // Signing in / out and passwords: who and when is all that is kept.
    const body = path.startsWith("/api/auth/") ? null : (before?.body ?? null);
    // What really changed: the record before and after (not just what was sent, which the server may not have accepted).
    const after = before?.row && req.method !== "DELETE" ? (await loadRecord(path, before.query, before.body)).row : null;
    const changes = before?.row && after ? diff(before.row, after) : [];
    const named = await withNames(sql, { body: clean(body), query: before ? clean(Object.fromEntries(before.query)) : {} });
    const details: Row = {};
    // When the before → after comparison exists it says it all; otherwise keep what was sent.
    if (!changes.length && (isObj(named.body) ? Object.keys(named.body).length : named.body != null)) details.body = named.body;
    if (isObj(named.query) && Object.keys(named.query).length) details.query = named.query;
    if (req.method === "DELETE" && before?.row) details.removed = clean(before.row);

    const named1 = (isObj(named.body) ? firstNamed(named.body) : null) ?? (isObj(named.query) ? firstNamed(named.query) : null);
    const target = path.startsWith("/api/auth/")
      ? null
      : (ctx.target ??
        before?.name ??
        pickName(resBody) ??
        pickName(body) ??
        classSubject(body) ??
        named1?.replace(/ \(#\d+\)$/, "") ??
        (isObj(named.body) ? marksSummary(named.body) : null));

    const ip = (req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip") ?? "").split(",")[0].trim() || null;
    await sql`
      insert into audit_log (user_id, username, role, method, path, action, target, changes, details, ip)
      values (${actor.id}, ${actor.username}, ${actor.role}, ${req.method}, ${path}, ${ctx.action ?? describe(req.method, path)},
              ${target ? String(target).slice(0, 200) : null}, ${JSON.stringify(changes)}::text::jsonb, ${JSON.stringify(details)}::text::jsonb, ${ip})`;
    if (Math.random() < 0.02) await sql`delete from audit_log where at < now() - ${`${KEEP_DAYS} days`}::interval`;
  } catch (e) {
    console.error("Activity log:", e);
  }
}

/** Logs something that does not go through handle() (e.g. the return from Google after connecting Drive). */
export async function logEvent(req: Request, actor: AuditActor, action: string, target: string | null): Promise<void> {
  await recordChange(req, { actor, force: true, action, target: target ?? undefined }, null, new Response(null));
}

function describe(method: string, path: string): string {
  const rule = RULES.find(([m, re]) => m === method && re.test(path));
  if (rule) return rule[2];
  const verb = method === "POST" ? "Added" : method === "DELETE" ? "Deleted" : "Changed";
  return `${verb} ${path.replace(/^\/api\//, "").replace(/\/\d+/g, "").replace(/[-/]/g, " ")}`;
}

async function readResponse(res: Response): Promise<unknown> {
  if (!(res.headers.get("content-type") ?? "").includes("json")) return null;
  try {
    const text = await res.clone().text();
    return text.length < 200_000 ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

const isObj = (v: unknown): v is Row => !!v && typeof v === "object" && !Array.isArray(v);

function pickName(v: unknown): string | null {
  if (!isObj(v)) return null;
  for (const k of ["name", "username", "title", "file_name", "fileName"]) if (typeof v[k] === "string" && v[k]) return v[k] as string;
  return null;
}

/** "Physics, class 9" for a class subject's page. */
function classSubject(v: unknown): string | null {
  if (!isObj(v) || typeof v.subject !== "string" || typeof v.class_name !== "string") return null;
  return `${v.subject[0].toUpperCase()}${v.subject.slice(1)}, class ${v.class_name}`;
}

/** The first "Name (#id)" filled in for an id, e.g. the employee whose attendance was changed. */
function firstNamed(v: Row): string | null {
  for (const [label] of Object.values(NAMED_IDS)) if (typeof v[label] === "string") return v[label] as string;
  return null;
}

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-12-11" -> "11 Dec 2026" */
const readableDate = (d: string) => `${Number(d.slice(8, 10))} ${SHORT_MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;

/** "7 students · 11 Dec 2026" for a list of marks. */
function marksSummary(v: Row): string | null {
  const list = Object.values(v).find((x) => Array.isArray(x) && x.length && isObj(x[0])) as Row[] | undefined;
  if (!list) return null;
  const day = typeof list[0].day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(list[0].day) ? ` · ${readableDate(list[0].day)}` : "";
  const noun = "student" in list[0] ? ["student", "students"] : ["entry", "entries"];
  return `${list.length} ${list.length === 1 ? noun[0] : noun[1]}${day}`;
}

/** Columns that change by themselves and are not shown. */
const NOT_SHOWN = new Set(["id", "created_at", "updated_at", "password_hash", "password_changed"]);

/** Fields that differ between the record before and after the change. */
function diff(before: Row, after: Row): { field: string; before: unknown; after: unknown }[] {
  const out: { field: string; before: unknown; after: unknown }[] = [];
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (NOT_SHOWN.has(k) || SECRET.test(k)) continue;
    if (norm(before[k]) === norm(after[k])) continue;
    out.push({ field: k, before: show(before[k]), after: show(after[k]) });
  }
  return out;
}

function norm(v: unknown): string | null {
  if (v === undefined || v === null || v === "") return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "number") return String(v);
  if (typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v)) return String(Number(v));
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function show(v: unknown): unknown {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "string") return text(v);
  if (v && typeof v === "object") return clean(v);
  return v ?? null;
}

const text = (s: string) => {
  const t = s.includes("<") ? s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : s;
  return t.length > 300 ? `${t.slice(0, 300)}…` : t;
};

/** A copy that is safe and small enough to keep: no passwords or keys, long text and lists shortened. */
function clean(v: unknown, depth = 0): unknown {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "string") return text(v);
  if (Array.isArray(v)) {
    if (depth > 4) return `[${v.length} items]`;
    const items = v.slice(0, 40).map((x) => clean(x, depth + 1));
    return v.length > 40 ? [...items, `… and ${v.length - 40} more`] : items;
  }
  if (isObj(v)) {
    if (depth > 4) return "{…}";
    const out: Row = {};
    for (const [k, x] of Object.entries(v)) out[k] = SECRET.test(k) ? "••••" : clean(x, depth + 1);
    return out;
  }
  return v ?? null;
}

/** Replaces ids such as teacherId: 12 with employee: "Zaid (#12)". */
async function withNames<T>(sql: Sql, value: T): Promise<T> {
  const wanted = new Map<string, Set<number>>();
  const visit = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(visit);
    else if (isObj(v))
      for (const [k, x] of Object.entries(v)) {
        const n = NAMED_IDS[k];
        if (n && Number.isInteger(Number(x)) && Number(x) > 0) {
          if (!wanted.has(n[1])) wanted.set(n[1], new Set());
          wanted.get(n[1])!.add(Number(x));
        } else visit(x);
      }
  };
  visit(value);
  const names = new Map<string, Map<number, string>>();
  for (const [kind, ids] of wanted) names.set(kind, await lookupNames(sql, kind, [...ids].slice(0, 500)).catch(() => new Map()));
  const swap = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(swap);
    if (!isObj(v)) return v;
    const out: Row = {};
    for (const [k, x] of Object.entries(v)) {
      const n = NAMED_IDS[k];
      if (n && Number.isInteger(Number(x)) && Number(x) > 0) {
        const name = names.get(n[1])?.get(Number(x));
        out[n[0]] = name ? `${name} (#${x})` : `#${x}`;
      } else out[k] = swap(x);
    }
    return out;
  };
  return swap(value) as T;
}
