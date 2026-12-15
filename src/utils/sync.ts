import type { TicketAppState } from '../types/tickets';
import { computeSummaryByMonth } from './format';

export const TICKETS_GIST_FILENAME = 'tickets_compra.json';
const SYNC_PREFIX = 'TICKETLOG1:';
const PAIR_PREFIX = 'TICKETLOGPAIR:';

function sanitizeForGist(state: TicketAppState): TicketAppState {
  return {
    module: 'tickets',
    version: 1,
    updatedAt: state.updatedAt ?? Date.now(),
    hasDemoData: state.hasDemoData,
    deletedIds: state.deletedIds,
    receipts: state.receipts,
    summaryByMonth: computeSummaryByMonth(state.receipts),
    settings: {
      autoCloudSync: state.settings.autoCloudSync,
      gistId: state.settings.gistId,
      githubToken: undefined,
      visionApiKey: undefined,
    },
  };
}

export function encodePairingCode(token: string, gistId: string): string {
  return `${PAIR_PREFIX}${btoa(JSON.stringify({ t: token.trim(), g: gistId.trim() }))}`;
}

export function decodePairingCode(raw: string): { token: string; gistId: string } {
  const trimmed = raw.trim();
  const b64 = trimmed.startsWith(PAIR_PREFIX)
    ? trimmed.slice(PAIR_PREFIX.length)
    : trimmed.startsWith('CASHLOGPAIR:')
    ? trimmed.slice('CASHLOGPAIR:'.length)
    : '';
  if (!b64) {
    throw new Error('Pega un código TICKETLOGPAIR:... o CASHLOGPAIR:...');
  }
  const parsed = JSON.parse(atob(b64)) as { t?: string; g?: string };
  if (!parsed.t || !parsed.g) throw new Error('Código de vinculación incompleto.');
  return { token: parsed.t, gistId: parsed.g };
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
      githubToken: local.settings.githubToken,
      gistId: local.settings.gistId || remote.settings.gistId,
      visionApiKey: local.settings.visionApiKey,
    },
  };
}

export async function encodeBackupCode(state: TicketAppState): Promise<string> {
  const json = JSON.stringify(sanitizeForGist(state));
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

function ghHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };
}

export interface GistSyncResult {
  ok: boolean;
  state?: TicketAppState;
  gistId?: string;
  notInitialized?: boolean;
  error?: string;
}

export async function pushTicketsGist(
  token: string,
  gistId: string,
  state: TicketAppState
): Promise<GistSyncResult> {
  if (!token.trim()) return { ok: false, error: 'Introduce tu GitHub Token (permiso gist).' };

  const safe = sanitizeForGist({ ...state, settings: { ...state.settings, gistId } });

  if (!gistId.trim()) {
    try {
      const res = await fetch('https://api.github.com/gists', {
        method: 'POST',
        headers: ghHeaders(token),
        body: JSON.stringify({
          description: 'Ecosistema Personal — Datos privados sincronizados (Tickets + Finanzas)',
          public: false,
          files: {
            [TICKETS_GIST_FILENAME]: { content: JSON.stringify(safe, null, 2) },
          },
        }),
      });
      if (!res.ok) {
        return {
          ok: false,
          error:
            res.status === 401
              ? 'Token de GitHub inválido o sin permiso "gist".'
              : `Error GitHub (${res.status})`,
        };
      }
      const data = (await res.json()) as { id?: string };
      if (!data.id) return { ok: false, error: 'GitHub no devolvió Gist ID.' };
      return { ok: true, gistId: data.id };
    } catch {
      return { ok: false, error: 'Sin conexión con GitHub.' };
    }
  }

  try {
    const res = await fetch(`https://api.github.com/gists/${gistId.trim()}`, {
      method: 'PATCH',
      headers: ghHeaders(token),
      body: JSON.stringify({
        files: {
          [TICKETS_GIST_FILENAME]: { content: JSON.stringify(safe, null, 2) },
        },
      }),
    });
    if (!res.ok) {
      return {
        ok: false,
        error:
          res.status === 404
            ? 'Gist ID no encontrado.'
            : res.status === 401
            ? 'Token inválido o caducado.'
            : `Error al guardar en Gist (${res.status}).`,
      };
    }
    return { ok: true, gistId: gistId.trim() };
  } catch {
    return { ok: false, error: 'Sin conexión con GitHub.' };
  }
}

export async function pullTicketsGist(token: string, gistId: string): Promise<GistSyncResult> {
  if (!token.trim() || !gistId.trim()) {
    return { ok: false, error: 'Falta GitHub Token o Gist ID.' };
  }
  try {
    const res = await fetch(`https://api.github.com/gists/${gistId.trim()}`, {
      method: 'GET',
      headers: ghHeaders(token),
      cache: 'no-store',
    });
    if (!res.ok) {
      return {
        ok: false,
        error:
          res.status === 404
            ? 'Gist no encontrado en GitHub.'
            : `Error al leer Gist (${res.status}).`,
      };
    }
    const data = (await res.json()) as { files?: Record<string, { content?: string }> };
    const fileObj = data.files?.[TICKETS_GIST_FILENAME];
    if (!fileObj?.content) {
      // Shared Gist exists (e.g. created by CashLog) but doesn't have tickets_compra.json yet!
      return { ok: true, notInitialized: true, gistId: gistId.trim() };
    }
    const remote = JSON.parse(fileObj.content) as TicketAppState;
    if (!remote || !Array.isArray(remote.receipts)) {
      return { ok: false, error: 'Formato inválido en tickets_compra.json.' };
    }
    return { ok: true, state: remote, gistId: gistId.trim() };
  } catch {
    return { ok: false, error: 'Sin conexión con GitHub.' };
  }
}
