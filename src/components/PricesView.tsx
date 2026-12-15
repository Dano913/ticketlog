import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Search,
  ShoppingBasket,
  Store,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useTickets } from '../context/TicketContext';
import { GROCERY_GROUP_META, type GroceryItemGroup } from '../types/tickets';
import {
  daysBetweenISO,
  formatEUR,
  formatMonthLabel,
  formatShortDate,
  shiftMonth,
  toYearMonth,
} from '../utils/format';

interface ProductObservation {
  receiptId: string;
  date: string;
  merchant: string;
  rawName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

interface ProductPriceStats {
  key: string;
  displayName: string;
  group: GroceryItemGroup;
  observations: ProductObservation[]; // sorted oldest -> newest
  count: number;
  firstPrice: number;
  latestPrice: number;
  minPrice: number;
  minMerchant: string;
  maxPrice: number;
  maxMerchant: string;
  avgPrice: number;
  totalSpent: number;
  avgCycleDays: number | null;
  latestMerchant: string;
  latestDate: string;
  diffPct: number;
  diffEur: number;
}

/** Crisp, zero-dependency responsive SVG price evolution chart with interactive point selection */
const PriceEvolutionChart: React.FC<{ observations: ProductObservation[] }> = ({
  observations,
}) => {
  const [activeIdx, setActiveIdx] = useState<number>(observations.length - 1);

  if (observations.length === 0) return null;

  const safeIdx = Math.min(activeIdx, observations.length - 1);
  const activeObs = observations[safeIdx];

  const prices = observations.map((o) => o.unitPrice);
  const minP = Math.min(...prices);
  const maxP = Math.max(...prices);
  const pad = Math.max(0.25, (maxP - minP) * 0.2);
  const yMin = Math.max(0, minP - pad);
  const yMax = maxP + pad;
  const yRange = Math.max(0.01, yMax - yMin);

  const W = 640;
  const H = 220;
  const padL = 52;
  const padR = 22;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const coords = observations.map((obs, idx) => {
    const x =
      observations.length === 1
        ? padL + plotW / 2
        : padL + (idx / (observations.length - 1)) * plotW;
    const y = padT + (1 - (obs.unitPrice - yMin) / yRange) * plotH;
    return { x, y, obs };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const yTicks = [0, 0.5, 1].map((t) => {
    const val = yMin + t * yRange;
    const y = padT + (1 - t) * plotH;
    return { val, y };
  });

  const trendUp =
    observations.length > 1 &&
    observations[observations.length - 1].unitPrice > observations[0].unitPrice + 0.005;
  const trendDown =
    observations.length > 1 &&
    observations[observations.length - 1].unitPrice < observations[0].unitPrice - 0.005;
  const strokeColor = trendUp ? '#f43f5e' : trendDown ? '#10b981' : '#f59e0b';

  return (
    <div className="space-y-3">
      {/* Active Point Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-xs">
        <div className="flex items-center gap-2">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: strokeColor }}
          />
          <span className="font-bold text-white">{formatShortDate(activeObs.date)}</span>
          <span className="text-zinc-400">· {activeObs.merchant}</span>
        </div>
        <div className="font-extrabold text-sm text-white tabular-nums">
          {formatEUR(activeObs.unitPrice)}
          <span className="text-[11px] font-normal text-zinc-400">/ud</span>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto min-w-[300px] select-none">
          <defs>
            <linearGradient id="priceAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid + Y Axis Labels */}
          {yTicks.map((tk, i) => (
            <g key={i}>
              <line
                x1={padL}
                x2={W - padR}
                y1={tk.y}
                y2={tk.y}
                stroke="#27272a"
                strokeDasharray="3 4"
              />
              <text
                x={padL - 8}
                y={tk.y + 4}
                textAnchor="end"
                fill="#71717a"
                fontSize="11"
                fontFamily="monospace"
              >
                {tk.val.toFixed(2)}€
              </text>
            </g>
          ))}

          {/* Area & Line */}
          {areaPath && <path d={areaPath} fill="url(#priceAreaGrad)" />}
          {coords.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Data Points & X Labels */}
          {coords.map((c, idx) => {
            const isSelected = idx === safeIdx;
            const showLabel =
              coords.length <= 6 ||
              idx === 0 ||
              idx === coords.length - 1 ||
              idx % Math.ceil(coords.length / 5) === 0;

            return (
              <g
                key={`${c.obs.receiptId}-${idx}`}
                className="cursor-pointer"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => setActiveIdx(idx)}
              >
                <circle cx={c.x} cy={c.y} r="14" fill="transparent" />
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isSelected ? 6.5 : 4.5}
                  fill={isSelected ? '#ffffff' : strokeColor}
                  stroke={strokeColor}
                  strokeWidth={isSelected ? 3 : 2}
                />
                {showLabel && (
                  <text
                    x={c.x}
                    y={H - 10}
                    textAnchor="middle"
                    fill={isSelected ? '#f4f4f5' : '#71717a'}
                    fontSize="11"
                  >
                    {formatShortDate(c.obs.date)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

export const PricesView: React.FC = () => {
  const { state } = useTickets();
  const [search, setSearch] = useState('');
  const [selectedProductKey, setSelectedProductKey] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => toYearMonth());
  const [moversScope, setMoversScope] = useState<'month' | 'all'>('month');

  // 1. Basket quality totals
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

  // 2. Full normalized product stats across all receipts
  const allProducts = useMemo<ProductPriceStats[]>(() => {
    const map = new Map<
      string,
      {
        key: string;
        displayName: string;
        group: GroceryItemGroup;
        observations: ProductObservation[];
      }
    >();

    const sortedReceipts = [...state.receipts].sort((a, b) => a.date.localeCompare(b.date));
    for (const rec of sortedReceipts) {
      for (const it of rec.items) {
        const key = it.normalizedName || it.name.toLowerCase();
        if (!key) continue;
        const obs: ProductObservation = {
          receiptId: rec.id,
          date: rec.date,
          merchant: rec.merchant,
          rawName: it.name,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          totalPrice: it.totalPrice,
        };
        const existing = map.get(key);
        if (existing) {
          existing.displayName = it.name;
          existing.group = it.group;
          existing.observations.push(obs);
        } else {
          map.set(key, {
            key,
            displayName: it.name,
            group: it.group,
            observations: [obs],
          });
        }
      }
    }

    return Array.from(map.values())
      .map((entry) => {
        const obs = entry.observations;
        const first = obs[0];
        const latest = obs[obs.length - 1];
        let minObs = obs[0];
        let maxObs = obs[0];
        let sumUnit = 0;
        let totalSpent = 0;

        for (const o of obs) {
          if (o.unitPrice < minObs.unitPrice) minObs = o;
          if (o.unitPrice > maxObs.unitPrice) maxObs = o;
          sumUnit += o.unitPrice;
          totalSpent += o.totalPrice;
        }

        // Calculate average days between distinct purchase dates
        const uniqueDates = Array.from(new Set(obs.map((o) => o.date))).sort();
        let avgCycleDays: number | null = null;
        if (uniqueDates.length >= 2) {
          let sumDays = 0;
          for (let i = 1; i < uniqueDates.length; i++) {
            sumDays += Math.max(1, daysBetweenISO(uniqueDates[i - 1], uniqueDates[i]));
          }
          avgCycleDays = Math.round(sumDays / (uniqueDates.length - 1));
        }

        const diffEur = Number((latest.unitPrice - first.unitPrice).toFixed(2));
        const diffPct = first.unitPrice > 0 ? (diffEur / first.unitPrice) * 100 : 0;

        return {
          key: entry.key,
          displayName: entry.displayName,
          group: entry.group,
          observations: obs,
          count: obs.length,
          firstPrice: first.unitPrice,
          latestPrice: latest.unitPrice,
          minPrice: minObs.unitPrice,
          minMerchant: minObs.merchant,
          maxPrice: maxObs.unitPrice,
          maxMerchant: maxObs.merchant,
          avgPrice: Number((sumUnit / obs.length).toFixed(2)),
          totalSpent: Number(totalSpent.toFixed(2)),
          avgCycleDays,
          latestMerchant: latest.merchant,
          latestDate: latest.date,
          diffPct,
          diffEur,
        };
      })
      .sort((a, b) => b.count - a.count || Math.abs(b.diffPct) - Math.abs(a.diffPct));
  }, [state.receipts]);

  // 3. Top 3 Increases & Top 3 Decreases (for selected month vs previous price, or all-time)
  const topMovers = useMemo(() => {
    const candidates: {
      key: string;
      displayName: string;
      merchant: string;
      prevPrice: number;
      currPrice: number;
      diffPct: number;
      diffEur: number;
    }[] = [];

    for (const p of allProducts) {
      if (p.observations.length < 2) continue;

      if (moversScope === 'all') {
        const prev = p.observations[0];
        const curr = p.observations[p.observations.length - 1];
        const diffEur = Number((curr.unitPrice - prev.unitPrice).toFixed(2));
        const diffPct = prev.unitPrice > 0 ? (diffEur / prev.unitPrice) * 100 : 0;
        if (Math.abs(diffPct) > 0.2) {
          candidates.push({
            key: p.key,
            displayName: p.displayName,
            merchant: curr.merchant,
            prevPrice: prev.unitPrice,
            currPrice: curr.unitPrice,
            diffPct,
            diffEur,
          });
        }
      } else {
        // Find latest observation in selectedMonth and compare against the most recent observation before it
        let monthIdx = -1;
        for (let i = p.observations.length - 1; i >= 0; i--) {
          if (p.observations[i].date.startsWith(selectedMonth)) {
            monthIdx = i;
            break;
          }
        }
        if (monthIdx > 0) {
          const curr = p.observations[monthIdx];
          const prev = p.observations[monthIdx - 1];
          const diffEur = Number((curr.unitPrice - prev.unitPrice).toFixed(2));
          const diffPct = prev.unitPrice > 0 ? (diffEur / prev.unitPrice) * 100 : 0;
          if (Math.abs(diffPct) > 0.2) {
            candidates.push({
              key: p.key,
              displayName: p.displayName,
              merchant: curr.merchant,
              prevPrice: prev.unitPrice,
              currPrice: curr.unitPrice,
              diffPct,
              diffEur,
            });
          }
        }
      }
    }

    const topRises = candidates
      .filter((c) => c.diffPct > 0)
      .sort((a, b) => b.diffPct - a.diffPct)
      .slice(0, 3);

    const topDrops = candidates
      .filter((c) => c.diffPct < 0)
      .sort((a, b) => a.diffPct - b.diffPct)
      .slice(0, 3);

    return { topRises, topDrops };
  }, [allProducts, moversScope, selectedMonth]);

  const selectedProduct = useMemo(
    () => (selectedProductKey ? allProducts.find((p) => p.key === selectedProductKey) ?? null : null),
    [allProducts, selectedProductKey]
  );

  // Store comparison for selected product
  const storeComparison = useMemo(() => {
    if (!selectedProduct) return [];
    const byStore = new Map<string, { merchant: string; sum: number; count: number; latest: number }>();
    for (const o of selectedProduct.observations) {
      const existing = byStore.get(o.merchant);
      if (existing) {
        existing.sum += o.unitPrice;
        existing.count += 1;
        existing.latest = o.unitPrice;
      } else {
        byStore.set(o.merchant, { merchant: o.merchant, sum: o.unitPrice, count: 1, latest: o.unitPrice });
      }
    }
    return Array.from(byStore.values())
      .map((s) => ({ ...s, avg: Number((s.sum / s.count).toFixed(2)) }))
      .sort((a, b) => a.avg - b.avg);
  }, [selectedProduct]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allProducts.filter(
      (p) => !q || p.displayName.toLowerCase().includes(q) || p.key.includes(q)
    );
  }, [allProducts, search]);

  // ==================== PRODUCT DETAIL VIEW ====================
  if (selectedProduct) {
    const gm = GROCERY_GROUP_META[selectedProduct.group];
    const reversedObs = [...selectedProduct.observations].reverse();

    return (
      <div className="space-y-5 pb-24 md:pb-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedProductKey(null)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-bold text-zinc-200 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Volver a Precios y Cesta
          </button>

          <span className={`px-2.5 py-1 rounded-lg border text-xs font-semibold ${gm.badgeClass}`}>
            {gm.label}
          </span>
        </div>

        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white">
            {selectedProduct.displayName}
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            {selectedProduct.count} compra(s) registrada(s) · Gasto acumulado:{' '}
            <strong className="text-zinc-200">{formatEUR(selectedProduct.totalSpent)}</strong>
            {selectedProduct.avgCycleDays && (
              <>
                {' '}
                · Frecuencia media: <strong className="text-amber-300">cada ~{selectedProduct.avgCycleDays} días</strong>
              </>
            )}
          </p>
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
          <div className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4">
            <span className="text-[11px] text-zinc-400">Último precio / ud</span>
            <p className="text-xl font-extrabold text-white mt-0.5">
              {formatEUR(selectedProduct.latestPrice)}
            </p>
            <p
              className={`text-[11px] font-bold mt-0.5 ${
                selectedProduct.diffPct > 0.5
                  ? 'text-rose-400'
                  : selectedProduct.diffPct < -0.5
                  ? 'text-emerald-400'
                  : 'text-zinc-500'
              }`}
            >
              {selectedProduct.count > 1
                ? `${selectedProduct.diffPct > 0 ? '+' : ''}${selectedProduct.diffPct.toFixed(1)} % desde 1.ª compra`
                : 'Sin variación aún'}
            </p>
          </div>

          <div className="rounded-2xl bg-zinc-900/90 border border-emerald-500/20 p-4">
            <span className="text-[11px] text-emerald-300">Mínimo histórico</span>
            <p className="text-xl font-extrabold text-emerald-400 mt-0.5">
              {formatEUR(selectedProduct.minPrice)}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5 truncate">
              en {selectedProduct.minMerchant}
            </p>
          </div>

          <div className="rounded-2xl bg-zinc-900/90 border border-rose-500/20 p-4">
            <span className="text-[11px] text-rose-300">Máximo histórico</span>
            <p className="text-xl font-extrabold text-rose-400 mt-0.5">
              {formatEUR(selectedProduct.maxPrice)}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5 truncate">
              en {selectedProduct.maxMerchant}
            </p>
          </div>

          <div className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4">
            <span className="text-[11px] text-zinc-400">Precio medio</span>
            <p className="text-xl font-extrabold text-amber-300 mt-0.5">
              {formatEUR(selectedProduct.avgPrice)}
            </p>
            <p className="text-[11px] text-zinc-500 mt-0.5">por unidad</p>
          </div>
        </div>

        {/* Price Evolution Chart */}
        <section className="rounded-2xl bg-zinc-900/80 border border-zinc-800 p-5 space-y-3">
          <div>
            <h3 className="font-bold text-base text-white">Evolución del Precio Unitario</h3>
            <p className="text-xs text-zinc-400">
              Pulsa o pasa el cursor por cada punto para ver fecha, supermercado y precio exacto
            </p>
          </div>
          <PriceEvolutionChart observations={selectedProduct.observations} />
        </section>

        {/* Store Comparison (when bought at 2+ stores) */}
        {storeComparison.length > 1 && (
          <section className="rounded-2xl bg-zinc-900/80 border border-zinc-800 p-5 space-y-3">
            <h3 className="font-bold text-sm text-white flex items-center gap-2">
              <Store className="w-4 h-4 text-amber-400" />
              Comparativa por Supermercado
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs tabular-nums">
              {storeComparison.map((st, idx) => (
                <div
                  key={st.merchant}
                  className={`rounded-xl border p-3.5 ${
                    idx === 0
                      ? 'bg-emerald-500/10 border-emerald-500/30'
                      : 'bg-zinc-950/70 border-zinc-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-white">{st.merchant}</span>
                    {idx === 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                        Más barato
                      </span>
                    )}
                  </div>
                  <p className="text-base font-extrabold text-zinc-100 mt-1">
                    {formatEUR(st.avg)}
                    <span className="text-[10px] font-normal text-zinc-400">/ud media</span>
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    {st.count} compra(s) · último {formatEUR(st.latest)}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Full Purchase History Table */}
        <section className="rounded-2xl bg-zinc-900/80 border border-zinc-800 p-5 space-y-3">
          <h3 className="font-bold text-base text-white">Historial Completo de Compras</h3>
          <div className="divide-y divide-zinc-800/70 text-xs sm:text-sm">
            {reversedObs.map((o, idx) => {
              const prevObs = reversedObs[idx + 1];
              const delta = prevObs ? Number((o.unitPrice - prevObs.unitPrice).toFixed(2)) : 0;

              return (
                <div
                  key={`${o.receiptId}-${idx}`}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-zinc-100 truncate">{o.rawName}</p>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {formatShortDate(o.date)} · <strong className="text-zinc-300">{o.merchant}</strong> ·{' '}
                      {o.quantity} ud (total {formatEUR(o.totalPrice)})
                    </p>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <p className="font-extrabold text-white">
                      {formatEUR(o.unitPrice)}
                      <span className="text-[10px] font-normal text-zinc-500">/ud</span>
                    </p>
                    {prevObs && Math.abs(delta) >= 0.01 ? (
                      <span
                        className={`text-[11px] font-bold ${
                          delta > 0 ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {delta > 0 ? '+' : ''}
                        {formatEUR(delta)} vs anterior
                      </span>
                    ) : (
                      <span className="text-[11px] text-zinc-500">
                        {prevObs ? 'Igual' : '1.ª compra'}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // ==================== MAIN PRICES & BASKET VIEW ====================
  return (
    <div className="space-y-6 pb-24 md:pb-10">
      <div>
        <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
          <ShoppingBasket className="w-5 h-5 text-amber-400" />
          Precios, Inflación Personal y Cesta
        </h2>
        <p className="text-xs text-zinc-400">
          Pulsa cualquier producto para ver su historial completo y gráfico de evolución del precio
        </p>
      </div>

      {/* TOP 3 BIGGEST INCREASES & DECREASES OF THE MONTH */}
      <section className="rounded-2xl bg-zinc-900/80 border border-zinc-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-base text-white">
              Top 3 Subidas y Bajadas {moversScope === 'month' ? 'del Mes' : 'Históricas'}
            </h3>
            <p className="text-xs text-zinc-400">
              Comparando tu última compra frente al precio anterior del mismo producto
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {moversScope === 'month' && (
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setSelectedMonth(shiftMonth(selectedMonth, -1))}
                  className="p-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800 text-xs font-bold text-white">
                  {formatMonthLabel(selectedMonth)}
                </span>
                <button
                  onClick={() => setSelectedMonth(shiftMonth(selectedMonth, 1))}
                  className="p-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="inline-flex rounded-xl bg-zinc-950 border border-zinc-800 p-0.5">
              <button
                onClick={() => setMoversScope('month')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  moversScope === 'month' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
                }`}
              >
                Mes
              </button>
              <button
                onClick={() => setMoversScope('all')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  moversScope === 'all' ? 'bg-zinc-800 text-white' : 'text-zinc-400'
                }`}
              >
                Histórico
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Top 3 Subidas */}
          <div className="rounded-xl bg-rose-950/20 border border-rose-500/25 p-4 space-y-2.5">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-rose-400" />
              Top 3 Mayores Subidas
            </h4>
            {topMovers.topRises.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4 text-center">
                Sin subidas detectadas en este periodo.
              </p>
            ) : (
              <div className="space-y-2">
                {topMovers.topRises.map((item, idx) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setSelectedProductKey(item.key)}
                    className="w-full text-left rounded-xl bg-zinc-950/70 hover:bg-zinc-900 border border-zinc-800/80 px-3 py-2.5 flex items-center justify-between gap-2 transition cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-white truncate">
                        <span className="text-rose-400 mr-1.5">#{idx + 1}</span>
                        {item.displayName}
                      </p>
                      <p className="text-[11px] text-zinc-400 tabular-nums mt-0.5">
                        {formatEUR(item.prevPrice)} → <strong className="text-zinc-200">{formatEUR(item.currPrice)}</strong> · {item.merchant}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-lg bg-rose-500/20 text-rose-300 text-xs font-extrabold tabular-nums shrink-0">
                      +{item.diffPct.toFixed(1)}%
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Top 3 Bajadas */}
          <div className="rounded-xl bg-emerald-950/20 border border-emerald-500/25 p-4 space-y-2.5">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <TrendingDown className="w-4 h-4 text-emerald-400" />
              Top 3 Mayores Bajadas
            </h4>
            {topMovers.topDrops.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4 text-center">
                Sin bajadas detectadas en este periodo.
              </p>
            ) : (
              <div className="space-y-2">
                {topMovers.topDrops.map((item, idx) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setSelectedProductKey(item.key)}
                    className="w-full text-left rounded-xl bg-zinc-950/70 hover:bg-zinc-900 border border-zinc-800/80 px-3 py-2.5 flex items-center justify-between gap-2 transition cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-white truncate">
                        <span className="text-emerald-400 mr-1.5">#{idx + 1}</span>
                        {item.displayName}
                      </p>
                      <p className="text-[11px] text-zinc-400 tabular-nums mt-0.5">
                        {formatEUR(item.prevPrice)} → <strong className="text-zinc-200">{formatEUR(item.currPrice)}</strong> · {item.merchant}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-extrabold tabular-nums shrink-0">
                      {item.diffPct.toFixed(1)}%
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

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

      {/* Full Clickable Price Radar */}
      <section className="rounded-2xl bg-zinc-900/80 border border-zinc-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-base text-white">Todos los Productos ({filteredProducts.length})</h3>
            <p className="text-xs text-zinc-400">
              Pulsa cualquier fila para abrir su ficha con gráfico e historial completo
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
          {filteredProducts.length === 0 ? (
            <p className="text-xs text-zinc-500 py-8 text-center">Sin productos registrados.</p>
          ) : (
            filteredProducts.map((p) => {
              const rose = p.count > 1 && p.diffPct > 0.5;
              const dropped = p.count > 1 && p.diffPct < -0.5;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setSelectedProductKey(p.key)}
                  className="w-full text-left py-3 px-2 -mx-2 rounded-xl hover:bg-zinc-800/40 flex items-center justify-between gap-3 text-xs transition cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-zinc-100 truncate">{p.displayName}</p>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      Última vez en <strong className="text-zinc-300">{p.latestMerchant}</strong> ·{' '}
                      {p.count} compra(s)
                      {p.count > 1 && ` · antes ${formatEUR(p.firstPrice)}/ud`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right tabular-nums">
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
                        <span className="text-[11px] text-zinc-500">Ver ficha →</span>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-zinc-600" />
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
