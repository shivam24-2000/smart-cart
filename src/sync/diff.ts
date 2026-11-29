/**
 * Pure helpers for account sync (no React, no network) so they can be unit-tested.
 */

export type Table = 'addresses' | 'price_alerts' | 'orders';

/** One pending change, persisted on the device until Supabase accepts it. */
export interface Op {
  table: Table;
  userId: string;
  key: string;                      // address id / product id / order id
  kind: 'upsert' | 'delete';
  row?: Record<string, unknown>;    // full row for upserts
  at: number;                       // when the change was made (ms)
}

type Row = Record<string, unknown>;

/** Compare two versions of a collection and return the rows to upsert and keys to delete. */
export function diffRows<T>(
  prev: readonly T[],
  next: readonly T[],
  keyOf: (item: T) => string,
  toRow: (item: T) => Row,
): { upserts: { key: string; row: Row }[]; deletes: string[] } {
  if (prev === next) return { upserts: [], deletes: [] };
  const before = new Map(prev.map((x) => [keyOf(x), JSON.stringify(toRow(x))]));
  const after = new Map(next.map((x) => [keyOf(x), x]));
  const upserts: { key: string; row: Row }[] = [];
  for (const [key, item] of after) {
    const row = toRow(item);
    if (before.get(key) !== JSON.stringify(row)) upserts.push({ key, row });
  }
  const deletes = [...before.keys()].filter((k) => !after.has(k));
  return { upserts, deletes };
}

/** Add ops to the queue. Only the latest change per row is kept (an edit then a delete = just the delete). */
export function enqueue(queue: readonly Op[], ops: readonly Op[]): Op[] {
  if (!ops.length) return queue as Op[];
  const id = (o: Op) => `${o.userId}|${o.table}|${o.key}`;
  const replaced = new Set(ops.map(id));
  return [...queue.filter((o) => !replaced.has(id(o))), ...ops];
}

/** Drop ops older than `maxAgeMs` (e.g. left behind by an account that never signed in again). */
export function pruneStale(queue: readonly Op[], now: number, maxAgeMs: number): Op[] {
  return queue.filter((o) => now - o.at <= maxAgeMs);
}

/**
 * Apply still-pending local changes on top of a fresh server snapshot, so a pull
 * never wipes out an edit the user made while the request was in flight.
 */
export function overlay<T>(
  remote: readonly T[],
  pending: readonly Op[],
  keyOf: (item: T) => string,
  fromRow: (row: Row) => T | null,
): T[] {
  const map = new Map(remote.map((x) => [keyOf(x), x]));
  for (const op of pending) {
    if (op.kind === 'delete') map.delete(op.key);
    else if (op.row) {
      const item = fromRow(op.row);
      if (item) map.set(op.key, item);
    }
  }
  return [...map.values()];
}
