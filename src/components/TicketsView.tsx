import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ReceiptText,
  Search,
  Trash2,
} from 'lucide-react';
import { useTickets } from '../context/TicketContext';
import { GROCERY_GROUP_META } from '../types/tickets';
import {
  computeSummaryByMonth,
  formatEUR,
  formatMonthLabel,
  formatShortDate,
  shiftMonth,
  toYearMonth,
} from '../utils/format';

export const TicketsView: React.FC = () => {
  const { state, deleteReceipt } = useTickets();
  const [selectedMonth, setSelectedMonth] = useState(() => toYearMonth());
  const [scope, setScope] = useState<'month' | 'all'>('month');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const monthlySummary = useMemo(() => {
    const map = computeSummaryByMonth(state.receipts);
    return map[selectedMonth] ?? null;
  }, [state.receipts, selectedMonth]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.receipts
      .filter((rec) => {
        if (scope === 'month' && !rec.date.startsWith(selectedMonth)) return false;
        if (!q) return true;
        if (rec.merchant.toLowerCase().includes(q)) return true;
        return rec.items.some((it) => it.name.toLowerCase().includes(q));
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state.receipts, scope, selectedMonth, query]);

  return (
    <div className="space-y-5 pb-24 md:pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
            <ReceiptText className="w-5 h-5 text-amber-400" />
            Historial de Tickets
          </h2>
          <p className="text-xs text-zinc-400">
            Resumen mensual listo para sincronizar con Finanzas y búsqueda por producto
          </p>
        </div>

        <div className="flex items-center gap-2">
          {scope === 'month' && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setSelectedMonth(shiftMonth(selectedMonth, -1))}
                className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-bold text-white">
                {formatMonthLabel(selectedMonth)}
              </span>
              <button
                onClick={() => setSelectedMonth(shiftMonth(selectedMonth, 1))}
                className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="inline-flex rounded-xl bg-zinc-900 border border-zinc-800 p-1">
            <button
              onClick={() => setScope('month')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                scope === 'month' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
              }`}
            >
              Mes
            </button>
            <button
              onClick={() => setScope('all')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                scope === 'all' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
              }`}
            >
              Todo
            </button>
          </div>
        </div>
      </div>

      {/* Monthly KPI Summary Cards (the exact contract exported to CashLog!) */}
      {scope === 'month' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
          <div className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4">
            <span className="text-[11px] text-zinc-400">Total Tickets Mes</span>
            <p className="text-xl font-extrabold text-white mt-0.5">
              {formatEUR(monthlySummary?.total ?? 0)}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              {monthlySummary?.receiptCount ?? 0} compra(s)
            </p>
          </div>
          <div className="rounded-2xl bg-zinc-900/90 border border-emerald-500/20 p-4">
            <span className="text-[11px] text-emerald-300">Comida Real + Bebidas</span>
            <p className="text-xl font-extrabold text-emerald-400 mt-0.5">
              {formatEUR(monthlySummary?.foodTotal ?? 0)}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              Base: {formatEUR(monthlySummary?.baseFoodTotal ?? 0)}
            </p>
          </div>
          <div className="rounded-2xl bg-zinc-900/90 border border-purple-500/20 p-4">
            <span className="text-[11px] text-purple-300">Hogar / Limpieza</span>
            <p className="text-xl font-extrabold text-purple-300 mt-0.5">
              {formatEUR(monthlySummary?.householdTotal ?? 0)}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">Separado de comida</p>
          </div>
          <div className="rounded-2xl bg-zinc-900/90 border border-teal-500/20 p-4">
            <span className="text-[11px] text-teal-300">Higiene / Farmacia</span>
            <p className="text-xl font-extrabold text-teal-300 mt-0.5">
              {formatEUR(monthlySummary?.hygieneTotal ?? 0)}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">Separado de comida</p>
          </div>
        </div>
      )}

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por supermercado o producto (ej. Mercadona, pollo, huevos, detergente...)"
          className="w-full rounded-xl bg-zinc-900 border border-zinc-800 pl-10 pr-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
        />
      </div>

      {/* Receipts List */}
      <div className="rounded-2xl bg-zinc-900/80 border border-zinc-800 divide-y divide-zinc-800/70">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-sm text-zinc-500">
            No hay tickets en esta vista.
          </div>
        ) : (
          filtered.map((rec) => {
            const isOpen = expandedId === rec.id;
            return (
              <div key={rec.id} className="p-4">
                <div className="flex items-center justify-between gap-3">
                  <div
                    onClick={() => setExpandedId(isOpen ? null : rec.id)}
                    className="min-w-0 flex-1 cursor-pointer"
                  >
                    <p className="font-bold text-sm sm:text-base text-white">{rec.merchant}</p>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {formatShortDate(rec.date)} · {rec.items.length} producto(s)
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-base font-extrabold text-emerald-400 tabular-nums">
                      {formatEUR(rec.total)}
                    </span>
                    <button
                      onClick={() => setExpandedId(isOpen ? null : rec.id)}
                      className="p-1.5 rounded-lg bg-zinc-800 text-zinc-300 cursor-pointer"
                    >
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      onClick={() => deleteReceipt(rec.id)}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-zinc-800 cursor-pointer"
                      title="Eliminar ticket"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="mt-3 pt-3 border-t border-zinc-800/80 bg-zinc-950/60 rounded-xl p-3 divide-y divide-zinc-800/50 text-xs">
                    {rec.items.map((it) => {
                      const gm = GROCERY_GROUP_META[it.group];
                      return (
                        <div key={it.id} className="py-1.5 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-zinc-500 tabular-nums">{it.quantity}×</span>
                            <span className="text-zinc-200 truncate">{it.name}</span>
                            <span
                              className={`hidden sm:inline-block px-1.5 py-0.5 rounded border text-[10px] ${gm.badgeClass}`}
                            >
                              {gm.label}
                            </span>
                          </div>
                          <span className="font-semibold text-zinc-100 tabular-nums shrink-0">
                            {formatEUR(it.totalPrice)}
                          </span>
                        </div>
                      );
                    })}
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
