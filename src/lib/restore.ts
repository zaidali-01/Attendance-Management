import "server-only";
import { HttpError } from "./api";
import type { Sql } from "./db";

/*
 * Putting a portal back to a full backup (Settings › Backups › Revert). The same code runs in both portals.
 * Everything happens in one transaction: either the whole backup is put back, or nothing changes.
 */

type Row = Record<string, unknown>;
const ident = (s: string) => `"${s.replace(/"/g, '""')}"`;
const CHUNK = 2000;

/**
 * Replaces the tables with their rows from the backup. Tables listed in `keep` (e.g. the activity log, sign-ins)
 * are left as they are; rows elsewhere that point at restored records (e.g. sign-ins of a user) are kept when they still fit.
 */
export async function restoreTables(sql: Sql, dump: Record<string, unknown>, keep: string[]): Promise<{ tables: number; rows: number }> {
  if (!dump || typeof dump !== "object") throw new HttpError(400, "This backup file has no tables");
  return sql.begin(async (tx) => {
    const existing = (
      await tx<{ table_name: string }[]>`
        select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'`
    ).map((r) => r.table_name);
    const targets = existing.filter((t) => Array.isArray(dump[t]) && !keep.includes(t));
    if (!targets.length) throw new HttpError(400, "This backup file has no tables to restore");

    const columns = await tx<{ table_name: string; column_name: string; is_generated: string; identity_generation: string | null; column_default: string | null }[]>`
      select table_name, column_name, is_generated, identity_generation, column_default
      from information_schema.columns where table_schema = 'public'`;
    const colsOf = (t: string) => columns.filter((c) => c.table_name === t && c.is_generated !== "ALWAYS");
    const fks = await tx<{ child: string; col: string; parent: string; pcol: string }[]>`
      select cl.relname as child, a.attname as col, pl.relname as parent, pa.attname as pcol
      from pg_constraint c
      join pg_class cl on cl.oid = c.conrelid
      join pg_class pl on pl.oid = c.confrelid
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      join pg_attribute pa on pa.attrelid = c.confrelid and pa.attnum = c.confkey[1]
      where c.contype = 'f' and c.connamespace = 'public'::regnamespace`;

    // Rows of other tables that point at the restored ones (emptying those tables would empty these too).
    const outside = [...new Set(fks.filter((f) => targets.includes(f.parent) && !targets.includes(f.child)).map((f) => f.child))];
    const saved: Record<string, Row[]> = {};
    for (const t of outside) saved[t] = await tx.unsafe(`select * from ${ident(t)}`);

    await tx.unsafe(`truncate ${targets.map(ident).join(", ")} cascade`);

    // Parents before children, so every reference finds its record.
    const order: string[] = [];
    const done = new Set<string>();
    const visit = (t: string, path: Set<string>) => {
      if (done.has(t) || path.has(t)) return;
      path.add(t);
      for (const f of fks) if (f.child === t && f.parent !== t && targets.includes(f.parent)) visit(f.parent, path);
      done.add(t);
      order.push(t);
    };
    for (const t of targets) visit(t, new Set());

    const insert = async (t: string, rows: Row[], where = "") => {
      if (!rows.length) return;
      const keys = new Set<string>();
      for (const r of rows) for (const k of Object.keys(r)) keys.add(k);
      const cols = colsOf(t).filter((c) => keys.has(c.column_name));
      if (!cols.length) return;
      const list = cols.map((c) => ident(c.column_name)).join(", ");
      const overriding = cols.some((c) => c.identity_generation === "ALWAYS") ? "overriding system value" : "";
      const pick = cols.map((c) => `r.${ident(c.column_name)}`).join(", ");
      for (let i = 0; i < rows.length; i += CHUNK) {
        await tx.unsafe(
          `insert into ${ident(t)} (${list}) ${overriding} select ${pick} from json_populate_recordset(null::${ident(t)}, $1::text::json) r ${where}`,
          [JSON.stringify(rows.slice(i, i + CHUNK))],
        );
      }
    };

    let total = 0;
    for (const t of order) {
      const rows = (dump[t] as unknown[]).filter((r): r is Row => !!r && typeof r === "object");
      await insert(t, rows);
      total += rows.length;
    }

    // Counters for new records continue after the restored ones.
    for (const c of columns) {
      if (!targets.includes(c.table_name) || !(c.identity_generation || c.column_default?.startsWith("nextval("))) continue;
      await tx.unsafe(
        `select setval(pg_get_serial_sequence($1, $2), coalesce((select max(${ident(c.column_name)}) from ${ident(c.table_name)}), 0) + 1, false)`,
        [ident(c.table_name), c.column_name],
      );
    }

    // Put back the kept rows that still fit (e.g. sign-ins of users that exist in the backup).
    for (const t of outside) {
      const conds = fks
        .filter((f) => f.child === t && targets.includes(f.parent))
        .map((f) => `(r.${ident(f.col)} is null or exists (select 1 from ${ident(f.parent)} p where p.${ident(f.pcol)} = r.${ident(f.col)}))`);
      await insert(t, saved[t], conds.length ? `where ${conds.join(" and ")}` : "");
    }

    return { tables: targets.length, rows: total };
  });
}
