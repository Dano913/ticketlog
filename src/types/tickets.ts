export type TicketTab = 'scan' | 'tickets' | 'fridge' | 'prices' | 'settings';

export type GroceryItemGroup =
  | 'comida_base'
  | 'caprichos_bebidas'
  | 'hogar_limpieza'
  | 'higiene'
  | 'otros';

export type PantryStatus = 'fresh' | 'opened' | 'frozen' | 'consumed';

export interface ReceiptLineItem {
  id: string;
  name: string;
  normalizedName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  group: GroceryItemGroup;
  isFresh: boolean;
  shelfLifeDays?: number | null;
  estimatedExpiryDate?: string; // YYYY-MM-DD
  pantryStatus?: PantryStatus;
}

export interface ReceiptRecord {
  id: string;
  merchant: string;
  date: string; // YYYY-MM-DD
  total: number;
  items: ReceiptLineItem[];
  notes?: string;
  isDemo?: boolean;
}

/** Clean monthly summary contract exported inside tickets_compra.json for parent Finance Hub */
export interface MonthlyTicketSummary {
  month: string; // YYYY-MM
  receiptCount: number;
  total: number;
  foodTotal: number; // comida_base + caprichos_bebidas + otros
  baseFoodTotal: number;
  snacksTotal: number;
  householdTotal: number; // hogar_limpieza
  hygieneTotal: number; // higiene
  byMerchant: Record<string, number>;
}

export interface TicketSettings {
  autoCloudSync: boolean;
  githubToken?: string; // Local only (never uploaded to Gist)
  gistId?: string; // Shared private GitHub Gist ID across modules
  visionApiKey?: string; // Local only (Groq gsk_*, Gemini AIza*/AQ.*, OpenRouter, OpenAI)
}

export interface TicketAppState {
  module: 'tickets';
  version: number;
  updatedAt: number;
  hasDemoData?: boolean;
  deletedIds?: string[];
  receipts: ReceiptRecord[];
  summaryByMonth?: Record<string, MonthlyTicketSummary>;
  settings: TicketSettings;
}

export const GROCERY_GROUP_META: Record<
  GroceryItemGroup,
  { label: string; badgeClass: string; color: string }
> = {
  comida_base: {
    label: 'Comida base',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    color: '#10b981',
  },
  caprichos_bebidas: {
    label: 'Caprichos / Bebidas',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    color: '#f59e0b',
  },
  hogar_limpieza: {
    label: 'Hogar / Limpieza',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    color: '#a855f7',
  },
  higiene: {
    label: 'Higiene / Salud',
    badgeClass: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
    color: '#14b8a6',
  },
  otros: {
    label: 'Otros',
    badgeClass: 'bg-zinc-800 text-zinc-300 border-zinc-700',
    color: '#71717a',
  },
};
