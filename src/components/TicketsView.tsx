import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Edit3,
  Loader2,
  ScanLine,
  Search,
  Trash2,
} from 'lucide-react';
import { useTickets } from '../context/TicketContext';
import type { ReceiptRecord, TicketTab } from '../types/tickets';
import {
  computeSummaryByMonth,
  formatEUR,
  formatMonthLabel,
  formatShortDate,
  shiftMonth,
  toYearMonth,
} from '../utils/format';

const ScanView = lazy(() =>
  import('./ScanView').then((m) => ({ default: m.ScanView }))
);

interface TicketsViewProps {
  onNavigate: (tab: TicketTab) => void;
}

export const TicketsView: React.FC<TicketsViewProps> = ({ onNavigate }) => {
  const { state, deleteReceipt } = useTickets();
  const [selectedMonth, setSelectedMonth] = useState(() => toYearMonth());
  const [scope, setScope] = useState<'month' | 'all'>('month');
  const [merchantFilter, setMerchantFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showScanner, setShowScanner] = useState(false);
  const [editingReceipt, setEditingReceipt] = useState<ReceiptRecord | null>(null);

  const monthlySummary = useMemo(() => {
    const map = computeSummaryByMonth(state.receipts);
    return map[selectedMonth] ?? null;
  }, [state.receipts, selectedMonth]);

  const scopedReceipts = useMemo(
    () =>
      state.receipts.filter((rec) =>
        scope === 'month' ? rec.date.startsWith(selectedMonth) : true
      ),
    [state.receipts, scope, selectedMonth]
  );

  const merchantsInScope = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of scopedReceipts) {
      counts.set(r.merchant, (counts.get(r.merchant) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [scopedReceipts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedReceipts
      .filter((rec) => {
        if (merchantFilter !== 'ALL' && rec.merchant !== merchantFilter) return false;
        if (!q) return true;
        if (rec.merchant.toLowerCase().includes(q)) return true;
        return rec.items.some((it) => it.name.toLowerCase().includes(q));
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [scopedReceipts, merchantFilter, query]);

  const openScanner = (rec?: ReceiptRecord) => {
    setEditingReceipt(rec ?? null);
    setShowScanner(true);
  };

  const closeScanner = () => {
    setShowScanner(false);
    setEditingReceipt(null);
  };

  if (showScanner) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={closeScanner}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-2)] text-xs font-semibold text-[var(--text)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[var(--accent-text)]" />
            Volver a tickets
          </button>
          <span className="text-xs text-[var(--text-dim)]">
            {editingReceipt ? `Editando · ${editingReceipt.merchant}` : 'Nuevo ticket'}
          </span>
        </div>

        <Suspense
          fallback={
            <div className="py-16 flex items-center justify-center text-[var(--text-dim)] gap-2 text-xs">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-text)]" />
              Cargando escáner...
            </div>
          }
        >
          <ScanView
            editingReceipt={editingReceipt}
            onNavigate={(target) => {
              closeScanner();
              if (target !== 'tickets') onNavigate(target);
            }}
          />
        </Suspense>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Barra superior compacta en 1 fila: Mes + Mes/Todo + Escanear */}
      <div className="flex items-center justify-between gap-1.5 sm:gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {scope === 'month' && (
            <div className="flex items-center gap-0.5 sm:gap-1 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-1 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setSelectedMonth(shiftMonth(selectedMonth, -1));
                  setMerchantFilter('ALL');
                }}
                className="w-7 h-7 rounded-[var(--radius-sm)] inline-flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] transition-colors cursor-pointer shrink-0"
                aria-label="Mes anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="min-w-[82px] sm:min-w-[110px] text-center text-xs sm:text-sm font-semibold text-[var(--text)] capitalize truncate px-1">
                {formatMonthLabel(selectedMonth)}
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedMonth(shiftMonth(selectedMonth, 1));
                  setMerchantFilter('ALL');
                }}
                className="w-7 h-7 rounded-[var(--radius-sm)] inline-flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] transition-colors cursor-pointer shrink-0"
                aria-label="Mes siguiente"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="inline-flex rounded-[var(--radius)] bg-[var(--surface)] border border-[var(--border)] p-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setScope('month');
                setMerchantFilter('ALL');
              }}
              className={`px-2.5 h-7 rounded-[var(--radius-sm)] text-xs font-semibold transition-colors cursor-pointer ${
                scope === 'month'
                  ? 'bg-[var(--active)] text-[var(--accent-text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              Mes
            </button>
            <button
              type="button"
              onClick={() => {
                setScope('all');
                setMerchantFilter('ALL');
              }}
              className={`px-2.5 h-7 rounded-[var(--radius-sm)] text-xs font-semibold transition-colors cursor-pointer ${
                scope === 'all'
                  ? 'bg-[var(--active)] text-[var(--accent-text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              Todo
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => openScanner()}
          className="inline-flex items-center gap-1.5 h-9 rounded-[var(--radius)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] px-3 sm:px-3.5 text-xs sm:text-sm font-semibold text-[var(--on-accent)] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
        >
          <ScanLine className="w-4 h-4" />
          Escanear
        </button>
      </div>

      {/* T1=A: Resumen compacto en 2 bloques (Total mes + Desglose Comida/Hogar/Higiene) */}
      {scope === 'month' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)] overflow-hidden tabular-nums">
          <div className="p-3.5 flex items-center justify-between gap-2">
            <div>
              <span className="text-[11px] text-[var(--text-dim)]">Total mes</span>
              <p className="text-xl font-bold text-[var(--accent-text)] mt-0.5">
                {formatEUR(monthlySummary?.total ?? 0)}
              </p>
            </div>
            <span className="text-xs text-[var(--text-muted)]">
              {monthlySummary?.receiptCount ?? 0}{' '}
              {(monthlySummary?.receiptCount ?? 0) === 1 ? 'compra' : 'compras'}
            </span>
          </div>

          <div className="p-3.5 grid grid-cols-3 gap-2">
            <div>
              <span className="text-[11px] text-[var(--text-dim)] block">Comida</span>
              <span className="text-sm font-bold text-[var(--text)]">
                {formatEUR(monthlySummary?.foodTotal ?? 0)}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-[var(--text-dim)] block">Hogar</span>
              <span className="text-sm font-bold text-[var(--text)]">
                {formatEUR(monthlySummary?.householdTotal ?? 0)}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-[var(--text-dim)] block">Higiene</span>
              <span className="text-sm font-bold text-[var(--text)]">
                {formatEUR(monthlySummary?.hygieneTotal ?? 0)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* T4=A: Buscador + chips rápidos por supermercado (solo si hay 2+ tiendas) */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--text-dim)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por supermercado o producto..."
            className="w-full h-10 rounded-[var(--radius)] bg-[var(--surface)] border border-[var(--border)] pl-10 pr-4 text-sm text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--accent)]"
          />
        </div>

        {merchantsInScope.length >= 2 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMerchantFilter('ALL')}
              className={`px-2.5 h-7 rounded-[var(--radius-sm)] border text-xs font-medium transition-colors cursor-pointer ${
                merchantFilter === 'ALL'
                  ? 'bg-[var(--active)] border-[var(--active-border)] text-[var(--accent-text)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              Todos ({scopedReceipts.length})
            </button>
            {merchantsInScope.map(([name, count]) => (
              <button
                key={name}
                type="button"
                onClick={() => setMerchantFilter(name)}
                className={`px-2.5 h-7 rounded-[var(--radius-sm)] border text-xs font-medium transition-colors cursor-pointer ${
                  merchantFilter === name
                    ? 'bg-[var(--active)] border-[var(--active-border)] text-[var(--accent-text)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
                }`}
              >
                {name} ({count})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Lista de tickets */}
      <div className="rounded-[var(--radius-lg)] bg-[var(--surface)] border border-[var(--border)] divide-y divide-[var(--border)] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-2.5">
            <p className="text-sm text-[var(--text-muted)]">No hay tickets en esta vista.</p>
            <button
              type="button"
              onClick={() => openScanner()}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[var(--radius)] bg-[var(--active)] border border-[var(--active-border)] text-[var(--accent-text)] text-xs font-semibold cursor-pointer"
            >
              <ScanLine className="w-3.5 h-3.5" />
              Escanear ticket
            </button>
          </div>
        ) : (
          filtered.map((rec) => {
            const isOpen = expandedId === rec.id;
            return (
              <div key={rec.id} className="p-3.5 sm:p-4">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : rec.id)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="font-semibold text-sm sm:text-base text-[var(--text)] truncate">
                      {rec.merchant}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
                      {formatShortDate(rec.date)} · {rec.items.length} producto(s)
                    </p>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-sm sm:text-base font-bold text-[var(--accent-text)] tabular-nums mr-1">
                      {formatEUR(rec.total)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : rec.id)}
                      className="w-8 h-8 rounded-[var(--radius-sm)] inline-flex items-center justify-center bg-[var(--surface-2)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                      aria-label={isOpen ? 'Plegar ticket' : 'Ver productos'}
                    >
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openScanner(rec)}
                      className="w-8 h-8 rounded-[var(--radius-sm)] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
                      title="Editar ticket"
                      aria-label="Editar ticket"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteReceipt(rec.id)}
                      className="w-8 h-8 rounded-[var(--radius-sm)] inline-flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
                      title="Eliminar ticket"
                      aria-label="Eliminar ticket"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* T5=B: Ultra limpio, solo cantidad × producto y total */}
                {isOpen && (
                  <div className="mt-3 pt-1 border-t border-[var(--border)] bg-[var(--bg)]/60 rounded-[var(--radius)] px-3 py-1 divide-y divide-[var(--border)] text-xs">
                    {rec.items.map((it) => (
                      <div key={it.id} className="py-1.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[var(--text-dim)] tabular-nums shrink-0">
                            {it.quantity}×
                          </span>
                          <span className="text-[var(--text)] truncate">{it.name}</span>
                        </div>
                        <span className="font-semibold text-[var(--text)] tabular-nums shrink-0">
                          {formatEUR(it.totalPrice)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
