import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  Account,
  AppData,
  AppSettings,
  AuditLogEntry,
  CreditCard,
  CreditCardStatement,
  DocumentAttachment,
  DueItem,
  LiabilityKind,
  Loan,
  PayLaterAccount,
  Payment,
  RecurringObligation,
  Scenario,
  Transaction,
} from '../types/finance';
import {
  createEmptyAppData,
  generateId,
  loadAppData,
  mergeDefaults,
  saveAppData,
} from '../lib/storage/repository';
import {
  fetchCloudSnapshot,
  getSupabase,
  pushCloudSnapshot,
  subscribeToCloudSnapshot,
  type CloudSnapshot,
} from '../lib/sync/supabaseClient';
import { buildSampleData } from '../lib/storage/sampleData';
import { todayISO } from '../lib/dates';
import { addMoney, D, subMoney, toMoneyString } from '../lib/finance/money';
import type { ToastMessage } from '../components/ui/Primitives';

export type SyncBadgeState = 'saved' | 'local' | 'waiting' | 'attention';

export type NavTab = 'home' | 'due' | 'debts' | 'money' | 'analytics';
export type MoneySubTab = 'accounts' | 'cashflow';
export type AnalyticsSubTab = 'charts' | 'forecast' | 'reports';
export type OverlayPage =
  | null
  | { type: 'loan_detail'; id: string }
  | { type: 'card_detail'; id: string }
  | { type: 'paylater_detail'; id: string }
  | { type: 'account_detail'; id: string }
  | { type: 'what_if'; loanId?: string }
  | { type: 'history' }
  | { type: 'documents' }
  | { type: 'sync' }
  | { type: 'settings' };

export type AddModalKind =
  | 'menu'
  | 'account'
  | 'loan'
  | 'credit_card'
  | 'pay_later'
  | 'transaction'
  | 'recurring'
  | 'transfer'
  | 'statement';

interface FinanceContextValue {
  data: AppData;
  hydrated: boolean;
  today: string;
  isOnline: boolean;
  syncState: SyncBadgeState;
  isLocked: boolean;
  unlockApp: () => void;
  lockApp: () => void;
  toast: ToastMessage | null;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: () => void;
  // Navigation
  tab: NavTab;
  setTab: (t: NavTab) => void;
  moneySub: MoneySubTab;
  setMoneySub: (s: MoneySubTab) => void;
  analyticsSub: AnalyticsSubTab;
  setAnalyticsSub: (s: AnalyticsSubTab) => void;
  overlay: OverlayPage;
  setOverlay: (o: OverlayPage) => void;
  // Modals
  recordTarget: { dueItem?: DueItem; liabilityKind?: LiabilityKind; liabilityId?: string } | null;
  openRecordPayment: (target?: { dueItem?: DueItem; liabilityKind?: LiabilityKind; liabilityId?: string }) => void;
  closeRecordPayment: () => void;
  addModal: { open: boolean; kind: AddModalKind; prefillId?: string };
  openAddModal: (kind?: AddModalKind, prefillId?: string) => void;
  closeAddModal: () => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  // Cloud multi-device sync (Supabase Auth + RLS + Realtime)
  cloudUser: { id: string; email: string } | null;
  cloudStatus: 'disconnected' | 'syncing' | 'synced' | 'offline' | 'conflict' | 'error';
  cloudVersion: number | null;
  cloudLastSyncedAt: string | null;
  cloudError: string | null;
  cloudConflict: CloudSnapshot | null;
  signInCloud: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signUpCloud: (email: string, password: string) => Promise<{ ok: boolean; error?: string; needsConfirm?: boolean }>;
  signOutCloud: () => Promise<void>;
  syncNow: () => Promise<void>;
  resolveCloudConflict: (choice: 'keep_local' | 'use_cloud') => Promise<void>;
  // Mutations
  updateSettings: (patch: Partial<AppSettings>) => void;
  loadDemoSample: () => void;
  resetAllData: () => void;
  replaceAppData: (newData: AppData, reason?: string) => void;
  saveAccount: (account: Omit<Account, 'id' | 'createdAt' | 'lastUpdatedAt'> & { id?: string }) => string;
  updateAccountBalance: (accountId: string, newBalance: string, reason: string, kind?: 'update' | 'reconcile') => void;
  saveLoan: (loan: Omit<Loan, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }, reason?: string) => string;
  closeLoan: (loanId: string, closureDate: string, finalAmount: string, notes?: string) => void;
  saveCreditCard: (card: Omit<CreditCard, 'id' | 'createdAt' | 'lastUpdatedAt'> & { id?: string }) => string;
  addCardStatement: (stmt: Omit<CreditCardStatement, 'id' | 'createdAt'>) => void;
  savePayLater: (pl: Omit<PayLaterAccount, 'id' | 'createdAt' | 'lastUpdatedAt'> & { id?: string }) => string;
  recordPayment: (payment: Omit<Payment, 'id' | 'createdAt' | 'verifiedByLender'>) => { paymentId: string; undo: () => void };
  voidPayment: (paymentId: string, reason: string) => void;
  addTransaction: (txn: Omit<Transaction, 'id' | 'createdAt'>) => void;
  deleteTransaction: (txnId: string) => void;
  saveRecurring: (rec: Omit<RecurringObligation, 'id' | 'createdAt'> & { id?: string }) => void;
  toggleRecurringConfirmed: (id: string) => void;
  saveScenario: (scn: Omit<Scenario, 'id' | 'createdAt'> & { id?: string }) => void;
  deleteScenario: (id: string) => void;
  addDocument: (doc: Omit<DocumentAttachment, 'id' | 'uploadedAt'>) => string;
  deleteDocument: (id: string) => void;
  resolveSyncItem: (id: string, resolution: 'keep_local' | 'accept_remote' | 'retry') => void;
  exportBackupJSON: () => AppData;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<AppData>(() => createEmptyAppData());
  const [hydrated, setHydrated] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [saveStatus, setSaveStatus] = useState<'saved' | 'local-only'>('saved');
  const [isLocked, setIsLocked] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimer = useRef<number | null>(null);

  // Navigation
  const [tab, setTab] = useState<NavTab>('home');
  const [moneySub, setMoneySub] = useState<MoneySubTab>('accounts');
  const [analyticsSub, setAnalyticsSub] = useState<AnalyticsSubTab>('charts');
  const [overlay, setOverlay] = useState<OverlayPage>(null);

  // Modals
  const [recordTarget, setRecordTarget] = useState<{
    dueItem?: DueItem;
    liabilityKind?: LiabilityKind;
    liabilityId?: string;
  } | null>(null);
  const [addModal, setAddModal] = useState<{ open: boolean; kind: AddModalKind; prefillId?: string }>({
    open: false,
    kind: 'menu',
  });
  const [searchOpen, setSearchOpen] = useState(false);

  // Cloud sync state
  const [cloudUser, setCloudUser] = useState<{ id: string; email: string } | null>(null);
  const [cloudStatus, setCloudStatus] = useState<
    'disconnected' | 'syncing' | 'synced' | 'offline' | 'conflict' | 'error'
  >('disconnected');
  const [cloudVersion, setCloudVersion] = useState<number | null>(() => {
    try {
      const v = localStorage.getItem('pfos_cloud_version');
      return v ? Number(v) : null;
    } catch {
      return null;
    }
  });
  const [cloudLastSyncedAt, setCloudLastSyncedAt] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudConflict, setCloudConflict] = useState<CloudSnapshot | null>(null);
  const suppressNextPushRef = useRef(false);
  const cloudVersionRef = useRef<number | null>(cloudVersion);
  cloudVersionRef.current = cloudVersion;

  const today = useMemo(() => todayISO(data.settings.timezone), [data.settings.timezone]);

  // Hydrate once
  useEffect(() => {
    let active = true;
    loadAppData().then((loaded) => {
      if (!active) return;
      setData(loaded);
      if (loaded.settings.lockEnabled && loaded.settings.lockHash) {
        setIsLocked(true);
      }
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist on changes after hydration
  useEffect(() => {
    if (!hydrated) return;
    const t = window.setTimeout(() => {
      saveAppData(data).then((st) => setSaveStatus(st));
    }, 120);
    return () => window.clearTimeout(t);
  }, [data, hydrated]);

  // Online/offline detection
  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  // Theme application
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      const dark = data.settings.theme === 'dark' || (data.settings.theme === 'system' && prefersDark);
      root.classList.toggle('dark', dark);
    };
    apply();
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    mq?.addEventListener('change', apply);
    return () => mq?.removeEventListener('change', apply);
  }, [data.settings.theme]);

  // Global keyboard shortcuts (Desktop: N new, P record payment, / search)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isLocked) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '/') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setRecordTarget({});
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setAddModal({ open: true, kind: 'menu' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isLocked]);

  const showToast = useCallback((t: Omit<ToastMessage, 'id'>) => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    const id = generateId('toast');
    setToast({ ...t, id });
    toastTimer.current = window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, t.onUndo ? 6000 : 3400);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast(null);
  }, []);

  const appendAudit = (
    draft: AppData,
    action: AuditLogEntry['action'],
    entityType: string,
    entityId: string,
    summary: string,
    reason?: string,
    before?: Record<string, unknown>,
    after?: Record<string, unknown>
  ): AuditLogEntry[] => [
    {
      id: generateId('aud'),
      timestamp: new Date().toISOString(),
      action,
      entityType,
      entityId,
      summary,
      reason,
      before,
      after,
    },
    ...draft.auditLog,
  ];

  const syncState: SyncBadgeState = useMemo(() => {
    if (cloudStatus === 'conflict' || cloudStatus === 'error') return 'attention';
    if (cloudStatus === 'syncing') return 'waiting';
    if (cloudStatus === 'synced') return 'saved';
    const conflicts = data.syncQueue.some((i) => i.status === 'conflict' || i.status === 'failed');
    if (conflicts) return 'attention';
    const waiting = data.syncQueue.some((i) => i.status === 'queued');
    if (waiting) return 'waiting';
    if (!isOnline || saveStatus === 'local-only') return 'local';
    return 'saved';
  }, [cloudStatus, data.syncQueue, isOnline, saveStatus]);

  const setPersistedCloudVersion = useCallback((v: number | null) => {
    cloudVersionRef.current = v;
    setCloudVersion(v);
    try {
      if (v === null) localStorage.removeItem('pfos_cloud_version');
      else localStorage.setItem('pfos_cloud_version', String(v));
    } catch {
      // ignore
    }
  }, []);

  const hasLocalRecords = (d: AppData) =>
    d.accounts.length > 0 || d.loans.length > 0 || d.creditCards.length > 0 || d.payLater.length > 0 || d.transactions.length > 0;

  const pullOrPushInitial = useCallback(
    async (userId: string, localSnapshot: AppData) => {
      if (!navigator.onLine) {
        setCloudStatus('offline');
        return;
      }
      setCloudStatus('syncing');
      setCloudError(null);
      try {
        const remote = await fetchCloudSnapshot(userId);
        if (!remote) {
          // First device ever — push local data to cloud
          const res = await pushCloudSnapshot(userId, localSnapshot, 0, true);
          if (res.status === 'ok') {
            setPersistedCloudVersion(res.version);
            setCloudLastSyncedAt(res.updatedAt);
            setCloudStatus('synced');
          } else if (res.status === 'error') {
            setCloudError(res.message);
            setCloudStatus('error');
          }
          return;
        }

        const localHasData = hasLocalRecords(localSnapshot);
        const storedVer = cloudVersionRef.current;

        if (!localHasData || (storedVer !== null && remote.version > storedVer)) {
          // Apply cloud snapshot safely without triggering a bounce-push
          suppressNextPushRef.current = true;
          setData(mergeDefaults(remote.payload));
          setPersistedCloudVersion(remote.version);
          setCloudLastSyncedAt(remote.updatedAt);
          setCloudConflict(null);
          setCloudStatus('synced');
          showToast({ text: 'Synced from cloud', subtext: `Latest from ${remote.deviceLabel}` });
        } else if (storedVer === null && localHasData) {
          // Both this device and cloud have data with no prior link -> ask user side-by-side
          setCloudConflict(remote);
          setCloudStatus('conflict');
        } else {
          setCloudLastSyncedAt(remote.updatedAt);
          setCloudStatus('synced');
        }
      } catch (err) {
        setCloudError(err instanceof Error ? err.message : 'Sync error');
        setCloudStatus('error');
      }
    },
    [setPersistedCloudVersion, showToast]
  );

  // Restore Supabase session once hydrated
  useEffect(() => {
    if (!hydrated) return;
    const sb = getSupabase();
    sb.auth.getSession().then(({ data: s }) => {
      const u = s.session?.user;
      if (u?.id && u.email) {
        setCloudUser({ id: u.id, email: u.email });
        pullOrPushInitial(u.id, data);
      }
    });
    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      const u = session?.user;
      if (u?.id && u.email) {
        setCloudUser({ id: u.id, email: u.email });
      } else {
        setCloudUser(null);
        setCloudStatus('disconnected');
        setCloudConflict(null);
      }
    });
    return () => {
      sub.subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  // Realtime subscription to cloud updates from other devices
  useEffect(() => {
    if (!cloudUser) return;
    const channel = subscribeToCloudSnapshot(cloudUser.id, (remote) => {
      const curVer = cloudVersionRef.current ?? 0;
      if (remote.version > curVer) {
        suppressNextPushRef.current = true;
        setData(mergeDefaults(remote.payload));
        setPersistedCloudVersion(remote.version);
        setCloudLastSyncedAt(remote.updatedAt);
        setCloudConflict(null);
        setCloudStatus('synced');
        showToast({ text: 'Live update received', subtext: `Synced from ${remote.deviceLabel}` });
      }
    });
    return () => {
      getSupabase().removeChannel(channel);
    };
  }, [cloudUser, setPersistedCloudVersion, showToast]);

  // Debounced auto-push whenever local data changes while signed in
  useEffect(() => {
    if (!hydrated || !cloudUser) return;
    if (suppressNextPushRef.current) {
      suppressNextPushRef.current = false;
      return;
    }
    if (!isOnline) {
      setCloudStatus('offline');
      return;
    }
    if (cloudStatus === 'conflict') return;

    const timer = window.setTimeout(async () => {
      setCloudStatus('syncing');
      const res = await pushCloudSnapshot(cloudUser.id, data, cloudVersionRef.current);
      if (res.status === 'ok') {
        setPersistedCloudVersion(res.version);
        setCloudLastSyncedAt(res.updatedAt);
        setCloudError(null);
        setCloudStatus('synced');
      } else if (res.status === 'conflict') {
        setCloudConflict(res.remote);
        setCloudStatus('conflict');
      } else {
        setCloudError(res.message);
        setCloudStatus('error');
      }
    }, 1500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, cloudUser, isOnline, hydrated]);

  const signInCloud = useCallback(
    async (email: string, password: string) => {
      const { data: res, error } = await getSupabase().auth.signInWithPassword({ email, password });
      if (error || !res.user) return { ok: false, error: error?.message || 'Sign-in failed' };
      setCloudUser({ id: res.user.id, email: res.user.email || email });
      await pullOrPushInitial(res.user.id, data);
      return { ok: true };
    },
    [data, pullOrPushInitial]
  );

  const signUpCloud = useCallback(
    async (email: string, password: string) => {
      const { data: res, error } = await getSupabase().auth.signUp({ email, password });
      if (error) return { ok: false, error: error.message };
      if (res.session?.user) {
        setCloudUser({ id: res.session.user.id, email: res.session.user.email || email });
        await pullOrPushInitial(res.session.user.id, data);
        return { ok: true, needsConfirm: false };
      }
      return { ok: true, needsConfirm: true };
    },
    [data, pullOrPushInitial]
  );

  const signOutCloud = useCallback(async () => {
    await getSupabase().auth.signOut();
    setCloudUser(null);
    setCloudStatus('disconnected');
    setCloudConflict(null);
    setPersistedCloudVersion(null);
    showToast({ text: 'Signed out of cloud sync', subtext: 'Your local data stays on this device.' });
  }, [setPersistedCloudVersion, showToast]);

  const syncNow = useCallback(async () => {
    if (!cloudUser) return;
    await pullOrPushInitial(cloudUser.id, data);
  }, [cloudUser, data, pullOrPushInitial]);

  const resolveCloudConflict = useCallback(
    async (choice: 'keep_local' | 'use_cloud') => {
      if (!cloudUser || !cloudConflict) return;
      if (choice === 'use_cloud') {
        suppressNextPushRef.current = true;
        setData(mergeDefaults(cloudConflict.payload));
        setPersistedCloudVersion(cloudConflict.version);
        setCloudLastSyncedAt(cloudConflict.updatedAt);
        setCloudConflict(null);
        setCloudStatus('synced');
        showToast({ text: 'Cloud version loaded', subtext: `Synced from ${cloudConflict.deviceLabel}` });
      } else {
        setCloudStatus('syncing');
        const res = await pushCloudSnapshot(cloudUser.id, data, cloudConflict.version, true);
        if (res.status === 'ok') {
          setPersistedCloudVersion(res.version);
          setCloudLastSyncedAt(res.updatedAt);
          setCloudConflict(null);
          setCloudStatus('synced');
          showToast({ text: 'This device kept & uploaded to cloud' });
        } else if (res.status === 'error') {
          setCloudError(res.message);
          setCloudStatus('error');
        }
      }
    },
    [cloudUser, cloudConflict, data, setPersistedCloudVersion, showToast]
  );

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setData((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const loadDemoSample = useCallback(() => {
    const sample = buildSampleData(todayISO(data.settings.timezone));
    setData(sample);
    setOverlay(null);
    setTab('home');
    showToast({ text: 'Sample data loaded', subtext: 'Marked clearly — clear anytime in Settings.' });
  }, [data.settings.timezone, showToast]);

  const resetAllData = useCallback(() => {
    const fresh = createEmptyAppData();
    setData(fresh);
    setOverlay(null);
    setTab('home');
    showToast({ text: 'Workspace cleared', subtext: 'All local records removed.' });
  }, [showToast]);

  const replaceAppData = useCallback(
    (newData: AppData, reason = 'Restored from backup') => {
      const merged = mergeDefaults(newData);
      setData({
        ...merged,
        auditLog: appendAudit(merged, 'restore', 'backup', 'restore', reason),
      });
      setOverlay(null);
      setTab('home');
      showToast({ text: 'Backup restored', subtext: reason });
    },
    [showToast]
  );

  const saveAccount = useCallback(
    (input: Omit<Account, 'id' | 'createdAt' | 'lastUpdatedAt'> & { id?: string }) => {
      const now = new Date().toISOString();
      const id = input.id || generateId('acc');
      setData((prev) => {
        const exists = prev.accounts.find((a) => a.id === id);
        const nextAcc: Account = {
          ...input,
          id,
          balance: toMoneyString(input.balance),
          openingBalance: input.openingBalance ? toMoneyString(input.openingBalance) : undefined,
          createdAt: exists?.createdAt ?? now,
          lastUpdatedAt: now,
        };
        const accounts = exists
          ? prev.accounts.map((a) => (a.id === id ? nextAcc : a))
          : [...prev.accounts, nextAcc];
        const balanceHistory = exists
          ? prev.balanceHistory
          : [
              {
                id: generateId('bh'),
                accountId: id,
                previousBalance: '0.00',
                newBalance: nextAcc.balance,
                delta: nextAcc.balance,
                kind: 'update' as const,
                reason: 'Initial balance entered',
                recordedAt: now,
              },
              ...prev.balanceHistory,
            ];
        return {
          ...prev,
          accounts,
          balanceHistory,
          auditLog: appendAudit(
            prev,
            exists ? 'update' : 'create',
            'account',
            id,
            `${exists ? 'Updated' : 'Added'} account ${nextAcc.name}`
          ),
          settings: { ...prev.settings, lastSyncedAt: now },
        };
      });
      showToast({ text: input.id ? 'Account updated' : 'Account added' });
      return id;
    },
    [showToast]
  );

  const updateAccountBalance = useCallback(
    (accountId: string, newBalance: string, reason: string, kind: 'update' | 'reconcile' = 'update') => {
      const now = new Date().toISOString();
      setData((prev) => {
        const acc = prev.accounts.find((a) => a.id === accountId);
        if (!acc) return prev;
        const formattedNew = toMoneyString(newBalance);
        const delta = subMoney(formattedNew, acc.balance);
        return {
          ...prev,
          accounts: prev.accounts.map((a) =>
            a.id === accountId ? { ...a, balance: formattedNew, lastUpdatedAt: now } : a
          ),
          balanceHistory: [
            {
              id: generateId('bh'),
              accountId,
              previousBalance: acc.balance,
              newBalance: formattedNew,
              delta,
              kind,
              reason: reason || (kind === 'reconcile' ? 'Balance reconciliation' : 'Manual balance update'),
              recordedAt: now,
            },
            ...prev.balanceHistory,
          ],
          auditLog: appendAudit(
            prev,
            kind === 'reconcile' ? 'reconcile' : 'update',
            'account',
            accountId,
            `${kind === 'reconcile' ? 'Reconciled' : 'Updated'} ${acc.name} balance`,
            reason,
            { balance: acc.balance },
            { balance: formattedNew }
          ),
          settings: { ...prev.settings, lastSyncedAt: now },
        };
      });
      showToast({ text: kind === 'reconcile' ? 'Balance reconciled' : 'Balance updated' });
    },
    [showToast]
  );

  const saveLoan = useCallback(
    (input: Omit<Loan, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }, reason?: string) => {
      const now = new Date().toISOString();
      const id = input.id || generateId('loan');
      setData((prev) => {
        const exists = prev.loans.find((l) => l.id === id);
        const nextLoan: Loan = {
          ...input,
          id,
          originalPrincipal: input.originalPrincipal ? toMoneyString(input.originalPrincipal) : undefined,
          currentOutstanding: input.currentOutstanding ? toMoneyString(input.currentOutstanding) : undefined,
          emiAmount: input.emiAmount ? toMoneyString(input.emiAmount) : undefined,
          processingFees: input.processingFees ? toMoneyString(input.processingFees) : undefined,
          createdAt: exists?.createdAt ?? now,
          updatedAt: now,
        };
        const loans = exists
          ? prev.loans.map((l) => (l.id === id ? nextLoan : l))
          : [...prev.loans, nextLoan];
        return {
          ...prev,
          loans,
          auditLog: appendAudit(
            prev,
            exists ? 'update' : 'create',
            'loan',
            id,
            `${exists ? 'Updated' : 'Added'} loan ${nextLoan.name}`,
            reason,
            exists ? { outstanding: exists.currentOutstanding, emi: exists.emiAmount } : undefined,
            { outstanding: nextLoan.currentOutstanding, emi: nextLoan.emiAmount }
          ),
          settings: { ...prev.settings, lastSyncedAt: now },
        };
      });
      showToast({ text: input.id ? 'Loan updated' : 'Loan added' });
      return id;
    },
    [showToast]
  );

  const closeLoan = useCallback(
    (loanId: string, closureDate: string, finalAmount: string, notes?: string) => {
      const now = new Date().toISOString();
      setData((prev) => {
        const loan = prev.loans.find((l) => l.id === loanId);
        if (!loan) return prev;
        return {
          ...prev,
          loans: prev.loans.map((l) =>
            l.id === loanId
              ? {
                  ...l,
                  status: 'closed' as const,
                  currentOutstanding: '0.00',
                  remainingInstalments: 0,
                  actualClosureDate: closureDate,
                  finalPaymentAmount: toMoneyString(finalAmount),
                  notes: notes ?? l.notes,
                  updatedAt: now,
                }
              : l
          ),
          auditLog: appendAudit(
            prev,
            'close_loan',
            'loan',
            loanId,
            `Closed loan ${loan.name} on ${closureDate}`,
            notes,
            { status: 'active', outstanding: loan.currentOutstanding },
            { status: 'closed', outstanding: '0.00', finalPayment: toMoneyString(finalAmount) }
          ),
          settings: { ...prev.settings, lastSyncedAt: now },
        };
      });
      showToast({ text: 'Loan closed', subtext: 'History preserved in Closed loans.' });
    },
    [showToast]
  );

  const saveCreditCard = useCallback(
    (input: Omit<CreditCard, 'id' | 'createdAt' | 'lastUpdatedAt'> & { id?: string }) => {
      const now = new Date().toISOString();
      const id = input.id || generateId('cc');
      setData((prev) => {
        const exists = prev.creditCards.find((c) => c.id === id);
        const nextCard: CreditCard = {
          ...input,
          id,
          totalOutstanding: toMoneyString(input.totalOutstanding),
          statementBalance: input.statementBalance ? toMoneyString(input.statementBalance) : undefined,
          minimumDue: input.minimumDue ? toMoneyString(input.minimumDue) : undefined,
          creditLimit: input.creditLimit ? toMoneyString(input.creditLimit) : undefined,
          createdAt: exists?.createdAt ?? now,
          lastUpdatedAt: now,
        };
        const creditCards = exists
          ? prev.creditCards.map((c) => (c.id === id ? nextCard : c))
          : [...prev.creditCards, nextCard];
        return {
          ...prev,
          creditCards,
          auditLog: appendAudit(
            prev,
            exists ? 'update' : 'create',
            'credit_card',
            id,
            `${exists ? 'Updated' : 'Added'} credit card ${nextCard.name}`
          ),
          settings: { ...prev.settings, lastSyncedAt: now },
        };
      });
      showToast({ text: input.id ? 'Card updated' : 'Credit card added' });
      return id;
    },
    [showToast]
  );

  const addCardStatement = useCallback(
    (stmt: Omit<CreditCardStatement, 'id' | 'createdAt'>) => {
      const now = new Date().toISOString();
      const id = generateId('stmt');
      setData((prev) => ({
        ...prev,
        statements: [
          {
            ...stmt,
            id,
            statementBalance: toMoneyString(stmt.statementBalance),
            minimumDue: toMoneyString(stmt.minimumDue),
            createdAt: now,
          },
          ...prev.statements,
        ],
        creditCards: prev.creditCards.map((c) =>
          c.id === stmt.cardId
            ? {
                ...c,
                statementBalance: toMoneyString(stmt.statementBalance),
                minimumDue: toMoneyString(stmt.minimumDue),
                nextDueDate: stmt.dueDate,
                scheduleConfirmed: true,
                lastUpdatedAt: now,
              }
            : c
        ),
        auditLog: appendAudit(prev, 'create', 'statement', id, `Added statement ${stmt.periodLabel}`),
        settings: { ...prev.settings, lastSyncedAt: now },
      }));
      showToast({ text: 'Statement added' });
    },
    [showToast]
  );

  const savePayLater = useCallback(
    (input: Omit<PayLaterAccount, 'id' | 'createdAt' | 'lastUpdatedAt'> & { id?: string }) => {
      const now = new Date().toISOString();
      const id = input.id || generateId('pl');
      setData((prev) => {
        const exists = prev.payLater.find((p) => p.id === id);
        const nextPL: PayLaterAccount = {
          ...input,
          id,
          totalOutstanding: toMoneyString(input.totalOutstanding),
          monthlyDue: input.monthlyDue ? toMoneyString(input.monthlyDue) : undefined,
          createdAt: exists?.createdAt ?? now,
          lastUpdatedAt: now,
        };
        const payLater = exists
          ? prev.payLater.map((p) => (p.id === id ? nextPL : p))
          : [...prev.payLater, nextPL];
        return {
          ...prev,
          payLater,
          auditLog: appendAudit(prev, exists ? 'update' : 'create', 'pay_later', id, `${exists ? 'Updated' : 'Added'} ${nextPL.provider}`),
          settings: { ...prev.settings, lastSyncedAt: now },
        };
      });
      showToast({ text: input.id ? 'Pay later updated' : 'Pay later added' });
      return id;
    },
    [showToast]
  );

  const recordPayment = useCallback(
    (input: Omit<Payment, 'id' | 'createdAt' | 'verifiedByLender'>) => {
      const now = new Date().toISOString();
      const id = generateId('pay');
      const amtStr = toMoneyString(input.amount);
      let snapshotBefore: AppData | null = null;

      setData((prev) => {
        snapshotBefore = prev;
        const payment: Payment = {
          ...input,
          id,
          amount: amtStr,
          verifiedByLender: false,
          createdAt: now,
        };

        let loans = prev.loans;
        let creditCards = prev.creditCards;
        let payLater = prev.payLater;
        let accounts = prev.accounts;
        let balanceHistory = prev.balanceHistory;

        // Adjust loan outstanding if entered (for EMI use principal-ish reduction or direct reduction on extra_principal)
        if (input.liabilityKind === 'loan' && input.status !== 'failed') {
          loans = prev.loans.map((l) => {
            if (l.id !== input.liabilityId) return l;
            if (!l.currentOutstanding) return l;
            const nextBal = D(l.currentOutstanding).minus(D(amtStr));
            const clamped = nextBal.isNegative() ? '0.00' : toMoneyString(nextBal);
            return {
              ...l,
              currentOutstanding: clamped,
              remainingInstalments:
                input.kind === 'emi' && l.remainingInstalments !== undefined
                  ? Math.max(0, l.remainingInstalments - 1)
                  : l.remainingInstalments,
              updatedAt: now,
            };
          });
        }

        // Adjust credit card total outstanding
        if (input.liabilityKind === 'credit_card' && input.status !== 'failed') {
          creditCards = prev.creditCards.map((c) => {
            if (c.id !== input.liabilityId) return c;
            const nextBal = D(c.totalOutstanding).minus(D(amtStr));
            return {
              ...c,
              totalOutstanding: nextBal.isNegative() ? '0.00' : toMoneyString(nextBal),
              lastUpdatedAt: now,
            };
          });
        }

        // Adjust pay later account & instalment
        if (input.liabilityKind === 'pay_later' && input.status !== 'failed') {
          payLater = prev.payLater.map((pl) => {
            if (pl.id !== input.liabilityId) return pl;
            const nextBal = D(pl.totalOutstanding).minus(D(amtStr));
            const nextInst = pl.instalments.map((inst) => {
              if (input.instalmentId && inst.id === input.instalmentId) {
                const paid = addMoney(inst.paidAmount, amtStr);
                const fullyPaid = D(paid).gte(D(inst.amount).minus('0.01'));
                return { ...inst, paidAmount: paid, status: fullyPaid ? ('paid' as const) : inst.status };
              }
              return inst;
            });
            return {
              ...pl,
              totalOutstanding: nextBal.isNegative() ? '0.00' : toMoneyString(nextBal),
              instalments: nextInst,
              lastUpdatedAt: now,
            };
          });
        }

        // Adjust source account balance ONLY if user selected one
        if (input.sourceAccountId && input.status !== 'failed') {
          const src = prev.accounts.find((a) => a.id === input.sourceAccountId);
          if (src) {
            const newBal = subMoney(src.balance, amtStr);
            accounts = prev.accounts.map((a) =>
              a.id === src.id ? { ...a, balance: newBal, lastUpdatedAt: now } : a
            );
            balanceHistory = [
              {
                id: generateId('bh'),
                accountId: src.id,
                previousBalance: src.balance,
                newBalance: newBal,
                delta: `-${amtStr}`,
                kind: 'payment',
                reason: `Payment to ${input.liabilityName}`,
                recordedAt: now,
              },
              ...prev.balanceHistory,
            ];
          }
        }

        return {
          ...prev,
          loans,
          creditCards,
          payLater,
          accounts,
          balanceHistory,
          payments: [payment, ...prev.payments],
          auditLog: appendAudit(
            prev,
            'create',
            'payment',
            id,
            `Recorded ${input.liabilityName} payment of ${amtStr}`
          ),
          settings: { ...prev.settings, lastSyncedAt: now },
        };
      });

      const undo = () => {
        if (snapshotBefore) {
          setData(snapshotBefore);
          showToast({ text: 'Payment undone', subtext: 'Balances restored cleanly.' });
        }
      };

      return { paymentId: id, undo };
    },
    [showToast]
  );

  const voidPayment = useCallback(
    (paymentId: string, reason: string) => {
      const now = new Date().toISOString();
      setData((prev) => {
        const p = prev.payments.find((x) => x.id === paymentId);
        if (!p) return prev;
        return {
          ...prev,
          payments: prev.payments.map((x) => (x.id === paymentId ? { ...x, isVoided: true } : x)),
          auditLog: appendAudit(
            prev,
            'correct_payment',
            'payment',
            paymentId,
            `Marked payment of ${p.amount} to ${p.liabilityName} as voided (history preserved)`,
            reason
          ),
          settings: { ...prev.settings, lastSyncedAt: now },
        };
      });
      showToast({ text: 'Payment voided', subtext: 'Original entry kept in audit trail.' });
    },
    [showToast]
  );

  const addTransaction = useCallback(
    (input: Omit<Transaction, 'id' | 'createdAt'>) => {
      const now = new Date().toISOString();
      const id = generateId('txn');
      const amtStr = toMoneyString(input.amount);
      setData((prev) => {
        let accounts = prev.accounts;
        let balanceHistory = prev.balanceHistory;

        if (input.type === 'transfer' && input.accountId && input.toAccountId) {
          accounts = prev.accounts.map((a) => {
            if (a.id === input.accountId) return { ...a, balance: subMoney(a.balance, amtStr), lastUpdatedAt: now };
            if (a.id === input.toAccountId) return { ...a, balance: addMoney(a.balance, amtStr), lastUpdatedAt: now };
            return a;
          });
          balanceHistory = [
            {
              id: generateId('bh'),
              accountId: input.accountId,
              previousBalance: prev.accounts.find((a) => a.id === input.accountId)?.balance ?? '0.00',
              newBalance: accounts.find((a) => a.id === input.accountId)?.balance ?? '0.00',
              delta: `-${amtStr}`,
              kind: 'transfer',
              reason: input.description || 'Internal transfer out',
              recordedAt: now,
            },
            {
              id: generateId('bh'),
              accountId: input.toAccountId,
              previousBalance: prev.accounts.find((a) => a.id === input.toAccountId)?.balance ?? '0.00',
              newBalance: accounts.find((a) => a.id === input.toAccountId)?.balance ?? '0.00',
              delta: amtStr,
              kind: 'transfer',
              reason: input.description || 'Internal transfer in',
              recordedAt: now,
            },
            ...prev.balanceHistory,
          ];
        } else if (input.type === 'income' && input.accountId) {
          const acc = prev.accounts.find((a) => a.id === input.accountId);
          if (acc) {
            const next = addMoney(acc.balance, amtStr);
            accounts = prev.accounts.map((a) => (a.id === acc.id ? { ...a, balance: next, lastUpdatedAt: now } : a));
          }
        } else if (input.type === 'expense' && input.accountId) {
          const acc = prev.accounts.find((a) => a.id === input.accountId);
          if (acc) {
            const next = subMoney(acc.balance, amtStr);
            accounts = prev.accounts.map((a) => (a.id === acc.id ? { ...a, balance: next, lastUpdatedAt: now } : a));
          }
        }

        // Update credit card balance on cc_purchase (counted once as expense in Cash Flow!)
        const creditCards =
          input.type === 'cc_purchase' && input.creditCardId
            ? prev.creditCards.map((c) =>
                c.id === input.creditCardId
                  ? { ...c, totalOutstanding: addMoney(c.totalOutstanding, amtStr), lastUpdatedAt: now }
                  : c
              )
            : prev.creditCards;

        return {
          ...prev,
          accounts,
          creditCards,
          balanceHistory,
          transactions: [{ ...input, id, amount: amtStr, createdAt: now }, ...prev.transactions],
          auditLog: appendAudit(prev, 'create', 'transaction', id, `Added ${input.type}: ${input.description || input.category}`),
          settings: { ...prev.settings, lastSyncedAt: now },
        };
      });
      showToast({
        text: input.type === 'transfer' ? 'Transfer recorded' : 'Entry saved',
        subtext: input.type === 'transfer' ? 'Excluded from income and expense.' : undefined,
      });
    },
    [showToast]
  );

  const deleteTransaction = useCallback(
    (txnId: string) => {
      setData((prev) => ({
        ...prev,
        transactions: prev.transactions.filter((t) => t.id !== txnId),
        auditLog: appendAudit(prev, 'delete', 'transaction', txnId, 'Removed transaction entry'),
      }));
      showToast({ text: 'Transaction removed' });
    },
    [showToast]
  );

  const saveRecurring = useCallback(
    (input: Omit<RecurringObligation, 'id' | 'createdAt'> & { id?: string }) => {
      const now = new Date().toISOString();
      const id = input.id || generateId('rec');
      setData((prev) => {
        const exists = prev.recurring.find((r) => r.id === id);
        const next: RecurringObligation = { ...input, id, amount: toMoneyString(input.amount), createdAt: exists?.createdAt ?? now };
        return {
          ...prev,
          recurring: exists ? prev.recurring.map((r) => (r.id === id ? next : r)) : [...prev.recurring, next],
          auditLog: appendAudit(prev, exists ? 'update' : 'create', 'recurring', id, `${exists ? 'Updated' : 'Added'} recurring ${next.name}`),
        };
      });
      showToast({ text: input.id ? 'Schedule updated' : 'Recurring item added' });
    },
    [showToast]
  );

  const toggleRecurringConfirmed = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      recurring: prev.recurring.map((r) => (r.id === id ? { ...r, confirmed: !r.confirmed } : r)),
    }));
  }, []);

  const saveScenario = useCallback(
    (input: Omit<Scenario, 'id' | 'createdAt'> & { id?: string }) => {
      const now = new Date().toISOString();
      const id = input.id || generateId('scn');
      setData((prev) => ({
        ...prev,
        scenarios: [{ ...input, id, createdAt: now }, ...prev.scenarios.filter((s) => s.id !== id)],
        auditLog: appendAudit(prev, 'create', 'scenario', id, `Saved scenario "${input.name}"`),
      }));
      showToast({ text: 'Scenario saved', subtext: 'Real records were not modified.' });
    },
    [showToast]
  );

  const deleteScenario = useCallback(
    (id: string) => {
      setData((prev) => ({ ...prev, scenarios: prev.scenarios.filter((s) => s.id !== id) }));
      showToast({ text: 'Scenario deleted' });
    },
    [showToast]
  );

  const addDocument = useCallback(
    (doc: Omit<DocumentAttachment, 'id' | 'uploadedAt'>) => {
      const id = generateId('doc');
      setData((prev) => ({
        ...prev,
        documents: [{ ...doc, id, uploadedAt: new Date().toISOString() }, ...prev.documents],
      }));
      showToast({ text: 'Attachment saved locally' });
      return id;
    },
    [showToast]
  );

  const deleteDocument = useCallback(
    (id: string) => {
      setData((prev) => ({ ...prev, documents: prev.documents.filter((d) => d.id !== id) }));
      showToast({ text: 'Document deleted' });
    },
    [showToast]
  );

  const resolveSyncItem = useCallback(
    (id: string, resolution: 'keep_local' | 'accept_remote' | 'retry') => {
      setData((prev) => ({
        ...prev,
        syncQueue: prev.syncQueue.map((item) =>
          item.id === id
            ? {
                ...item,
                status: resolution === 'retry' ? 'queued' : 'synced',
                error: undefined,
              }
            : item
        ),
      }));
      showToast({ text: resolution === 'retry' ? 'Re-queued for sync' : 'Conflict resolved' });
    },
    [showToast]
  );

  const value: FinanceContextValue = {
    data,
    hydrated,
    today,
    isOnline,
    syncState,
    isLocked,
    unlockApp: () => setIsLocked(false),
    lockApp: () => setIsLocked(true),
    toast,
    showToast,
    dismissToast,
    tab,
    setTab,
    moneySub,
    setMoneySub,
    analyticsSub,
    setAnalyticsSub,
    overlay,
    setOverlay,
    recordTarget,
    openRecordPayment: (target = {}) => setRecordTarget(target),
    closeRecordPayment: () => setRecordTarget(null),
    addModal,
    openAddModal: (kind = 'menu', prefillId) => setAddModal({ open: true, kind, prefillId }),
    closeAddModal: () => setAddModal((m) => ({ ...m, open: false })),
    searchOpen,
    setSearchOpen,
    cloudUser,
    cloudStatus,
    cloudVersion,
    cloudLastSyncedAt,
    cloudError,
    cloudConflict,
    signInCloud,
    signUpCloud,
    signOutCloud,
    syncNow,
    resolveCloudConflict,
    updateSettings,
    loadDemoSample,
    resetAllData,
    replaceAppData,
    saveAccount,
    updateAccountBalance,
    saveLoan,
    closeLoan,
    saveCreditCard,
    addCardStatement,
    savePayLater,
    recordPayment,
    voidPayment,
    addTransaction,
    deleteTransaction,
    saveRecurring,
    toggleRecurringConfirmed,
    saveScenario,
    deleteScenario,
    addDocument,
    deleteDocument,
    resolveSyncItem,
    exportBackupJSON: () => data,
  };

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
};

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider');
  return ctx;
}
