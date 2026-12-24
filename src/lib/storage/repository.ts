import type { AppData, DashboardWidgetConfig } from '../../types/finance';

const DB_NAME = 'personal-finance-os-db';
const DB_VERSION = 6;
const STORE_NAME = 'state';
const STATE_KEY = 'app-data-v6';
const MIRROR_KEY = 'pfos_state_mirror_v6';

export const DEFAULT_WIDGETS: DashboardWidgetConfig[] = [
  { id: 'arrange', label: 'To arrange headline', visible: true, order: 0, span: 'compact' },
  { id: 'waterline', label: 'Waterline runway', visible: true, order: 1, span: 'wide' },
  { id: 'next_15_days', label: 'Next 15 days summary', visible: true, order: 2, span: 'wide' },
  { id: 'next_payments', label: 'Next payments (cash trail)', visible: true, order: 3, span: 'compact' },
  { id: 'payoff_horizon', label: 'Debt melt & payoff horizon', visible: true, order: 4, span: 'wide' },
  { id: 'position', label: 'Financial position strip', visible: true, order: 5, span: 'wide' },
  { id: 'this_month', label: 'This month summary', visible: true, order: 6, span: 'wide' },
];

export function createEmptyAppData(): AppData {
  return {
    version: 1,
    accounts: [],
    balanceHistory: [],
    loans: [],
    creditCards: [],
    statements: [],
    payLater: [],
    payments: [],
    transactions: [],
    recurring: [],
    scenarios: [],
    documents: [],
    auditLog: [],
    syncQueue: [],
    settings: {
      currency: 'INR',
      locale: 'en-IN',
      timezone: 'Asia/Kolkata',
      theme: 'system',
      privacyMode: false,
      lockEnabled: false,
      autoLockMinutes: 15,
      reminders: {
        enabled: true,
        daysBefore: 3,
        timeOfDay: '09:00',
        mutedLiabilityIds: [],
      },
      categories: {
        income: ['Salary', 'Freelance', 'Bonus', 'Interest', 'Refund', 'Other'],
        expense: ['Rent', 'Groceries', 'Dining', 'Utilities', 'Transport', 'Health', 'Shopping', 'Subscriptions', 'Other'],
      },
      widgets: DEFAULT_WIDGETS,
      isSampleData: false,
      ownerLabel: 'Personal',
    },
  };
}

function openDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadAppData(): Promise<AppData> {
  const db = await openDB();
  if (db) {
    const idbData = await new Promise<AppData | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(STATE_KEY);
        req.onsuccess = () => resolve((req.result as AppData) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (idbData && typeof idbData === 'object' && idbData.version) {
      return mergeDefaults(idbData);
    }
  }

  try {
    const raw = localStorage.getItem(MIRROR_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppData;
      if (parsed && parsed.version) return mergeDefaults(parsed);
    }
  } catch {
    // ignore corrupt mirror
  }

  return createEmptyAppData();
}

export function mergeDefaults(loaded: AppData): AppData {
  const base = createEmptyAppData();
  return {
    ...base,
    ...loaded,
    settings: {
      ...base.settings,
      ...loaded.settings,
      reminders: {
        ...base.settings.reminders,
        ...loaded.settings?.reminders,
      },
      categories: {
        income: loaded.settings?.categories?.income?.length
          ? loaded.settings.categories.income
          : base.settings.categories.income,
        expense: loaded.settings?.categories?.expense?.length
          ? loaded.settings.categories.expense
          : base.settings.categories.expense,
      },
      widgets: loaded.settings?.widgets?.length
        ? loaded.settings.widgets
        : base.settings.widgets,
    },
  };
}

export async function saveAppData(data: AppData): Promise<'saved' | 'local-only'> {
  let savedIdb = false;
  const db = await openDB();
  if (db) {
    savedIdb = await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(data, STATE_KEY);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  // Lightweight localStorage mirror (skip huge document blobs if quota hits)
  try {
    localStorage.setItem(MIRROR_KEY, JSON.stringify(data));
  } catch {
    try {
      const slim = { ...data, documents: [] };
      localStorage.setItem(MIRROR_KEY, JSON.stringify(slim));
    } catch {
      // ignore quota error
    }
  }
  return savedIdb ? 'saved' : 'local-only';
}

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

/**
 * Local password/passcode hashing via Web Crypto PBKDF2-SHA256.
 */
export async function hashPasscode(passcode: string): Promise<string> {
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(passcode), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
    key,
    256
  );
  const toB64 = (buf: ArrayBuffer | Uint8Array) =>
    btoa(String.fromCharCode(...new Uint8Array(buf instanceof Uint8Array ? buf : new Uint8Array(buf))));
  return `${toB64(saltBytes)}:${toB64(bits)}`;
}

export async function verifyPasscode(passcode: string, stored: string): Promise<boolean> {
  try {
    const [saltB64, hashB64] = stored.split(':');
    if (!saltB64 || !hashB64) return false;
    const saltBytes = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(passcode), 'PBKDF2', false, [
      'deriveBits',
    ]);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
      key,
      256
    );
    const derivedB64 = btoa(String.fromCharCode(...new Uint8Array(bits)));
    return derivedB64 === hashB64;
  } catch {
    return false;
  }
}

/**
 * AES-GCM encrypted backup export/import using a user passphrase.
 */
export async function encryptBackup(data: AppData, passphrase: string): Promise<string> {
  const enc = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, [
    'deriveKey',
  ]);
  const aesKey = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const payload = JSON.stringify({ exportedAt: new Date().toISOString(), app: 'PersonalFinanceOS', data });
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, enc.encode(payload));
  const b64 = (arr: Uint8Array) => btoa(String.fromCharCode(...arr));
  return JSON.stringify(
    {
      format: 'pfos-encrypted-backup-v1',
      salt: b64(salt),
      iv: b64(iv),
      cipher: b64(new Uint8Array(cipher)),
    },
    null,
    2
  );
}

export async function decryptBackup(rawJson: string, passphrase: string): Promise<AppData> {
  const envelope = JSON.parse(rawJson);
  if (envelope?.format !== 'pfos-encrypted-backup-v1') {
    throw new Error('Not a valid encrypted backup file.');
  }
  const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const salt = fromB64(envelope.salt);
  const iv = fromB64(envelope.iv);
  const cipher = fromB64(envelope.cipher);
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, [
    'deriveKey',
  ]);
  const aesKey = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, cipher);
  const parsed = JSON.parse(new TextDecoder().decode(plainBuf));
  if (!parsed?.data?.version) throw new Error('Backup content is invalid.');
  return mergeDefaults(parsed.data as AppData);
}

export function triggerDownload(content: string, filename: string, mime = 'application/json') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function arrayToCSV(headers: string[], rows: (string | number | undefined)[][]): string {
  const esc = (v: string | number | undefined) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
}
