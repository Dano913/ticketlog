import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Database,
  Download,
  KeyRound,
  Moon,
  RefreshCw,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useTickets } from '../context/TicketContext';
import { useTheme } from '../context/useTheme';
import { toISODate } from '../utils/format';
import { decodeBackupCode, encodeBackupCode, SYNC_APP_ID } from '../utils/sync';
import {
  SESSION_KEYS,
  pairSyncDevice,
  readSessionValue,
  writeSessionValue,
} from '../utils/syncCrypto';

interface SettingsViewProps {
  canInstallPWA: boolean;
  onInstallPWA: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = () => {
  const {
    state,
    cloudSyncStatus,
    cloudSyncMessage,
    syncCloud,
    updateSettings,
    clearDemoData,
    resetAllData,
    exportBackupJSONAsync,
    importBackupJSONAsync,
    applyImportedState,
    receiptImageIds,
  } = useTickets();
  const { theme, setTheme } = useTheme();

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [pairCodeInput, setPairCodeInput] = useState('');
  const [passphraseInput, setPassphraseInput] = useState(
    readSessionValue(SESSION_KEYS.syncPassphrase)
  );
  const [paired, setPaired] = useState(Boolean(readSessionValue(SESSION_KEYS.syncToken).trim()));
  const [visionKeyInput, setVisionKeyInput] = useState(state.settings.visionApiKey ?? '');
  const [pasteCode, setPasteCode] = useState('');

  const handleCloudAction = async (mode: 'push' | 'pull' | 'auto') => {
    const res = await syncCloud(mode);
    setFeedback({ type: res.ok ? 'ok' : 'err', msg: res.msg });
  };

  const handleApplyPair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pairCodeInput.trim()) return;
    const result = await pairSyncDevice(pairCodeInput.trim());
    if (!result.ok || !result.token) {
      setFeedback({ type: 'err', msg: result.error ?? 'No se pudo emparejar el dispositivo.' });
      return;
    }
    writeSessionValue(SESSION_KEYS.syncToken, result.token);
    updateSettings({ autoCloudSync: true });
    setPaired(true);
    setPairCodeInput('');
    const scopes = result.scopes?.length ? result.scopes.join(', ') : 'sin alcances';
    setFeedback({
      type: 'ok',
      msg: `Emparejado (${scopes}). Escribe la frase de cifrado y pulsa Sincronizar.`,
    });
  };

  const handleSavePassphrase = () => {
    writeSessionValue(SESSION_KEYS.syncPassphrase, passphraseInput.trim());
    setFeedback({ type: 'ok', msg: 'Frase de cifrado guardada en esta sesión.' });
  };

  const handleSaveVisionKey = () => {
    updateSettings({ visionApiKey: visionKeyInput.trim() || undefined });
    setFeedback({
      type: 'ok',
      msg: visionKeyInput.trim()
        ? 'Clave IA guardada solo en esta pestaña.'
        : 'Clave IA eliminada.',
    });
  };

  const handleExportJSON = async () => {
    const json = await exportBackupJSONAsync();
    const filename = `cesto-backup-${toISODate()}.json`;
    const blob = new Blob([json], { type: 'application/json' });

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const file = new File([blob], filename, { type: 'application/json' });
        if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: filename });
          setFeedback({ type: 'ok', msg: 'Copia JSON lista para guardar o compartir.' });
          return;
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setFeedback({ type: 'ok', msg: 'Copia JSON descargada.' });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const text = await f.text();
    const res = await importBackupJSONAsync(text);
    const imgSuffix =
      res.ok && res.importedImages && res.importedImages > 0
        ? ` (${res.importedImages} foto${res.importedImages === 1 ? '' : 's'} guardada${res.importedImages === 1 ? '' : 's'})`
        : '';
    setFeedback({
      type: res.ok ? 'ok' : 'err',
      msg: res.ok
        ? `Datos restaurados correctamente${imgSuffix}.`
        : res.error ?? 'Error al importar.',
    });
  };

  const handleCopyBackupCode = async () => {
    try {
      const code = await encodeBackupCode(state);
      await navigator.clipboard.writeText(code);
      setFeedback({ type: 'ok', msg: 'Código TICKETLOG1 copiado.' });
    } catch {
      setFeedback({ type: 'err', msg: 'No se pudo copiar.' });
    }
  };

  const handleApplyBackupCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteCode.trim()) return;
    try {
      const parsed = await decodeBackupCode(pasteCode);
      applyImportedState(parsed);
      setPasteCode('');
      setFeedback({ type: 'ok', msg: 'Tickets restaurados desde el código.' });
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Código inválido.' });
    }
  };

  return (
    <div className="space-y-4 max-w-3xl">
      {feedback && (
        <div
          className="rounded-[var(--radius)] border px-3.5 py-2.5 text-xs flex items-center justify-between gap-2"
          style={
            feedback.type === 'ok'
              ? {
                  backgroundColor: 'var(--active)',
                  borderColor: 'var(--active-border)',
                  color: 'var(--accent-text)',
                }
              : {
                  backgroundColor: 'var(--danger-bg)',
                  borderColor: 'var(--danger-border)',
                  color: 'var(--danger)',
                }
          }
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {feedback.msg}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs opacity-80 hover:opacity-100 cursor-pointer shrink-0"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* 1. Sincronización Personal OS (esquemática en 3 pasos) */}
      <section className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-[var(--accent-text)]" />
            <h2 className="text-sm font-semibold text-[var(--text)]">Sincronización Personal OS</h2>
            <code className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-2)] text-[var(--text-dim)]">
              {SYNC_APP_ID}
            </code>
          </div>
          <span
            className="text-[11px] font-semibold px-2 py-0.5 rounded-[var(--radius-sm)] border"
            style={
              paired
                ? {
                    backgroundColor: 'var(--active)',
                    borderColor: 'var(--active-border)',
                    color: 'var(--accent-text)',
                  }
                : {
                    backgroundColor: 'var(--surface-2)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-muted)',
                  }
            }
          >
            {cloudSyncStatus === 'syncing'
              ? 'Sincronizando...'
              : paired
              ? 'Emparejado'
              : 'Sin emparejar'}
          </span>
        </div>

        <div className="p-4 space-y-3.5">
          {/* Paso 1 */}
          <form onSubmit={(e) => void handleApplyPair(e)} className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-muted)]">
              1. Código de emparejamiento (Personal OS)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={pairCodeInput}
                onChange={(e) => setPairCodeInput(e.target.value)}
                placeholder="Pega el código de emparejamiento..."
                className="flex-1 h-9 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-3 text-xs sm:text-sm text-[var(--text)] placeholder:text-[var(--text-dim)] focus:border-[var(--accent)] focus:outline-none"
              />
              <button
                type="submit"
                className="px-3.5 h-9 rounded-[var(--radius-sm)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-xs font-semibold text-[var(--on-accent)] cursor-pointer shrink-0"
              >
                Emparejar
              </button>
            </div>
          </form>

          {/* Paso 2 */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-muted)]">
              2. Frase de cifrado (AES-GCM, compartida entre dispositivos)
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                value={passphraseInput}
                onChange={(e) => setPassphraseInput(e.target.value)}
                placeholder="Mínimo 6 caracteres..."
                className="flex-1 h-9 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-3 text-xs sm:text-sm text-[var(--text)] placeholder:text-[var(--text-dim)] focus:border-[var(--accent)] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSavePassphrase}
                className="px-3.5 h-9 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold text-[var(--text)] cursor-pointer shrink-0"
              >
                Guardar
              </button>
            </div>
          </div>

          {/* Paso 3 */}
          <div className="pt-2 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={state.settings.autoCloudSync}
                onChange={(e) => updateSettings({ autoCloudSync: e.target.checked })}
                className="accent-[var(--accent)]"
              />
              Auto-sync al guardar
            </label>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleCloudAction('auto')}
                disabled={cloudSyncStatus === 'syncing'}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[var(--radius-sm)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-xs font-semibold text-[var(--on-accent)] cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${cloudSyncStatus === 'syncing' ? 'animate-spin' : ''}`}
                />
                Sincronizar
              </button>
              <button
                type="button"
                onClick={() => void handleCloudAction('push')}
                disabled={cloudSyncStatus === 'syncing'}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                title="Subir local a la nube"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                Subir
              </button>
              <button
                type="button"
                onClick={() => void handleCloudAction('pull')}
                disabled={cloudSyncStatus === 'syncing'}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                title="Descargar desde la nube"
              >
                <CloudDownload className="w-3.5 h-3.5" />
                Bajar
              </button>
            </div>
          </div>

          {cloudSyncMessage && (
            <p className="text-[11px] text-[var(--text-dim)]">{cloudSyncMessage}</p>
          )}
        </div>
      </section>

      {/* 2. Apariencia (Oscuro / Claro beige) */}
      <section className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[var(--text)]">Apariencia</p>
          <p className="text-[11px] text-[var(--text-dim)]">Tema oscuro plano o claro beige</p>
        </div>
        <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] p-0.5">
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-[4px] text-xs font-semibold transition-colors cursor-pointer ${
              theme === 'dark'
                ? 'bg-[var(--active)] text-[var(--accent-text)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            Oscuro
          </button>
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-[4px] text-xs font-semibold transition-colors cursor-pointer ${
              theme === 'light'
                ? 'bg-[var(--active)] text-[var(--accent-text)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            Beige
          </button>
        </div>
      </section>

      {/* 3. Datos completos (.json) */}
      <section className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
            <Database className="w-4 h-4 text-[var(--accent-text)]" />
            Datos completos (.json)
          </span>
          <span className="text-[11px] text-[var(--text-dim)] tabular-nums">
            {state.receipts.length} ticket(s)
            {receiptImageIds.size > 0 ? ` · ${receiptImageIds.size} foto(s)` : ''}
          </span>
        </div>
        <div className="p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 h-9 rounded-[var(--radius-sm)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] px-3.5 text-xs font-semibold text-[var(--on-accent)] transition-colors">
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleImportFile(e)}
                className="sr-only"
              />
              <Upload className="w-3.5 h-3.5" />
              Subir datos (.json)
            </label>
            <button
              type="button"
              onClick={() => void handleExportJSON()}
              className="inline-flex items-center gap-1.5 h-9 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--active-border)] px-3.5 text-xs font-semibold text-[var(--text)] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              Descargar copia (.json)
            </button>
            {state.hasDemoData && (
              <button
                type="button"
                onClick={clearDemoData}
                className="inline-flex items-center gap-1.5 h-9 rounded-[var(--radius-sm)] border border-[var(--active-border)] bg-[var(--active)] px-3 text-xs font-semibold text-[var(--accent-text)] cursor-pointer"
              >
                Limpiar demo
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (window.confirm('¿Seguro que quieres borrar todos los tickets locales?')) {
                  resetAllData();
                  setFeedback({ type: 'ok', msg: 'Datos locales reiniciados.' });
                }
              }}
              className="inline-flex items-center gap-1.5 h-9 rounded-[var(--radius-sm)] border px-3 text-xs font-semibold cursor-pointer sm:ml-auto"
              style={{
                backgroundColor: 'var(--danger-bg)',
                borderColor: 'var(--danger-border)',
                color: 'var(--danger)',
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              Empezar de cero
            </button>
          </div>

          <details className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)]">
            <summary className="list-none px-3 py-2 text-[11px] font-medium text-[var(--text-dim)] hover:text-[var(--text)] flex items-center justify-between cursor-pointer select-none">
              <span>Transferir por código rápido (TICKETLOG1)</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </summary>
            <div className="p-3 pt-2 border-t border-[var(--border)] space-y-2">
              <button
                type="button"
                onClick={() => void handleCopyBackupCode()}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text)] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                Copiar código
              </button>
              <form onSubmit={(e) => void handleApplyBackupCode(e)} className="flex gap-2">
                <input
                  type="text"
                  value={pasteCode}
                  onChange={(e) => setPasteCode(e.target.value)}
                  placeholder="Pegar código TICKETLOG1:..."
                  className="flex-1 h-8 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--text)]"
                />
                <button
                  type="submit"
                  className="px-3 h-8 rounded-[var(--radius-sm)] bg-[var(--active)] border border-[var(--active-border)] text-xs font-semibold text-[var(--accent-text)] cursor-pointer"
                >
                  Cargar
                </button>
              </form>
            </div>
          </details>
        </div>
      </section>

      {/* 4. Clave IA Visión (plegada) */}
      <details className="rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] overflow-hidden group">
        <summary className="list-none px-4 py-3 flex items-center justify-between gap-2 text-sm font-semibold text-[var(--text)] hover:bg-[var(--surface-2)]/40 transition-colors cursor-pointer select-none">
          <span className="inline-flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[var(--text-muted)]" />
            Clave IA Visión opcional (solo si quieres IA en fotos)
          </span>
          <ChevronDown className="w-4 h-4 text-[var(--text-dim)] transition-transform group-open:rotate-180" />
        </summary>
        <div className="p-4 pt-3 border-t border-[var(--border)] space-y-2.5">
          <p className="text-xs text-[var(--text-muted)]">
            Por defecto los tickets se leen 100 % en local (PDF, QR y OCR). Solo pega una clave
            (Groq, Gemini, OpenRouter u OpenAI) si quieres activar IA en fotos. Vive solo en esta
            pestaña.
          </p>
          <div className="flex gap-2">
            <input
              type="password"
              value={visionKeyInput}
              onChange={(e) => setVisionKeyInput(e.target.value)}
              placeholder="gsk_... / AIza... / sk-..."
              className="flex-1 h-9 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-3 text-xs sm:text-sm text-[var(--text)] placeholder:text-[var(--text-dim)] focus:border-[var(--accent)] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSaveVisionKey}
              className="px-3.5 h-9 rounded-[var(--radius-sm)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-xs font-semibold text-[var(--on-accent)] cursor-pointer shrink-0"
            >
              Guardar
            </button>
          </div>
        </div>
      </details>
    </div>
  );
};
