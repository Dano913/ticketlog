import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Database,
  Download,
  KeyRound,
  Link2,
  RefreshCw,
  RotateCcw,
  Settings,
  Smartphone,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useTickets } from '../context/TicketContext';
import { toISODate } from '../utils/format';
import {
  decodeBackupCode,
  decodePairingCode,
  encodeBackupCode,
  encodePairingCode,
  TICKETS_GIST_FILENAME,
} from '../utils/sync';
import { SESSION_KEYS, readSessionValue, writeSessionValue } from '../utils/syncCrypto';

interface SettingsViewProps {
  canInstallPWA: boolean;
  onInstallPWA: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ canInstallPWA, onInstallPWA }) => {
  const {
    state,
    cloudSyncStatus,
    cloudSyncMessage,
    syncCloud,
    updateSettings,
    clearDemoData,
    resetAllData,
    exportBackupJSON,
    importBackupJSON,
    applyImportedState,
  } = useTickets();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [pairCodeInput, setPairCodeInput] = useState('');
  const [passphraseInput, setPassphraseInput] = useState(
    readSessionValue(SESSION_KEYS.syncPassphrase)
  );
  const [pasteCode, setPasteCode] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const handleCloudAction = async (mode: 'push' | 'pull' | 'auto') => {
    const res = await syncCloud(mode);
    setFeedback({ type: res.ok ? 'ok' : 'err', msg: res.msg });
  };

  const handleCopyPairCode = async () => {
    const g = state.settings.gistId?.trim() ?? '';
    if (!g) {
      setFeedback({ type: 'err', msg: 'Conecta primero tu Gist ID para generar el código.' });
      return;
    }
    try {
      await navigator.clipboard.writeText(encodePairingCode(g));
      setFeedback({
        type: 'ok',
        msg: 'Código TICKETLOGPAIR v2 copiado (solo Gist ID, sin token). Introduce tu token y la frase de cifrado en el otro dispositivo.',
      });
    } catch {
      setFeedback({ type: 'err', msg: 'No se pudo copiar.' });
    }
  };

  const handleApplyPair = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pairCodeInput.trim()) return;
    try {
      const decoded = decodePairingCode(pairCodeInput);
      updateSettings({
        ...(decoded.legacyToken ? { githubToken: decoded.legacyToken } : {}),
        gistId: decoded.gistId,
        autoCloudSync: true,
      });
      setPairCodeInput('');
      setFeedback({
        type: 'ok',
        msg: decoded.isLegacy
          ? 'Código antiguo: incluía tu token y se ha importado. Rota ese token y genera un código nuevo (solo Gist ID). Introduce la frase de cifrado y pulsa "Sincronizar ahora".'
          : 'Gist vinculado (solo Gist ID). Introduce tu token de GitHub y la frase de cifrado en este dispositivo y pulsa "Sincronizar ahora".',
      });
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Código inválido.' });
    }
  };

  const handleExportJSON = () => {
    const blob = new Blob([exportBackupJSON()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ticketlog-backup-${toISODate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback({ type: 'ok', msg: 'Backup JSON descargado.' });
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importBackupJSON(String(reader.result ?? ''));
      setFeedback({
        type: res.ok ? 'ok' : 'err',
        msg: res.ok ? 'Respaldo restaurado.' : res.error ?? 'Error al importar.',
      });
    };
    reader.readAsText(f);
    e.target.value = '';
  };

  const handleCopyBackupCode = async () => {
    try {
      const code = await encodeBackupCode(state);
      await navigator.clipboard.writeText(code);
      setFeedback({ type: 'ok', msg: 'Código comprimido TICKETLOG1 copiado.' });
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

  const hasGistReady = Boolean(state.settings.gistId?.trim());

  return (
    <div className="space-y-6 pb-24 md:pb-10 max-w-3xl">
      <div>
        <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
          <Settings className="w-5 h-5 text-amber-400" />
          Ajustes, GitHub Gist e IA de Visión
        </h2>
        <p className="text-xs text-zinc-400">
          Guarda <code>{TICKETS_GIST_FILENAME}</code> en tu GitHub Gist compartido para conectarlo con tu app padre de Finanzas
        </p>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs sm:text-sm flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* 1. Vision AI Key (TOP PRIORITY so it's immediately visible!) */}
      <section className="rounded-2xl bg-zinc-900/90 border border-amber-400/25 p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-amber-400" />
          <h3 className="font-bold text-base text-white">Clave IA Visión para Tickets</h3>
        </div>
        <p className="text-xs text-zinc-400">
          Pega aquí tu clave de <strong>Groq (<code>gsk_...</code>)</strong>, <strong>Google Gemini (<code>AIza...</code> / <code>AQ....</code>)</strong>, <strong>OpenRouter (<code>sk-or-...</code>)</strong> u <strong>OpenAI (<code>sk-...</code>)</strong>. Se guarda solo en esta pestaña (sessionStorage), nunca en localStorage ni en el Gist. El modo local (PDF + QR + OCR) es el predeterminado; la IA solo se usa si la activas al escanear.
        </p>
        <div>
          <label className="block text-[11px] font-semibold text-zinc-400 mb-1 flex items-center gap-1">
            <KeyRound className="w-3 h-3 text-amber-400" />
            Clave IA Visión
          </label>
          <input
            type="password"
            value={state.settings.visionApiKey ?? ''}
            onChange={(e) => updateSettings({ visionApiKey: e.target.value })}
            placeholder="gsk_... (Groq), AIza... (Gemini), sk-or-... o sk-..."
            className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
          />
        </div>
      </section>

      {/* 2. Shared GitHub Gist Sync */}
      <section className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cloud className="w-5 h-5 text-sky-400" />
            <h3 className="font-bold text-base text-white">
              GitHub Gist Compartido (<code>{TICKETS_GIST_FILENAME}</code>)
            </h3>
          </div>
          <span className="text-xs text-zinc-400">
            {cloudSyncStatus === 'syncing'
              ? 'Sincronizando...'
              : cloudSyncStatus === 'synced'
              ? '✓ Gist al día'
              : 'Local'}
          </span>
        </div>

        <p className="text-xs text-zinc-400">
          Usa el <strong>mismo Gist ID y frase de cifrado</strong> en Cesto, Leson y Velt para que todos los módulos se combinen automáticamente sin backend. Los datos del Gist se guardan cifrados (AES-GCM); el token de GitHub se introduce en cada dispositivo y no viaja en el código de vinculación.
        </p>

        <div>
          <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
            Frase de cifrado compartida (misma en Cesto, Leson y Velt; solo en esta pestaña)
          </label>
          <input
            type="password"
            value={passphraseInput}
            onChange={(e) => {
              setPassphraseInput(e.target.value);
              writeSessionValue(SESSION_KEYS.syncPassphrase, e.target.value.trim());
            }}
            placeholder="Frase de cifrado del sync (no se guarda en disco)"
            className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
          />
          <p className="mt-1 text-[11px] text-zinc-500">
            Obligatoria para leer/escribir el Gist. Si la pierdes, no podrás descifrar los datos remotos; guarda una copia en Vaultwarden.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
              GitHub Token (permiso gist; solo en esta pestaña)
            </label>
            <input
              type="password"
              value={state.settings.githubToken ?? ''}
              onChange={(e) => updateSettings({ githubToken: e.target.value })}
              placeholder="ghp_... o github_pat_..."
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
              Gist ID (vacío = crear Gist privado)
            </label>
            <input
              type="text"
              value={state.settings.gistId ?? ''}
              onChange={(e) => updateSettings({ gistId: e.target.value })}
              placeholder="ID del Gist compartido"
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-200 font-mono focus:outline-none focus:border-sky-400"
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer">
          <input
            type="checkbox"
            checked={state.settings.autoCloudSync}
            onChange={(e) => updateSettings({ autoCloudSync: e.target.checked })}
            className="accent-amber-400 w-4 h-4"
          />
          Sincronizar automáticamente al guardar o abrir
        </label>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleCloudAction('auto')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 font-bold text-xs cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {state.settings.gistId?.trim() ? 'Sincronizar ahora' : 'Crear Gist y Conectar'}
          </button>
          <button
            type="button"
            onClick={() => void handleCloudAction('push')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-800 text-zinc-200 font-semibold text-xs cursor-pointer"
          >
            <CloudUpload className="w-3.5 h-3.5" />
            Subir
          </button>
          <button
            type="button"
            onClick={() => void handleCloudAction('pull')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-800 text-zinc-200 font-semibold text-xs cursor-pointer"
          >
            <CloudDownload className="w-3.5 h-3.5" />
            Descargar
          </button>
          {hasGistReady && (
            <button
              type="button"
              onClick={() => void handleCopyPairCode()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold text-xs cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              Copiar código vinculación
            </button>
          )}
        </div>

        <form onSubmit={handleApplyPair} className="flex gap-2">
          <input
            type="text"
            value={pairCodeInput}
            onChange={(e) => setPairCodeInput(e.target.value)}
            placeholder="Pega aquí TICKETLOGPAIR:... o CASHLOGPAIR:... para vincular en 1 paso"
            className="flex-1 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-zinc-200 focus:outline-none"
          />
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl bg-zinc-800 text-xs font-bold text-white cursor-pointer"
          >
            Vincular
          </button>
        </form>

        {cloudSyncMessage && <p className="text-[11px] text-zinc-500">{cloudSyncMessage}</p>}
      </section>

      {/* 3. Install PWA */}
      {canInstallPWA && (
        <section className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Smartphone className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="font-bold text-sm text-white">Instalar Cesto como App (PWA)</h3>
              <p className="text-xs text-zinc-400">Acceso directo independiente en PC o móvil</p>
            </div>
          </div>
          <button
            onClick={onInstallPWA}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-400 text-zinc-950 font-bold text-xs cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Instalar
          </button>
        </section>
      )}

      {/* 4. Backup & Reset */}
      <section className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Database className="w-5 h-5 text-emerald-400" />
          <h3 className="font-bold text-base text-white">Respaldo y Datos</h3>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportJSON}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-800 text-xs font-semibold text-zinc-100 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={handleImportFile}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-800 text-xs font-semibold text-zinc-100 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Importar JSON
          </button>
          <button
            type="button"
            onClick={() => void handleCopyBackupCode()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-800 text-xs font-semibold text-amber-300 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            Copiar código
          </button>
        </div>

        <form onSubmit={handleApplyBackupCode} className="flex gap-2">
          <input
            type="text"
            value={pasteCode}
            onChange={(e) => setPasteCode(e.target.value)}
            placeholder="Pega código TICKETLOG1:... para restaurar"
            className="flex-1 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-zinc-200 focus:outline-none"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-zinc-800 text-xs font-bold text-white cursor-pointer"
          >
            Aplicar
          </button>
        </form>

        <div className="pt-3 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          {state.hasDemoData && (
            <button
              type="button"
              onClick={clearDemoData}
              className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-bold cursor-pointer"
            >
              Limpiar solo ejemplo
            </button>
          )}
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Borrar todos los tickets
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-rose-300">¿Seguro?</span>
              <button
                type="button"
                onClick={() => {
                  resetAllData();
                  setConfirmReset(false);
                  setFeedback({ type: 'ok', msg: 'Tickets borrados.' });
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-500 text-white text-xs font-bold cursor-pointer"
              >
                Sí, borrar
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-300 text-xs cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
