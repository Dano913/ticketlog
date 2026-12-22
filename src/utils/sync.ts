import type { TicketAppState } from '../types/tickets';
import { computeSummaryByMonth } from './format';
import {
  SYNC_SCHEMA_VERSION,
  assertSupportedSchemaVersion,
  decryptRemoteJson,
  encryptPayload,
  syncApiGet,
  syncApiPut,
} from './syncCrypto';

export const SYNC_APP_ID = 'tickets';
const SYNC_PREFIX = 'TICKETLOG1:';

function sanitizeForSync(state: TicketAppState): TicketAppState & { schemaVersion: number } {
  return {
    schemaVersion: SYNC_SCHEMA_VERSION,
    module: 'tickets',
    version: 1,
    updatedAt: state.updatedAt ?? Date.now(),
    hasDemoData: state.hasDemoData,
    deletedIds: state.deletedIds,
    receipts: state.receipts,
    summaryByMonth: computeSummaryByMonth(state.receipts),
    settings: {
      autoCloudSync: state.settings.autoCloudSync,
      githubToken: undefined,
      gistId: undefined,
      visionApiKey: undefined,
    },
  };
}

export function mergeTicketStates(
  local: TicketAppState,
  remote: TicketAppState
): TicketAppState {
  const preferLocal = (local.updatedAt ?? 0) >= (remote.updatedAt ?? 0);
  const deletedSet = new Set([...(remote.deletedIds ?? []), ...(local.deletedIds ?? [])]);
  const demoCleared = local.hasDemoData === false || remote.hasDemoData === false;

  const map = new Map<string, TicketAppState['receipts'][number]>();
  const first = preferLocal ? remote.receipts : local.receipts;
  const second = preferLocal ? local.receipts : remote.receipts;

  for (const rec of first) {
    if (!rec?.id || deletedSet.has(rec.id)) continue;
    if (demoCleared && rec.isDemo) continue;
    map.set(rec.id, rec);
  }
  for (const rec of second) {
    if (!rec?.id || deletedSet.has(rec.id)) continue;
    if (demoCleared && rec.isDemo) continue;
    map.set(rec.id, rec);
  }

  const receipts = Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));

  return {
    module: 'tickets',
    version: 1,
    updatedAt: Math.max(local.updatedAt ?? 0, remote.updatedAt ?? 0, Date.now()),
    hasDemoData: !demoCleared,
    deletedIds: Array.from(deletedSet).slice(-500),
    receipts,
    summaryByMonth: computeSummaryByMonth(receipts),
    settings: {
      ...remote.settings,
      ...local.settings,
      githubToken: undefined,
      gistId: undefined,
      visionApiKey: local.settings.visionApiKey,
    },
  };
}

export async function encodeBackupCode(state: TicketAppState): Promise<string> {
  const json = JSON.stringify(sanitizeForSync(state));
  const bytes = new TextEncoder().encode(json);
  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('gzip');
      const writer = cs.writable.getWriter();
      writer.write(bytes);
      writer.close();
      const compressed = new Uint8Array(await new Response(cs.readable).arrayBuffer());
      let bin = '';
      for (let i = 0; i < compressed.length; i++) bin += String.fromCharCode(compressed[i]);
      return `${SYNC_PREFIX}GZ:${btoa(bin)}`;
    } catch {
      // Fallback
    }
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return `${SYNC_PREFIX}B64:${btoa(bin)}`;
}

export async function decodeBackupCode(raw: string): Promise<TicketAppState> {
  const trimmed = raw.trim();
  if (!trimmed.startsWith(SYNC_PREFIX)) {
    const parsed = JSON.parse(trimmed) as TicketAppState;
    if (!parsed || !Array.isArray(parsed.receipts)) {
      throw new Error('JSON o código no válido.');
    }
    return parsed;
  }
  const body = trimmed.slice(SYNC_PREFIX.length);
  const isGz = body.startsWith('GZ:');
  const b64 = isGz ? body.slice(3) : body.startsWith('B64:') ? body.slice(4) : body;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

  let jsonText: string;
  if (isGz) {
    const ds = new DecompressionStream('gzip');
    const writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();
    jsonText = await new Response(ds.readable).text();
  } else {
    jsonText = new TextDecoder().decode(bytes);
  }
  const parsed = JSON.parse(jsonText) as TicketAppState;
  if (!parsed || !Array.isArray(parsed.receipts)) {
    throw new Error('El código no contiene tickets válidos.');
  }
  return parsed;
}

export interface SyncResult {
  ok: boolean;
  state?: TicketAppState;
  version?: number;
  notInitialized?: boolean;
  legacyPlaintext?: boolean;
  conflict?: boolean;
  currentVersion?: number;
  error?: string;
}

export async function pushTicketsSync(
  token: string,
  state: TicketAppState,
  passphrase: string,
  baseVersion?: number
): Promise<SyncResult> {
  if (!passphrase.trim()) {
    return { ok: false, error: 'Configura la frase de cifrado de sincronización en Ajustes.' };
  }
  const safe = sanitizeForSync(state);
  let payload: unknown;
  try {
    payload = await encryptPayload(safe, passphrase);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'No se pudo cifrar el contenido.',
    };
  }
  const res = await syncApiPut(token, SYNC_APP_ID, SYNC_SCHEMA_VERSION, payload, baseVersion);
  if (!res.ok) {
    return {
      ok: false,
      conflict: res.conflict,
      currentVersion: res.currentVersion,
      error: res.error,
    };
  }
  return { ok: true, version: res.version };
}

export async function pullTicketsSync(
  token: string,
  passphrase: string
): Promise<SyncResult> {
  const res = await syncApiGet(token, SYNC_APP_ID);
  if (!res.ok) return { ok: false, error: res.error };
  if (res.notFound) return { ok: true, notInitialized: true, version: 0 };
  let remote: TicketAppState;
  let legacyPlaintext = false;
  try {
    const parsed = await decryptRemoteJson<TicketAppState>(
      JSON.stringify(res.payload),
      passphrase
    );
    assertSupportedSchemaVersion(parsed.data);
    remote = parsed.data;
    legacyPlaintext = parsed.legacyPlaintext;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'No se pudo descifrar el contenido remoto.',
    };
  }
  if (!remote || !Array.isArray(remote.receipts)) {
    return { ok: false, error: 'Formato inválido en los datos de Tickets.' };
  }
  return { ok: true, state: remote, version: res.version, legacyPlaintext };
}
