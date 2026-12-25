import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { createEmptyTicketState } from '../data/defaults';
import type {
  PantryStatus,
  ReceiptLineItem,
  ReceiptRecord,
  TicketAppState,
  TicketSettings,
} from '../types/tickets';
import { addDaysISO, computeSummaryByMonth, toISODate, uid } from '../utils/format';
import {
  clearAllReceiptImages,
  clearPersistedState,
  compressImageToDataUrl,
  deleteReceiptImage as removeStoredReceiptImage,
  getAllReceiptImages,
  getReceiptImage as readStoredReceiptImage,
  listReceiptImageIds,
  loadPersistedState,
  putManyReceiptImages,
  putReceiptImage,
  requestPersistentStorage,
  sanitizeReceiptImagesMap,
  savePersistedState,
} from '../utils/receiptImages';
import { mergeTicketStates, pullTicketsSync, pushTicketsSync } from '../utils/sync';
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
  updateReceipt: (
    id: string,
    input: {
      merchant: string;
      date: string;
      total: number;
      items: ReceiptLineItem[];
      notes?: string;
    }
  ) => void;
  deleteReceipt: (id: string) => void;
  updatePantryItemStatus: (receiptId: string, itemId: string, status: PantryStatus) => void;
  adjustPantryExpiryDays: (receiptId: string, itemId: string, deltaDays: number) => void;
  updateSettings: (partial: Partial<TicketSettings>) => void;
  clearDemoData: () => void;
  resetAllData: () => void;
  exportBackupJSON: () => string;
  exportBackupJSONAsync: () => Promise<string>;
  importBackupJSON: (raw: string) => { ok: boolean; error?: string };
  importBackupJSONAsync: (
    raw: string
  ) => Promise<{ ok: boolean; error?: string; importedImages?: number }>;
  applyImportedState: (incoming: TicketAppState) => void;
  receiptImageIds: Set<string>;
  saveReceiptImage: (receiptId: string, source: File | Blob | string) => Promise<boolean>;
  getReceiptImage: (receiptId: string) => Promise<string | null>;
  deleteReceiptImage: (receiptId: string) => Promise<void>;
}

const TicketContext = createContext<TicketContextValue | null>(null);

function applySessionSecrets(state: TicketAppState): TicketAppState {
  const sessionVisionKey = readSessionValue(VISION_KEY_SESSION);
  const legacyVisionKey = state.settings.visionApiKey?.trim();
  const visionApiKey = sessionVisionKey || legacyVisionKey || undefined;
  if (visionApiKey && !sessionVisionKey) writeSessionValue(VISION_KEY_SESSION, visionApiKey);
  return {
    ...state,
    settings: {
      ...state.settings,
      githubToken: undefined,
      gistId: undefined,
      visionApiKey,
    },
  };
}

function sanitizePersistedState(state: TicketAppState): TicketAppState {
  const realReceipts = (state.receipts ?? []).filter((r) => !r.isDemo);
  const clean = { ...state } as TicketAppState & { receiptImages?: unknown };
  delete clean.receiptImages;
  return {
    ...clean,
    module: 'tickets',
    hasDemoData: false,
    receipts: realReceipts,
    summaryByMonth: computeSummaryByMonth(realReceipts),
    settings: {
      autoCloudSync: true,
      ...((clean.settings as Partial<TicketSettings> | undefined) ?? {}),
      githubToken: undefined,
      gistId: undefined,
      visionApiKey: undefined,
    },
  };
}

function writeLocalStorageSafe(state: TicketAppState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizePersistedState(state)));
    return true;
  } catch {
    return false;
  }
}

function loadInitialState(): TicketAppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return applySessionSecrets(createEmptyTicketState());
    const parsed = JSON.parse(raw) as TicketAppState;
    if (!parsed || !Array.isArray(parsed.receipts)) {
      return applySessionSecrets(createEmptyTicketState());
    }
    return applySessionSecrets(sanitizePersistedState(parsed));
  } catch {
    return applySessionSecrets(createEmptyTicketState());
  }
}

export const TicketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<TicketAppState>(loadInitialState);
  const [receiptImageIds, setReceiptImageIds] = useState<Set<string>>(() => new Set());
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('idle');
  const [cloudSyncMessage, setCloudSyncMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void listReceiptImageIds().then((ids) => {
      if (active) setReceiptImageIds(new Set(ids));
    });
    // Si localStorage estaba vacío o fue purgado por el navegador, restaurar desde IndexedDB
    if (stateRef.current.receipts.length === 0) {
      void loadPersistedState<TicketAppState>().then((backup) => {
        if (!active || !backup || !Array.isArray(backup.receipts) || backup.receipts.length === 0) {
          return;
        }
        if (stateRef.current.receipts.length > 0) return;
        const restored = applySessionSecrets(sanitizePersistedState(backup));
        skipNextAutoPushRef.current = true;
        setState(restored);
        writeLocalStorageSafe(restored);
      });
    }
    return () => {
      active = false;
    };
  }, []);

  const stateRef = useRef(state);
  stateRef.current = state;
  const skipNextAutoPushRef = useRef(false);
  const syncVersionRef = useRef<number | null>(null);

  useEffect(() => {
    writeSessionValue(VISION_KEY_SESSION, state.settings.visionApiKey?.trim() ?? '');
    const persisted = sanitizePersistedState(state);
    writeLocalStorageSafe(persisted);
    void savePersistedState(persisted);
    if (persisted.receipts.length > 0) {
      void requestPersistentStorage();
    }
  }, [state]);

  const syncCloud = useCallback(
    async (mode: 'push' | 'pull' | 'auto'): Promise<{ ok: boolean; msg: string }> => {
      const current = stateRef.current;
      const token = readSessionValue(SESSION_KEYS.syncToken).trim();
      const passphrase = readSessionValue(SESSION_KEYS.syncPassphrase).trim();
      if (!token) {
        const msg = 'Empareja este dispositivo en Ajustes con un código de un solo uso.';
        setCloudSyncStatus('error');
        setCloudSyncMessage(msg);
        return { ok: false, msg };
      }
      if (!passphrase) {
        const msg = 'Configura la frase de cifrado de sincronización en Ajustes (solo se guarda en esta pestaña).';
        setCloudSyncStatus('error');
        setCloudSyncMessage(msg);
        return { ok: false, msg };
      }

      setCloudSyncStatus('syncing');

      if (mode === 'push') {
        const res = await pushTicketsSync(token, current, passphrase, syncVersionRef.current ?? 0);
        if (res.ok) {
          syncVersionRef.current = res.version ?? syncVersionRef.current;
          setCloudSyncStatus('synced');
          const msg = 'Tickets guardados en Personal OS.';
          setCloudSyncMessage(msg);
          return { ok: true, msg };
        }
        setCloudSyncStatus('error');
        const msg = res.error ?? 'Error al subir los tickets.';
        setCloudSyncMessage(msg);
        return { ok: false, msg };
      }

      if (mode === 'pull') {
        const res = await pullTicketsSync(token, passphrase);
        if (res.ok && res.state) {
          syncVersionRef.current = res.version ?? null;
          skipNextAutoPushRef.current = true;
          setState((prev) => ({
            ...res.state!,
            module: 'tickets',
            summaryByMonth: computeSummaryByMonth(res.state!.receipts),
            settings: {
              ...res.state!.settings,
              githubToken: undefined,
              gistId: undefined,
              visionApiKey: prev.settings.visionApiKey,
            },
          }));
          setCloudSyncStatus('synced');
          const msg = 'Tickets descargados desde Personal OS.';
          setCloudSyncMessage(msg);
          return { ok: true, msg };
        }
        if (res.ok && res.notInitialized) {
          const pushInit = await pushTicketsSync(token, current, passphrase, 0);
          if (pushInit.ok) {
            syncVersionRef.current = pushInit.version ?? null;
            setCloudSyncStatus('synced');
            const msg = 'Tickets iniciales subidos a Personal OS.';
            setCloudSyncMessage(msg);
            return { ok: true, msg };
          }
        }
        setCloudSyncStatus('error');
        const msg = res.error ?? 'No se pudo leer Personal OS.';
        setCloudSyncMessage(msg);
        return { ok: false, msg };
      }

      // Auto mode: pull + merge + push
      const pullRes = await pullTicketsSync(token, passphrase);
      if (!pullRes.ok) {
        setCloudSyncStatus('error');
        const msg = pullRes.error ?? 'Error conectando con Personal OS.';
        setCloudSyncMessage(msg);
        return { ok: false, msg };
      }
      if (pullRes.notInitialized) {
        const pushInit = await pushTicketsSync(token, current, passphrase, 0);
        if (!pushInit.ok) {
          setCloudSyncStatus('error');
          const msg = pushInit.error ?? 'Error al subir los tickets.';
          setCloudSyncMessage(msg);
          return { ok: false, msg };
        }
        syncVersionRef.current = pushInit.version ?? null;
        setCloudSyncStatus('synced');
        const msg = 'Tickets iniciales subidos a Personal OS.';
        setCloudSyncMessage(msg);
        return { ok: true, msg };
      }

      const merged = pullRes.state ? mergeTicketStates(current, pullRes.state) : current;
      skipNextAutoPushRef.current = true;
      const pushRes = await pushTicketsSync(token, merged, passphrase, pullRes.version ?? 0);
      if (pushRes.ok) {
        syncVersionRef.current = pushRes.version ?? null;
        setState(merged);
        setCloudSyncStatus('synced');
        const msg = pullRes.legacyPlaintext
          ? 'Sincronizado y cifrado en Personal OS.'
          : 'Sincronizado con Personal OS (tickets).';
        setCloudSyncMessage(msg);
        return { ok: true, msg };
      }
      setCloudSyncStatus('error');
      return { ok: false, msg: pushRes.error ?? 'Error guardando en Personal OS.' };
    },
    []
  );

  useEffect(() => {
    const hasCredentials = () =>
      Boolean(
        readSessionValue(SESSION_KEYS.syncToken).trim() &&
          readSessionValue(SESSION_KEYS.syncPassphrase).trim()
      );
    if (stateRef.current.settings.autoCloudSync && hasCredentials()) {
      void syncCloud('auto');
    }
    const onFocus = () => {
      if (stateRef.current.settings.autoCloudSync && hasCredentials()) {
        void syncCloud('auto');
      }
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [syncCloud]);

  useEffect(() => {
    const token = readSessionValue(SESSION_KEYS.syncToken).trim();
    const passphrase = readSessionValue(SESSION_KEYS.syncPassphrase).trim();
    if (!state.settings.autoCloudSync || !token || !passphrase) return;
    if (skipNextAutoPushRef.current) {
      skipNextAutoPushRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      void pushTicketsSync(token, stateRef.current, passphrase, syncVersionRef.current ?? 0).then((res) => {
        if (res.ok) {
          syncVersionRef.current = res.version ?? syncVersionRef.current;
          setCloudSyncStatus('synced');
        }
      });
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [state.updatedAt, state.settings.autoCloudSync]);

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

  const updateReceipt: TicketContextValue['updateReceipt'] = useCallback((id, input) => {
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

    setState((prev) => {
      const nextReceipts = prev.receipts.map((r) =>
        r.id === id
          ? {
              ...r,
              merchant: cleanMerchant,
              date: input.date,
              total,
              items: hydratedItems,
              notes: input.notes?.trim() || undefined,
            }
          : r
      );
      return {
        ...prev,
        updatedAt: Date.now(),
        receipts: nextReceipts,
        summaryByMonth: computeSummaryByMonth(nextReceipts),
      };
    });
  }, []);

  const saveReceiptImage = useCallback(
    async (receiptId: string, source: File | Blob | string): Promise<boolean> => {
      try {
        const dataUrl = await compressImageToDataUrl(source);
        const ok = await putReceiptImage(receiptId, dataUrl);
        if (ok) {
          setReceiptImageIds((prev) => {
            const next = new Set(prev);
            next.add(receiptId);
            return next;
          });
        }
        return ok;
      } catch {
        return false;
      }
    },
    []
  );

  const getReceiptImage = useCallback((receiptId: string) => {
    return readStoredReceiptImage(receiptId);
  }, []);

  const deleteReceiptImage = useCallback(async (receiptId: string) => {
    await removeStoredReceiptImage(receiptId);
    setReceiptImageIds((prev) => {
      if (!prev.has(receiptId)) return prev;
      const next = new Set(prev);
      next.delete(receiptId);
      return next;
    });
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
    void deleteReceiptImage(id);
  }, [deleteReceiptImage]);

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
    const empty = createEmptyTicketState();
    setState((prev) => ({
      ...empty,
      settings: {
        ...empty.settings,
        githubToken: undefined,
        gistId: undefined,
        visionApiKey: prev.settings.visionApiKey,
      },
    }));
    writeLocalStorageSafe(empty);
    void clearPersistedState();
    void clearAllReceiptImages().then(() => setReceiptImageIds(new Set()));
  }, []);

  const exportBackupJSON = useCallback(() => {
    const safe: TicketAppState = {
      ...stateRef.current,
      summaryByMonth: computeSummaryByMonth(stateRef.current.receipts),
      settings: {
        ...stateRef.current.settings,
        githubToken: undefined,
        gistId: undefined,
        visionApiKey: undefined,
      },
    };
    return JSON.stringify(safe, null, 2);
  }, []);

  const exportBackupJSONAsync = useCallback(async () => {
    const safe: TicketAppState & { receiptImages?: Record<string, string> } = {
      ...stateRef.current,
      summaryByMonth: computeSummaryByMonth(stateRef.current.receipts),
      settings: {
        ...stateRef.current.settings,
        githubToken: undefined,
        gistId: undefined,
        visionApiKey: undefined,
      },
    };
    const allImages = await getAllReceiptImages();
    const validIds = new Set(stateRef.current.receipts.map((r) => r.id));
    const attached: Record<string, string> = {};
    for (const [id, dataUrl] of Object.entries(allImages)) {
      if (validIds.has(id)) attached[id] = dataUrl;
    }
    if (Object.keys(attached).length > 0) {
      safe.receiptImages = attached;
    }
    return JSON.stringify(safe, null, 2);
  }, []);

  const applyImportedState = useCallback((incoming: TicketAppState) => {
    const clean = sanitizePersistedState({
      ...incoming,
      updatedAt: Date.now(),
    });
    writeLocalStorageSafe(clean);
    void savePersistedState(clean);
    void requestPersistentStorage();
    setState((prev) => ({
      ...clean,
      settings: {
        ...clean.settings,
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

  const importBackupJSONAsync = useCallback(
    async (
      raw: string
    ): Promise<{ ok: boolean; error?: string; importedImages?: number }> => {
      try {
        const parsed = JSON.parse(raw) as TicketAppState & { receiptImages?: unknown };
        if (!parsed || !Array.isArray(parsed.receipts)) {
          return { ok: false, error: 'El JSON no tiene formato válido de TicketLog.' };
        }
        const clean = sanitizePersistedState({
          ...parsed,
          updatedAt: Date.now(),
        });
        writeLocalStorageSafe(clean);
        await savePersistedState(clean);
        void requestPersistentStorage();
        setState((prev) => ({
          ...clean,
          settings: {
            ...clean.settings,
            visionApiKey: prev.settings.visionApiKey,
          },
        }));
        const imagesMap = sanitizeReceiptImagesMap(parsed.receiptImages);
        let importedImages = 0;
        if (Object.keys(imagesMap).length > 0) {
          importedImages = await putManyReceiptImages(imagesMap);
          const ids = await listReceiptImageIds();
          setReceiptImageIds(new Set(ids));
        }
        return { ok: true, importedImages };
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
        updateReceipt,
        deleteReceipt,
        updatePantryItemStatus,
        adjustPantryExpiryDays,
        updateSettings,
        clearDemoData,
        resetAllData,
        exportBackupJSON,
        exportBackupJSONAsync,
        importBackupJSON,
        importBackupJSONAsync,
        applyImportedState,
        receiptImageIds,
        saveReceiptImage,
        getReceiptImage,
        deleteReceiptImage,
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
