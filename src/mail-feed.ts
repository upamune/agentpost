import type { Principal } from "./auth";
import type { Env } from "./types";

type Table = "messages" | "outbox";
interface Page {
  time: number;
  id: string;
  limit: number;
}
interface Summary {
  id: string;
  created_at: number;
  recipients?: string;
}

// Only the two static table names and column lists are interpolated. Bind the
// scope in the same statement as the page so an address filter can only narrow it.
function scopeFor(principal: Principal, requested?: string) {
  if (principal.admin) return { inbox: requested, owner: null };
  if (principal.credential === "oauth")
    return principal.ownerId ? { inbox: requested, owner: principal.ownerId } : null;
  return principal.inboxId ? { inbox: principal.inboxId, owner: null } : null;
}

function feedSource(table: Table, scope: { inbox?: string; owner: string | null }, page: Page) {
  const { time, id, limit } = page;
  const { owner, inbox } = scope;
  if (inbox) {
    return {
      sql: `FROM inboxes i CROSS JOIN ${table} m ON m.inbox_id = i.id
            WHERE i.id = ? AND i.active = 1 AND (m.created_at, m.id) < (?, ?)
            ${owner ? "AND i.owner_id = ?" : ""}`,
      values: [inbox, time, id, ...(owner ? [owner] : [])],
    };
  }
  // A sparse owner must not walk other owners' history. Seek at most one
  // page per owned inbox before merging the candidates in chronological order.
  if (owner) {
    return {
      sql: `FROM inboxes i CROSS JOIN ${table} m ON m.rowid IN (
              SELECT rowid FROM ${table} WHERE inbox_id = i.id AND (created_at, id) < (?, ?)
              ORDER BY created_at DESC, id DESC LIMIT ?
            ) WHERE i.owner_id = ? AND i.active = 1`,
      values: [time, id, limit + 1, owner],
    };
  }
  return {
    sql: `FROM ${table} m CROSS JOIN inboxes i ON i.id = m.inbox_id
          WHERE i.active = 1 AND (m.created_at, m.id) < (?, ?)`,
    values: [time, id],
  };
}

function summary(row: Summary) {
  const { recipients, ...fields } = row;
  return recipients === undefined ? fields : { ...fields, to: JSON.parse(recipients) };
}

export async function mailFeed(
  env: Env,
  principal: Principal,
  table: Table,
  page: Page,
  requested?: string,
) {
  const scope = scopeFor(principal, requested);
  if (!scope || (requested && scope.inbox !== requested)) return { items: [], next_cursor: null };
  const source = feedSource(table, scope, page);
  const fields =
    table === "messages"
      ? "m.envelope_from, m.subject"
      : "m.idempotency_key, json_extract(m.payload, '$.to') AS recipients, json_extract(m.payload, '$.subject') AS subject";
  const { results } = await env.DB.prepare(`
    SELECT m.id, m.inbox_id, i.address, m.created_at, m.status, ${fields}
    ${source.sql} ORDER BY m.created_at DESC, m.id DESC LIMIT ?`)
    .bind(...source.values, page.limit + 1)
    .all<Summary>();
  const items = results.slice(0, page.limit).map(summary);
  const last = items[page.limit - 1];
  return {
    items,
    next_cursor: results.length > page.limit ? `${last.created_at}:${last.id}` : null,
  };
}
