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
  const [subTab, setSubTab] = useState<'restock' | 'fridge'>('restock');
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
      {
        id: `sl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: clean,
        checked: false,
        hint,
      },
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
    <div className="space-y-4">
      {/* Selector de subpestaña en 1 fila (sin título redundante) */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-[var(--radius)] bg-[var(--surface)] border border-[var(--border)] p-1 gap-1">
          <button
            type="button"
            onClick={() => setSubTab('restock')}
            className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-[var(--radius-sm)] text-xs font-semibold transition-colors cursor-pointer ${
              subTab === 'restock'
                ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>Lista y Reposición</span>
            {dueCount > 0 && (
              <span
                className={`px-1.5 rounded-full text-[10px] font-bold tabular-nums ${
                  subTab === 'restock'
                    ? 'bg-black/20 text-[var(--on-accent)]'
                    : 'bg-[var(--active)] text-[var(--accent-text)]'
                }`}
              >
                {dueCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSubTab('fridge')}
            className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-[var(--radius-sm)] text-xs font-semibold transition-colors cursor-pointer ${
              subTab === 'fridge'
                ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Refrigerator className="w-3.5 h-3.5" />
            <span>Nevera</span>
            {urgentFreshCount > 0 && (
              <span
                className={`px-1.5 rounded-full text-[10px] font-bold tabular-nums ${
                  subTab === 'fridge'
                    ? 'bg-black/20 text-[var(--on-accent)]'
                    : 'bg-[var(--active)] text-[var(--accent-text)]'
                }`}
              >
                {urgentFreshCount}
              </span>
            )}
          </button>
        </div>

        {subTab === 'fridge' && (
          <button
            type="button"
            onClick={() => setShowConsumed((v) => !v)}
            className="text-xs text-[var(--text-muted)] hover:text-[var(--text)] underline cursor-pointer shrink-0"
          >
            {showConsumed ? 'Ocultar gastados' : 'Ver gastados'}
          </button>
        )}
      </div>

      {/* ==================== TAB 1: LISTA DE LA COMPRA + REPOSICIÓN ==================== */}
      {subTab === 'restock' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Lista interactiva primero en móvil */}
          <section className="lg:col-span-5 lg:order-2 rounded-[var(--radius-lg)] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3.5 h-fit">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold text-sm text-[var(--text)]">Lista de la compra</h3>
              {shoppingList.some((x) => x.checked) && (
                <button
                  type="button"
                  onClick={clearCheckedShopping}
                  className="text-[11px] text-[var(--text-muted)] hover:text-[var(--danger)] underline cursor-pointer"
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
                placeholder="Añadir producto..."
                className="flex-1 h-9 rounded-[var(--radius-sm)] bg-[var(--bg)] border border-[var(--border)] px-3 text-xs sm:text-sm text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                className="w-9 h-9 rounded-[var(--radius-sm)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                aria-label="Añadir a la lista"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>

            {shoppingList.length === 0 ? (
              <p className="text-xs text-[var(--text-dim)] py-5 text-center">
                Añade productos arriba o pulsa <strong>+ Lista</strong> en cualquier sugerencia.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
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
                        className={`w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors ${
                          it.checked
                            ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--on-accent)]'
                            : 'border-[var(--border-strong)] bg-[var(--bg)]'
                        }`}
                      >
                        {it.checked && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`font-medium truncate ${
                            it.checked
                              ? 'line-through text-[var(--text-dim)]'
                              : 'text-[var(--text)]'
                          }`}
                        >
                          {it.name}
                        </p>
                        {it.hint && <p className="text-[10px] text-[var(--text-dim)]">{it.hint}</p>}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeShoppingItem(it.id)}
                      className="w-7 h-7 rounded-[var(--radius-sm)] inline-flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer shrink-0"
                      aria-label="Quitar de la lista"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Sugerencias por frecuencia */}
          <section className="lg:col-span-7 lg:order-1 space-y-2.5">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-dim)] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                Recurrentes detectados ({suggestions.length})
              </h3>
            </div>

            {suggestions.length === 0 ? (
              <div className="rounded-[var(--radius-lg)] bg-[var(--surface)] border border-[var(--border)] p-6 text-center space-y-1.5">
                <p className="text-sm font-medium text-[var(--text)]">
                  Aún no hay suficientes tickets repetidos
                </p>
                <p className="text-xs text-[var(--text-dim)]">
                  Cuando un producto aparezca en al menos 2 tickets en fechas distintas, Cesto
                  calculará cada cuántos días lo compras.
                </p>
              </div>
            ) : (
              <div className="rounded-[var(--radius-lg)] bg-[var(--surface)] border border-[var(--border)] divide-y divide-[var(--border)] overflow-hidden">
                {suggestions.map((s) => {
                  const pct = Math.min(100, Math.round(s.urgencyRatio * 100));
                  const inList = shoppingList.some(
                    (x) => x.name.toLowerCase() === s.displayName.toLowerCase() && !x.checked
                  );

                  return (
                    <div key={s.key} className="p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold text-sm text-[var(--text)] truncate">
                              {s.displayName}
                            </p>
                            <span
                              className="px-2 py-0.5 rounded-[var(--radius-sm)] text-[10px] font-semibold border"
                              style={
                                s.status === 'overdue'
                                  ? {
                                      backgroundColor: 'var(--danger-bg)',
                                      borderColor: 'var(--danger-border)',
                                      color: 'var(--danger)',
                                    }
                                  : s.status === 'soon'
                                  ? {
                                      backgroundColor: 'var(--active)',
                                      borderColor: 'var(--active-border)',
                                      color: 'var(--accent-text)',
                                    }
                                  : {
                                      backgroundColor: 'var(--surface-2)',
                                      borderColor: 'var(--border)',
                                      color: 'var(--text-muted)',
                                    }
                              }
                            >
                              {s.status === 'overdue'
                                ? 'Toca reponer'
                                : s.status === 'soon'
                                ? s.daysUntilNext === 0
                                  ? 'Toca hoy'
                                  : `En ~${s.daysUntilNext}d`
                                : `Margen ~${s.daysUntilNext}d`}
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                            Cada ~{s.avgCycleDays}d ({s.purchaseCount} compras) · Última hace{' '}
                            {s.daysSinceLast}d · {s.lastMerchant} ({formatEUR(s.lastPrice)})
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
                          className={`px-2.5 h-8 rounded-[var(--radius-sm)] text-xs font-semibold shrink-0 transition-colors cursor-pointer border ${
                            inList
                              ? 'bg-[var(--active)] border-[var(--active-border)] text-[var(--accent-text)] cursor-default'
                              : 'bg-[var(--bg)] border-[var(--border)] text-[var(--text)] hover:border-[var(--active-border)] hover:text-[var(--accent-text)]'
                          }`}
                        >
                          {inList ? 'En lista' : '+ Lista'}
                        </button>
                      </div>

                      <div className="h-1.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${pct}%`,
                            backgroundColor:
                              s.status === 'overdue' ? 'var(--danger)' : 'var(--accent)',
                            opacity: s.status === 'ok' ? 0.35 : 1,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        /* ==================== TAB 2: NEVERA Y CADUCIDADES ==================== */
        <div className="space-y-3">
          {freshItems.length === 0 ? (
            <div className="rounded-[var(--radius-lg)] bg-[var(--surface)] border border-[var(--border)] py-12 px-4 text-center text-sm text-[var(--text-muted)]">
              No tienes frescos pendientes en nevera ahora mismo.
            </div>
          ) : (
            <div className="rounded-[var(--radius-lg)] bg-[var(--surface)] border border-[var(--border)] divide-y divide-[var(--border)] overflow-hidden">
              {freshItems.map((item) => {
                const isExpired = item.daysLeft < 0;
                const isUrgent = item.daysLeft >= 0 && item.daysLeft <= 3;
                const isFrozen = item.status === 'frozen';
                const isConsumed = item.status === 'consumed';

                return (
                  <div
                    key={item.itemId}
                    className={`p-3.5 sm:p-4 space-y-2.5 ${isConsumed ? 'opacity-50' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[var(--text)] truncate">
                          {item.quantity > 1 ? `${item.quantity}× ` : ''}
                          {item.name}
                        </p>
                        <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
                          {item.merchant} · {formatShortDate(item.purchaseDate)}
                        </p>
                      </div>
                      <span
                        className="px-2 py-0.5 rounded-[var(--radius-sm)] text-[11px] font-semibold tabular-nums shrink-0 border"
                        style={
                          isConsumed
                            ? {
                                backgroundColor: 'var(--surface-2)',
                                borderColor: 'var(--border)',
                                color: 'var(--text-dim)',
                              }
                            : isExpired
                            ? {
                                backgroundColor: 'var(--danger-bg)',
                                borderColor: 'var(--danger-border)',
                                color: 'var(--danger)',
                              }
                            : isUrgent && !isFrozen
                            ? {
                                backgroundColor: 'var(--active)',
                                borderColor: 'var(--active-border)',
                                color: 'var(--accent-text)',
                              }
                            : {
                                backgroundColor: 'var(--surface-2)',
                                borderColor: 'var(--border)',
                                color: 'var(--text-muted)',
                              }
                        }
                      >
                        {isConsumed
                          ? 'Gastado'
                          : isFrozen
                          ? `Congelado (~${item.daysLeft}d)`
                          : isExpired
                          ? `Caducó hace ${Math.abs(item.daysLeft)}d`
                          : item.daysLeft === 0
                          ? 'Hoy'
                          : `~${item.daysLeft}d`}
                      </span>
                    </div>

                    {!isConsumed && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              updatePantryItemStatus(
                                item.receiptId,
                                item.itemId,
                                isFrozen ? 'fresh' : 'frozen'
                              )
                            }
                            className={`inline-flex items-center gap-1 px-2.5 h-7 rounded-[var(--radius-sm)] text-xs font-medium border transition-colors cursor-pointer ${
                              isFrozen
                                ? 'bg-[var(--active)] border-[var(--active-border)] text-[var(--accent-text)]'
                                : 'bg-[var(--bg)] border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
                            }`}
                          >
                            <Snowflake className="w-3.5 h-3.5" />
                            {isFrozen ? 'Descongelar' : 'Congelar'}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              updatePantryItemStatus(item.receiptId, item.itemId, 'opened')
                            }
                            className="inline-flex items-center gap-1 px-2.5 h-7 rounded-[var(--radius-sm)] bg-[var(--bg)] border border-[var(--border)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                          >
                            <PackageOpen className="w-3.5 h-3.5" />
                            Abierto
                          </button>

                          <button
                            type="button"
                            onClick={() => adjustPantryExpiryDays(item.receiptId, item.itemId, 2)}
                            className="px-2.5 h-7 rounded-[var(--radius-sm)] bg-[var(--bg)] border border-[var(--border)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] tabular-nums transition-colors cursor-pointer"
                          >
                            +2d
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            updatePantryItemStatus(item.receiptId, item.itemId, 'consumed')
                          }
                          className="inline-flex items-center gap-1 px-3 h-7 rounded-[var(--radius-sm)] bg-[var(--active)] hover:bg-[var(--accent)] border border-[var(--active-border)] text-xs font-semibold text-[var(--accent-text)] hover:text-[var(--on-accent)] transition-colors cursor-pointer"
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
