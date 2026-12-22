import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { createEmptyTicketState, createInitialDemoTicketState } from '../data/defaults';
import type {
  PantryStatus,
  ReceiptLineItem,
  ReceiptRecord,
  TicketAppState,
  TicketSettings,
} from '../types/tickets';
import { addDaysISO, computeSummaryByMonth, toISODate, uid } from '../utils/format';
import { mergeTicketStates, pullTicketsGist, pushTicketsGist } from '../utils/sync';
import { SESSION_KEYS, readSessionValue, writeSessionValue } from '../utils/syncCrypto';

const STORAGE_KEY = 'ticketlog_app_v1';
const VISION_KEY_SESSION = 'pos_cesto_vision_key';

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

interface TicketContextValue {
  state: TicketAppState;
  cloudSyncStatus: CloudSyncStatus;
  cloudSyncMessage: string | null;
  syncCloud: (mode: 'push' | 'pull' | 'auto') => Promise<{ ok: boolean; msg: string }>;
  saveReceipt: (input: {
    merchant: string;
    date: string;
    total: number;
    items: ReceiptLineItem[];
    notes?: string;
  }) => ReceiptRecord;
  deleteReceipt: (id: string) => void;
  updatePantryItemStatus: (receiptId: string, itemId: string, status: PantryStatus) => void;
  adjustPantryExpiryDays: (receiptId: string, itemId: string, deltaDays: number) => void;
  updateSettings: (partial: Partial<TicketSettings>) => void;
  clearDemoData: () => void;
  resetAllData: () => void;
  exportBackupJSON: () => string;
  importBackupJSON: (raw: string) => { ok: boolean; error?: string };
  applyImportedState: (incoming: TicketAppState) => void;
}

const TicketContext = createContext<TicketContextValue | null>(null);

function applySessionSecrets(state: TicketAppState): TicketAppState {
  const sessionToken = readSessionValue(SESSION_KEYS.githubToken);
  const sessionVisionKey = readSessionValue(VISION_KEY_SESSION);
  const legacyToken = state.settings.githubToken?.trim();
  const legacyVisionKey = state.settings.visionApiKey?.trim();
  const githubToken = sessionToken || legacyToken || undefined;
  const visionApiKey = sessionVisionKey || legacyVisionKey || undefined;
  if (githubToken && !sessionToken) writeSessionValue(SESSION_KEYS.githubToken, githubToken);
  if (visionApiKey && !sessionVisionKey) writeSessionValue(VISION_KEY_SESSION, visionApiKey);
  return { ...state, settings: { ...state.settings, githubToken, visionApiKey } };
}

function loadInitialState(): TicketAppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return applySessionSecrets(createInitialDemoTicketState());
    const parsed = JSON.parse(raw) as TicketAppState;
    if (!parsed || !Array.isArray(parsed.receipts)) {
      return applySessionSecrets(createInitialDemoTicketState());
    }
    return applySessionSecrets({
      ...parsed,
      module: 'tickets',
      summaryByMonth: computeSummaryByMonth(parsed.receipts),
      settings: {
        autoCloudSync: true,
        ...((parsed.settings as Partial<TicketSettings> | undefined) ?? {}),
      },
    });
  } catch {
    return applySessionSecrets(createInitialDemoTicketState());
  }
}

export const TicketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<TicketAppState>(loadInitialState);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('idle');
  const [cloudSyncMessage, setCloudSyncMessage] = useState<string | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;
  const skipNextAutoPushRef = useRef(false);

  useEffect(() => {
    writeSessionValue(SESSION_KEYS.githubToken, state.settings.githubToken?.trim() ?? '');
    writeSessionValue(VISION_KEY_SESSION, state.settings.visionApiKey?.trim() ?? '');
    try {
      const persisted = {
        ...state,
        settings: { ...state.settings, githubToken: undefined, visionApiKey: undefined },
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
    } catch {
      // ignore quota
    }
  }, [state]);

  const syncCloud = useCallback(
    async (mode: 'push' | 'pull' | 'auto'): Promise<{ ok: boolean; msg: string }> => {
      const current = stateRef.current;
      const token = current.settings.githubToken?.trim() ?? '';
      const gistId = current.settings.gistId?.trim() ?? '';

      const passphrase = readSessionValue(SESSION_KEYS.syncPassphrase).trim();
      if (!token) {
        return { ok: false, msg: 'Introduce tu GitHub Token (permiso "gist") para sincronizar.' };
      }
      if (!passphrase) {
        return {
          ok: false,
          msg: 'Configura la frase de cifrado de sincronización en Ajustes (solo se guarda en esta pestaña).',
        };
      }

      setCloudSyncStatus('syncing');

      if (!gistId) {
        const created = await pushTicketsGist(token, '', current, passphrase);
        if (created.ok && created.gistId) {
          skipNextAutoPushRef.current = true;
          setState((prev) => ({
            ...prev,
            settings: { ...prev.settings, gistId: created.gistId },
          }));
          setCloudSyncStatus('synced');
          const msg = `Gist privado creado (${created.gistId.slice(0, 8)}…) con tickets_compra.json.`;
          setCloudSyncMessage(msg);
          return { ok: true, msg };
        }
        setCloudSyncStatus('error');
        const msg = created.error ?? 'Error al crear Gist.';
        setCloudSyncMessage(msg);
        return { ok: false, msg };
      }

      if (mode === 'push') {
        const res = await pushTicketsGist(token, gistId, current, passphrase);
        if (res.ok) {
          setCloudSyncStatus('synced');
          const msg = 'tickets_compra.json actualizado en tu GitHub Gist.';
          setCloudSyncMessage(msg);
          return { ok: true, msg };
        }
        setCloudSyncStatus('error');
        const msg = res.error ?? 'Error al subir al Gist.';
        setCloudSyncMessage(msg);
        return { ok: false, msg };
      }

      if (mode === 'pull') {
        const res = await pullTicketsGist(token, gistId, passphrase);
        if (res.ok && res.state) {
          skipNextAutoPushRef.current = true;
          setState((prev) => ({
            ...res.state!,
            module: 'tickets',
            summaryByMonth: computeSummaryByMonth(res.state!.receipts),
            settings: {
              ...res.state!.settings,
              githubToken: prev.settings.githubToken,
              gistId: prev.settings.gistId || gistId,
              visionApiKey: prev.settings.visionApiKey,
            },
          }));
          setCloudSyncStatus('synced');
          const msg = 'Tickets descargados desde tu GitHub Gist.';
          setCloudSyncMessage(msg);
          return { ok: true, msg };
        }
        if (res.ok && res.notInitialized) {
          const pushInit = await pushTicketsGist(token, gistId, current, passphrase);
          if (pushInit.ok) {
            setCloudSyncStatus('synced');
            const msg = 'Archivo tickets_compra.json creado dentro de tu Gist compartido.';
            setCloudSyncMessage(msg);
            return { ok: true, msg };
          }
        }
        setCloudSyncStatus('error');
        const msg = res.error ?? 'No se pudo leer el Gist.';
        setCloudSyncMessage(msg);
        return { ok: false, msg };
      }

      // Auto mode: pull + merge + push
      const pullRes = await pullTicketsGist(token, gistId, passphrase);
      if (!pullRes.ok) {
        setCloudSyncStatus('error');
        const msg = pullRes.error ?? 'Error conectando con GitHub Gist.';
        setCloudSyncMessage(msg);
        return { ok: false, msg };
      }

      const merged = pullRes.state ? mergeTicketStates(current, pullRes.state) : current;
      skipNextAutoPushRef.current = true;
      setState(merged);

      const pushRes = await pushTicketsGist(token, gistId, merged, passphrase);
      if (pushRes.ok) {
        setCloudSyncStatus('synced');
        const msg = 'Sincronizado con tickets_compra.json en tu GitHub Gist.';
        setCloudSyncMessage(msg);
        return { ok: true, msg };
      }
      setCloudSyncStatus('error');
      return { ok: false, msg: pushRes.error ?? 'Error guardando en Gist.' };
    },
    []
  );

  useEffect(() => {
    const token = stateRef.current.settings.githubToken?.trim() ?? '';
    const gistId = stateRef.current.settings.gistId?.trim() ?? '';
    const hasPassphrase = () => Boolean(readSessionValue(SESSION_KEYS.syncPassphrase).trim());
    if (stateRef.current.settings.autoCloudSync && token && gistId && hasPassphrase()) {
      void syncCloud('auto');
    }
    const onFocus = () => {
      const t = stateRef.current.settings.githubToken?.trim() ?? '';
      const g = stateRef.current.settings.gistId?.trim() ?? '';
      if (stateRef.current.settings.autoCloudSync && t && g && hasPassphrase()) {
        void syncCloud('auto');
      }
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [syncCloud]);

  useEffect(() => {
    const token = state.settings.githubToken?.trim() ?? '';
    const gistId = state.settings.gistId?.trim() ?? '';
    const passphrase = readSessionValue(SESSION_KEYS.syncPassphrase).trim();
    if (!state.settings.autoCloudSync || !token || !gistId || !passphrase) return;
    if (skipNextAutoPushRef.current) {
      skipNextAutoPushRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      void pushTicketsGist(token, gistId, stateRef.current, passphrase).then((res) => {
        if (res.ok) setCloudSyncStatus('synced');
      });
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [state.updatedAt, state.settings.autoCloudSync, state.settings.githubToken, state.settings.gistId]);

  const saveReceipt: TicketContextValue['saveReceipt'] = useCallback((input) => {
    const cleanMerchant = input.merchant.trim() || 'Supermercado';
    const hydratedItems: ReceiptLineItem[] = input.items.map((it) => ({
      ...it,
      id: it.id || uid('item'),
      estimatedExpiryDate:
        it.isFresh && it.shelfLifeDays
          ? addDaysISO(input.date, it.shelfLifeDays)
          : it.estimatedExpiryDate,
      pantryStatus: it.isFresh ? it.pantryStatus ?? 'fresh' : undefined,
    }));
    const itemsSum = Number(
      hydratedItems.reduce((acc, i) => acc + Number(i.totalPrice || 0), 0).toFixed(2)
    );
    const total = Number((input.total > 0 ? input.total : itemsSum).toFixed(2));

    const rec: ReceiptRecord = {
      id: uid('rec'),
      merchant: cleanMerchant,
      date: input.date,
      total,
      items: hydratedItems,
      notes: input.notes?.trim() || undefined,
    };

    setState((prev) => {
      const nextReceipts = [rec, ...prev.receipts];
      return {
        ...prev,
        updatedAt: Date.now(),
        receipts: nextReceipts,
        summaryByMonth: computeSummaryByMonth(nextReceipts),
      };
    });

    return rec;
  }, []);

  const deleteReceipt = useCallback((id: string) => {
    setState((prev) => {
      const nextReceipts = prev.receipts.filter((r) => r.id !== id);
      return {
        ...prev,
        updatedAt: Date.now(),
        deletedIds: [...(prev.deletedIds ?? []).slice(-490), id],
        receipts: nextReceipts,
        summaryByMonth: computeSummaryByMonth(nextReceipts),
      };
    });
  }, []);

  const updatePantryItemStatus = useCallback(
    (receiptId: string, itemId: string, status: PantryStatus) => {
      const today = toISODate();
      setState((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        receipts: prev.receipts.map((rec) => {
          if (rec.id !== receiptId) return rec;
          return {
            ...rec,
            items: rec.items.map((it) => {
              if (it.id !== itemId) return it;
              let nextExpiry = it.estimatedExpiryDate;
              if (status === 'frozen') nextExpiry = addDaysISO(today, 90);
              else if (status === 'opened') nextExpiry = addDaysISO(today, 4);
              else if (status === 'fresh' && it.shelfLifeDays) {
                nextExpiry = addDaysISO(rec.date, it.shelfLifeDays);
              }
              return { ...it, pantryStatus: status, estimatedExpiryDate: nextExpiry };
            }),
          };
        }),
      }));
    },
    []
  );

  const adjustPantryExpiryDays = useCallback(
    (receiptId: string, itemId: string, deltaDays: number) => {
      setState((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        receipts: prev.receipts.map((rec) => {
          if (rec.id !== receiptId) return rec;
          return {
            ...rec,
            items: rec.items.map((it) => {
              if (it.id !== itemId) return it;
              const base = it.estimatedExpiryDate ?? toISODate();
              return { ...it, estimatedExpiryDate: addDaysISO(base, deltaDays) };
            }),
          };
        }),
      }));
    },
    []
  );

  const updateSettings = useCallback((partial: Partial<TicketSettings>) => {
    setState((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      settings: { ...prev.settings, ...partial },
    }));
  }, []);

  const clearDemoData = useCallback(() => {
    setState((prev) => {
      const nextReceipts = prev.receipts.filter((r) => !r.isDemo);
      return {
        ...prev,
        updatedAt: Date.now(),
        hasDemoData: false,
        receipts: nextReceipts,
        summaryByMonth: computeSummaryByMonth(nextReceipts),
      };
    });
  }, []);

  const resetAllData = useCallback(() => {
    setState((prev) => ({
      ...createEmptyTicketState(),
      settings: {
        ...createEmptyTicketState().settings,
        githubToken: prev.settings.githubToken,
        gistId: prev.settings.gistId,
        visionApiKey: prev.settings.visionApiKey,
      },
    }));
  }, []);

  const exportBackupJSON = useCallback(() => {
    const safe: TicketAppState = {
      ...stateRef.current,
      summaryByMonth: computeSummaryByMonth(stateRef.current.receipts),
      settings: {
        ...stateRef.current.settings,
        githubToken: undefined,
        visionApiKey: undefined,
      },
    };
    return JSON.stringify(safe, null, 2);
  }, []);

  const applyImportedState = useCallback((incoming: TicketAppState) => {
    setState((prev) => ({
      ...incoming,
      module: 'tickets',
      updatedAt: Date.now(),
      summaryByMonth: computeSummaryByMonth(incoming.receipts),
      settings: {
        ...incoming.settings,
        githubToken: prev.settings.githubToken,
        gistId: prev.settings.gistId || incoming.settings?.gistId,
        visionApiKey: prev.settings.visionApiKey,
      },
    }));
  }, []);

  const importBackupJSON = useCallback(
    (raw: string): { ok: boolean; error?: string } => {
      try {
        const parsed = JSON.parse(raw) as TicketAppState;
        if (!parsed || !Array.isArray(parsed.receipts)) {
          return { ok: false, error: 'El JSON no tiene formato válido de TicketLog.' };
        }
        applyImportedState(parsed);
        return { ok: true };
      } catch {
        return { ok: false, error: 'No se pudo leer el archivo JSON.' };
      }
    },
    [applyImportedState]
  );

  return (
    <TicketContext.Provider
      value={{
        state,
        cloudSyncStatus,
        cloudSyncMessage,
        syncCloud,
        saveReceipt,
        deleteReceipt,
        updatePantryItemStatus,
        adjustPantryExpiryDays,
        updateSettings,
        clearDemoData,
        resetAllData,
        exportBackupJSON,
        importBackupJSON,
        applyImportedState,
      }}
    >
      {children}
    </TicketContext.Provider>
  );
};

export function useTickets(): TicketContextValue {
  const ctx = useContext(TicketContext);
  if (!ctx) throw new Error('useTickets must be used inside TicketProvider');
  return ctx;
}
