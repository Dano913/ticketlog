import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Search,
  Store,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useTickets } from '../context/TicketContext';
import type { GroceryItemGroup } from '../types/tickets';
import { daysBetweenISO, formatEUR, formatShortDate } from '../utils/format';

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

/** Gráfica SVG monocroma en naranja, responsive y adaptada a tema oscuro/beige */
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
  const H = 210;
  const padL = 52;
  const padR = 20;
  const padT = 16;
  const padB = 32;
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

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] bg-[var(--bg)] border border-[var(--border)] px-3.5 py-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full shrink-0 bg-[var(--accent)]" />
          <span className="font-semibold text-[var(--text)]">
            {formatShortDate(activeObs.date)}
          </span>
          <span className="text-[var(--text-muted)] truncate">· {activeObs.merchant}</span>
        </div>
        <div className="font-bold text-sm text-[var(--accent-text)] tabular-nums shrink-0">
          {formatEUR(activeObs.unitPrice)}
          <span className="text-[11px] font-normal text-[var(--text-dim)]">/ud</span>
        </div>
      </div>

      <div className="w-full">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
          <defs>
            <linearGradient id="marketPriceArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {yTicks.map((tk, i) => (
            <g key={i}>
              <line
                x1={padL}
                x2={W - padR}
                y1={tk.y}
                y2={tk.y}
                stroke="var(--border-strong)"
                strokeDasharray="3 4"
              />
              <text
                x={padL - 8}
                y={tk.y + 4}
                textAnchor="end"
                fill="var(--text-dim)"
                fontSize="11"
                fontFamily="monospace"
              >
                {tk.val.toFixed(2)}€
              </text>
            </g>
          ))}

          {areaPath && <path d={areaPath} fill="url(#marketPriceArea)" />}
          {coords.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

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
                  r={isSelected ? 6 : 4}
                  fill={isSelected ? 'var(--bg)' : 'var(--accent)'}
                  stroke="var(--accent)"
                  strokeWidth={isSelected ? 2.5 : 1.5}
                />
                {showLabel && (
                  <text
                    x={c.x}
                    y={H - 8}
                    textAnchor="middle"
                    fill={isSelected ? 'var(--text)' : 'var(--text-dim)'}
                    fontSize="10"
                    fontWeight={isSelected ? '700' : '400'}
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
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'count' | 'up' | 'down' | 'alpha'>('count');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const products = useMemo<ProductPriceStats[]>(() => {
    const map = new Map<
      string,
      { displayName: string; group: GroceryItemGroup; obs: ProductObservation[] }
    >();

    for (const rec of state.receipts) {
      for (const it of rec.items) {
        const key = (it.normalizedName || it.name).trim().toLowerCase();
        if (!key || it.unitPrice <= 0) continue;
        const entry = map.get(key) ?? { displayName: it.name, group: it.group, obs: [] };
        entry.obs.push({
          receiptId: rec.id,
          date: rec.date,
          merchant: rec.merchant,
          rawName: it.name,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          totalPrice: it.totalPrice,
        });
        map.set(key, entry);
      }
    }

    const out: ProductPriceStats[] = [];
    for (const [key, entry] of map.entries()) {
      const observations = [...entry.obs].sort((a, b) => a.date.localeCompare(b.date));
      const first = observations[0];
      const latest = observations[observations.length - 1];
      let minObs = first;
      let maxObs = first;
      let sumPrice = 0;
      let totalSpent = 0;
      for (const o of observations) {
        if (o.unitPrice < minObs.unitPrice) minObs = o;
        if (o.unitPrice > maxObs.unitPrice) maxObs = o;
        sumPrice += o.unitPrice;
        totalSpent += o.totalPrice;
      }

      const uniqueDates = [...new Set(observations.map((o) => o.date))].sort();
      let avgCycleDays: number | null = null;
      if (uniqueDates.length >= 2) {
        let gapSum = 0;
        for (let i = 1; i < uniqueDates.length; i++) {
          gapSum += Math.max(1, daysBetweenISO(uniqueDates[i - 1], uniqueDates[i]));
        }
        avgCycleDays = Math.round(gapSum / (uniqueDates.length - 1));
      }

      const diffEur = Number((latest.unitPrice - first.unitPrice).toFixed(2));
      const diffPct =
        first.unitPrice > 0
          ? Number((((latest.unitPrice - first.unitPrice) / first.unitPrice) * 100).toFixed(1))
          : 0;

      out.push({
        key,
        displayName: latest.rawName || entry.displayName,
        group: entry.group,
        observations,
        count: observations.length,
        firstPrice: first.unitPrice,
        latestPrice: latest.unitPrice,
        minPrice: minObs.unitPrice,
        minMerchant: minObs.merchant,
        maxPrice: maxObs.unitPrice,
        maxMerchant: maxObs.merchant,
        avgPrice: Number((sumPrice / observations.length).toFixed(2)),
        totalSpent: Number(totalSpent.toFixed(2)),
        avgCycleDays,
        latestMerchant: latest.merchant,
        latestDate: latest.date,
        diffPct,
        diffEur,
      });
    }
    return out;
  }, [state.receipts]);

  const inflationStats = useMemo(() => {
    const tracked = products.filter((p) => p.count >= 2);
    const avgPct =
      tracked.length > 0
        ? Number((tracked.reduce((acc, p) => acc + p.diffPct, 0) / tracked.length).toFixed(1))
        : 0;
    const topUp = [...tracked]
      .filter((p) => p.diffPct > 0.5)
      .sort((a, b) => b.diffPct - a.diffPct)
      .slice(0, 3);
    const topDown = [...tracked]
      .filter((p) => p.diffPct < -0.5)
      .sort((a, b) => a.diffPct - b.diffPct)
      .slice(0, 3);
    return { trackedCount: tracked.length, avgPct, topUp, topDown };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => {
      if (!q) return true;
      return (
        p.displayName.toLowerCase().includes(q) ||
        p.latestMerchant.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'up') return b.diffPct - a.diffPct || b.count - a.count;
      if (sortBy === 'down') return a.diffPct - b.diffPct || b.count - a.count;
      if (sortBy === 'alpha') return a.displayName.localeCompare(b.displayName);
      return b.count - a.count || b.totalSpent - a.totalSpent;
    });
  }, [products, query, sortBy]);

  const selectedProduct = useMemo(
    () => (selectedKey ? products.find((p) => p.key === selectedKey) ?? null : null),
    [products, selectedKey]
  );

  // ==================== VISTA DETALLE DE PRODUCTO ====================
  if (selectedProduct) {
    const byMerchant = new Map<string, { sum: number; count: number; latest: number }>();
    for (const o of selectedProduct.observations) {
      const cur = byMerchant.get(o.merchant) ?? { sum: 0, count: 0, latest: o.unitPrice };
      cur.sum += o.unitPrice;
      cur.count += 1;
      cur.latest = o.unitPrice;
      byMerchant.set(o.merchant, cur);
    }
    const merchantRows = [...byMerchant.entries()]
      .map(([merchant, v]) => ({
        merchant,
        avg: Number((v.sum / v.count).toFixed(2)),
        latest: v.latest,
        count: v.count,
      }))
      .sort((a, b) => a.avg - b.avg);

    const maxMerchAvg = Math.max(...merchantRows.map((m) => m.avg), 0.01);

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelectedKey(null)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-2)] text-xs font-semibold text-[var(--text)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[var(--accent-text)]" />
            Volver a precios
          </button>
          <span className="text-xs text-[var(--text-dim)] truncate">
            {selectedProduct.displayName}
          </span>
        </div>

        {/* 4 KPIs del producto */}
        <div className="grid grid-cols-2 sm:grid-cols-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)] overflow-hidden tabular-nums">
          <div className="p-3.5">
            <span className="text-[11px] text-[var(--text-dim)]">Último precio</span>
            <p className="text-xl font-bold text-[var(--accent-text)] mt-0.5">
              {formatEUR(selectedProduct.latestPrice)}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] truncate">
              {selectedProduct.latestMerchant}
            </p>
          </div>
          <div className="p-3.5">
            <span className="text-[11px] text-[var(--text-dim)]">Mínimo</span>
            <p className="text-xl font-bold text-[var(--text)] mt-0.5">
              {formatEUR(selectedProduct.minPrice)}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] truncate">
              {selectedProduct.minMerchant}
            </p>
          </div>
          <div className="p-3.5">
            <span className="text-[11px] text-[var(--text-dim)]">Máximo</span>
            <p className="text-xl font-bold text-[var(--text)] mt-0.5">
              {formatEUR(selectedProduct.maxPrice)}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] truncate">
              {selectedProduct.maxMerchant}
            </p>
          </div>
          <div className="p-3.5">
            <span className="text-[11px] text-[var(--text-dim)]">Variación</span>
            <p
              className="text-xl font-bold mt-0.5"
              style={{
                color:
                  selectedProduct.diffPct > 0.5
                    ? 'var(--danger)'
                    : 'var(--accent-text)',
              }}
            >
              {selectedProduct.diffPct > 0 ? '+' : ''}
              {selectedProduct.diffPct}%
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              {selectedProduct.count} compra(s)
            </p>
          </div>
        </div>

        {/* Gráfica monocroma naranja */}
        <div className="rounded-[var(--radius-lg)] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-dim)]">
            Evolución del precio unitario
          </h3>
          <PriceEvolutionChart observations={selectedProduct.observations} />
        </div>

        {/* Comparativa por supermercado */}
        {merchantRows.length >= 2 && (
          <div className="rounded-[var(--radius-lg)] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-dim)] flex items-center gap-1.5">
              <Store className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              Comparativa por supermercado
            </h3>
            <div className="space-y-2.5 tabular-nums">
              {merchantRows.map((m, idx) => (
                <div key={m.merchant} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--text)]">
                      {m.merchant}
                      {idx === 0 && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-[var(--active)] text-[var(--accent-text)] text-[10px] font-semibold">
                          Más barato
                        </span>
                      )}
                    </span>
                    <span className="font-semibold text-[var(--text)]">
                      {formatEUR(m.avg)} media · {m.count}×
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--accent)]"
                      style={{
                        width: `${Math.max(12, Math.round((m.avg / maxMerchAvg) * 100))}%`,
                        opacity: idx === 0 ? 1 : 0.45,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Historial de compras */}
        <div className="rounded-[var(--radius-lg)] bg-[var(--surface)] border border-[var(--border)] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[var(--border)]">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-dim)]">
              Historial de compras
            </h3>
          </div>
          <div className="divide-y divide-[var(--border)] text-xs tabular-nums">
            {[...selectedProduct.observations].reverse().map((o, i) => (
              <div
                key={`${o.receiptId}-${i}`}
                className="px-4 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <span className="font-medium text-[var(--text)]">
                    {formatShortDate(o.date)}
                  </span>
                  <span className="text-[var(--text-muted)] ml-2">{o.merchant}</span>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-semibold text-[var(--text)]">
                    {formatEUR(o.unitPrice)}/ud
                  </span>
                  {o.quantity > 1 && (
                    <span className="text-[var(--text-dim)] ml-1.5">
                      ({o.quantity}× = {formatEUR(o.totalPrice)})
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ==================== VISTA PRINCIPAL DE PRECIOS ====================
  return (
    <div className="space-y-4">
      {/* 1. Inflación personal + Top subidas y bajadas */}
      <div className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <div className="grid grid-cols-2 divide-x divide-[var(--border)] tabular-nums">
          <div className="p-3.5">
            <span className="text-[11px] text-[var(--text-dim)]">Inflación personal</span>
            <p
              className="text-xl font-bold mt-0.5"
              style={{
                color:
                  inflationStats.avgPct > 0.5 ? 'var(--danger)' : 'var(--accent-text)',
              }}
            >
              {inflationStats.avgPct > 0 ? '+' : ''}
              {inflationStats.avgPct}%
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              {inflationStats.trackedCount} producto(s) con 2+ compras
            </p>
          </div>
          <div className="p-3.5">
            <span className="text-[11px] text-[var(--text-dim)]">Catálogo seguido</span>
            <p className="text-xl font-bold text-[var(--text)] mt-0.5">{products.length}</p>
            <p className="text-[11px] text-[var(--text-muted)]">
              {state.receipts.length} ticket(s) analizados
            </p>
          </div>
        </div>

        {(inflationStats.topUp.length > 0 || inflationStats.topDown.length > 0) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 border-t border-[var(--border)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)] text-xs">
            <div className="p-3.5 space-y-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">
                <TrendingUp className="w-3.5 h-3.5" style={{ color: 'var(--danger)' }} />
                Más subieron
              </span>
              {inflationStats.topUp.length === 0 ? (
                <p className="text-[var(--text-dim)]">Sin subidas registradas.</p>
              ) : (
                inflationStats.topUp.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setSelectedKey(p.key)}
                    className="w-full flex items-center justify-between gap-2 py-1 hover:text-[var(--accent-text)] text-left cursor-pointer"
                  >
                    <span className="truncate text-[var(--text)]">{p.displayName}</span>
                    <span
                      className="font-semibold tabular-nums shrink-0"
                      style={{ color: 'var(--danger)' }}
                    >
                      +{p.diffPct}% ({formatEUR(p.latestPrice)})
                    </span>
                  </button>
                ))
              )}
            </div>

            <div className="p-3.5 space-y-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-dim)]">
                <TrendingDown className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                Más bajaron
              </span>
              {inflationStats.topDown.length === 0 ? (
                <p className="text-[var(--text-dim)]">Sin bajadas registradas.</p>
              ) : (
                inflationStats.topDown.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setSelectedKey(p.key)}
                    className="w-full flex items-center justify-between gap-2 py-1 hover:text-[var(--accent-text)] text-left cursor-pointer"
                  >
                    <span className="truncate text-[var(--text)]">{p.displayName}</span>
                    <span className="font-semibold text-[var(--accent-text)] tabular-nums shrink-0">
                      {p.diffPct}% ({formatEUR(p.latestPrice)})
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* 2. Buscador + orden */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--text-dim)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar producto o supermercado..."
            className="w-full h-10 rounded-[var(--radius)] bg-[var(--surface)] border border-[var(--border)] pl-10 pr-4 text-sm text-[var(--text)] placeholder:text-[var(--text-dim)] focus:outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'count', label: 'Más comprados' },
              { id: 'up', label: 'Más subió' },
              { id: 'down', label: 'Más bajó' },
              { id: 'alpha', label: 'A–Z' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSortBy(opt.id)}
              className={`px-2.5 h-7 rounded-[var(--radius-sm)] border text-xs font-medium transition-colors cursor-pointer ${
                sortBy === opt.id
                  ? 'bg-[var(--active)] border-[var(--active-border)] text-[var(--accent-text)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3. Lista de productos (tocar abre gráfica + comparativa) */}
      <div className="rounded-[var(--radius-lg)] bg-[var(--surface)] border border-[var(--border)] divide-y divide-[var(--border)] overflow-hidden">
        {filteredProducts.length === 0 ? (
          <div className="py-10 px-4 text-center text-sm text-[var(--text-muted)]">
            Aún no hay productos registrados. Escanea un ticket para empezar a seguir precios.
          </div>
        ) : (
          filteredProducts.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setSelectedKey(p.key)}
              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--surface-2)]/50 transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--text)] truncate">
                  {p.displayName}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] tabular-nums mt-0.5 truncate">
                  {p.latestMerchant} · {p.count}× · rango {formatEUR(p.minPrice)}–
                  {formatEUR(p.maxPrice)}
                </p>
              </div>

              <div className="text-right shrink-0 tabular-nums">
                <p className="text-sm font-bold text-[var(--text)]">
                  {formatEUR(p.latestPrice)}
                </p>
                {p.count >= 2 && Math.abs(p.diffPct) >= 0.5 && (
                  <p
                    className="text-[11px] font-semibold"
                    style={{
                      color: p.diffPct > 0 ? 'var(--danger)' : 'var(--accent-text)',
                    }}
                  >
                    {p.diffPct > 0 ? '+' : ''}
                    {p.diffPct}%
                  </p>
                )}
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
};
