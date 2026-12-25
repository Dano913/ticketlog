import React, { useEffect, useMemo, useState } from 'react';
import { Check, Clock, Image as ImageIcon, Plus, Trash2 } from 'lucide-react';
import { useTickets } from '../context/TicketContext';
import type { ReceiptRecord } from '../types/tickets';
import {
  computeReplenishmentSuggestions,
  formatEUR,
  formatShortDate,
  toISODate,
} from '../utils/format';
import { ReceiptImageModal } from './ReceiptImageModal';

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
  const { state, receiptImageIds, getReceiptImage } = useTickets();
  const [shoppingList, setShoppingList] = useState<ShoppingListItem[]>(loadShoppingList);
  const [manualItem, setManualItem] = useState('');
  const [showAllSuggestions, setShowAllSuggestions] = useState(false);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [viewingPhotoReceipt, setViewingPhotoReceipt] = useState<ReceiptRecord | null>(null);
  const todayISO = toISODate();

  const receiptsWithPhotos = useMemo(
    () =>
      state.receipts
        .filter((r) => receiptImageIds.has(r.id))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [state.receipts, receiptImageIds]
  );

  useEffect(() => {
    let cancelled = false;
    const loadMissing = async () => {
      const entries: Array<[string, string]> = [];
      for (const rec of receiptsWithPhotos) {
        if (thumbs[rec.id]) continue;
        const url = await getReceiptImage(rec.id);
        if (url) entries.push([rec.id, url]);
      }
      if (!cancelled && entries.length > 0) {
        setThumbs((prev) => {
          const next = { ...prev };
          for (const [id, url] of entries) next[id] = url;
          return next;
        });
      }
    };
    void loadMissing();
    return () => {
      cancelled = true;
    };
  }, [receiptsWithPhotos, getReceiptImage, thumbs]);

  const persistShoppingList = (next: ShoppingListItem[]) => {
    setShoppingList(next);
    try {
      localStorage.setItem(SHOPPING_LIST_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const suggestions = useMemo(
    () => computeReplenishmentSuggestions(state.receipts, todayISO),
    [state.receipts, todayISO]
  );

  const dueSuggestions = useMemo(
    () => suggestions.filter((s) => s.status === 'overdue' || s.status === 'soon'),
    [suggestions]
  );

  const visibleSuggestions = showAllSuggestions ? suggestions : dueSuggestions;
  const hiddenCount = suggestions.length - dueSuggestions.length;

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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Lista de la compra (arriba en móvil) */}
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

      {/* Reposición por frecuencia (solo toca reponer pronto + botón Ver todos) */}
      <section className="lg:col-span-7 lg:order-1 space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-dim)] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[var(--accent-text)]" />
            Toca reponer ({dueSuggestions.length})
          </h3>
          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setShowAllSuggestions((v) => !v)}
              className="text-xs text-[var(--accent-text)] hover:underline cursor-pointer"
            >
              {showAllSuggestions ? 'Solo urgentes' : `Ver todos (${suggestions.length})`}
            </button>
          )}
        </div>

        {visibleSuggestions.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] bg-[var(--surface)] border border-[var(--border)] p-6 text-center space-y-2">
            <p className="text-sm font-medium text-[var(--text)]">
              {suggestions.length === 0
                ? 'Aún no hay suficientes tickets repetidos'
                : 'No tienes reposiciones urgentes ahora mismo'}
            </p>
            <p className="text-xs text-[var(--text-dim)]">
              {suggestions.length === 0
                ? 'Cuando un producto aparezca en al menos 2 tickets distintos, Cesto calculará cada cuántos días lo compras.'
                : `Tienes ${suggestions.length} productos recurrentes con margen.`}
            </p>
            {hiddenCount > 0 && (
              <button
                type="button"
                onClick={() => setShowAllSuggestions(true)}
                className="inline-flex items-center h-8 px-3 rounded-[var(--radius-sm)] bg-[var(--active)] border border-[var(--active-border)] text-[var(--accent-text)] text-xs font-semibold cursor-pointer mt-1"
              >
                Ver todos ({suggestions.length})
              </button>
            )}
          </div>
        ) : (
          <div className="rounded-[var(--radius-lg)] bg-[var(--surface)] border border-[var(--border)] divide-y divide-[var(--border)] overflow-hidden">
            {visibleSuggestions.map((s) => {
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

      {/* Galería de fotos guardadas de tickets */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-dim)] flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5 text-[var(--accent-text)]" />
            Fotos de tickets ({receiptsWithPhotos.length})
          </h3>
        </div>

        {receiptsWithPhotos.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] bg-[var(--surface)] border border-[var(--border)] px-4 py-4 text-xs text-[var(--text-dim)]">
            Aún no hay fotos guardadas. Al escanear un ticket o importar un JSON con fotos aparecerán aquí.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {receiptsWithPhotos.map((rec) => {
              const src = thumbs[rec.id];
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => setViewingPhotoReceipt(rec)}
                  className="group rounded-[var(--radius)] border border-[var(--border)] hover:border-[var(--active-border)] bg-[var(--surface)] overflow-hidden text-left transition-colors cursor-pointer"
                >
                  <div className="aspect-[3/4] w-full bg-[var(--bg)] flex items-center justify-center overflow-hidden">
                    {src ? (
                      <img
                        src={src}
                        alt={`Ticket ${rec.merchant}`}
                        loading="lazy"
                        className="w-full h-full object-cover object-top group-hover:scale-[1.02] transition-transform"
                      />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-[var(--text-dim)]" />
                    )}
                  </div>
                  <div className="p-2 border-t border-[var(--border)]">
                    <p className="text-xs font-semibold text-[var(--text)] truncate">
                      {rec.merchant}
                    </p>
                    <div className="flex items-center justify-between gap-1 mt-0.5 text-[10px] tabular-nums">
                      <span className="text-[var(--text-dim)]">{formatShortDate(rec.date)}</span>
                      <span className="font-semibold text-[var(--accent-text)]">
                        {formatEUR(rec.total)}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <ReceiptImageModal
        receipt={viewingPhotoReceipt}
        onClose={() => setViewingPhotoReceipt(null)}
      />
    </div>
  );
};
