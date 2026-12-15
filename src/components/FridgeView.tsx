import React, { useMemo, useState } from 'react';
import { Check, PackageOpen, Refrigerator, Snowflake } from 'lucide-react';
import { useTickets } from '../context/TicketContext';
import { daysBetweenISO, formatShortDate, toISODate } from '../utils/format';

export const FridgeView: React.FC = () => {
  const { state, updatePantryItemStatus, adjustPantryExpiryDays } = useTickets();
  const [showConsumed, setShowConsumed] = useState(false);
  const todayISO = toISODate();

  const items = useMemo(() => {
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

  return (
    <div className="space-y-5 pb-24 md:pb-10 max-w-3xl">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
            <Refrigerator className="w-5 h-5 text-emerald-400" />
            Nevera y Caducidades Estimadas
          </h2>
          <p className="text-xs text-zinc-400">
            Calculadas automáticamente desde la fecha del ticket · Pulsa ❄️ si lo congelas
          </p>
        </div>
        <button
          onClick={() => setShowConsumed((v) => !v)}
          className="text-xs text-zinc-400 hover:text-white underline cursor-pointer shrink-0"
        >
          {showConsumed ? 'Ocultar gastados' : 'Ver gastados'}
        </button>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 py-14 text-center text-sm text-zinc-500">
          No tienes frescos pendientes en nevera ahora mismo.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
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
  );
};
