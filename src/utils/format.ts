import type { GroceryItemGroup, MonthlyTicketSummary, ReceiptRecord } from '../types/tickets';

export function uid(prefix = 'tk'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function toISODate(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function toYearMonth(d: Date = new Date()): string {
  return toISODate(d).slice(0, 7);
}

export function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  return toISODate(dt);
}

export function daysBetweenISO(fromISO: string, toISO: string): number {
  const [y1, m1, d1] = fromISO.split('-').map(Number);
  const [y2, m2, d2] = toISO.split('-').map(Number);
  const t1 = new Date(y1, (m1 || 1) - 1, d1 || 1).getTime();
  const t2 = new Date(y2, (m2 || 1) - 1, d2 || 1).getTime();
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

const eurFormatter = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatEUR(amount: number): string {
  return eurFormatter.format(Number.isFinite(amount) ? amount : 0);
}

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const SHORT_MONTHS = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

export function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

export function formatShortDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  if (!m || !d) return iso;
  return `${d} ${SHORT_MONTHS[m - 1]}`;
}

export function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function normalizeProductName(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(hacendado|bosque verde|deliplus|carrefour|milbona|cien)\b/g, '')
    .replace(/\b\d+\s*(g|gr|kg|ml|cl|l|ud|uds)\b/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function guessGroceryMetadata(name: string): {
  group: GroceryItemGroup;
  isFresh: boolean;
  shelfLifeDays: number | null;
} {
  const n = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (
    /\b(detergente|suavizante|lejia|lavavajillas|estropajo|bayeta|papel higienico|servilleta|rollo cocina|bolsa basura|friegasuelos|ambientador|pilas|papel aluminio|film)\b/.test(
      n
    )
  ) {
    return { group: 'hogar_limpieza', isFresh: false, shelfLifeDays: null };
  }

  if (
    /\b(champu|gel|desodorante|dentifrico|pasta dientes|cepillo|crema|jabon manos|maquinilla|compresa|paracetamol|ibuprofeno|colonia)\b/.test(
      n
    )
  ) {
    return { group: 'higiene', isFresh: false, shelfLifeDays: null };
  }

  if (
    /\b(patatas fritas|chips|chocolate|galletas|helado|refresco|cola|fanta|cerveza|vino|bolleria|croissant|pizza|golosinas|snack|nachos|energetic)\b/.test(
      n
    )
  ) {
    return { group: 'caprichos_bebidas', isFresh: false, shelfLifeDays: null };
  }

  if (
    /\b(carne picada|merluza|salmon fresco|boqueron|bacalao fresco|gamba|pescado)\b/.test(n) &&
    !/congelad/.test(n)
  ) {
    return { group: 'comida_base', isFresh: true, shelfLifeDays: 3 };
  }

  if (
    /\b(pollo|pechuga|pavo|ternera|lomo|solomillo|hamburguesa|ensalada|espinaca|canonigos|rucula|champinon|seta)\b/.test(
      n
    ) &&
    !/congelad|lata/.test(n)
  ) {
    return { group: 'comida_base', isFresh: true, shelfLifeDays: 5 };
  }

  if (
    /\b(platano|banana|manzana|pera|naranja|mandarina|fresa|arandano|aguacate|tomate|pepino|calabacin|pimiento|brocoli|zanahoria|cebolla|patata|limon|kiwi)\b/.test(
      n
    )
  ) {
    return { group: 'comida_base', isFresh: true, shelfLifeDays: 7 };
  }

  if (/\b(jamon|queso|mozzarella|fuet|pavo lonchas|pan molde|tortillas trigo|tofu|hummus)\b/.test(n)) {
    return { group: 'comida_base', isFresh: true, shelfLifeDays: 11 };
  }

  if (/\b(huevos|yogur|kefir|queso batido|mantequilla|nata)\b/.test(n)) {
    return { group: 'comida_base', isFresh: true, shelfLifeDays: 21 };
  }

  return { group: 'comida_base', isFresh: false, shelfLifeDays: null };
}

/** Computes the monthly summary contract consumed by the parent Finance Hub (CashLog) */
export function computeSummaryByMonth(
  receipts: ReceiptRecord[]
): Record<string, MonthlyTicketSummary> {
  const out: Record<string, MonthlyTicketSummary> = {};

  for (const rec of receipts) {
    const month = rec.date.slice(0, 7);
    if (!out[month]) {
      out[month] = {
        month,
        receiptCount: 0,
        total: 0,
        foodTotal: 0,
        baseFoodTotal: 0,
        snacksTotal: 0,
        householdTotal: 0,
        hygieneTotal: 0,
        byMerchant: {},
      };
    }

    const bucket = out[month];
    bucket.receiptCount += 1;
    bucket.total = Number((bucket.total + rec.total).toFixed(2));
    bucket.byMerchant[rec.merchant] = Number(
      ((bucket.byMerchant[rec.merchant] ?? 0) + rec.total).toFixed(2)
    );

    if (rec.items.length === 0) {
      bucket.foodTotal = Number((bucket.foodTotal + rec.total).toFixed(2));
      bucket.baseFoodTotal = Number((bucket.baseFoodTotal + rec.total).toFixed(2));
      continue;
    }

    let baseFood = 0;
    let snacks = 0;
    let household = 0;
    let hygiene = 0;
    let other = 0;

    for (const it of rec.items) {
      if (it.group === 'comida_base') baseFood += it.totalPrice;
      else if (it.group === 'caprichos_bebidas') snacks += it.totalPrice;
      else if (it.group === 'hogar_limpieza') household += it.totalPrice;
      else if (it.group === 'higiene') hygiene += it.totalPrice;
      else other += it.totalPrice;
    }

    bucket.baseFoodTotal = Number((bucket.baseFoodTotal + baseFood).toFixed(2));
    bucket.snacksTotal = Number((bucket.snacksTotal + snacks).toFixed(2));
    bucket.householdTotal = Number((bucket.householdTotal + household).toFixed(2));
    bucket.hygieneTotal = Number((bucket.hygieneTotal + hygiene).toFixed(2));
    const foodPart = Math.max(0, rec.total - household - hygiene);
    bucket.foodTotal = Number((bucket.foodTotal + (foodPart || baseFood + snacks + other)).toFixed(2));
  }

  return out;
}

export interface ReplenishmentSuggestion {
  key: string;
  displayName: string;
  purchaseCount: number;
  avgCycleDays: number;
  lastDate: string;
  daysSinceLast: number;
  daysUntilNext: number;
  urgencyRatio: number;
  status: 'overdue' | 'soon' | 'ok';
  lastMerchant: string;
  lastPrice: number;
}

/**
 * Analyzes purchase frequency across successive receipts to predict
 * which products are likely running out and need to be bought soon.
 */
export function computeReplenishmentSuggestions(
  receipts: ReceiptRecord[],
  todayISO = toISODate()
): ReplenishmentSuggestion[] {
  const map = new Map<
    string,
    {
      displayName: string;
      events: Map<string, { date: string; merchant: string; price: number }>;
    }
  >();

  for (const rec of receipts) {
    for (const it of rec.items) {
      const key = it.normalizedName || normalizeProductName(it.name);
      if (!key) continue;
      let entry = map.get(key);
      if (!entry) {
        entry = { displayName: it.name, events: new Map() };
        map.set(key, entry);
      }
      // Keep one observation per calendar date so buying 2 packs same day counts as 1 trip
      const prev = entry.events.get(rec.date);
      if (!prev) {
        entry.events.set(rec.date, {
          date: rec.date,
          merchant: rec.merchant,
          price: it.totalPrice,
        });
      }
      entry.displayName = it.name;
    }
  }

  const results: ReplenishmentSuggestion[] = [];

  for (const [key, entry] of map.entries()) {
    const sorted = Array.from(entry.events.values()).sort((a, b) => a.date.localeCompare(b.date));
    if (sorted.length < 2) continue;

    const intervals: number[] = [];
    for (let i = 1; i < sorted.length; i++) {
      const diff = daysBetweenISO(sorted[i - 1].date, sorted[i].date);
      if (diff >= 1) intervals.push(diff);
    }
    if (intervals.length === 0) continue;

    const avgCycleDays = Math.max(
      2,
      Math.round(intervals.reduce((a, b) => a + b, 0) / intervals.length)
    );
    const last = sorted[sorted.length - 1];
    const daysSinceLast = Math.max(0, daysBetweenISO(last.date, todayISO));
    const daysUntilNext = avgCycleDays - daysSinceLast;
    const urgencyRatio = daysSinceLast / avgCycleDays;

    const status: ReplenishmentSuggestion['status'] =
      daysUntilNext <= 0 || urgencyRatio >= 1
        ? 'overdue'
        : daysUntilNext <= 3 || urgencyRatio >= 0.8
        ? 'soon'
        : 'ok';

    results.push({
      key,
      displayName: entry.displayName,
      purchaseCount: sorted.length,
      avgCycleDays,
      lastDate: last.date,
      daysSinceLast,
      daysUntilNext,
      urgencyRatio,
      status,
      lastMerchant: last.merchant,
      lastPrice: last.price,
    });
  }

  return results.sort((a, b) => b.urgencyRatio - a.urgencyRatio || b.purchaseCount - a.purchaseCount);
}
