import React, { useEffect, useState } from 'react';
import { Loader2, Trash2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useTickets } from '../context/TicketContext';
import type { ReceiptRecord } from '../types/tickets';
import { formatEUR, formatShortDate } from '../utils/format';

interface ReceiptImageModalProps {
  receipt: ReceiptRecord | null;
  onClose: () => void;
}

export const ReceiptImageModal: React.FC<ReceiptImageModalProps> = ({ receipt, onClose }) => {
  const { getReceiptImage, deleteReceiptImage } = useTickets();
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (!receipt) {
      setImageUrl(null);
      setZoomed(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setZoomed(false);
    void getReceiptImage(receipt.id).then((url) => {
      if (!cancelled) {
        setImageUrl(url);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [receipt, getReceiptImage]);

  useEffect(() => {
    if (!receipt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [receipt, onClose]);

  if (!receipt) return null;

  const handleDeletePhoto = async () => {
    if (!window.confirm('¿Eliminar solo la foto guardada de este ticket?')) return;
    await deleteReceiptImage(receipt.id);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/90 flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label={`Foto del ticket ${receipt.merchant}`}
    >
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10 bg-[#0a0a0a]">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white truncate">{receipt.merchant}</p>
          <p className="text-[11px] text-white/60 tabular-nums">
            {formatShortDate(receipt.date)} · {formatEUR(receipt.total)}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {imageUrl && (
            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              className="w-8 h-8 rounded-[var(--radius-sm)] border border-white/15 bg-white/5 hover:bg-white/10 text-white/80 inline-flex items-center justify-center cursor-pointer"
              title={zoomed ? 'Ajustar a pantalla' : 'Ampliar'}
              aria-label={zoomed ? 'Ajustar a pantalla' : 'Ampliar'}
            >
              {zoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
            </button>
          )}
          {imageUrl && (
            <button
              type="button"
              onClick={() => void handleDeletePhoto()}
              className="w-8 h-8 rounded-[var(--radius-sm)] border border-white/15 bg-white/5 hover:bg-red-500/20 text-white/70 hover:text-red-400 inline-flex items-center justify-center cursor-pointer"
              title="Eliminar foto"
              aria-label="Eliminar foto"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-[var(--radius-sm)] border border-white/15 bg-white/5 hover:bg-white/10 text-white inline-flex items-center justify-center cursor-pointer"
            title="Cerrar"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        className="flex-1 overflow-auto p-4 flex items-center justify-center"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {loading ? (
          <div className="flex items-center gap-2 text-xs text-white/70">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
            Cargando foto...
          </div>
        ) : imageUrl ? (
          <img
            src={imageUrl}
            alt={`Ticket ${receipt.merchant} ${receipt.date}`}
            onClick={() => setZoomed((z) => !z)}
            className={`rounded-[var(--radius)] border border-white/10 transition-all cursor-zoom-in ${
              zoomed
                ? 'w-auto max-w-none max-h-none cursor-zoom-out'
                : 'max-w-full max-h-[82vh] object-contain'
            }`}
          />
        ) : (
          <p className="text-sm text-white/60">No hay foto guardada para este ticket.</p>
        )}
      </div>
    </div>
  );
};
