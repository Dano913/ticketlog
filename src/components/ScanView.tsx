import React, { useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useTickets } from '../context/TicketContext';
import {
  GROCERY_GROUP_META,
  type GroceryItemGroup,
  type ReceiptLineItem,
  type ReceiptRecord,
  type TicketTab,
} from '../types/tickets';
import {
  addDaysISO,
  formatEUR,
  guessGroceryMetadata,
  normalizeProductName,
  toISODate,
  uid,
} from '../utils/format';
import { analyzeReceiptInput } from '../utils/scanner';
import { CameraModal } from './CameraModal';

interface ScanViewProps {
  onNavigate?: (tab: TicketTab) => void;
  editingReceipt?: ReceiptRecord | null;
  onDone?: () => void;
}

export const ScanView: React.FC<ScanViewProps> = ({ onNavigate, editingReceipt, onDone }) => {
  const { state, saveReceipt, updateReceipt } = useTickets();

  const [scanning, setScanning] = useState(false);
  const [useAI, setUseAI] = useState(false);
  const [scanProgress, setScanProgress] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [zoomPreview, setZoomPreview] = useState(false);
  const [ocrDebugText, setOcrDebugText] = useState('');

  const [merchant, setMerchant] = useState(editingReceipt?.merchant ?? '');
  const [date, setDate] = useState(() => editingReceipt?.date ?? toISODate());
  const [total, setTotal] = useState(
    editingReceipt && editingReceipt.total > 0 ? editingReceipt.total.toFixed(2) : ''
  );
  const [items, setItems] = useState<ReceiptLineItem[]>(
    editingReceipt ? editingReceipt.items.map((it) => ({ ...it })) : []
  );
  const [hasDraft, setHasDraft] = useState(Boolean(editingReceipt));
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn' | 'err'; msg: string } | null>(
    null
  );

  const processFile = async (file: File) => {
    setScanning(true);
    setScanProgress('Preparando ticket...');
    setFeedback(null);
    setOcrDebugText('');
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
          msg: `Leído con ${label}: ${draft.items.length} producto(s). Revisa y guarda.`,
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
  };

  const startManualDraft = () => {
    setMerchant('Supermercado');
    setDate(toISODate());
    setTotal('');
    setHasDraft(true);
    if (items.length === 0) addLine();
  };

  const updateLine = (id: string, patch: Partial<ReceiptLineItem>) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const next = { ...it, ...patch };
        if (patch.name !== undefined) {
          next.normalizedName = normalizeProductName(patch.name);
          const meta = guessGroceryMetadata(patch.name);
          if (!it.name.trim()) {
            next.group = meta.group;
            next.isFresh = meta.isFresh;
            next.shelfLifeDays = meta.shelfLifeDays;
          }
        }
        if (patch.quantity !== undefined || patch.totalPrice !== undefined) {
          const qty = Math.max(0.01, Number(next.quantity) || 1);
          next.unitPrice = Number(((Number(next.totalPrice) || 0) / qty).toFixed(2));
        }
        if (next.isFresh && next.shelfLifeDays) {
          next.estimatedExpiryDate = addDaysISO(date, next.shelfLifeDays);
        }
        return next;
      })
    );
  };

  const removeLine = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const itemsSum = Number(
    items.reduce((acc, i) => acc + (Number(i.totalPrice) || 0), 0).toFixed(2)
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanItems = items
      .filter((i) => i.name.trim() && (Number(i.totalPrice) || 0) > 0)
      .map((i) => ({
        ...i,
        name: i.name.trim(),
        normalizedName: normalizeProductName(i.name),
        quantity: Math.max(0.01, Number(i.quantity) || 1),
        totalPrice: Number((Number(i.totalPrice) || 0).toFixed(2)),
        unitPrice: Number(
          ((Number(i.totalPrice) || 0) / Math.max(0.01, Number(i.quantity) || 1)).toFixed(2)
        ),
        estimatedExpiryDate:
          i.isFresh && i.shelfLifeDays ? addDaysISO(date, i.shelfLifeDays) : undefined,
        pantryStatus: i.isFresh ? i.pantryStatus ?? ('fresh' as const) : undefined,
      }));

    const parsedTotal = parseFloat(total.replace(',', '.')) || itemsSum;
    if (parsedTotal <= 0 && cleanItems.length === 0) {
      setFeedback({ type: 'err', msg: 'Añade al menos un producto o el importe total.' });
      return;
    }

    const payload = {
      merchant: merchant.trim() || 'Supermercado',
      date,
      total: parsedTotal > 0 ? parsedTotal : itemsSum,
      items: cleanItems,
    };

    if (editingReceipt) {
      updateReceipt(editingReceipt.id, payload);
    } else {
      saveReceipt(payload);
    }
    setHasDraft(false);
    setMerchant('');
    setTotal('');
    setItems([]);
    setPreviewUrl(null);
    setOcrDebugText('');
    setFeedback({
      type: 'ok',
      msg: editingReceipt ? 'Ticket actualizado.' : 'Ticket guardado correctamente.',
    });
    onDone?.();
    onNavigate?.('tickets');
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className="rounded-[var(--radius)] border px-3.5 py-2.5 text-xs flex items-center gap-2"
          style={
            feedback.type === 'ok'
              ? {
                  backgroundColor: 'var(--active)',
                  borderColor: 'var(--active-border)',
                  color: 'var(--accent-text)',
                }
              : feedback.type === 'warn'
              ? {
                  backgroundColor: 'var(--warning-bg)',
                  borderColor: 'var(--warning-border)',
                  color: 'var(--warning)',
                }
              : {
                  backgroundColor: 'var(--danger-bg)',
                  borderColor: 'var(--danger-border)',
                  color: 'var(--danger)',
                }
          }
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span className="flex-1">{feedback.msg}</span>
        </div>
      )}

      {/* Zona de escaneo (solo cuando no estamos editando un ticket existente) */}
      {!editingReceipt && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) void processFile(f);
          }}
          className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] hover:border-[var(--active-border)] bg-[var(--surface)] p-5 text-center transition-colors"
        >
          {scanning ? (
            <div className="py-5 flex flex-col items-center gap-2.5">
              <Loader2 className="w-7 h-7 text-[var(--accent-text)] animate-spin" />
              <p className="text-xs sm:text-sm font-semibold text-[var(--text)]">
                {scanProgress || 'Analizando ticket...'}
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="space-y-1">
                <p className="font-semibold text-sm text-[var(--text)]">
                  Foto al ticket o sube un PDF / imagen
                </p>
                <p className="text-xs text-[var(--text-dim)]">
                  Lectura local (PDF + QR Veri*Factu + OCR)
                </p>
              </div>

              {state.settings.visionApiKey?.trim() && (
                <label className="inline-flex items-center justify-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useAI}
                    onChange={(e) => setUseAI(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  <span>Usar IA de visión (envía el ticket al proveedor configurado)</span>
                </label>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setCameraOpen(true)}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[var(--radius)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  Cámara / Foto
                </button>

                <label className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-[var(--text)] font-semibold text-xs sm:text-sm transition-colors cursor-pointer">
                  <Upload className="w-4 h-4 text-[var(--accent-text)]" />
                  <span>PDF / Imagen</span>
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

                {!hasDraft && (
                  <button
                    type="button"
                    onClick={startManualDraft}
                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--active-border)] text-[var(--text-muted)] hover:text-[var(--text)] font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[var(--accent-text)]" />
                    Manual
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Formulario de revisión / edición */}
      {hasDraft && (
        <form
          onSubmit={handleSave}
          className="rounded-[var(--radius-lg)] bg-[var(--surface)] border border-[var(--border)] p-4 sm:p-5 space-y-4"
        >
          {previewUrl && (
            <div className="flex items-center gap-3 rounded-[var(--radius)] bg-[var(--bg)] border border-[var(--border)] p-2.5">
              <img
                src={previewUrl}
                alt="Vista previa ticket"
                onClick={() => setZoomPreview(true)}
                className="w-12 h-16 object-cover rounded-[var(--radius-sm)] border border-[var(--border)] cursor-zoom-in shrink-0"
              />
              <div className="text-xs min-w-0">
                <p className="font-semibold text-[var(--text)]">Imagen del ticket</p>
                <button
                  type="button"
                  onClick={() => setZoomPreview(true)}
                  className="text-[var(--accent-text)] hover:underline cursor-pointer mt-0.5"
                >
                  Ampliar para verificar
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                Supermercado / Tienda
              </label>
              <input
                type="text"
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                required
                placeholder="Ej. Mercadona"
                className="w-full h-9 rounded-[var(--radius-sm)] bg-[var(--bg)] border border-[var(--border)] px-3 text-sm text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[var(--text-muted)] mb-1">Fecha</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full h-9 rounded-[var(--radius-sm)] bg-[var(--bg)] border border-[var(--border)] px-3 text-sm text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                Total (€) {itemsSum > 0 && `· Suma: ${formatEUR(itemsSum)}`}
              </label>
              <input
                type="number"
                step="0.01"
                value={total}
                onChange={(e) => setTotal(e.target.value)}
                placeholder={itemsSum > 0 ? itemsSum.toFixed(2) : '0.00'}
                className="w-full h-9 rounded-[var(--radius-sm)] bg-[var(--bg)] border border-[var(--active-border)] px-3 text-sm font-bold text-[var(--accent-text)] tabular-nums focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-dim)]">
                Productos ({items.length})
              </span>
              <button
                type="button"
                onClick={addLine}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[var(--radius-sm)] bg-[var(--active)] border border-[var(--active-border)] text-[var(--accent-text)] text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Añadir producto
              </button>
            </div>

            {items.length > 0 && (
              <div className="space-y-2">
                {items.map((it) => (
                  <div
                    key={it.id}
                    className="rounded-[var(--radius)] bg-[var(--bg)] border border-[var(--border)] p-2.5 space-y-2"
                  >
                    <div className="grid grid-cols-12 gap-1.5 items-center">
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        value={it.quantity}
                        onChange={(e) =>
                          updateLine(it.id, { quantity: parseFloat(e.target.value) || 1 })
                        }
                        title="Cantidad"
                        className="col-span-2 h-8 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] px-1.5 text-xs text-center tabular-nums text-[var(--text)]"
                      />
                      <input
                        type="text"
                        value={it.name}
                        onChange={(e) => updateLine(it.id, { name: e.target.value })}
                        placeholder="Nombre del producto"
                        className="col-span-6 h-8 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] px-2 text-xs text-[var(--text)]"
                      />
                      <input
                        type="number"
                        step="0.01"
                        value={it.totalPrice || ''}
                        onChange={(e) =>
                          updateLine(it.id, { totalPrice: parseFloat(e.target.value) || 0 })
                        }
                        placeholder="0.00"
                        title="Importe total (€)"
                        className="col-span-3 h-8 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] px-2 text-xs text-right tabular-nums text-[var(--text)]"
                      />
                      <button
                        type="button"
                        onClick={() => removeLine(it.id)}
                        className="col-span-1 h-8 inline-flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--danger)] cursor-pointer"
                        aria-label="Quitar producto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <select
                        value={it.group}
                        onChange={(e) =>
                          updateLine(it.id, { group: e.target.value as GroceryItemGroup })
                        }
                        className="h-7 rounded-[var(--radius-sm)] bg-[var(--surface)] border border-[var(--border)] px-2 text-[11px] text-[var(--text-muted)]"
                      >
                        {(Object.keys(GROCERY_GROUP_META) as GroceryItemGroup[]).map((g) => (
                          <option key={g} value={g}>
                            {GROCERY_GROUP_META[g].label}
                          </option>
                        ))}
                      </select>

                      <label className="inline-flex items-center gap-1.5 text-[var(--text-muted)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={it.isFresh}
                          onChange={(e) =>
                            updateLine(it.id, {
                              isFresh: e.target.checked,
                              shelfLifeDays: e.target.checked ? it.shelfLifeDays || 5 : null,
                            })
                          }
                          className="accent-[var(--accent)]"
                        />
                        <span>Fresco (nevera)</span>
                        {it.isFresh && (
                          <input
                            type="number"
                            min="1"
                            max="365"
                            value={it.shelfLifeDays ?? 5}
                            onChange={(e) =>
                              updateLine(it.id, {
                                shelfLifeDays: Math.max(1, parseInt(e.target.value, 10) || 5),
                              })
                            }
                            className="w-12 h-6 rounded bg-[var(--surface)] border border-[var(--border)] px-1 text-center tabular-nums text-[var(--text)]"
                          />
                        )}
                        {it.isFresh && <span>días</span>}
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {ocrDebugText && (
            <details className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)]">
              <summary className="list-none cursor-pointer px-3 py-2 text-[11px] text-[var(--text-dim)] hover:text-[var(--text)] flex items-center justify-between">
                <span>Ver texto leído (solo local)</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </summary>
              <pre className="px-3 pb-3 pt-1 text-[10px] leading-relaxed text-[var(--text-muted)] font-mono whitespace-pre-wrap break-words max-h-40 overflow-y-auto border-t border-[var(--border)]">
                {ocrDebugText}
              </pre>
            </details>
          )}

          <div className="pt-2 border-t border-[var(--border)] flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setHasDraft(false);
                setPreviewUrl(null);
                setOcrDebugText('');
                onDone?.();
              }}
              className="px-3.5 h-9 rounded-[var(--radius-sm)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 h-9 rounded-[var(--radius-sm)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-xs sm:text-sm font-semibold text-[var(--on-accent)] transition-colors cursor-pointer"
            >
              {editingReceipt ? 'Guardar cambios' : 'Guardar ticket'}
            </button>
          </div>
        </form>
      )}

      <CameraModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => {
          setCameraOpen(false);
          void processFile(file);
        }}
      />

      {zoomPreview && previewUrl && (
        <div
          onClick={() => setZoomPreview(false)}
          className="fixed inset-0 z-50 bg-black/90 p-4 flex items-center justify-center cursor-zoom-out"
        >
          <img
            src={previewUrl}
            alt="Ticket ampliado"
            className="max-w-full max-h-[90vh] rounded-[var(--radius)] object-contain"
          />
        </div>
      )}
    </div>
  );
};
