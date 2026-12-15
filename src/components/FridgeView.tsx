import React, { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  PackageOpen,
  Plus,
  Refrigerator,
  ShoppingCart,
  Snowflake,
  Trash2,
} from 'lucide-react';
import { useTickets } from '../context/TicketContext';
import {
  computeReplenishmentSuggestions,
  daysBetweenISO,
  formatEUR,
  formatShortDate,
  toISODate,
} from '../utils/format';

interface ShoppingListItem {
  id: string;
  name: string;
  checked: boolean;
  hint?: string;
}

const SHOPPING_LIST_KEY = 'ticketlog_shopping_list_v1';

function loadShoppingList(): ShoppingListItem[] {
  try {
    const raw = localStorage.getItem(SHOPPING_LIST_KEY);
    return raw ? (JSON.parse(raw) as ShoppingListItem[]) : [];
  } catch {
    return [];
  }
}

export const FridgeView: React.FC = () => {
  const { state, updatePantryItemStatus, adjustPantryExpiryDays } = useTickets();
  const [subTab, setSubTab] = useState<'fridge' | 'restock'>('restock');
  const [showConsumed, setShowConsumed] = useState(false);
  const [shoppingList, setShoppingList] = useState<ShoppingListItem[]>(loadShoppingList);
  const [manualItem, setManualItem] = useState('');
  const todayISO = toISODate();

  const persistShoppingList = (next: ShoppingListItem[]) => {
    setShoppingList(next);
    try {
      localStorage.setItem(SHOPPING_LIST_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  // 1. Fresh fridge items
  const freshItems = useMemo(() => {
    const list: {
      receiptId: string;
      merchant: string;
      purchaseDate: string;
      itemId: string;
      name: string;
      quantity: number;
      status: 'fresh' | 'opened' | 'frozen' | 'consumed';
      daysLeft: number;
    }[] = [];

    for (const rec of state.receipts) {
      for (const it of rec.items) {
        if (!it.isFresh || !it.estimatedExpiryDate) continue;
        const status = it.pantryStatus ?? 'fresh';
        if (!showConsumed && status === 'consumed') continue;
        list.push({
          receiptId: rec.id,
          merchant: rec.merchant,
          purchaseDate: rec.date,
          itemId: it.id,
          name: it.name,
          quantity: it.quantity,
          status,
          daysLeft: daysBetweenISO(todayISO, it.estimatedExpiryDate),
        });
      }
    }
    return list.sort((a, b) => a.daysLeft - b.daysLeft);
  }, [state.receipts, showConsumed, todayISO]);

  // 2. Smart frequency-based replenishment predictions
  const suggestions = useMemo(
    () => computeReplenishmentSuggestions(state.receipts, todayISO),
    [state.receipts, todayISO]
  );

  const urgentFreshCount = freshItems.filter(
    (i) => i.status !== 'consumed' && i.status !== 'frozen' && i.daysLeft <= 3
  ).length;

  const dueCount = suggestions.filter(
    (s) => s.status === 'overdue' || s.status === 'soon'
  ).length;

  const addToShoppingList = (name: string, hint?: string) => {
    const clean = name.trim();
    if (!clean) return;
    if (shoppingList.some((x) => x.name.toLowerCase() === clean.toLowerCase() && !x.checked)) {
      return;
    }
    persistShoppingList([
      { id: `sl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, name: clean, checked: false, hint },
      ...shoppingList,
    ]);
  };

  const toggleShoppingItem = (id: string) => {
    persistShoppingList(
      shoppingList.map((it) => (it.id === id ? { ...it, checked: !it.checked } : it))
    );
  };

  const removeShoppingItem = (id: string) => {
    persistShoppingList(shoppingList.filter((it) => it.id !== id));
  };

  const clearCheckedShopping = () => {
    persistShoppingList(shoppingList.filter((it) => !it.checked));
  };

  return (
    <div className="space-y-5 pb-24 md:pb-10 max-w-4xl">
      {/* Header + 2-Tab Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
            {subTab === 'restock' ? (
              <ShoppingCart className="w-5 h-5 text-amber-400" />
            ) : (
              <Refrigerator className="w-5 h-5 text-emerald-400" />
            )}
            {subTab === 'restock' ? 'Previsión de Compra (Frecuencia)' : 'Nevera y Caducidades'}
          </h2>
          <p className="text-xs text-zinc-400">
            {subTab === 'restock'
              ? 'Analiza cada cuántos días compras cada producto en tus tickets para avisarte cuando toca reponer'
              : 'Caducidades estimadas desde la fecha del ticket · Pulsa ❄️ si lo congelas'}
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-zinc-900 border border-zinc-800 p-1 gap-1 self-start sm:self-auto">
          <button
            onClick={() => setSubTab('restock')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              subTab === 'restock'
                ? 'bg-amber-400 text-zinc-950'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>Toca Comprar</span>
            {dueCount > 0 && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                  subTab === 'restock'
                    ? 'bg-zinc-950 text-amber-400'
                    : 'bg-amber-400/20 text-amber-300'
                }`}
              >
                {dueCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setSubTab('fridge')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              subTab === 'fridge'
                ? 'bg-emerald-500 text-zinc-950'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Refrigerator className="w-3.5 h-3.5" />
            <span>Caducidades</span>
            {urgentFreshCount > 0 && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                  subTab === 'fridge'
                    ? 'bg-zinc-950 text-emerald-400'
                    : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                {urgentFreshCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ==================== TAB 1: SMART REPLENISHMENT & SHOPPING LIST ==================== */}
      {subTab === 'restock' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left 7 cols: Automatic Frequency Predictions */}
          <section className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-amber-400" />
                Productos recurrentes detectados ({suggestions.length})
              </h3>
            </div>

            {suggestions.length === 0 ? (
              <div className="rounded-2xl bg-zinc-900/80 border border-zinc-800 p-6 text-center space-y-2">
                <p className="text-sm font-semibold text-zinc-300">
                  Aún no hay suficientes tickets repetidos para calcular frecuencias
                </p>
                <p className="text-xs text-zinc-500">
                  En cuanto un mismo producto aparezca en al menos <strong>2 tickets en fechas distintas</strong>, TicketLog calculará cada cuántos días lo compras y te avisará cuando toque reponerlo.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {suggestions.map((s) => {
                  const pct = Math.min(100, Math.round(s.urgencyRatio * 100));
                  const inList = shoppingList.some(
                    (x) => x.name.toLowerCase() === s.displayName.toLowerCase() && !x.checked
                  );

                  return (
                    <div
                      key={s.key}
                      className={`rounded-2xl border p-4 space-y-2.5 ${
                        s.status === 'overdue'
                          ? 'bg-rose-500/10 border-rose-500/30'
                          : s.status === 'soon'
                          ? 'bg-amber-500/10 border-amber-500/30'
                          : 'bg-zinc-900/80 border-zinc-800'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-bold text-sm text-white truncate">
                              {s.displayName}
                            </p>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                s.status === 'overdue'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : s.status === 'soon'
                                  ? 'bg-amber-400/20 text-amber-300'
                                  : 'bg-emerald-500/15 text-emerald-300'
                              }`}
                            >
                              {s.status === 'overdue'
                                ? 'Probablemente te falte ya'
                                : s.status === 'soon'
                                ? s.daysUntilNext === 0
                                  ? 'Toca hoy'
                                  : `Toca en ~${s.daysUntilNext}d`
                                : `Margen (~${s.daysUntilNext}d)`}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-400 mt-1 tabular-nums">
                            Lo compras cada <strong>~{s.avgCycleDays} días</strong> ({s.purchaseCount}{' '}
                            tickets) · Última vez hace <strong>{s.daysSinceLast}d</strong> en{' '}
                            {s.lastMerchant} ({formatEUR(s.lastPrice)})
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            addToShoppingList(
                              s.displayName,
                              `${s.lastMerchant} · ~${formatEUR(s.lastPrice)}`
                            )
                          }
                          disabled={inList}
                          className={`px-2.5 py-1.5 rounded-xl text-xs font-bold shrink-0 transition cursor-pointer ${
                            inList
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 cursor-default'
                              : 'bg-zinc-800 hover:bg-amber-400 hover:text-zinc-950 text-zinc-100'
                          }`}
                        >
                          {inList ? '✓ En lista' : '+ Lista'}
                        </button>
                      </div>

                      {/* Estimated Depletion Progress Bar */}
                      <div className="space-y-1">
                        <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              s.status === 'overdue'
                                ? 'bg-rose-500'
                                : s.status === 'soon'
                                ? 'bg-amber-400'
                                : 'bg-emerald-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right 5 cols: Interactive Shopping List */}
          <section className="lg:col-span-5 rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4 sm:p-5 space-y-4 h-fit">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-white">Mi Lista de la Compra</h3>
              {shoppingList.some((x) => x.checked) && (
                <button
                  onClick={clearCheckedShopping}
                  className="text-[11px] text-zinc-400 hover:text-rose-300 underline cursor-pointer"
                >
                  Limpiar tachados
                </button>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!manualItem.trim()) return;
                addToShoppingList(manualItem);
                setManualItem('');
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={manualItem}
                onChange={(e) => setManualItem(e.target.value)}
                placeholder="Añadir producto a mano..."
                className="flex-1 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>

            {shoppingList.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center">
                Pulsa <strong>+ Lista</strong> en cualquier sugerencia de la izquierda o añade productos arriba.
              </p>
            ) : (
              <div className="divide-y divide-zinc-800/70">
                {shoppingList.map((it) => (
                  <div
                    key={it.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => toggleShoppingItem(it.id)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          it.checked
                            ? 'bg-emerald-500 border-emerald-500 text-zinc-950'
                            : 'border-zinc-600'
                        }`}
                      >
                        {it.checked && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`font-semibold truncate ${
                            it.checked ? 'line-through text-zinc-500' : 'text-zinc-100'
                          }`}
                        >
                          {it.name}
                        </p>
                        {it.hint && <p className="text-[10px] text-zinc-500">{it.hint}</p>}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeShoppingItem(it.id)}
                      className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        /* ==================== TAB 2: FRIDGE EXPIRY TRACKER ==================== */
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={() => setShowConsumed((v) => !v)}
              className="text-xs text-zinc-400 hover:text-white underline cursor-pointer"
            >
              {showConsumed ? 'Ocultar gastados' : 'Ver gastados'}
            </button>
          </div>

          {freshItems.length === 0 ? (
            <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 py-14 text-center text-sm text-zinc-500">
              No tienes frescos pendientes en nevera ahora mismo.
            </div>
          ) : (
            <div className="space-y-3">
              {freshItems.map((item) => {
                const isExpired = item.daysLeft < 0;
                const isUrgent = item.daysLeft >= 0 && item.daysLeft <= 3;
                const isFrozen = item.status === 'frozen';
                const isConsumed = item.status === 'consumed';

                return (
                  <div
                    key={item.itemId}
                    className={`rounded-2xl border p-4 transition ${
                      isConsumed
                        ? 'bg-zinc-950/40 border-zinc-800/50 opacity-60'
                        : isFrozen
                        ? 'bg-sky-950/20 border-sky-500/25'
                        : isExpired || isUrgent
                        ? 'bg-amber-500/10 border-amber-500/30'
                        : 'bg-zinc-900/80 border-zinc-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-sm sm:text-base text-white">
                          {item.quantity > 1 ? `${item.quantity}× ` : ''}
                          {item.name}
                        </p>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          {item.merchant} · comprado el {formatShortDate(item.purchaseDate)}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums shrink-0 ${
                          isConsumed
                            ? 'bg-zinc-800 text-zinc-400'
                            : isFrozen
                            ? 'bg-sky-500/20 text-sky-300'
                            : isExpired
                            ? 'bg-rose-500/20 text-rose-300'
                            : isUrgent
                            ? 'bg-amber-400/20 text-amber-300'
                            : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {isConsumed
                          ? 'Consumido'
                          : isFrozen
                          ? `❄️ Congelado (~${item.daysLeft}d)`
                          : isExpired
                          ? `Caducó hace ${Math.abs(item.daysLeft)}d`
                          : item.daysLeft === 0
                          ? 'Consumir hoy'
                          : `~${item.daysLeft} días`}
                      </span>
                    </div>

                    {!isConsumed && (
                      <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-3 border-t border-zinc-800/70">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() =>
                              updatePantryItemStatus(
                                item.receiptId,
                                item.itemId,
                                isFrozen ? 'fresh' : 'frozen'
                              )
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                              isFrozen
                                ? 'bg-sky-500/20 border-sky-500/40 text-sky-200'
                                : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:text-sky-300'
                            }`}
                          >
                            <Snowflake className="w-3.5 h-3.5" />
                            {isFrozen ? 'Descongelar' : 'Congelar'}
                          </button>

                          <button
                            onClick={() =>
                              updatePantryItemStatus(item.receiptId, item.itemId, 'opened')
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs font-semibold text-zinc-300 hover:text-amber-300 cursor-pointer"
                          >
                            <PackageOpen className="w-3.5 h-3.5" />
                            Abierto
                          </button>

                          <button
                            onClick={() => adjustPantryExpiryDays(item.receiptId, item.itemId, 2)}
                            className="px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-zinc-400 hover:text-white cursor-pointer"
                          >
                            +2d
                          </button>
                        </div>

                        <button
                          onClick={() =>
                            updatePantryItemStatus(item.receiptId, item.itemId, 'consumed')
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 text-xs font-bold text-emerald-300 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Gastado
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
