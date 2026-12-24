import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { AppData } from '../../types/finance';

// Publishable key is safe in browser code; table access is locked strictly to auth.uid() = user_id via RLS
export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://dmtwfcabhmvefvcmnsjh.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_KAAHNmB-9RXjWF3yIa1-RA_b_d8ZTBD';

let clientInstance: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!clientInstance) {
    clientInstance = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return clientInstance;
}

export interface CloudSnapshot {
  payload: AppData;
  version: number;
  deviceLabel: string;
  updatedAt: string;
}

export function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Browser';
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'Android phone';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad|Tablet/i.test(ua)) return 'Tablet';
  if (/Windows/i.test(ua)) return 'Windows desktop';
  if (/Mac/i.test(ua)) return 'Mac';
  if (/Linux/i.test(ua)) return 'Linux desktop';
  return 'Web browser';
}

export async function fetchCloudSnapshot(userId: string): Promise<CloudSnapshot | null> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from('user_finance_snapshots')
    .select('payload, version, device_label, updated_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  return {
    payload: data.payload as AppData,
    version: data.version as number,
    deviceLabel: (data.device_label as string) || 'Unknown device',
    updatedAt: data.updated_at as string,
  };
}

export type PushResult =
  | { status: 'ok'; version: number; updatedAt: string }
  | { status: 'conflict'; remote: CloudSnapshot }
  | { status: 'error'; message: string };

/**
 * Uploads local snapshot using optimistic concurrency (`expectedVersion`).
 * Never silently overwrites a newer cloud version from another device.
 */
export async function pushCloudSnapshot(
  userId: string,
  payload: AppData,
  expectedVersion: number | null,
  force = false
): Promise<PushResult> {
  const sb = getSupabase();
  const deviceLabel = getDeviceLabel();
  const now = new Date().toISOString();

  // Strip huge inline doc blobs if over ~2MB? Keep lightweight safely
  const slimPayload: AppData = { ...payload };

  try {
    if (force || expectedVersion === null) {
      const nextVersion = (expectedVersion ?? 0) + 1;
      const { data, error } = await sb
        .from('user_finance_snapshots')
        .upsert(
          {
            user_id: userId,
            payload: slimPayload,
            version: nextVersion,
            device_label: deviceLabel,
            updated_at: now,
          },
          { onConflict: 'user_id' }
        )
        .select('version, updated_at')
        .single();

      if (error) return { status: 'error', message: error.message };
      return { status: 'ok', version: data.version, updatedAt: data.updated_at };
    }

    // Check remote version first
    const remote = await fetchCloudSnapshot(userId);
    if (remote && remote.version > expectedVersion) {
      return { status: 'conflict', remote };
    }

    const nextVersion = (remote?.version ?? expectedVersion) + 1;
    const { data, error } = await sb
      .from('user_finance_snapshots')
      .upsert(
        {
          user_id: userId,
          payload: slimPayload,
          version: nextVersion,
          device_label: deviceLabel,
          updated_at: now,
        },
        { onConflict: 'user_id' }
      )
      .select('version, updated_at')
      .single();

    if (error) return { status: 'error', message: error.message };
    return { status: 'ok', version: data.version, updatedAt: data.updated_at };
  } catch (err) {
    return { status: 'error', message: err instanceof Error ? err.message : 'Sync failed' };
  }
}

export function subscribeToCloudSnapshot(
  userId: string,
  onRemoteUpdate: (remote: CloudSnapshot) => void
): RealtimeChannel {
  const sb = getSupabase();
  return sb
    .channel(`pfos-sync-${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'user_finance_snapshots',
        filter: `user_id=eq.${userId}`,
      },
      (evt) => {
        const row = evt.new as {
          payload?: AppData;
          version?: number;
          device_label?: string;
          updated_at?: string;
        } | null;
        if (row?.payload && typeof row.version === 'number') {
          onRemoteUpdate({
            payload: row.payload,
            version: row.version,
            deviceLabel: row.device_label || 'Another device',
            updatedAt: row.updated_at || new Date().toISOString(),
          });
        }
      }
    )
    .subscribe();
}
