import React, { Suspense, lazy, useEffect, useState } from 'react';
import {
  Cloud,
  Download,
  Loader2,
  Moon,
  ReceiptText,
  Refrigerator,
  Settings,
  ShoppingBasket,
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

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const NAV_ITEMS: {
  id: TicketTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'tickets', label: 'Tickets', shortLabel: 'Tickets', icon: ReceiptText },
  { id: 'fridge', label: 'Nevera y Lista', shortLabel: 'Lista/Frío', icon: Refrigerator },
  { id: 'prices', label: 'Precios', shortLabel: 'Precios', icon: ShoppingBasket },
  { id: 'settings', label: 'Ajustes', shortLabel: 'Ajustes', icon: Settings },
];

const ViewFallback: React.FC = () => (
  <div className="py-16 flex items-center justify-center text-[var(--text-dim)] gap-2 text-xs">
    <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-text)]" />
    Cargando vista...
  </div>
);

const CestoShell: React.FC = () => {
  const { state, cloudSyncStatus } = useTickets();
  const { theme, toggleTheme } = useTheme();
  const [tab, setTab] = useState<TicketTab>('tickets');
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') setInstallPrompt(null);
  };

  const hasCloudSync = Boolean(
    state.settings.autoCloudSync &&
      readSessionValue(SESSION_KEYS.syncToken).trim() &&
      readSessionValue(SESSION_KEYS.syncPassphrase).trim()
  );

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 border-r border-[var(--border)] bg-[var(--surface)] px-3.5 py-5 z-30">
        <div className="flex items-center justify-between gap-2 px-1.5 mb-7">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="./cesto-cart-192.png?v=2"
              alt="Cesto"
              className="w-8 h-8 rounded-[var(--radius-sm)] shrink-0"
            />
            <div className="min-w-0">
              <span className="block font-bold text-base tracking-tight text-[var(--text)] leading-none">
                Cesto
              </span>
              <span className="block text-[11px] text-[var(--text-dim)] mt-0.5 truncate">
                Tickets y precios
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="w-8 h-8 rounded-[var(--radius-sm)] inline-flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] transition-colors cursor-pointer shrink-0"
            title={theme === 'dark' ? 'Cambiar a modo claro beige' : 'Cambiar a modo oscuro'}
            aria-label="Cambiar tema"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <nav className="space-y-1 flex-1" aria-label="Navegación principal">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`w-full flex items-center gap-3 px-3 h-10 rounded-[var(--radius)] text-sm font-semibold transition-colors cursor-pointer border ${
                  active
                    ? 'bg-[var(--active)] text-[var(--accent-text)] border-[var(--active-border)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {label}
              </button>
            );
          })}
        </nav>

        <div className="pt-3.5 border-t border-[var(--border)] space-y-2">
          {installPrompt && (
            <button
              type="button"
              onClick={handleInstall}
              className="w-full flex items-center justify-center gap-2 h-9 px-3 rounded-[var(--radius)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] text-xs font-semibold cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Instalar App
            </button>
          )}
          {hasCloudSync && (
            <div className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--text-dim)] pt-0.5">
              <Cloud
                className={`w-3.5 h-3.5 ${
                  cloudSyncStatus === 'synced'
                    ? 'text-[var(--accent-text)]'
                    : cloudSyncStatus === 'syncing'
                    ? 'text-[var(--accent-text)] animate-pulse'
                    : 'text-[var(--text-dim)]'
                }`}
              />
              <span>
                {cloudSyncStatus === 'syncing'
                  ? 'Sincronizando...'
                  : cloudSyncStatus === 'synced'
                  ? 'Personal OS al día'
                  : 'Sync activo'}
              </span>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 md:pl-60 flex flex-col min-w-0">
        {/* Mobile Header */}
        <header className="md:hidden sticky top-0 z-30 bg-[var(--bg)]/95 backdrop-blur-md border-b border-[var(--border)] px-4 h-13 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img
              src="./cesto-cart-192.png?v=2"
              alt="Cesto"
              className="w-7 h-7 rounded-[var(--radius-sm)]"
            />
            <span className="font-bold text-base tracking-tight text-[var(--text)]">Cesto</span>
            {hasCloudSync && (
              <Cloud
                className={`w-3.5 h-3.5 ${
                  cloudSyncStatus === 'syncing'
                    ? 'text-[var(--accent-text)] animate-pulse'
                    : 'text-[var(--accent-text)]'
                }`}
              />
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {installPrompt && (
              <button
                type="button"
                onClick={handleInstall}
                className="inline-flex items-center gap-1 px-2.5 h-8 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--on-accent)] text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Instalar
              </button>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              className="w-8 h-8 rounded-[var(--radius-sm)] inline-flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
              aria-label="Cambiar tema"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-4 sm:py-6 pb-24 md:pb-10">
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
              <SettingsView canInstallPWA={Boolean(installPrompt)} onInstallPWA={handleInstall} />
            </Suspense>
          )}
        </main>
      </div>

      {/* Mobile Bottom 4-Tab Bar */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--surface)]/95 backdrop-blur-md border-t border-[var(--border)] px-2 pb-[env(safe-area-inset-bottom)]"
        aria-label="Navegación móvil"
      >
        <div className="grid grid-cols-4 h-15">
          {NAV_ITEMS.map(({ id, shortLabel, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active ? 'text-[var(--accent-text)]' : 'text-[var(--text-dim)] hover:text-[var(--text-muted)]'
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
        <CestoShell />
      </TicketProvider>
    </ThemeProvider>
  );
}

export default App;
