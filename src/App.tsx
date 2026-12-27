import React, { Suspense, lazy, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudOff,
  Loader2,
  Moon,
  ReceiptText,
  RefreshCw,
  Settings,
  ShoppingBasket,
  ShoppingCart,
  Sun,
} from 'lucide-react';
import { TicketsView } from './components/TicketsView';
import { ThemeProvider } from './context/ThemeContext';
import { TicketProvider, useTickets } from './context/TicketContext';
import { useTheme } from './context/useTheme';
import type { TicketTab } from './types/tickets';
import { SESSION_KEYS, readSessionValue } from './utils/syncCrypto';

const FridgeView = lazy(() =>
  import('./components/FridgeView').then((m) => ({ default: m.FridgeView }))
);
const PricesView = lazy(() =>
  import('./components/PricesView').then((m) => ({ default: m.PricesView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);

const PRIMARY_NAV_ITEMS: {
  id: TicketTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'tickets', label: 'Tickets', shortLabel: 'Tickets', icon: ReceiptText },
  { id: 'fridge', label: 'Lista', shortLabel: 'Lista', icon: ShoppingCart },
  { id: 'prices', label: 'Precios', shortLabel: 'Precios', icon: ShoppingBasket },
];

const MOBILE_NAV_ITEMS = [
  ...PRIMARY_NAV_ITEMS,
  { id: 'settings' as TicketTab, label: 'Ajustes', shortLabel: 'Ajustes', icon: Settings },
];

const ViewFallback: React.FC = () => (
  <div className="py-16 flex items-center justify-center text-[var(--text-dim)] gap-2 text-xs">
    <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-text)]" />
    Cargando vista...
  </div>
);

const MarketShell: React.FC = () => {
  const { state, cloudSyncStatus, syncCloud } = useTickets();
  const { theme, toggleTheme } = useTheme();
  const [tab, setTab] = useState<TicketTab>('tickets');

  const isPaired = Boolean(
    readSessionValue(SESSION_KEYS.syncToken).trim() &&
      readSessionValue(SESSION_KEYS.syncPassphrase).trim()
  );

  const syncLabel =
    cloudSyncStatus === 'syncing'
      ? 'Sync…'
      : cloudSyncStatus === 'synced'
        ? 'Sync OK'
        : cloudSyncStatus === 'error'
          ? 'Error sync'
          : isPaired
            ? 'Sincronizar'
            : 'Local';

  const handleSyncClick = () => {
    if (isPaired) {
      void syncCloud('auto');
    } else {
      setTab('settings');
    }
  };

  const subtitle =
    state.receipts.length > 0
      ? `${state.receipts.length} ${state.receipts.length === 1 ? 'ticket' : 'tickets'} · Tickets, lista y precios`
      : 'Tickets, lista y precios';

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)] flex flex-col">
      {/* Sticky Top Header (estilo Cadence / Personal OS) */}
      <header className="sticky top-0 z-30 bg-[var(--surface)] border-b border-[var(--border)]">
        <div className="max-w-[1360px] mx-auto px-4 py-3 flex items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[var(--radius-sm)] overflow-hidden grid place-items-center shrink-0">
              <img
                src="./icons/icon.svg"
                alt=""
                width={32}
                height={32}
                className="w-full h-full block"
              />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold tracking-tight text-[var(--text)] leading-tight truncate">
                Market
              </div>
              <div className="text-xs text-[var(--text-muted)] leading-tight truncate">
                {subtitle}
              </div>
            </div>
          </div>

          {/* Desktop Center Navigation Tabs */}
          <nav
            className="hidden md:flex items-center gap-1"
            aria-label="Navegación principal"
          >
            {PRIMARY_NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 px-3 min-h-9 rounded-[var(--radius-sm)] text-[13px] border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--active)] text-[var(--accent-text)] border-[var(--active-border)] font-semibold'
                      : 'bg-transparent text-[var(--text-muted)] border-transparent font-medium hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Header Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSyncClick}
              disabled={cloudSyncStatus === 'syncing'}
              title="Estado de sincronización Personal OS"
              className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-[var(--radius-sm)] text-xs font-medium bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text)] hover:border-[var(--border-strong)] transition-colors cursor-pointer disabled:opacity-60"
            >
              {cloudSyncStatus === 'synced' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
              ) : cloudSyncStatus === 'error' ? (
                <AlertCircle className="w-3.5 h-3.5 text-[var(--danger)] shrink-0" />
              ) : !isPaired ? (
                <CloudOff className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
              ) : (
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[var(--accent-text)] shrink-0 ${
                    cloudSyncStatus === 'syncing' ? 'animate-spin' : ''
                  }`}
                />
              )}
              <span className="hidden sm:inline">{syncLabel}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
              title={theme === 'dark' ? 'Tema claro' : 'Tema oscuro'}
              className="w-8 h-8 rounded-[var(--radius-sm)] inline-flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setTab('settings')}
              aria-label="Abrir ajustes"
              aria-current={tab === 'settings' ? 'page' : undefined}
              title="Ajustes"
              className={`w-8 h-8 rounded-[var(--radius-sm)] inline-flex items-center justify-center border transition-colors cursor-pointer ${
                tab === 'settings'
                  ? 'bg-[var(--active)] text-[var(--accent-text)] border-[var(--active-border)]'
                  : 'border-transparent text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-10">
        {tab === 'tickets' && <TicketsView onNavigate={setTab} />}
        {tab === 'fridge' && (
          <Suspense fallback={<ViewFallback />}>
            <FridgeView />
          </Suspense>
        )}
        {tab === 'prices' && (
          <Suspense fallback={<ViewFallback />}>
            <PricesView />
          </Suspense>
        )}
        {tab === 'settings' && (
          <Suspense fallback={<ViewFallback />}>
            <SettingsView />
          </Suspense>
        )}
      </main>

      {/* Mobile Bottom 4-Tab Bar */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--surface)] border-t border-[var(--border)] px-2 pb-[env(safe-area-inset-bottom)]"
        aria-label="Navegación móvil"
      >
        <div className="grid grid-cols-4 h-15">
          {MOBILE_NAV_ITEMS.map(({ id, shortLabel, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active
                    ? 'text-[var(--accent-text)]'
                    : 'text-[var(--text-dim)] hover:text-[var(--text-muted)]'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.25]' : ''}`} />
                <span className="text-[10px] font-semibold">{shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

export function App() {
  return (
    <ThemeProvider>
      <TicketProvider>
        <MarketShell />
      </TicketProvider>
    </ThemeProvider>
  );
}

export default App;
