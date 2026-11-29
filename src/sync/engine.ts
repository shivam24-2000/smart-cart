/**
 * Account sync engine (offline-first).
 *
 *  - The app always reads and writes the local zustand stores, so it works offline.
 *  - A store subscriber diffs addresses / price alerts / orders after every change and
 *    queues upserts/deletes. The queue is persisted, so nothing is lost if the app is
 *    closed or offline, and it's flushed to Supabase in order.
 *  - "Sync" = flush the queue, then pull the server snapshot and make it the local copy
 *    (with any still-pending changes applied on top). This is how edits and deletions
 *    from other devices arrive.
 *  - First sign-in on a device merges what the guest saved locally into the account.
 *    Signing out removes the account's data from the device.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Order, PriceAlert, SavedAddress } from '../types';
import { useUserStore } from '../store/user';
import { diffRows, enqueue, overlay, pruneStale, type Op, type Table } from './diff';
import {
  addressFromRow, addressToRow, alertFromRow, alertToRow, fetchSnapshot, orderFromRow, orderToRow, sendOp,
} from './remote';

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'not-set-up' | 'error';

interface SyncState {
  queue: Op[];
  lastSyncedAt: number | null;
  status: SyncStatus;
  message: string | null;
}

export const useSyncStore = create<SyncState>()(
  persist(
    () => ({ queue: [] as Op[], lastSyncedAt: null as number | null, status: 'idle' as SyncStatus, message: null as string | null }),
    {
      name: 'smartcart-sync-v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ queue, lastSyncedAt }) => ({ queue, lastSyncedAt }),
    }
  )
);

const MAX_OP_AGE = 30 * 24 * 60 * 60 * 1000; // pending changes older than 30 days are dropped
const RETRY_MS = 30_000;

const setSync = (patch: Partial<SyncState>) => useSyncStore.setState(patch);
const pendingFor = (userId: string, table?: Table) =>
  useSyncStore.getState().queue.filter((o) => o.userId === userId && (!table || o.table === table));
export const pendingCount = (userId: string) => pendingFor(userId).length;

// ─── 1. Watch local changes and queue them ─────────────────────────────────
let applyingRemote = false; // true while we write server data into the store (not a user change)

function collectOps(userId: string, prev: ReturnType<typeof useUserStore.getState>, next: ReturnType<typeof useUserStore.getState>): Op[] {
  const at = Date.now();
  const ops: Op[] = [];
  const push = (table: Table, d: ReturnType<typeof diffRows>, allowDelete = true) => {
    for (const u of d.upserts) ops.push({ table, userId, key: u.key, kind: 'upsert', row: u.row, at });
    if (allowDelete) for (const key of d.deletes) ops.push({ table, userId, key, kind: 'delete', at });
  };
  push('addresses', diffRows<SavedAddress>(prev.addresses, next.addresses, (a) => a.id, (a) => addressToRow(userId, a)));
  push('price_alerts', diffRows<PriceAlert>(prev.alerts, next.alerts, (a) => a.productId, (a) => alertToRow(userId, a)));
  // Orders are append-only; trimming the local list to 100 must not delete history in the cloud
  push('orders', diffRows<Order>(prev.ordersByUser[userId] ?? [], next.ordersByUser[userId] ?? [], (o) => o.id, (o) => orderToRow(userId, o)), false);
  return ops;
}

let flushTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSync(delay = 800) {
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => { flushTimer = null; void syncNow(); }, delay);
}

let unsubscribe: (() => void) | null = null;
function startWatching() {
  if (unsubscribe) return;
  unsubscribe = useUserStore.subscribe((next, prev) => {
    if (applyingRemote) return;
    const uid = next.session?.id;
    if (!uid || next.syncedUserId !== uid) return; // not mirroring an account yet
    const ops = collectOps(uid, prev, next);
    if (!ops.length) return;
    setSync({ queue: enqueue(useSyncStore.getState().queue, ops) });
    scheduleSync();
  });
}

// ─── 2. Flush + pull ───────────────────────────────────────────────────────
let running: Promise<void> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleRetry() {
  if (retryTimer) return;
  retryTimer = setTimeout(() => { retryTimer = null; void resync(); }, RETRY_MS);
}

/** Retry entry point: finish a first-sign-in merge that couldn't complete, or do a normal sync. */
export function resync(): Promise<void> {
  const { session, syncedUserId } = useUserStore.getState();
  if (!session) return Promise.resolve();
  return syncedUserId === session.id ? syncNow() : mergeGuestData(session.id);
}

/** Send queued changes for the signed-in user, in order. Returns false if we had to stop. */
async function flush(userId: string): Promise<boolean> {
  setSync({ queue: pruneStale(useSyncStore.getState().queue, Date.now(), MAX_OP_AGE) });
  for (const op of pendingFor(userId)) {
    const failure = await sendOp(op);
    if (failure === 'offline') { setSync({ status: 'offline', message: null }); return false; }
    if (failure === 'not-set-up') { setSync({ status: 'not-set-up', message: null }); return false; }
    // Sent, or permanently rejected (e.g. invalid data): either way remove it so it can't block the queue
    setSync({ queue: useSyncStore.getState().queue.filter((o) => o !== op) });
    if (failure === 'rejected') setSync({ message: 'A change couldn’t be saved to your account.' });
  }
  return true;
}

/** Make the server snapshot the local copy, keeping changes that are still queued. */
async function pull(userId: string): Promise<boolean> {
  const res = await fetchSnapshot(userId);
  if ('failure' in res) {
    setSync({ status: res.failure === 'rejected' ? 'error' : res.failure, message: res.failure === 'rejected' ? res.message : null });
    return false;
  }
  const user = useUserStore.getState();
  if (user.session?.id !== userId) return false; // signed out meanwhile
  const addresses = overlay(res.data.addresses, pendingFor(userId, 'addresses'), (a) => a.id, addressFromRow);
  const alerts = overlay(res.data.alerts, pendingFor(userId, 'price_alerts'), (a) => a.productId, alertFromRow);
  const orders = overlay(res.data.orders, pendingFor(userId, 'orders'), (o) => o.id, orderFromRow)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 100);

  const activeStillExists = addresses.some((a) => a.id === user.activeAddressId);
  applyingRemote = true;
  try {
    useUserStore.setState({
      addresses,
      alerts,
      ordersByUser: { ...user.ordersByUser, [userId]: orders },
      activeAddressId: activeStillExists ? user.activeAddressId : null, // keep the current pincode either way
    });
  } finally {
    applyingRemote = false;
  }
  return true;
}

/** Flush, then pull. Safe to call often; concurrent calls share one run. */
export function syncNow(): Promise<void> {
  if (running) return running;
  running = (async () => {
    const user = useUserStore.getState();
    const uid = user.session?.id;
    if (!uid || user.syncedUserId !== uid) return;
    setSync({ status: 'syncing' });
    const flushed = await flush(uid);
    if (flushed && (await pull(uid))) {
      setSync({ status: 'idle', lastSyncedAt: Date.now() });
    }
    const s = useSyncStore.getState();
    if (s.status === 'offline' || pendingFor(uid).length) scheduleRetry();
  })().finally(() => { running = null; });
  return running;
}

// ─── 3. Sign-in / sign-out ─────────────────────────────────────────────────
let lastUserId: string | null | undefined; // undefined = auth not resolved yet

/** First sign-in on this device: upload what the guest saved locally (server wins on clashes). */
let merging: Promise<void> | null = null;
function mergeGuestData(userId: string): Promise<void> {
  if (!merging) merging = doMerge(userId).finally(() => { merging = null; });
  return merging;
}

async function doMerge(userId: string): Promise<void> {
  setSync({ status: 'syncing' });
  const res = await fetchSnapshot(userId);
  if ('failure' in res) {
    // Can't see the account yet (offline or tables missing): try again later, keep the guest data
    setSync({ status: res.failure === 'rejected' ? 'error' : res.failure, message: res.failure === 'rejected' ? res.message : null });
    if (res.failure === 'offline') scheduleRetry();
    return;
  }
  const local = useUserStore.getState();
  if (local.session?.id !== userId) return; // signed out while we were fetching
  const at = Date.now();
  const remoteAddr = new Set(res.data.addresses.map((a) => a.id));
  const remoteAlerts = new Set(res.data.alerts.map((a) => a.productId));
  const remoteOrders = new Set(res.data.orders.map((o) => o.id));
  const ops: Op[] = [
    ...local.addresses.filter((a) => !remoteAddr.has(a.id))
      .map((a): Op => ({ table: 'addresses', userId, key: a.id, kind: 'upsert', row: addressToRow(userId, a), at })),
    ...local.alerts.filter((a) => !remoteAlerts.has(a.productId))
      .map((a): Op => ({ table: 'price_alerts', userId, key: a.productId, kind: 'upsert', row: alertToRow(userId, a), at })),
    ...(local.ordersByUser[userId] ?? []).filter((o) => !remoteOrders.has(o.id))
      .map((o): Op => ({ table: 'orders', userId, key: o.id, kind: 'upsert', row: orderToRow(userId, o), at })),
  ];
  setSync({ queue: enqueue(useSyncStore.getState().queue, ops) });
  useUserStore.setState({ syncedUserId: userId });
  await syncNow();
}

/**
 * Call with the current user id whenever auth state is known (initial session and
 * every auth event). Idempotent for repeated events with the same user.
 */
export function onAuthUser(userId: string | null) {
  if (userId === lastUserId) return;
  lastUserId = userId;
  startWatching();
  const { syncedUserId } = useUserStore.getState();

  if (userId) {
    if (syncedUserId === userId) void syncNow();          // returning user: device mirrors this account
    else {
      if (syncedUserId) useUserStore.getState().clearAccountData(); // another account's data: never show it
      void mergeGuestData(userId);
    }
    return;
  }
  // Signed out (or the session expired while the app was closed). Only clear data that
  // mirrors an account; unmerged guest data stays on the device.
  if (syncedUserId) {
    useUserStore.getState().clearAccountData();
    setSync({ status: 'idle', message: null });
  }
}

/** Before signing out: try to send pending changes. Returns how many are still unsent. */
export async function flushBeforeSignOut(): Promise<number> {
  const uid = useUserStore.getState().session?.id;
  if (!uid) return 0;
  await syncNow();
  return pendingFor(uid).length;
}

/** Sync when the app returns to the foreground. */
export function useForegroundSync() {
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') void resync(); });
    return () => sub.remove();
  }, []);
}
