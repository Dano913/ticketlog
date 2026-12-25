import React, { Suspense, lazy, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Edit3,
  Image as ImageIcon,
  Loader2,
  Search,
  Trash2,
  X,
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
import { ReceiptImageModal } from './ReceiptImageModal';

const ScanView = lazy(() =>
  import('./ScanView').then((m) => ({ default: m.ScanView }))
);

interface TicketsViewProps {
  onNavigate: (tab: TicketTab) => void;
}

export const TicketsView: React.FC<TicketsViewProps> = ({ onNavigate }) => {
  const { state, deleteReceipt, receiptImageIds } = useTickets();
  const [selectedMonth, setSelectedMonth] = useState(() => toYearMonth());
  const [scope, setScope] = useState<'month' | 'all'>('month');
  const [merchantFilter, setMerchantFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingReceipt, setEditingReceipt] = useState<ReceiptRecord | null>(null);
  const [viewingPhotoReceipt, setViewingPhotoReceipt] = useState<ReceiptRecord | null>(null);
  const scannerRef = useRef<HTMLDivElement>(null);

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

  const startEdit = (rec: ReceiptRecord) => {
    setEditingReceipt(rec);
    window.setTimeout(() => {
      scannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  return (
    <div className="space-y-4">
      {/* Barra superior compacta: Mes + Mes/Todo */}
      <div className="flex items-center justify-between gap-2">
        {scope === 'month' ? (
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
            <span className="min-w-[96px] sm:min-w-[116px] text-center text-xs sm:text-sm font-semibold text-[var(--text)] capitalize truncate px-1">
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
        ) : (
          <span className="text-xs font-semibold text-[var(--text-muted)]">
            Todos los tickets ({state.receipts.length})
          </span>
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

      {/* Resumen compacto en 2 bloques */}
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

      {/* Buscador + chips rápidos por supermercado */}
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
          <div className="py-8 px-4 text-center text-sm text-[var(--text-muted)]">
            No hay tickets en esta vista.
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
                    {receiptImageIds.has(rec.id) && (
                      <button
                        type="button"
                        onClick={() => setViewingPhotoReceipt(rec)}
                        className="w-8 h-8 rounded-[var(--radius-sm)] inline-flex items-center justify-center bg-[var(--active)] border border-[var(--active-border)] text-[var(--accent-text)] hover:opacity-90 cursor-pointer"
                        title="Ver foto del ticket"
                        aria-label="Ver foto del ticket"
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                      </button>
                    )}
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
                      onClick={() => startEdit(rec)}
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
                    {receiptImageIds.has(rec.id) && (
                      <div className="py-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setViewingPhotoReceipt(rec)}
                          className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[var(--radius-sm)] bg-[var(--active)] border border-[var(--active-border)] text-[11px] font-semibold text-[var(--accent-text)] cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          Ver foto del ticket
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Escáner / editor integrado directamente al final */}
      <div ref={scannerRef} className="space-y-2">
        {editingReceipt && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius)] bg-[var(--active)] border border-[var(--active-border)] text-xs text-[var(--accent-text)]">
            <span className="font-semibold">
              Editando ticket · {editingReceipt.merchant} ({formatShortDate(editingReceipt.date)})
            </span>
            <button
              type="button"
              onClick={() => setEditingReceipt(null)}
              className="inline-flex items-center gap-1 hover:underline cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Cancelar
            </button>
          </div>
        )}

        <Suspense
          fallback={
            <div className="py-8 flex items-center justify-center text-[var(--text-dim)] gap-2 text-xs">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-text)]" />
              Cargando escáner...
            </div>
          }
        >
          <ScanView
            key={editingReceipt?.id ?? 'new'}
            editingReceipt={editingReceipt}
            onDone={() => setEditingReceipt(null)}
            onNavigate={(target) => {
              if (target !== 'tickets') onNavigate(target);
            }}
          />
        </Suspense>
      </div>

      <ReceiptImageModal
        receipt={viewingPhotoReceipt}
        onClose={() => setViewingPhotoReceipt(null)}
      />
    </div>
  );
};
