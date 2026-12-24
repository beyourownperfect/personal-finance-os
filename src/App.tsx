import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarClock,
  Eye,
  EyeOff,
  FileText,
  History,
  Home,
  Lock,
  Menu,
  Moon,
  Plus,
  ReceiptIndianRupee,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import {
  FinanceProvider,
  useFinance,
  type NavTab,
} from './context/FinanceContext';
import { getModuleVisibility } from './lib/finance/engine';
import { formatTimestampLocal } from './lib/dates';
import { formatMoney } from './lib/finance/money';
import { ToastBar, Sheet } from './components/ui/Primitives';
import { RecordPaymentSheet } from './components/modals/RecordPaymentSheet';
import { AddRecordSheet } from './components/modals/AddRecordSheet';
import { FirstRunView } from './pages/FirstRunView';
import { LockScreen } from './pages/LockScreen';
import { HomeView } from './pages/HomeView';
import { DueView } from './pages/DueView';
import { DebtsView } from './pages/DebtsView';
import { AccountsView, AccountDetailView } from './pages/AccountsView';
import { CashFlowView } from './pages/CashFlowView';
import { LoanDetailView } from './pages/LoanDetailView';
import { CreditCardDetailView, PayLaterDetailView } from './pages/CardAndPayLaterViews';
import { WhatIfLabView } from './pages/WhatIfLabView';
import { AnalyticsView } from './pages/AnalyticsView';
import { ForecastView } from './pages/ForecastView';
import { MonthlyReportView } from './pages/MonthlyReportView';
import { DocumentsView, HistoryView, SettingsView, SyncCentreView } from './pages/UtilityViews';

const GlobalSearchModal: React.FC = () => {
  const { data, searchOpen, setSearchOpen, setOverlay, openRecordPayment } = useFinance();
  const [q, setQ] = useState('');

  useEffect(() => {
    if (searchOpen) setQ('');
  }, [searchOpen]);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    const out: { label: string; sub: string; amt?: string; action: () => void }[] = [];
    for (const l of data.loans) {
      if (!term || l.name.toLowerCase().includes(term) || l.lender.toLowerCase().includes(term)) {
        out.push({
          label: l.name,
          sub: `Loan · ${l.lender}${l.status === 'closed' ? ' (closed)' : ''}`,
          amt: l.currentOutstanding,
          action: () => setOverlay({ type: 'loan_detail', id: l.id }),
        });
      }
    }
    for (const c of data.creditCards) {
      if (!term || c.name.toLowerCase().includes(term) || c.bankName.toLowerCase().includes(term)) {
        out.push({
          label: c.name,
          sub: `Credit card · ${c.bankName}`,
          amt: c.totalOutstanding,
          action: () => setOverlay({ type: 'card_detail', id: c.id }),
        });
      }
    }
    for (const pl of data.payLater) {
      if (!term || pl.provider.toLowerCase().includes(term)) {
        out.push({
          label: pl.provider,
          sub: 'Pay later',
          amt: pl.totalOutstanding,
          action: () => setOverlay({ type: 'paylater_detail', id: pl.id }),
        });
      }
    }
    for (const a of data.accounts) {
      if (!term || a.name.toLowerCase().includes(term) || a.bankName.toLowerCase().includes(term)) {
        out.push({
          label: a.name,
          sub: `Account · ${a.bankName}`,
          amt: a.balance,
          action: () => setOverlay({ type: 'account_detail', id: a.id }),
        });
      }
    }
    return out.slice(0, 10);
  }, [data, q, setOverlay]);

  return (
    <Sheet open={searchOpen} onClose={() => setSearchOpen(false)} title="Jump to anything">
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search loans, cards, accounts..."
            className="w-full h-11 pl-9 pr-3 rounded-ctrl border border-line bg-elevated text-sm text-ink"
          />
        </div>
        <div className="divide-y divide-line">
          {results.map((r, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                r.action();
                setSearchOpen(false);
              }}
              className="w-full flex items-center justify-between py-3 px-1 text-left hover:bg-elevated/60 rounded"
            >
              <div>
                <span className="block text-sm font-medium text-ink">{r.label}</span>
                <span className="block text-xs text-muted">{r.sub}</span>
              </div>
              {r.amt && (
                <span className="text-sm font-semibold tabular-nums text-ink">
                  {formatMoney(r.amt, { currency: data.settings.currency, locale: data.settings.locale, privacy: data.settings.privacyMode })}
                </span>
              )}
            </button>
          ))}
          {results.length === 0 && <p className="text-xs text-muted py-6 text-center">No matches.</p>}
        </div>
        <button
          type="button"
          onClick={() => {
            setSearchOpen(false);
            openRecordPayment();
          }}
          className="w-full h-10 rounded-ctrl bg-water-soft text-water text-xs font-semibold"
        >
          Shortcut: Press P anywhere to record a payment
        </button>
      </div>
    </Sheet>
  );
};

const AppShell: React.FC = () => {
  const {
    data,
    hydrated,
    isLocked,
    lockApp,
    syncState,
    toast,
    dismissToast,
    tab,
    setTab,
    moneySub,
    setMoneySub,
    analyticsSub,
    setAnalyticsSub,
    overlay,
    setOverlay,
    openAddModal,
    setSearchOpen,
    updateSettings,
    resetAllData,
  } = useFinance();

  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const vis = useMemo(() => getModuleVisibility(data), [data]);

  // Adaptive navigation tabs: hide ANY tab with no underlying records!
  const navTabs = useMemo(() => {
    const items: { id: NavTab; label: string; icon: React.ReactNode }[] = [
      { id: 'home', label: 'Home', icon: <Home className="w-4 h-4" /> },
    ];
    if (vis.hasDue) items.push({ id: 'due', label: 'Due', icon: <CalendarClock className="w-4 h-4" /> });
    if (vis.hasDebts) items.push({ id: 'debts', label: 'Debts', icon: <ReceiptIndianRupee className="w-4 h-4" /> });
    if (vis.hasMoney) items.push({ id: 'money', label: 'Money', icon: <Wallet className="w-4 h-4" /> });
    if (vis.hasAnalytics) items.push({ id: 'analytics', label: 'Analytics', icon: <BarChart3 className="w-4 h-4" /> });
    return items;
  }, [vis]);

  const privacy = data.settings.privacyMode;
  const isDark =
    data.settings.theme === 'dark' ||
    (data.settings.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches);

  const syncLabel =
    syncState === 'saved'
      ? 'Saved'
      : syncState === 'local'
        ? 'On device'
        : syncState === 'waiting'
          ? 'Syncing'
          : 'Needs attention';

  const pageTitle = overlay
    ? ''
    : tab === 'home'
      ? 'Overview'
      : tab === 'due'
        ? 'Due'
        : tab === 'debts'
          ? 'Debts'
          : tab === 'money'
            ? 'Money'
            : 'Analytics';

  if (!hydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas">
        <div className="w-10 h-10 rounded-xl bg-deep animate-pulse" />
      </div>
    );
  }

  if (isLocked) return <LockScreen />;

  const activeContent = (() => {
    if (overlay) {
      if (overlay.type === 'loan_detail') return <LoanDetailView loanId={overlay.id} />;
      if (overlay.type === 'card_detail') return <CreditCardDetailView cardId={overlay.id} />;
      if (overlay.type === 'paylater_detail') return <PayLaterDetailView payLaterId={overlay.id} />;
      if (overlay.type === 'account_detail') return <AccountDetailView accountId={overlay.id} />;
      if (overlay.type === 'what_if') return <WhatIfLabView initialLoanId={overlay.loanId} />;
      if (overlay.type === 'history') return <HistoryView />;
      if (overlay.type === 'documents') return <DocumentsView />;
      if (overlay.type === 'sync') return <SyncCentreView />;
      if (overlay.type === 'settings') return <SettingsView />;
    }
    if (!vis.hasAnyData) return <FirstRunView />;
    if (tab === 'due' && vis.hasDue) return <DueView />;
    if (tab === 'debts' && vis.hasDebts) return <DebtsView />;
    if (tab === 'money' && vis.hasMoney) {
      return moneySub === 'cashflow' && vis.hasCashFlow ? <CashFlowView /> : <AccountsView />;
    }
    if (tab === 'analytics' && vis.hasAnalytics) {
      if (analyticsSub === 'forecast') return <ForecastView />;
      if (analyticsSub === 'reports') return <MonthlyReportView />;
      return <AnalyticsView />;
    }
    return <HomeView />;
  })();

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      {/* Data baseline notice banner */}
      {data.settings.isSampleData && !data.settings.sampleBannerDismissed && (
        <div className="bg-deep text-white text-xs px-4 py-2 flex flex-wrap items-center justify-between gap-2 no-print">
          <span>
            <strong>Sample data mode:</strong> Exploring Personal Finance OS with realistic INR demo records.
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Clear sample data and start with a clean workspace?')) resetAllData();
              }}
              className="underline underline-offset-2 font-semibold"
            >
              Clear &amp; start fresh
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ sampleBannerDismissed: true })}
              aria-label="Dismiss banner"
              className="opacity-80 hover:opacity-100"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      {!data.settings.isSampleData && data.version >= 6 && !data.settings.sampleBannerDismissed && (
        <div className="bg-deep text-white text-xs px-4 py-2 flex flex-wrap items-center justify-between gap-2 no-print">
          <span>
            <strong>Day Zero: 28 Dec 2026</strong> — Clean slate for 2027 analytics. Full 2026 payments &amp; closed loans are archived in <code>archives/2026-BASELINE-SUMMARY.md</code>.
          </span>
          <button
            type="button"
            onClick={() => updateSettings({ sampleBannerDismissed: true })}
            aria-label="Dismiss banner"
            className="opacity-80 hover:opacity-100 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* STICKY 64px TOP BAR (zero sidebar at every viewport size!) */}
      <header className="sticky top-0 z-30 h-16 bg-surface/95 backdrop-blur border-b border-line no-print">
        <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          {/* Brand left */}
          <button
            type="button"
            onClick={() => {
              setOverlay(null);
              setTab('home');
            }}
            className="flex items-center gap-2.5 shrink-0"
          >
            <span className="w-8 h-8 rounded-[9px] bg-deep flex items-center justify-center shrink-0">
              <svg viewBox="0 0 64 64" className="w-5 h-5" fill="none">
                <path d="M8 38 C20 30, 32 30, 42 36 C50 41, 56 40, 60 34 L60 54 L8 54 Z" fill="#6278FF" />
                <circle cx="44" cy="21" r="7" fill="#F6AA1C" />
              </svg>
            </span>
            <span className="font-display font-bold text-base tracking-tight text-ink hidden sm:inline">
              Finance OS
            </span>
          </button>

          {/* Center Tabs — Tablet & Desktop (hidden on phone <640px) */}
          {vis.hasAnyData && (
            <nav aria-label="Primary" className="hidden sm:flex items-center gap-0.5 lg:gap-1 h-full min-w-0">
              {navTabs.map((t) => {
                const active = !overlay && tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setOverlay(null);
                      setTab(t.id);
                    }}
                    className={`relative h-full px-2 md:px-2.5 lg:px-4 inline-flex items-center gap-1.5 text-xs md:text-sm font-semibold whitespace-nowrap transition ${
                      active ? 'text-water' : 'text-muted hover:text-ink'
                    }`}
                  >
                    <span className="hidden xl:inline">{t.icon}</span>
                    <span>{t.label}</span>
                    {active && <span className="absolute bottom-0 left-2 right-2 lg:left-3 lg:right-3 h-[2.5px] rounded-t bg-water" />}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Right actions */}
          <div className="flex items-center gap-1 sm:gap-1.5 lg:gap-2 shrink-0">
            {/* Sync pill */}
            <button
              type="button"
              onClick={() => setOverlay({ type: 'sync' })}
              title={`Sync status: ${syncLabel}`}
              className={`h-8 px-2 lg:px-2.5 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 ${
                syncState === 'saved'
                  ? 'border-paid/30 bg-paid-soft text-paid'
                  : syncState === 'attention'
                    ? 'border-overdue/30 bg-overdue-soft text-overdue'
                    : 'border-line bg-elevated text-muted'
              }`}
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{
                  backgroundColor:
                    syncState === 'saved' ? 'var(--paid)' : syncState === 'attention' ? 'var(--overdue)' : 'var(--sun)',
                }}
              />
              <span className="hidden xl:inline">{syncLabel}</span>
            </button>

            {/* Search */}
            {vis.hasAnyData && (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Search"
                title="Search (/)"
                className="w-9 h-9 rounded-ctrl border border-line bg-surface inline-flex items-center justify-center text-muted hover:text-ink hover:bg-elevated shrink-0"
              >
                <Search className="w-4 h-4" />
              </button>
            )}

            {/* Privacy Eye */}
            <button
              type="button"
              onClick={() => updateSettings({ privacyMode: !privacy })}
              aria-label={privacy ? 'Show amounts' : 'Mask amounts'}
              title={privacy ? 'Privacy mode on — click to reveal' : 'Privacy mode — mask amounts'}
              className={`w-9 h-9 rounded-ctrl border inline-flex items-center justify-center shrink-0 transition ${
                privacy
                  ? 'border-water bg-water-soft text-water'
                  : 'border-line bg-surface text-muted hover:text-ink hover:bg-elevated'
              }`}
            >
              {privacy ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>

            {/* Theme toggle (in header on lg+, also in menu on smaller screens) */}
            <button
              type="button"
              onClick={() => updateSettings({ theme: isDark ? 'light' : 'dark' })}
              aria-label="Toggle theme"
              className="hidden lg:inline-flex w-9 h-9 rounded-ctrl border border-line bg-surface items-center justify-center text-muted hover:text-ink hover:bg-elevated shrink-0"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* + Add CTA */}
            <button
              type="button"
              onClick={() => openAddModal('menu')}
              title="Add record (N)"
              className="h-9 px-2.5 lg:px-3 rounded-ctrl bg-water text-white text-xs font-semibold inline-flex items-center gap-1 hover:opacity-90 shrink-0 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden md:inline">Add</span>
            </button>

            {/* Profile / Menu dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Account menu"
                className="w-9 h-9 rounded-ctrl border border-line bg-elevated inline-flex items-center justify-center text-ink hover:border-water"
              >
                <Menu className="w-4 h-4" />
              </button>
              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                  <div className="absolute right-0 mt-2 w-52 rounded-panel border border-line bg-surface py-1.5 z-50 shadow-sm animate-fade text-sm">
                    <button type="button" onClick={() => { setOverlay({ type: 'history' }); setMenuOpen(false); }} className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-elevated text-ink text-left">
                      <History className="w-4 h-4 text-muted" /> History &amp; Audit
                    </button>
                    <button type="button" onClick={() => { setOverlay({ type: 'documents' }); setMenuOpen(false); }} className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-elevated text-ink text-left">
                      <FileText className="w-4 h-4 text-muted" /> Documents
                    </button>
                    <button type="button" onClick={() => { setOverlay({ type: 'sync' }); setMenuOpen(false); }} className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-elevated text-ink text-left">
                      <RefreshCw className="w-4 h-4 text-muted" /> Sync centre
                    </button>
                    <button type="button" onClick={() => { setOverlay({ type: 'settings' }); setMenuOpen(false); }} className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-elevated text-ink text-left">
                      <Settings className="w-4 h-4 text-muted" /> Settings
                    </button>
                    <button type="button" onClick={() => { updateSettings({ theme: isDark ? 'light' : 'dark' }); setMenuOpen(false); }} className="lg:hidden w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-elevated text-ink text-left border-t border-line mt-1 pt-2.5">
                      {isDark ? <Sun className="w-4 h-4 text-muted" /> : <Moon className="w-4 h-4 text-muted" />}
                      {isDark ? 'Light theme' : 'Dark theme'}
                    </button>
                    {data.settings.lockEnabled && (
                      <button type="button" onClick={() => { lockApp(); setMenuOpen(false); }} className="w-full px-3.5 py-2.5 flex items-center gap-2.5 hover:bg-elevated text-overdue text-left border-t border-line mt-1 pt-2.5">
                        <Lock className="w-4 h-4" /> Lock app
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 pt-5 pb-24 sm:pb-10">
        {/* Page Header + Sub-tabs row */}
        {vis.hasAnyData && !overlay && (
          <div className="mb-5 no-print">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-ink">{pageTitle}</h1>
              {data.settings.lastSyncedAt && (
                <span className="text-[11px] text-muted">
                  Updated {formatTimestampLocal(data.settings.lastSyncedAt, data.settings.timezone)}
                </span>
              )}
            </div>

            {tab === 'money' && (
              <div className="flex gap-5 border-b border-line mt-3 text-sm">
                {vis.hasAccounts && (
                  <button
                    type="button"
                    onClick={() => setMoneySub('accounts')}
                    className={`pb-2 font-semibold border-b-2 -mb-px transition ${moneySub === 'accounts' ? 'border-water text-water' : 'border-transparent text-muted hover:text-ink'}`}
                  >
                    Accounts
                  </button>
                )}
                {vis.hasCashFlow && (
                  <button
                    type="button"
                    onClick={() => setMoneySub('cashflow')}
                    className={`pb-2 font-semibold border-b-2 -mb-px transition ${moneySub === 'cashflow' ? 'border-water text-water' : 'border-transparent text-muted hover:text-ink'}`}
                  >
                    Cash flow
                  </button>
                )}
              </div>
            )}

            {tab === 'analytics' && (
              <div className="flex gap-5 border-b border-line mt-3 text-sm">
                {([
                  { id: 'charts', label: 'Charts' },
                  { id: 'forecast', label: 'Forecast' },
                  { id: 'reports', label: 'Reports' },
                ] as const).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setAnalyticsSub(s.id)}
                    className={`pb-2 font-semibold border-b-2 -mb-px transition ${analyticsSub === s.id ? 'border-water text-water' : 'border-transparent text-muted hover:text-ink'}`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {activeContent}
      </main>

      {/* PHONE BOTTOM BAR (<600px) */}
      {vis.hasAnyData && (
        <nav
          aria-label="Mobile navigation"
          className="sm:hidden fixed bottom-0 left-0 right-0 z-30 bg-surface border-t border-line pb-safe no-print"
        >
          <div className="grid grid-cols-5 h-16 items-center">
            <button
              type="button"
              onClick={() => { setOverlay(null); setTab('home'); }}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${!overlay && tab === 'home' ? 'text-water' : 'text-muted'}`}
            >
              <Home className="w-5 h-5" />
              Home
            </button>
            <button
              type="button"
              disabled={!vis.hasDue}
              onClick={() => { setOverlay(null); setTab('due'); }}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold disabled:opacity-30 ${!overlay && tab === 'due' ? 'text-water' : 'text-muted'}`}
            >
              <CalendarClock className="w-5 h-5" />
              Due
            </button>
            <button
              type="button"
              onClick={() => openAddModal('menu')}
              aria-label="Add record"
              className="mx-auto w-11 h-11 rounded-full bg-water text-white inline-flex items-center justify-center shadow-sm active:scale-95 transition"
            >
              <Plus className="w-6 h-6" />
            </button>
            <button
              type="button"
              disabled={!vis.hasDebts}
              onClick={() => { setOverlay(null); setTab('debts'); }}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold disabled:opacity-30 ${!overlay && tab === 'debts' ? 'text-water' : 'text-muted'}`}
            >
              <ReceiptIndianRupee className="w-5 h-5" />
              Debts
            </button>
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${moreOpen ? 'text-water' : 'text-muted'}`}
            >
              <Menu className="w-5 h-5" />
              More
            </button>
          </div>
        </nav>
      )}

      {/* Mobile "More" Drawer */}
      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
        <div className="space-y-1">
          {vis.hasMoney && (
            <button type="button" onClick={() => { setOverlay(null); setTab('money'); setMoreOpen(false); }} className="w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-ink rounded-ctrl hover:bg-elevated">
              <Wallet className="w-4 h-4 text-water" /> Money (Accounts &amp; Cash flow)
            </button>
          )}
          {vis.hasAnalytics && (
            <button type="button" onClick={() => { setOverlay(null); setTab('analytics'); setMoreOpen(false); }} className="w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-ink rounded-ctrl hover:bg-elevated">
              <BarChart3 className="w-4 h-4 text-water" /> Analytics, Forecast &amp; Reports
            </button>
          )}
          <button type="button" onClick={() => { setOverlay({ type: 'history' }); setMoreOpen(false); }} className="w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-ink rounded-ctrl hover:bg-elevated">
            <History className="w-4 h-4 text-muted" /> History &amp; Audit
          </button>
          <button type="button" onClick={() => { setOverlay({ type: 'documents' }); setMoreOpen(false); }} className="w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-ink rounded-ctrl hover:bg-elevated">
            <FileText className="w-4 h-4 text-muted" /> Documents
          </button>
          <button type="button" onClick={() => { setOverlay({ type: 'sync' }); setMoreOpen(false); }} className="w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-ink rounded-ctrl hover:bg-elevated">
            <RefreshCw className="w-4 h-4 text-muted" /> Sync centre
          </button>
          <button type="button" onClick={() => { setOverlay({ type: 'settings' }); setMoreOpen(false); }} className="w-full py-3 px-2 flex items-center gap-3 text-sm font-medium text-ink rounded-ctrl hover:bg-elevated">
            <Settings className="w-4 h-4 text-muted" /> Settings
          </button>
        </div>
      </Sheet>

      {/* Modals & Toasts */}
      <RecordPaymentSheet />
      <AddRecordSheet />
      <GlobalSearchModal />
      <ToastBar toast={toast} onDismiss={dismissToast} />
    </div>
  );
};

export function App() {
  return (
    <FinanceProvider>
      <AppShell />
    </FinanceProvider>
  );
}

export default App;
