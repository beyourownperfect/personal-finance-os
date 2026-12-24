import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { verifyPasscode } from '../lib/storage/repository';

/**
 * Auto-lock screen: strictly shows ZERO monetary figures.
 */
export const LockScreen: React.FC = () => {
  const { data, unlockApp, resetAllData } = useFinance();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data.settings.lockHash) {
      unlockApp();
      return;
    }
    setChecking(true);
    setError('');
    const ok = await verifyPasscode(pin, data.settings.lockHash);
    setChecking(false);
    if (ok) {
      setPin('');
      unlockApp();
    } else {
      setError('Incorrect passcode. Please try again.');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-canvas">
      <div className="w-full max-w-sm p-8 rounded-panel border border-line bg-surface text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-deep text-white flex items-center justify-center">
          <Lock className="w-6 h-6" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">Personal Finance OS</h1>
          <p className="text-xs text-muted mt-1">Locked for privacy · Enter your passcode</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="password"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="Passcode"
            autoFocus
            className="w-full h-12 px-4 rounded-ctrl border border-line bg-elevated text-center text-lg tracking-widest text-ink"
          />
          {error && <p className="text-xs text-overdue font-medium">{error}</p>}
          <button
            type="submit"
            disabled={checking || !pin}
            className="w-full h-12 rounded-ctrl bg-water text-white font-semibold text-sm disabled:opacity-50"
          >
            {checking ? 'Checking…' : 'Unlock'}
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            if (window.confirm('Reset local workspace and remove lock? This clears local data unless you have a backup.')) {
              resetAllData();
              unlockApp();
            }
          }}
          className="text-xs text-muted hover:text-overdue underline underline-offset-2"
        >
          Forgot passcode? Reset workspace
        </button>
      </div>
    </div>
  );
};
