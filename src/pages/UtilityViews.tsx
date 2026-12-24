import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  FileText,
  Lock,
  Moon,
  RefreshCw,
  Search,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { formatDateWithYear, formatTime12, formatTimestampLocal } from '../lib/dates';
import { formatMoney } from '../lib/finance/money';
import {
  arrayToCSV,
  decryptBackup,
  encryptBackup,
  hashPasscode,
  triggerDownload,
} from '../lib/storage/repository';
import { StatusChip } from '../components/ui/Primitives';
import type { CurrencyCode } from '../types/finance';

/* ---------- 4.17 HISTORY ---------- */
export const HistoryView: React.FC = () => {
  const { data, setOverlay } = useFinance();
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'payments' | 'closed' | 'audit'>('payments');
  const locale = data.settings.locale;
  const privacy = data.settings.privacyMode;

  const closedLoans = data.loans.filter((l) => l.status === 'closed');
  const payments = useMemo(
    () =>
      data.payments.filter(
        (p) =>
          !q.trim() ||
          p.liabilityName.toLowerCase().includes(q.toLowerCase()) ||
          (p.reference || '').toLowerCase().includes(q.toLowerCase())
      ),
    [data.payments, q]
  );

  return (
    <div className="space-y-6 pb-10">
      <button type="button" onClick={() => setOverlay(null)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>
      <h1 className="font-display text-3xl font-bold text-ink">History &amp; audit trail</h1>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div className="flex gap-2">
          {([
            { id: 'payments', label: `Payments (${data.payments.length})` },
            { id: 'closed', label: `Closed loans (${closedLoans.length})` },
            { id: 'audit', label: `Audit log (${data.auditLog.length})` },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 h-9 rounded-ctrl text-xs font-semibold border ${tab === t.id ? 'bg-water text-white border-water' : 'bg-surface border-line text-muted'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'payments' && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search liability or UTR..."
              className="h-9 pl-8 pr-3 rounded-ctrl border border-line bg-surface text-xs text-ink"
            />
          </div>
        )}
      </div>

      {tab === 'payments' && (
        <div className="border-t border-line">
          {payments.map((p) => (
            <div key={p.id} className={`flex items-center justify-between gap-3 py-3 border-b border-line text-sm ${p.isVoided ? 'opacity-50 line-through' : ''}`}>
              <div>
                <span className="font-medium text-ink">{p.liabilityName}</span>
                <p className="text-xs text-muted">
                  {formatDateWithYear(p.paymentDate)} · {formatTime12(p.paymentTime)} · {p.kind}
                  {p.reference ? ` · Ref: ${p.reference}` : ''}
                </p>
              </div>
              <span className="font-semibold tabular-nums text-ink">
                {formatMoney(p.amount, { currency: p.currency, locale, privacy })}
              </span>
            </div>
          ))}
          {payments.length === 0 && <p className="text-xs text-muted py-8 text-center">No matching payments.</p>}
        </div>
      )}

      {tab === 'closed' && (
        <div className="border-t border-line">
          {closedLoans.length === 0 ? (
            <p className="text-xs text-muted py-8 text-center">No closed loans yet.</p>
          ) : (
            closedLoans.map((l) => (
              <div
                key={l.id}
                onClick={() => setOverlay({ type: 'loan_detail', id: l.id })}
                className="flex items-center justify-between gap-3 py-4 border-b border-line cursor-pointer hover:bg-elevated/60 -mx-2 px-2 rounded-ctrl"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-display font-semibold text-base text-ink">{l.name}</span>
                    <StatusChip status="closed" />
                  </div>
                  <p className="text-xs text-muted mt-0.5">
                    {l.lender} · Closed {l.actualClosureDate ? formatDateWithYear(l.actualClosureDate) : '—'}
                  </p>
                </div>
                <span className="text-sm font-semibold tabular-nums text-paid">
                  Final {formatMoney(l.finalPaymentAmount || '0', { currency: l.currency, locale, privacy })}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="border-t border-line">
          {data.auditLog.map((a) => (
            <div key={a.id} className="py-3 border-b border-line text-xs">
              <div className="flex justify-between gap-3">
                <span className="font-semibold text-ink">{a.summary}</span>
                <span className="text-muted shrink-0">{formatTimestampLocal(a.timestamp, data.settings.timezone)}</span>
              </div>
              {a.reason && <p className="text-muted mt-0.5">Reason: {a.reason}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ---------- 4.18 DOCUMENTS ---------- */
export const DocumentsView: React.FC = () => {
  const { data, setOverlay, addDocument, deleteDocument } = useFinance();

  return (
    <div className="space-y-6 pb-10">
      <button type="button" onClick={() => setOverlay(null)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">Documents &amp; receipts</h1>
          <p className="text-xs text-muted mt-0.5">Stored privately in your local browser database.</p>
        </div>
        <label className="h-10 px-4 rounded-ctrl bg-water text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
          <Upload className="w-3.5 h-3.5" />
          Upload file
          <input
            type="file"
            accept="image/*,.pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => {
                addDocument({
                  name: file.name,
                  mimeType: file.type,
                  sizeBytes: file.size,
                  dataUrl: String(reader.result),
                  linkedKind: 'general',
                });
              };
              reader.readAsDataURL(file);
            }}
          />
        </label>
      </div>

      {data.documents.length === 0 ? (
        <p className="text-sm text-muted py-12 text-center border border-dashed border-line rounded-panel">
          No attachments yet. Upload loan agreements, NOCs, or payment screenshots.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.documents.map((doc) => (
            <div key={doc.id} className="p-4 rounded-panel border border-line bg-surface space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-5 h-5 text-water shrink-0" />
                  <span className="text-sm font-medium text-ink truncate">{doc.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => window.confirm('Delete this document?') && deleteDocument(doc.id)}
                  className="text-muted hover:text-overdue p-1"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              {doc.mimeType.startsWith('image/') && (
                <img src={doc.dataUrl} alt={doc.name} className="w-full h-32 object-cover rounded-ctrl border border-line" />
              )}
              <div className="flex justify-between text-[11px] text-muted">
                <span>{(doc.sizeBytes / 1024).toFixed(1)} KB</span>
                <a href={doc.dataUrl} download={doc.name} className="text-water font-semibold hover:underline">
                  Download
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ---------- 4.19 SYNC CENTRE ---------- */
export const SyncCentreView: React.FC = () => {
  const {
    data,
    isOnline,
    syncState,
    setOverlay,
    resolveSyncItem,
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
  } = useFinance();

  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authMsg, setAuthMsg] = useState('');

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthMsg('');
    if (authMode === 'signin') {
      const res = await signInCloud(email.trim(), password);
      if (!res.ok) setAuthMsg(res.error || 'Sign-in failed.');
      else {
        setEmail('');
        setPassword('');
      }
    } else {
      const res = await signUpCloud(email.trim(), password);
      if (!res.ok) setAuthMsg(res.error || 'Sign-up failed.');
      else if (res.needsConfirm) setAuthMsg('Account created — check your email to confirm, then sign in.');
      else {
        setEmail('');
        setPassword('');
      }
    }
    setAuthBusy(false);
  };

  return (
    <div className="space-y-6 pb-10 max-w-2xl">
      <button type="button" onClick={() => setOverlay(null)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>
      <div>
        <h1 className="font-display text-3xl font-bold text-ink">Multi-device sync</h1>
        <p className="text-xs text-muted mt-1">
          Local-first IndexedDB storage + optional encrypted-in-transit Supabase cloud sync (RLS-locked to your account).
        </p>
      </div>

      {/* Live status summary */}
      <div className="p-5 rounded-panel border border-line bg-surface flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-display text-lg font-bold text-ink">
            {cloudStatus === 'synced'
              ? 'Synced across your devices'
              : cloudStatus === 'syncing'
                ? 'Syncing with cloud…'
                : cloudStatus === 'conflict'
                  ? 'Choose which version to keep'
                  : cloudStatus === 'error'
                    ? 'Cloud sync needs attention'
                    : isOnline
                      ? 'Saved locally on this device'
                      : 'Working offline — saved locally'}
          </p>
          <p className="text-xs text-muted mt-0.5">
            Connection: {isOnline ? 'Online' : 'Offline'}
            {cloudLastSyncedAt ? ` · Last cloud sync ${formatTimestampLocal(cloudLastSyncedAt, data.settings.timezone)}` : ''}
            {cloudVersion !== null ? ` · v${cloudVersion}` : ''}
          </p>
          {cloudError && <p className="text-xs text-overdue mt-1">{cloudError}</p>}
        </div>
        <StatusChip status={syncState === 'attention' ? 'overdue' : syncState === 'saved' ? 'paid' : 'soon'} label={cloudStatus === 'disconnected' ? 'local only' : cloudStatus} />
      </div>

      {/* Side-by-side Conflict Resolver */}
      {cloudConflict && (
        <div className="p-5 rounded-panel border border-sun/50 bg-sun-soft/40 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-ink">Sync conflict detected</h2>
            <p className="text-xs text-muted mt-0.5">
              Both this device and your cloud account ({cloudConflict.deviceLabel}) have data. Choose which copy to keep:
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-ctrl bg-surface border border-line space-y-2">
              <strong className="block text-ink text-sm">This device</strong>
              <p className="text-muted">
                {data.accounts.length} account{data.accounts.length !== 1 ? 's' : ''} · {data.loans.length} loan{data.loans.length !== 1 ? 's' : ''} · {data.creditCards.length} card{data.creditCards.length !== 1 ? 's' : ''} · {data.payments.length} payment{data.payments.length !== 1 ? 's' : ''}
              </p>
              <button
                type="button"
                onClick={() => resolveCloudConflict('keep_local')}
                className="w-full h-9 rounded-ctrl bg-water text-white font-semibold"
              >
                Keep this device
              </button>
            </div>
            <div className="p-3.5 rounded-ctrl bg-surface border border-line space-y-2">
              <strong className="block text-ink text-sm">Cloud copy (v{cloudConflict.version})</strong>
              <p className="text-muted">
                {cloudConflict.payload.accounts?.length ?? 0} account{(cloudConflict.payload.accounts?.length ?? 0) !== 1 ? 's' : ''} · {cloudConflict.payload.loans?.length ?? 0} loan{(cloudConflict.payload.loans?.length ?? 0) !== 1 ? 's' : ''} · {cloudConflict.payload.creditCards?.length ?? 0} card{(cloudConflict.payload.creditCards?.length ?? 0) !== 1 ? 's' : ''} · {cloudConflict.payload.payments?.length ?? 0} payment{(cloudConflict.payload.payments?.length ?? 0) !== 1 ? 's' : ''}
              </p>
              <button
                type="button"
                onClick={() => resolveCloudConflict('use_cloud')}
                className="w-full h-9 rounded-ctrl border border-water text-water font-semibold"
              >
                Use cloud copy
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Supabase Account Panel */}
      {cloudUser ? (
        <div className="p-5 rounded-panel border border-line bg-surface space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-paid">Connected</span>
              <p className="text-sm font-semibold text-ink">{cloudUser.email}</p>
              <p className="text-xs text-muted mt-0.5">Real-time sync active across signed-in devices.</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => syncNow()}
                className="h-9 px-3.5 rounded-ctrl bg-water text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${cloudStatus === 'syncing' ? 'animate-spin' : ''}`} />
                Sync now
              </button>
              <button
                type="button"
                onClick={() => signOutCloud()}
                className="h-9 px-3 rounded-ctrl border border-line bg-surface text-xs font-semibold text-muted hover:text-overdue"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      ) : (
        <form onSubmit={handleAuth} className="p-5 rounded-panel border border-line bg-surface space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-ink">
              {authMode === 'signin' ? 'Sign in to sync' : 'Create sync account'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setAuthMode((m) => (m === 'signin' ? 'signup' : 'signin'));
                setAuthMsg('');
              }}
              className="text-xs font-semibold text-water underline underline-offset-2"
            >
              {authMode === 'signin' ? 'Need an account?' : 'Already have an account?'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="h-11 px-3 rounded-ctrl border border-line bg-elevated text-sm text-ink"
            />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (6+ chars)"
              className="h-11 px-3 rounded-ctrl border border-line bg-elevated text-sm text-ink"
            />
          </div>
          {authMsg && <p className="text-xs text-sun-ink font-medium">{authMsg}</p>}
          <button
            type="submit"
            disabled={authBusy}
            className="h-11 px-5 rounded-ctrl bg-water text-white text-sm font-semibold disabled:opacity-50"
          >
            {authBusy ? 'Working…' : authMode === 'signin' ? 'Sign in & sync' : 'Create account'}
          </button>
          <p className="text-[11px] text-muted">
            Your data stays protected by Postgres Row-Level Security (`auth.uid() = user_id`). Works offline anytime.
          </p>
        </form>
      )}

      {data.syncQueue.length > 0 && (
        <div className="space-y-3">
          {data.syncQueue.map((item) => (
            <div key={item.id} className="p-4 rounded-panel border border-line bg-surface flex items-center justify-between gap-3">
              <div>
                <p className="font-medium text-sm text-ink">{item.summary}</p>
                <p className="text-xs text-muted capitalize">{item.status}{item.error ? ` · ${item.error}` : ''}</p>
              </div>
              <button
                type="button"
                onClick={() => resolveSyncItem(item.id, 'retry')}
                className="h-9 px-3 rounded-ctrl border border-line text-xs font-semibold inline-flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Retry
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ---------- 4.20 SETTINGS ---------- */
export const SettingsView: React.FC = () => {
  const {
    data,
    today,
    setOverlay,
    updateSettings,
    exportBackupJSON,
    replaceAppData,
    resetAllData,
    showToast,
  } = useFinance();

  const [pinDraft, setPinDraft] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [encMsg, setEncMsg] = useState('');
  const restoreRef = useRef<HTMLInputElement>(null);

  const handleEncryptedExport = async () => {
    if (passphrase.length < 6) {
      setEncMsg('Use at least 6 characters for backup encryption passphrase.');
      return;
    }
    const encrypted = await encryptBackup(exportBackupJSON(), passphrase);
    triggerDownload(encrypted, `finance-os-encrypted-${today}.json`);
    setEncMsg('Encrypted backup downloaded (AES-GCM 256).');
  };

  const handleRestoreFile = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const raw = String(reader.result);
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.format === 'pfos-encrypted-backup-v1') {
          if (!passphrase) {
            setEncMsg('Enter the backup passphrase above before restoring an encrypted file.');
            return;
          }
          const restored = await decryptBackup(raw, passphrase);
          replaceAppData(restored, `Restored encrypted backup ${file.name}`);
        } else {
          const appData = parsed?.data ?? parsed;
          if (appData?.version) replaceAppData(appData, `Restored ${file.name}`);
        }
      } catch {
        showToast({ text: 'Restore failed', subtext: 'Check file format or passphrase.', kind: 'error' });
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-8 max-w-2xl pb-12">
      <button type="button" onClick={() => setOverlay(null)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-ink">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>
      <h1 className="font-display text-3xl font-bold text-ink">Settings</h1>

      {/* Appearance & Locale */}
      <section className="space-y-4 border-t border-line pt-5">
        <h2 className="font-display text-lg font-bold text-ink">Appearance &amp; locale</h2>
        <div className="grid grid-cols-3 gap-2">
          {([
            { id: 'system', label: 'System' },
            { id: 'light', label: 'Light', icon: <Sun className="w-3.5 h-3.5" /> },
            { id: 'dark', label: 'Dark', icon: <Moon className="w-3.5 h-3.5" /> },
          ] as const).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => updateSettings({ theme: opt.id })}
              className={`h-11 rounded-ctrl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                data.settings.theme === opt.id
                  ? 'border-water bg-water-soft text-water'
                  : 'border-line bg-surface text-muted hover:text-ink'
              }`}
            >
              {'icon' in opt && opt.icon}
              {opt.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-muted mb-1">Currency</label>
            <select
              value={data.settings.currency}
              onChange={(e) => {
                const c = e.target.value as CurrencyCode;
                updateSettings({ currency: c, locale: c === 'INR' ? 'en-IN' : 'en-US' });
              }}
              className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink"
            >
              <option value="INR">INR (₹1,25,000)</option>
              <option value="USD">USD ($125,000)</option>
              <option value="EUR">EUR (€125,000)</option>
              <option value="GBP">GBP (£125,000)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-muted mb-1">Timezone</label>
            <select
              value={data.settings.timezone}
              onChange={(e) => updateSettings({ timezone: e.target.value })}
              className="w-full h-11 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink"
            >
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="UTC">UTC</option>
              <option value="America/New_York">America/New_York</option>
              <option value="Europe/London">Europe/London</option>
            </select>
          </div>
        </div>
      </section>

      {/* Security Lock */}
      <section className="space-y-3 border-t border-line pt-5">
        <h2 className="font-display text-lg font-bold text-ink flex items-center gap-2">
          <Lock className="w-4 h-4 text-water" /> Privacy lock
        </h2>
        <p className="text-xs text-muted">
          Optional passcode lock (hashed locally with PBKDF2-SHA256). Auto-lock hides all figures.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            type="password"
            value={pinDraft}
            onChange={(e) => setPinDraft(e.target.value)}
            placeholder={data.settings.lockEnabled ? 'New passcode...' : 'Set passcode (4+ chars)'}
            className="flex-1 min-w-[180px] h-10 px-3 rounded-ctrl border border-line bg-surface text-sm text-ink"
          />
          <button
            type="button"
            onClick={async () => {
              if (pinDraft.length < 4) return showToast({ text: 'Use at least 4 characters', kind: 'error' });
              const h = await hashPasscode(pinDraft);
              updateSettings({ lockEnabled: true, lockHash: h });
              setPinDraft('');
              showToast({ text: 'App lock enabled' });
            }}
            className="h-10 px-4 rounded-ctrl bg-water text-white text-xs font-semibold"
          >
            {data.settings.lockEnabled ? 'Update lock' : 'Enable lock'}
          </button>
          {data.settings.lockEnabled && (
            <button
              type="button"
              onClick={() => {
                updateSettings({ lockEnabled: false, lockHash: undefined });
                showToast({ text: 'App lock disabled' });
              }}
              className="h-10 px-3 rounded-ctrl border border-line text-xs font-semibold text-muted hover:text-overdue"
            >
              Disable
            </button>
          )}
        </div>
      </section>

      {/* Export & Encrypted Backup */}
      <section className="space-y-3 border-t border-line pt-5">
        <h2 className="font-display text-lg font-bold text-ink">Export, encrypted backup &amp; restore</h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              triggerDownload(JSON.stringify(exportBackupJSON(), null, 2), `finance-os-backup-${today}.json`);
              showToast({ text: 'JSON backup exported' });
            }}
            className="h-10 px-3.5 rounded-ctrl border border-line bg-surface text-xs font-semibold text-ink inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON
          </button>
          <button
            type="button"
            onClick={() => {
              const csv = arrayToCSV(
                ['Date', 'Time', 'Liability', 'Type', 'Amount', 'Method', 'Reference'],
                data.payments.map((p) => [p.paymentDate, p.paymentTime, p.liabilityName, p.kind, p.amount, p.method, p.reference])
              );
              triggerDownload(csv, `finance-os-payments-${today}.csv`, 'text/csv');
            }}
            className="h-10 px-3.5 rounded-ctrl border border-line bg-surface text-xs font-semibold text-ink inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Payments CSV
          </button>
          <button
            type="button"
            onClick={() => restoreRef.current?.click()}
            className="h-10 px-3.5 rounded-ctrl border border-water text-water bg-water-soft/40 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" /> Restore backup
          </button>
          <input ref={restoreRef} type="file" accept=".json" className="hidden" onChange={(e) => handleRestoreFile(e.target.files?.[0])} />
        </div>

        <div className="p-4 rounded-panel bg-elevated border border-line space-y-2.5">
          <label className="block text-xs font-semibold text-ink">AES-GCM encrypted backup passphrase</label>
          <div className="flex flex-wrap gap-2">
            <input
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="Passphrase (6+ chars)"
              className="flex-1 min-w-[180px] h-10 px-3 rounded-ctrl border border-line bg-surface text-xs text-ink"
            />
            <button
              type="button"
              onClick={handleEncryptedExport}
              className="h-10 px-4 rounded-ctrl bg-deep text-white text-xs font-semibold"
            >
              Download encrypted
            </button>
          </div>
          {encMsg && <p className="text-[11px] text-paid font-medium">{encMsg}</p>}
        </div>
      </section>

      {/* Danger zone */}
      <section className="space-y-3 border-t border-line pt-5">
        <h2 className="font-display text-lg font-bold text-overdue">Reset workspace</h2>
        <button
          type="button"
          onClick={() => {
            if (window.confirm('Clear all local financial records? Export a backup first if you want to keep them.')) {
              resetAllData();
            }
          }}
          className="h-10 px-4 rounded-ctrl border border-overdue/40 bg-overdue-soft text-overdue text-xs font-semibold"
        >
          {data.settings.isSampleData ? 'Clear sample data & start fresh' : 'Clear all local data'}
        </button>
      </section>
    </div>
  );
};
