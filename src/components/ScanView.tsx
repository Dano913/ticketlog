import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FileText,
  Loader2,
  Plus,
  ShoppingCart,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useTickets } from '../context/TicketContext';
import {
  GROCERY_GROUP_META,
  type GroceryItemGroup,
  type ReceiptLineItem,
  type TicketTab,
} from '../types/tickets';
import {
  addDaysISO,
  computeReplenishmentSuggestions,
  formatEUR,
  guessGroceryMetadata,
  normalizeProductName,
  toISODate,
  uid,
} from '../utils/format';
import { analyzeReceiptInput, parseReceiptTextOffline } from '../utils/scanner';
import { CameraModal } from './CameraModal';

interface ScanViewProps {
  onNavigate: (tab: TicketTab) => void;
}

const SAMPLE_MERCADONA_TEXT = `MERCADONA S.A.
15/12/2026 19:20
2 PECHUGA POLLO FILETE 4,60 9,20
1 SALMON FRESCO BANDEJA 6,95
1 HUEVOS CAMPEROS 12UD 2,65
2 QUESO FRESCO BATIDO 1,15 2,30
1 PLATANO CANARIAS 2,15
1 ARROZ BASMATI 1KG 1,85
1 CHOCOLATE NEGRO 85% 1,65
1 DETERGENTE ROPA LIQUIDO 4,95
1 PAPEL HIGIENICO DOBLE 3,80
TOTAL (€) 35,50`;

export const ScanView: React.FC<ScanViewProps> = ({ onNavigate }) => {
  const { state, saveReceipt, clearDemoData } = useTickets();

  const [scanning, setScanning] = useState(false);
  const [useAI, setUseAI] = useState(false);
  const [scanProgress, setScanProgress] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [zoomPreview, setZoomPreview] = useState(false);
  const [ocrDebugText, setOcrDebugText] = useState('');
  const [showOcrText, setShowOcrText] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pastedText, setPastedText] = useState('');

  const [merchant, setMerchant] = useState('');
  const [date, setDate] = useState(() => toISODate());
  const [total, setTotal] = useState('');
  const [items, setItems] = useState<ReceiptLineItem[]>([]);
  const [hasDraft, setHasDraft] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn' | 'err'; msg: string } | null>(
    null
  );

  const dueToBuy = useMemo(
    () =>
      computeReplenishmentSuggestions(state.receipts).filter(
        (s) => s.status === 'overdue' || s.status === 'soon'
      ),
    [state.receipts]
  );

  const processFile = async (file: File) => {
    setScanning(true);
    setScanProgress('Preparando ticket...');
    setFeedback(null);
    setOcrDebugText('');
    setShowOcrText(false);
    try {
      const { draft, previewUrl: url, rawExtractedText, warning } = await analyzeReceiptInput({
        file,
        visionApiKey: useAI ? state.settings.visionApiKey : undefined,
        onProgress: (m) => setScanProgress(m),
      });
      setPreviewUrl(url);
      setOcrDebugText(rawExtractedText ?? '');
      setMerchant(draft.merchant || 'Supermercado');
      setDate(draft.date);
      setTotal(draft.total > 0 ? draft.total.toFixed(2) : '');
      setItems(draft.items);
      setHasDraft(true);

      if (warning) {
        setFeedback({ type: 'warn', msg: warning });
      } else {
        const label =
          draft.sourceEngine === 'ai-vision'
            ? `IA Visión${draft.usedModel ? ` (${draft.usedModel})` : ''}`
            : draft.sourceEngine === 'local-ocr'
            ? 'OCR Español'
            : 'Lector PDF';
        setFeedback({
          type: 'ok',
          msg: `Leído con ${label}: ${draft.items.length} productos detectados. Revisa y guarda.`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Error al analizar el ticket.',
      });
    } finally {
      setScanning(false);
      setScanProgress('');
    }
  };

  const handlePasteExtract = () => {
    if (!pastedText.trim()) return;
    const draft = parseReceiptTextOffline(pastedText, toISODate());
    setPreviewUrl(null);
    setMerchant(draft.merchant);
    setDate(draft.date);
    setTotal(draft.total > 0 ? draft.total.toFixed(2) : '');
    setItems(draft.items);
    setHasDraft(true);
    setShowPasteBox(false);
    setFeedback({
      type: 'ok',
      msg: `Extraídos ${draft.items.length} productos de ${draft.merchant}.`,
    });
  };

  const handleDemoLoad = () => {
    const draft = parseReceiptTextOffline(SAMPLE_MERCADONA_TEXT, toISODate());
    setPreviewUrl(null);
    setMerchant(draft.merchant);
    setDate(toISODate());
    setTotal(draft.total.toFixed(2));
    setItems(draft.items);
    setHasDraft(true);
    setFeedback({
      type: 'ok',
      msg: 'Ticket de ejemplo cargado con frescura de nevera y separación comida/hogar.',
    });
  };

  const addLine = () => {
    setItems((prev) => [
      ...prev,
      {
        id: uid('item'),
        name: '',
        normalizedName: '',
        quantity: 1,
        unitPrice: 0,
        totalPrice: 0,
        group: 'comida_base',
        isFresh: false,
        shelfLifeDays: null,
      },
    ]);
    setHasDraft(true);
  };

  const updateItem = (id: string, patch: Partial<ReceiptLineItem>) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const next = { ...it, ...patch };
        if (patch.name !== undefined) {
          next.normalizedName = normalizeProductName(patch.name) || patch.name.toLowerCase();
          if (it.totalPrice === 0 && patch.name.length > 3) {
            const g = guessGroceryMetadata(patch.name);
            next.group = g.group;
            next.isFresh = g.isFresh;
            next.shelfLifeDays = g.shelfLifeDays;
          }
        }
        if (patch.totalPrice !== undefined || patch.quantity !== undefined) {
          const q = Math.max(0.01, next.quantity || 1);
          next.unitPrice = Number((next.totalPrice / q).toFixed(2));
        }
        if (next.isFresh && !next.shelfLifeDays) next.shelfLifeDays = 5;
        if (!next.isFresh) {
          next.shelfLifeDays = null;
          next.estimatedExpiryDate = undefined;
        } else if (next.shelfLifeDays) {
          next.estimatedExpiryDate = addDaysISO(date, next.shelfLifeDays);
        }
        return next;
      })
    );
  };

  const itemsSum = Number(items.reduce((a, i) => a + (Number(i.totalPrice) || 0), 0).toFixed(2));

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const finalTotal = Number(total) || itemsSum;
    if (finalTotal <= 0) {
      setFeedback({ type: 'err', msg: 'Introduce un importe total mayor que 0 €.' });
      return;
    }
    const cleanItems = items.filter((i) => i.name.trim() && i.totalPrice >= 0);
    const saved = saveReceipt({
      merchant: merchant || 'Supermercado',
      date,
      total: finalTotal,
      items: cleanItems,
    });
    setHasDraft(false);
    setItems([]);
    setMerchant('');
    setTotal('');
    setPreviewUrl(null);
    setFeedback({
      type: 'ok',
      msg: `Ticket de ${saved.merchant} (${formatEUR(saved.total)}) guardado en historial, nevera y precios.`,
    });
  };

  return (
    <div className="space-y-5 pb-24 md:pb-10">
      {state.hasDemoData && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs sm:text-sm text-amber-200">
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Datos de ejemplo activos para probar nevera y radar de precios.</span>
          </div>
          <button
            onClick={clearDemoData}
            className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-xs cursor-pointer"
          >
            Vaciar ejemplo
          </button>
        </div>
      )}

      <div>
        <h2 className="text-xl font-extrabold text-white">Escanear Ticket de Compra</h2>
        <p className="text-xs text-zinc-400">
          Fotografía el ticket en el súper, sube un PDF digital (Mercadona/Lidl/Carrefour) o pega el texto
        </p>
      </div>

      {dueToBuy.length > 0 && !hasDraft && (
        <div className="rounded-2xl bg-zinc-900 border border-amber-400/30 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-zinc-200 min-w-0">
            <ShoppingCart className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="truncate">
              Probablemente toca reponer:{' '}
              <strong>
                {dueToBuy
                  .slice(0, 2)
                  .map((d) => d.displayName)
                  .join(', ')}
              </strong>
              {dueToBuy.length > 2 ? ` y ${dueToBuy.length - 2} más` : ''}
            </span>
          </div>
          <button
            onClick={() => onNavigate('fridge')}
            className="px-3 py-1.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/30 text-amber-300 font-bold text-xs shrink-0 cursor-pointer"
          >
            Ver lista
          </button>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-2xl border px-4 py-3 flex items-start justify-between gap-3 text-xs sm:text-sm ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
              : feedback.type === 'warn'
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            )}
            <span>{feedback.msg}</span>
          </div>
          {feedback.type === 'ok' && !hasDraft && (
            <button
              onClick={() => onNavigate('tickets')}
              className="text-xs font-bold underline shrink-0 cursor-pointer"
            >
              Ver tickets
            </button>
          )}
        </div>
      )}

      {/* Drop / Camera Zone */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files?.[0];
          if (f) void processFile(f);
        }}
        className="rounded-2xl border-2 border-dashed border-zinc-800 hover:border-amber-400/50 bg-zinc-900/60 p-6 text-center transition"
      >
        {scanning ? (
          <div className="py-6 flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 text-amber-400 animate-spin" />
            <p className="text-sm font-bold text-white">{scanProgress || 'Analizando ticket...'}</p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-400/15 border border-amber-400/30 flex items-center justify-center mx-auto">
              <Camera className="w-6 h-6 text-amber-400" />
            </div>
            <div>
              <h3 className="font-bold text-base text-white">
                Haz foto al ticket o arrastra aquí un PDF / Imagen
              </h3>
              <p className="text-xs text-zinc-400 mt-1">
                {state.settings.visionApiKey?.trim() && useAI
                  ? 'IA Visión activada: el ticket se enviará al proveedor externo configurado.'
                  : 'Modo local por defecto (PDF + QR Veri*Factu + OCR). La IA de visión solo se usa si la activas abajo.'}
              </p>
            </div>

            {state.settings.visionApiKey?.trim() && (
              <label className="flex items-start justify-center gap-2 text-xs text-zinc-300 cursor-pointer max-w-xl mx-auto text-left">
                <input
                  type="checkbox"
                  checked={useAI}
                  onChange={(e) => setUseAI(e.target.checked)}
                  className="mt-0.5 accent-amber-400"
                />
                <span>
                  Usar IA de visión para este ticket (opcional). Al activarlo, la imagen/PDF se envía al proveedor externo configurado.
                </span>
              </label>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-extrabold text-xs sm:text-sm transition cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                Abrir Cámara / Foto
              </button>

              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-semibold text-xs sm:text-sm transition cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>Subir PDF o Imagen</span>
                <input
                  type="file"
                  accept="image/*,application/pdf,.pdf"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void processFile(f);
                    e.target.value = '';
                  }}
                />
              </label>

              <button
                type="button"
                onClick={() => setShowPasteBox((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-xs font-semibold cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                Pegar texto
              </button>

              <button
                type="button"
                onClick={handleDemoLoad}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Demo Mercadona
              </button>
            </div>
          </div>
        )}
      </div>

      {showPasteBox && (
        <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-3">
          <textarea
            rows={5}
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
            placeholder="Pega las líneas de tu ticket digital..."
            className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-zinc-200 font-mono focus:outline-none focus:border-amber-400"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowPasteBox(false)}
              className="px-3 py-1.5 text-xs text-zinc-400 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handlePasteExtract}
              className="px-4 py-1.5 rounded-xl bg-amber-400 text-zinc-950 font-bold text-xs cursor-pointer"
            >
              Extraer productos
            </button>
          </div>
        </div>
      )}

      {!hasDraft && (
        <div className="text-center">
          <button
            type="button"
            onClick={addLine}
            className="text-xs text-zinc-400 hover:text-amber-300 underline cursor-pointer"
          >
            O crear un ticket manualmente sin foto
          </button>
        </div>
      )}

      {/* Workbench */}
      {hasDraft && (
        <form
          onSubmit={handleSave}
          className={`grid grid-cols-1 ${
            previewUrl ? 'lg:grid-cols-12' : ''
          } gap-5 rounded-2xl bg-zinc-900/90 border border-zinc-800 p-5`}
        >
          {previewUrl && (
            <div className="lg:col-span-5 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-zinc-400">Foto del ticket</p>
                <button
                  type="button"
                  onClick={() => setZoomPreview((z) => !z)}
                  className="text-[11px] font-semibold text-amber-400 cursor-pointer"
                >
                  {zoomPreview ? 'Ajustar (1×)' : 'Ampliar (2×)'}
                </button>
              </div>
              <div
                onClick={() => setZoomPreview((z) => !z)}
                className="rounded-xl overflow-auto border border-zinc-800 bg-zinc-950 max-h-[600px] cursor-zoom-in"
              >
                <img
                  src={previewUrl}
                  alt="Ticket"
                  className={zoomPreview ? 'w-[180%] max-w-none h-auto' : 'w-full h-auto object-contain'}
                />
              </div>
            </div>
          )}

          <div className={previewUrl ? 'lg:col-span-7 space-y-4' : 'space-y-4'}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-400 mb-1">
                  Supermercado / Tienda
                </label>
                <input
                  type="text"
                  required
                  value={merchant}
                  onChange={(e) => setMerchant(e.target.value)}
                  placeholder="Mercadona, Lidl..."
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Fecha</label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-zinc-400">Total (€)</label>
                  {itemsSum > 0 && (
                    <button
                      type="button"
                      onClick={() => setTotal(itemsSum.toFixed(2))}
                      className="text-[10px] text-amber-400 hover:underline cursor-pointer"
                    >
                      Usar suma ({itemsSum.toFixed(2)})
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={total}
                  onChange={(e) => setTotal(e.target.value)}
                  placeholder={itemsSum.toFixed(2)}
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm font-extrabold text-emerald-400 tabular-nums focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            {/* Products + Live Reconciliation */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold text-white">Productos ({items.length})</span>
                  {Number(total) > 0 && items.length > 0 && (() => {
                    const diff = Number((Number(total) - itemsSum).toFixed(2));
                    const ok = Math.abs(diff) <= 0.05;
                    return (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums border ${
                          ok
                            ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                            : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                        }`}
                      >
                        {ok
                          ? `✓ Cuadra (${formatEUR(itemsSum)})`
                          : `Suma: ${formatEUR(itemsSum)} · Dif: ${diff > 0 ? '+' : ''}${formatEUR(diff)}`}
                      </span>
                    );
                  })()}
                </div>
                <button
                  type="button"
                  onClick={addLine}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-amber-300 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Añadir producto
                </button>
              </div>

              <div className="space-y-2.5 max-h-[440px] overflow-y-auto pr-1">
                {items.map((it, idx) => {
                  const gm = GROCERY_GROUP_META[it.group];
                  return (
                    <div
                      key={it.id}
                      className="rounded-xl bg-zinc-950/80 border border-zinc-800/90 p-3 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-zinc-500 w-5 text-right tabular-nums shrink-0">
                          {idx + 1}.
                        </span>
                        <input
                          type="text"
                          value={it.name}
                          onChange={(e) => updateItem(it.id, { name: e.target.value })}
                          placeholder="Nombre del producto"
                          className="flex-1 min-w-0 rounded-lg bg-zinc-900 border border-zinc-800 px-3 py-1.5 text-sm font-semibold text-white focus:outline-none focus:border-amber-400"
                        />
                        <div className="relative w-24 shrink-0">
                          <input
                            type="number"
                            step="0.01"
                            value={it.totalPrice || ''}
                            onChange={(e) =>
                              updateItem(it.id, { totalPrice: Number(e.target.value) || 0 })
                            }
                            placeholder="0.00"
                            className="w-full rounded-lg bg-zinc-900 border border-zinc-800 pl-2.5 pr-6 py-1.5 text-right text-sm font-extrabold text-emerald-400 tabular-nums focus:outline-none"
                          />
                          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-zinc-500">
                            €
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setItems((p) => p.filter((x) => x.id !== it.id))}
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pl-7 text-xs">
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1 text-zinc-400">
                            <span>Ud:</span>
                            <input
                              type="number"
                              min="1"
                              value={it.quantity}
                              onChange={(e) =>
                                updateItem(it.id, { quantity: Number(e.target.value) || 1 })
                              }
                              className="w-12 rounded-md bg-zinc-900 border border-zinc-800 px-1.5 py-0.5 text-center text-zinc-200 tabular-nums"
                            />
                          </label>
                          <select
                            value={it.group}
                            onChange={(e) =>
                              updateItem(it.id, { group: e.target.value as GroceryItemGroup })
                            }
                            className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${gm.badgeClass}`}
                          >
                            {Object.entries(GROCERY_GROUP_META).map(([k, m]) => (
                              <option key={k} value={k} className="bg-zinc-900 text-zinc-100">
                                {m.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            updateItem(it.id, {
                              isFresh: !it.isFresh,
                              shelfLifeDays: !it.isFresh ? 5 : null,
                            })
                          }
                          className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                            it.isFresh
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-500'
                          }`}
                        >
                          {it.isFresh ? `Fresco (+${it.shelfLifeDays ?? 5}d)` : 'Despensa / Seco'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {ocrDebugText && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowOcrText((v) => !v)}
                  className="text-[11px] text-zinc-400 hover:text-amber-300 underline cursor-pointer"
                >
                  {showOcrText ? 'Ocultar texto leído' : 'Ver texto OCR leído'}
                </button>
                {showOcrText && (
                  <pre className="mt-2 rounded-xl bg-zinc-950 border border-zinc-800 p-3 text-[11px] text-zinc-300 whitespace-pre-wrap max-h-40 overflow-y-auto font-mono">
                    {ocrDebugText}
                  </pre>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2.5 pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => {
                  setHasDraft(false);
                  setItems([]);
                  setPreviewUrl(null);
                }}
                className="px-4 py-2 rounded-xl bg-zinc-800 text-xs font-semibold text-zinc-300 cursor-pointer"
              >
                Descartar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-extrabold text-xs sm:text-sm cursor-pointer"
              >
                Guardar Ticket
              </button>
            </div>
          </div>
        </form>
      )}

      <CameraModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(f) => void processFile(f)}
      />
    </div>
  );
};
