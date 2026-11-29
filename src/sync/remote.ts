/**
 * Supabase side of account sync: row mapping and the actual requests.
 * Tables are created by supabase/migrations/20261129000000_account_sync.sql.
 */
import { supabase } from '../supabase';
import { STORE_IDS } from '../mockData';
import type { Order, PriceAlert, SavedAddress, StoreId } from '../types';
import type { Op, Table } from './diff';

type Row = Record<string, unknown>;

// ─── Mapping (local ↔ row). Rows from the server are validated, never trusted. ──
export const addressToRow = (userId: string, a: SavedAddress): Row => ({
  user_id: userId, id: a.id, label: a.label, address_line: a.addressLine, pincode: a.pincode, city: a.city,
});
export function addressFromRow(r: Row): SavedAddress | null {
  const label = r.label as SavedAddress['label'];
  if (typeof r.id !== 'string' || !['Home', 'Work', 'Other'].includes(label)) return null;
  if (typeof r.pincode !== 'string' || !/^\d{6}$/.test(r.pincode)) return null;
  return { id: r.id, label, addressLine: String(r.address_line ?? ''), pincode: r.pincode, city: String(r.city ?? '') };
}

export const alertToRow = (userId: string, a: PriceAlert): Row => ({
  user_id: userId, product_id: a.productId, product_name: a.productName,
  target_price: a.targetPrice, is_active: a.isActive, created_at: a.createdAt,
});
export function alertFromRow(r: Row): PriceAlert | null {
  if (typeof r.product_id !== 'string' || typeof r.target_price !== 'number') return null;
  return {
    id: `alert-${r.product_id}`, productId: r.product_id, productName: String(r.product_name ?? ''),
    targetPrice: r.target_price, isActive: r.is_active !== false, createdAt: String(r.created_at ?? new Date().toISOString()),
  };
}

export const orderToRow = (userId: string, o: Order): Row => ({
  user_id: userId, id: o.id, store_id: o.storeId, total: Math.round(o.total), saved: Math.max(0, Math.round(o.saved)),
  items: o.items, created_at: o.createdAt,
});
export function orderFromRow(r: Row): Order | null {
  if (typeof r.id !== 'string' || !STORE_IDS.includes(r.store_id as StoreId)) return null;
  return {
    id: r.id, storeId: r.store_id as StoreId, total: Number(r.total) || 0, saved: Number(r.saved) || 0,
    items: Array.isArray(r.items) ? (r.items as Order['items']) : [], createdAt: String(r.created_at ?? ''),
  };
}

const KEY_COLUMN: Record<Table, string> = { addresses: 'id', price_alerts: 'product_id', orders: 'id' };

// ─── Errors ────────────────────────────────────────────────────────────────
export type SyncFailure = 'offline' | 'not-set-up' | 'rejected';

export function classifyError(error: { message?: string; code?: string } | null | undefined): SyncFailure {
  const msg = String(error?.message ?? '').toLowerCase();
  if (error?.code === 'PGRST205' || error?.code === '42P01' || msg.includes('could not find the table')) return 'not-set-up';
  if (!error?.code && /network|fetch|timed? ?out|abort|connection/.test(msg)) return 'offline';
  return 'rejected';
}

// ─── Requests ──────────────────────────────────────────────────────────────
export async function sendOp(op: Op): Promise<SyncFailure | null> {
  try {
    const q = supabase.from(op.table);
    const { error } = op.kind === 'upsert'
      ? await q.upsert({ ...op.row, ...(op.table !== 'orders' ? { updated_at: new Date(op.at).toISOString() } : null) },
          { onConflict: `user_id,${KEY_COLUMN[op.table]}` })
      : await q.delete().eq('user_id', op.userId).eq(KEY_COLUMN[op.table], op.key);
    return error ? classifyError(error) : null;
  } catch (e: any) {
    return classifyError({ message: e?.message ?? 'network error' });
  }
}

export interface Snapshot {
  addresses: SavedAddress[];
  alerts: PriceAlert[];
  orders: Order[];
}

export async function fetchSnapshot(userId: string): Promise<{ data: Snapshot } | { failure: SyncFailure; message: string }> {
  try {
    const [a, p, o] = await Promise.all([
      supabase.from('addresses').select('*').eq('user_id', userId).order('updated_at', { ascending: true }),
      supabase.from('price_alerts').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
      supabase.from('orders').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(100),
    ]);
    const err = a.error ?? p.error ?? o.error;
    if (err) return { failure: classifyError(err), message: err.message };
    const keep = <T,>(rows: unknown[] | null, fn: (r: Row) => T | null) =>
      (rows ?? []).map((r) => fn(r as Row)).filter((x): x is T => x !== null);
    return {
      data: {
        addresses: keep(a.data, addressFromRow),
        alerts: keep(p.data, alertFromRow),
        orders: keep(o.data, orderFromRow),
      },
    };
  } catch (e: any) {
    return { failure: classifyError({ message: e?.message ?? 'network error' }), message: String(e?.message ?? '') };
  }
}
