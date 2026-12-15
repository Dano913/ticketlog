import React, { useMemo, useState } from 'react';
import { Search, ShoppingBasket, TrendingDown, TrendingUp } from 'lucide-react';
import { useTickets } from '../context/TicketContext';
import { GROCERY_GROUP_META, type GroceryItemGroup } from '../types/tickets';
import { formatEUR } from '../utils/format';

export const PricesView: React.FC = () => {
  const { state } = useTickets();
  const [search, setSearch] = useState('');

  const basketStats = useMemo(() => {
    const totals: Record<GroceryItemGroup, number> = {
      comida_base: 0,
      caprichos_bebidas: 0,
      hogar_limpieza: 0,
      higiene: 0,
      otros: 0,
    };
    let grandTotal = 0;
    for (const rec of state.receipts) {
      for (const it of rec.items) {
        totals[it.group] += it.totalPrice;
        grandTotal += it.totalPrice;
      }
    }
    return { totals, grandTotal };
  }, [state.receipts]);

  const priceList = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        displayName: string;
        observations: { date: string; unitPrice: number; merchant: string }[];
      }
    >();
    const sorted = [...state.receipts].sort((a, b) => a.date.localeCompare(b.date));
    for (const rec of sorted) {
      for (const it of rec.items) {
        const key = it.normalizedName || it.name.toLowerCase();
        if (!key) continue;
        const obs = { date: rec.date, unitPrice: it.unitPrice, merchant: rec.merchant };
        const existing = map.get(key);
        if (existing) {
          existing.displayName = it.name;
          existing.observations.push(obs);
        } else {
          map.set(key, { key, displayName: it.name, observations: [obs] });
        }
      }
    }

    const q = search.trim().toLowerCase();
    return Array.from(map.values())
      .filter((e) => !q || e.displayName.toLowerCase().includes(q) || e.key.includes(q))
      .map((e) => {
        const first = e.observations[0];
        const latest = e.observations[e.observations.length - 1];
        const diffPct =
          first.unitPrice > 0 ? ((latest.unitPrice - first.unitPrice) / first.unitPrice) * 100 : 0;
        return {
          ...e,
          count: e.observations.length,
          firstPrice: first.unitPrice,
          latestPrice: latest.unitPrice,
          latestMerchant: latest.merchant,
          diffPct,
        };
      })
      .sort((a, b) => b.count - a.count || Math.abs(b.diffPct) - Math.abs(a.diffPct));
  }, [state.receipts, search]);

  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <div>
        <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
          <ShoppingBasket className="w-5 h-5 text-amber-400" />
          Radiografía de la Cesta e Inflación Personal
        </h2>
        <p className="text-xs text-zinc-400">
          Compara cuánto gastas en comida real vs. caprichos/limpieza y cómo cambian tus precios habituales
        </p>
      </div>

      {/* Basket Quality */}
      <section className="rounded-2xl bg-zinc-900/80 border border-zinc-800 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-base text-white">Calidad de tu Cesta</h3>
          <span className="text-xs font-bold text-zinc-300 tabular-nums">
            Total analizado: {formatEUR(basketStats.grandTotal)}
          </span>
        </div>

        {basketStats.grandTotal > 0 ? (
          <>
            <div className="h-3.5 rounded-full bg-zinc-800 overflow-hidden flex">
              {(Object.keys(GROCERY_GROUP_META) as GroceryItemGroup[]).map((g) => {
                const pct = (basketStats.totals[g] / basketStats.grandTotal) * 100;
                if (pct <= 0) return null;
                return (
                  <div
                    key={g}
                    style={{ width: `${pct}%`, backgroundColor: GROCERY_GROUP_META[g].color }}
                    title={`${GROCERY_GROUP_META[g].label}: ${formatEUR(basketStats.totals[g])}`}
                  />
                );
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
              {(
                ['comida_base', 'caprichos_bebidas', 'hogar_limpieza', 'higiene'] as GroceryItemGroup[]
              ).map((g) => {
                const amt = basketStats.totals[g];
                const pct = (amt / basketStats.grandTotal) * 100;
                return (
                  <div key={g} className="rounded-xl bg-zinc-950/70 border border-zinc-800 p-3">
                    <div className="flex items-center gap-1.5 text-zinc-400">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: GROCERY_GROUP_META[g].color }}
                      />
                      <span className="truncate">{GROCERY_GROUP_META[g].label}</span>
                    </div>
                    <p className="text-base font-extrabold text-white mt-1">{formatEUR(amt)}</p>
                    <p className="text-[11px] text-zinc-500">{pct.toFixed(1)} %</p>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <p className="text-xs text-zinc-500">Escanea tu primer ticket para ver la estadística.</p>
        )}
      </section>

      {/* Price Inflation Radar */}
      <section className="rounded-2xl bg-zinc-900/80 border border-zinc-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-base text-white">Radar de Precios por Producto</h3>
            <p className="text-xs text-zinc-400">
              Detecta automáticamente qué ha subido o bajado respecto a compras anteriores
            </p>
          </div>
          <div className="relative sm:w-72">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar producto (pollo, huevos...)"
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
            />
          </div>
        </div>

        <div className="divide-y divide-zinc-800/70">
          {priceList.length === 0 ? (
            <p className="text-xs text-zinc-500 py-8 text-center">Sin productos registrados.</p>
          ) : (
            priceList.map((p) => {
              const rose = p.count > 1 && p.diffPct > 0.5;
              const dropped = p.count > 1 && p.diffPct < -0.5;
              return (
                <div key={p.key} className="py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-zinc-100 truncate">{p.displayName}</p>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      Última vez en <strong className="text-zinc-300">{p.latestMerchant}</strong> ·{' '}
                      {p.count} compra(s)
                      {p.count > 1 && ` · antes ${formatEUR(p.firstPrice)}/ud`}
                    </p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <p className="font-extrabold text-sm text-white">
                      {formatEUR(p.latestPrice)}
                      <span className="text-[10px] font-normal text-zinc-500">/ud</span>
                    </p>
                    {p.count > 1 ? (
                      <span
                        className={`inline-flex items-center gap-0.5 text-[11px] font-bold ${
                          rose
                            ? 'text-rose-400'
                            : dropped
                            ? 'text-emerald-400'
                            : 'text-zinc-500'
                        }`}
                      >
                        {rose && <TrendingUp className="w-3 h-3" />}
                        {dropped && <TrendingDown className="w-3 h-3" />}
                        {p.diffPct > 0 ? '+' : ''}
                        {p.diffPct.toFixed(1)}%
                      </span>
                    ) : (
                      <span className="text-[11px] text-zinc-500">1.º registro</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
