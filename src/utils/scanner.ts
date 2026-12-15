import { GoogleGenAI } from '@google/genai';
import type { GroceryItemGroup, ReceiptLineItem } from '../types/tickets';
import {
  addDaysISO,
  guessGroceryMetadata,
  normalizeProductName,
  toISODate,
  uid,
} from './format';

export interface ParsedReceiptDraft {
  merchant: string;
  date: string;
  total: number;
  items: ReceiptLineItem[];
  sourceEngine: 'ai-vision' | 'local-ocr' | 'offline-parser' | 'demo';
  usedModel?: string;
}

interface FiscalQRInfo {
  raw: string;
  merchant?: string;
  date?: string;
  total?: number;
}

const KNOWN_SPANISH_NIFS: Record<string, string> = {
  A46103834: 'Mercadona',
  A60195278: 'Lidl',
  A28425270: 'Carrefour',
  A28164754: 'Dia',
  F46078986: 'Consum',
  A78008645: 'Alcampo',
  B81906655: 'Aldi',
  F20033361: 'Eroski',
  A28763043: 'Ahorramas',
  A08510034: 'Bonpreu',
  A28017895: 'El Corte Inglés',
};

const RECEIPT_PROMPT = `Eres un experto leyendo tickets de supermercado españoles (Mercadona, Lidl, Carrefour, Consum, Dia, Aldi, Alcampo, Eroski, restaurantes).
Analiza la imagen o imágenes del ticket (si hay 2 imágenes, son la parte superior e inferior solapadas del MISMO ticket para máxima nitidez: combínalas en una sola lista SIN duplicar líneas repetidas en el solape).

Devuelve EXCLUSIVAMENTE un objeto JSON válido con esta estructura exacta (sin texto extra ni markdown):
{
  "merchant": "Nombre limpio de la tienda (ej. Mercadona, Lidl, Carrefour)",
  "date": "YYYY-MM-DD",
  "total": 0.00,
  "items": [
    {
      "name": "Nombre completo y legible en español del producto (expande abreviaturas obvias, ej. PECH.POLLO -> Pechuga de pollo)",
      "normalizedName": "nombre genérico corto en minúsculas sin marcas ni pesos (ej. pechuga de pollo, leche entera, huevos camperos)",
      "quantity": 1,
      "unitPrice": 0.00,
      "totalPrice": 0.00,
      "group": "comida_base | caprichos_bebidas | hogar_limpieza | higiene | otros",
      "isFresh": true,
      "shelfLifeDays": 4
    }
  ]
}

REGLAS CRÍTICAS:
1. Lee TODOS Y CADA UNO de los productos del ticket de principio a fin, sin saltarte ninguno.
2. Productos al peso en 2 líneas (ej. "PLATANO" + "0,780 kg x 2,15 €/kg 1,68"): crea UN item con quantity=1, totalPrice=1.68 y unitPrice=1.68.
3. Packs (ej. "2 YOGUR GRIEGO 1,85 3,70"): quantity=2, unitPrice=1.85, totalPrice=3.70.
4. Verifica internamente que la suma de todos los totalPrice coincida con el total del ticket.
5. isFresh = true SOLO para perecederos de nevera/frutero: carne picada/pescado (3), pollo/pavo/ensalada bolsa (5), fruta/verdura (7), embutido/queso fresco (11), yogures/huevos (21). Secos, aceite, leche UHT, congelados, snacks, limpieza o higiene: isFresh=false, shelfLifeDays=null.`;

function parseSpanishNumber(raw: string): number {
  const cleaned = raw.replace(/[€\s]/g, '').trim();
  if (cleaned.includes(',') && cleaned.includes('.')) {
    return Number(cleaned.replace(/\./g, '').replace(',', '.')) || 0;
  }
  return Number(cleaned.replace(',', '.')) || 0;
}

function detectDateISO(text: string, fallbackISO: string): string {
  const m1 = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/);
  if (m1) {
    return `${m1[3]}-${m1[2].padStart(2, '0')}-${m1[1].padStart(2, '0')}`;
  }
  const m2 = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (m2) return m2[0];
  return fallbackISO;
}

export async function prepareFileForScan(
  file: File
): Promise<{ mimeType: string; base64Data: string; previewUrl: string | null }> {
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return { mimeType: 'application/pdf', base64Data: btoa(binary), previewUrl: null };
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const img = new Image();
      img.onerror = () => {
        const comma = dataUrl.indexOf(',');
        resolve({
          mimeType: file.type || 'image/jpeg',
          base64Data: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl,
          previewUrl: dataUrl,
        });
      };
      img.onload = () => {
        const maxDim = 2200;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          const comma = dataUrl.indexOf(',');
          resolve({
            mimeType: file.type || 'image/jpeg',
            base64Data: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl,
            previewUrl: dataUrl,
          });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressedUrl = canvas.toDataURL('image/jpeg', 0.94);
        const comma = compressedUrl.indexOf(',');
        resolve({
          mimeType: 'image/jpeg',
          base64Data: comma >= 0 ? compressedUrl.slice(comma + 1) : compressedUrl,
          previewUrl: compressedUrl,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

async function extractFiscalQRFromImage(dataUrl: string): Promise<FiscalQRInfo | null> {
  try {
    const jsQR = (await import('jsqr')).default;
    return await new Promise<FiscalQRInfo | null>((resolve) => {
      const img = new Image();
      img.onerror = () => resolve(null);
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxSide = 1400;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const r = Math.min(maxSide / width, maxSide / height);
          width = Math.round(width * r);
          height = Math.round(height * r);
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, width, height);
        const imageData = ctx.getImageData(0, 0, width, height);
        const code = jsQR(imageData.data, width, height, { inversionAttempts: 'dontInvert' });
        if (!code?.data) return resolve(null);

        const raw = code.data.trim();
        const info: FiscalQRInfo = { raw };
        try {
          const url = new URL(raw);
          const sp = url.searchParams;
          const nif = (sp.get('nif') ?? sp.get('NIF') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
          if (nif && KNOWN_SPANISH_NIFS[nif]) info.merchant = KNOWN_SPANISH_NIFS[nif];
          const fecha = sp.get('fecha') ?? sp.get('FECHA') ?? '';
          const m = fecha.match(/^(\d{2})[-/](\d{2})[-/](20\d{2})$/);
          if (m) info.date = `${m[3]}-${m[2]}-${m[1]}`;
          const imp = sp.get('importe') ?? sp.get('IMPORTE') ?? sp.get('total') ?? '';
          const val = parseSpanishNumber(imp);
          if (val > 0) info.total = val;
        } catch {
          // Non-URL QR
        }
        resolve(info);
      };
      img.src = dataUrl;
    });
  } catch {
    return null;
  }
}

async function preprocessImageForOCR(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => resolve(dataUrl);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(dataUrl);
      ctx.drawImage(img, 0, 0);
      const { width: w, height: h } = canvas;
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;

      const gray = new Uint8Array(w * h);
      for (let i = 0, p = 0; i < d.length; i += 4, p++) {
        gray[p] = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
      }

      const cols = 24;
      const rows = 24;
      const cellW = Math.max(1, Math.ceil(w / cols));
      const cellH = Math.max(1, Math.ceil(h / rows));
      const bgGrid = new Float32Array(cols * rows);

      for (let gy = 0; gy < rows; gy++) {
        const y0 = gy * cellH;
        const y1 = Math.min(h, y0 + cellH);
        for (let gx = 0; gx < cols; gx++) {
          const x0 = gx * cellW;
          const x1 = Math.min(w, x0 + cellW);
          let sum = 0;
          let maxVal = 0;
          let count = 0;
          for (let y = y0; y < y1; y += 2) {
            const rowOff = y * w;
            for (let x = x0; x < x1; x += 2) {
              const v = gray[rowOff + x];
              sum += v;
              if (v > maxVal) maxVal = v;
              count++;
            }
          }
          const mean = count > 0 ? sum / count : 200;
          bgGrid[gy * cols + gx] = Math.max(80, mean * 0.65 + maxVal * 0.35);
        }
      }

      for (let y = 0; y < h; y++) {
        const gy = Math.min(rows - 1, Math.floor(y / cellH));
        const rowOff = y * w;
        for (let x = 0; x < w; x++) {
          const gx = Math.min(cols - 1, Math.floor(x / cellW));
          const bg = bgGrid[gy * cols + gx];
          const norm = (gray[rowOff + x] / bg) * 255;
          const boosted = norm < 215 ? Math.max(0, (norm - 135) * 2.4 + 128) : 255;
          const v = Math.max(0, Math.min(255, Math.round(boosted)));
          const idx = (rowOff + x) * 4;
          d[idx] = v;
          d[idx + 1] = v;
          d[idx + 2] = v;
        }
      }

      ctx.putImageData(imgData, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    img.src = dataUrl;
  });
}

async function extractImageTextOCR(
  imageSource: string | File,
  onProgress?: (msg: string) => void
): Promise<string> {
  onProgress?.('Iniciando motor OCR en español...');
  const tesseract = await import('tesseract.js');
  const source =
    typeof imageSource === 'string' && imageSource.startsWith('data:image/')
      ? await preprocessImageForOCR(imageSource)
      : imageSource;

  const worker = await tesseract.createWorker('spa', 1, {
    logger: (m) => {
      if (!onProgress) return;
      const pct = Math.round((m.progress ?? 0) * 100);
      if (m.status === 'loading tesseract core') onProgress(`Cargando motor OCR (${pct}%)...`);
      else if (m.status === 'loading language traineddata')
        onProgress(`Descargando diccionario español (${pct}%)...`);
      else if (m.status === 'recognizing text') onProgress(`Leyendo líneas del ticket (${pct}%)...`);
    },
  });

  try {
    await worker.setParameters({
      tessedit_pageseg_mode: tesseract.PSM.SINGLE_BLOCK,
      preserve_interword_spaces: '1',
    });
    const ret = await worker.recognize(source);
    return ret.data.text ?? '';
  } finally {
    await worker.terminate();
  }
}

export async function extractPdfTextOffline(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();

  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const lines: string[] = [];

  for (let p = 1; p <= Math.min(doc.numPages, 6); p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    let lastY: number | null = null;
    let currentLine = '';

    for (const item of content.items) {
      if ('str' in item) {
        const y = Math.round(item.transform[5] ?? 0);
        if (lastY !== null && Math.abs(y - lastY) > 4) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = item.str;
        } else {
          currentLine += (currentLine ? ' ' : '') + item.str;
        }
        lastY = y;
      }
    }
    if (currentLine.trim()) lines.push(currentLine.trim());
  }

  return lines.join('\n');
}

function cleanReceiptOCRLine(raw: string): string {
  return raw
    .replace(/(\d)\s*([.,])\s*(\d[\doO])/g, (_m, a: string, sep: string, b: string) => {
      return `${a}${sep}${b.replace(/[oO]/g, '0')}`;
    })
    .replace(/(\d)[.,]([oO])(\d)/g, '$1,0$3')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildLineItem(
  name: string,
  qty: number,
  unitPrice: number,
  totalPrice: number,
  date: string
): ReceiptLineItem {
  const cleanName = name
    .replace(/^[*•\-–—|]+\s*/, '')
    .replace(/\s+[.*_\-|]+$/, '')
    .trim();
  const meta = guessGroceryMetadata(cleanName);
  return {
    id: uid('item'),
    name: cleanName,
    normalizedName: normalizeProductName(cleanName) || cleanName.toLowerCase(),
    quantity: qty,
    unitPrice,
    totalPrice,
    group: meta.group,
    isFresh: meta.isFresh,
    shelfLifeDays: meta.shelfLifeDays,
    estimatedExpiryDate:
      meta.isFresh && meta.shelfLifeDays ? addDaysISO(date, meta.shelfLifeDays) : undefined,
    pantryStatus: meta.isFresh ? 'fresh' : undefined,
  };
}

export function parseReceiptTextOffline(
  rawText: string,
  todayISO = toISODate(),
  qrHint?: FiscalQRInfo | null
): ParsedReceiptDraft {
  const lines = rawText.split(/\r?\n/).map(cleanReceiptOCRLine).filter(Boolean);

  const knownMerchants = [
    'Mercadona',
    'Lidl',
    'Carrefour',
    'Consum',
    'Alcampo',
    'Dia',
    'Aldi',
    'Eroski',
    'El Corte Inglés',
    'Ahorramas',
    'Bonpreu',
    'Repsol',
    'Cepsa',
    'Amazon',
  ];
  let merchant = qrHint?.merchant || 'Supermercado';
  if (merchant === 'Supermercado') {
    for (const km of knownMerchants) {
      if (rawText.toLowerCase().includes(km.toLowerCase())) {
        merchant = km;
        break;
      }
    }
  }
  if (merchant === 'Supermercado' && lines[0] && lines[0].length < 36) {
    merchant = lines[0];
  }

  const date = qrHint?.date || detectDateISO(rawText, todayISO);
  const items: ReceiptLineItem[] = [];
  let explicitTotal = qrHint?.total ?? 0;
  let reachedFooter = false;
  let pendingNameLine: { name: string; qty: number } | null = null;

  const headerSkipRe =
    /\b(factura\s+simplificada|tel[eé]fono|tel\.|nif|cif|calle|avda|avenida|c\/|c\.p\.|descripci[oó]n|p\.\s*unit|importe|cant|unidades|cajero|caja|op:|operaci[oó]n|ticket|fecha|hora|mercadona|lidl|carrefour|consum|alcampo|eroski|aldi|ahorramas)\b/i;

  const footerStartRe =
    /\b(total(?:\s*\(€\)|\s*a\s*pagar|\s*eur|\s*compra)?|subtotal|base\s+imponible|desglose\s+iva|cuota\s+iva|tarjeta|visa|mastercard|efectivo|entregado|cambio|devolucion|iva\s+incluido)\b/i;

  const ignorePriceLineRe =
    /\b(descuento|dto\.?|ahorro|cupon|cup[oó]n|promoci[oó]n|iva|base|cuota|%\s*\d)\b/i;

  for (const line of lines) {
    const totalMatch = line.match(
      /\b(?:total|importe\s+total|a\s*pagar)(?:\s*\(€\)|\s*eur|\s*a\s*pagar)?\s*[:\s]*(\d{1,4}[.,]\d{2})\b/i
    );
    if (totalMatch) {
      const val = parseSpanishNumber(totalMatch[1]);
      if (val > explicitTotal) explicitTotal = val;
      reachedFooter = true;
      pendingNameLine = null;
      continue;
    }

    if (footerStartRe.test(line)) {
      reachedFooter = true;
      pendingNameLine = null;
      continue;
    }

    if (reachedFooter) continue;
    if (headerSkipRe.test(line) || ignorePriceLineRe.test(line)) {
      pendingNameLine = null;
      continue;
    }
    if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}/.test(line) || /^\d{5}\s+[A-ZÁÉÍÓÚÑ]/i.test(line)) {
      pendingNameLine = null;
      continue;
    }

    const weightLineMatch = line.match(
      /(\d+[.,]\d{2,3})\s*k?g\b.*?(?:(\d+[.,]\d{2})\s*(?:€\/kg|e\/kg|eur\/kg)?\s*)?(\d{1,3}[.,]\d{2})\s*(?:€|E|EUR|[A-Z*])?$/i
    );
    if (weightLineMatch && pendingNameLine) {
      const totalPrice = parseSpanishNumber(weightLineMatch[3]);
      if (totalPrice > 0 && totalPrice < 400) {
        items.push(
          buildLineItem(`${pendingNameLine.name} (${weightLineMatch[1]} kg)`, 1, totalPrice, totalPrice, date)
        );
        pendingNameLine = null;
        continue;
      }
    }

    const multiLineMatch = line.match(
      /^(\d{1,2})\s*(?:ud|uds|u)?\s*[xX*]\s*(\d+[.,]\d{2})(?:\s*=?\s*(\d+[.,]\d{2}))?\s*(?:€|E|EUR|[A-Z*])?$/i
    );
    if (multiLineMatch && pendingNameLine) {
      const qty = Math.max(1, Number(multiLineMatch[1]) || 1);
      const unitP = parseSpanishNumber(multiLineMatch[2]);
      const totalP = multiLineMatch[3]
        ? parseSpanishNumber(multiLineMatch[3])
        : Number((qty * unitP).toFixed(2));
      if (totalP > 0 && totalP < 600) {
        items.push(buildLineItem(pendingNameLine.name, qty, unitP, totalP, date));
        pendingNameLine = null;
        continue;
      }
    }

    const orphanPriceMatch = line.match(
      /^(?:(\d{1,3}[.,]\d{2})\s+)?(\d{1,3}[.,]\d{2})\s*(?:€|E|EUR|[A-Z*])?$/
    );
    if (orphanPriceMatch && pendingNameLine) {
      const totalP = parseSpanishNumber(orphanPriceMatch[2]);
      const unitP = orphanPriceMatch[1]
        ? parseSpanishNumber(orphanPriceMatch[1])
        : Number((totalP / pendingNameLine.qty).toFixed(2));
      if (totalP > 0 && totalP < 400) {
        items.push(buildLineItem(pendingNameLine.name, pendingNameLine.qty, unitP, totalP, date));
        pendingNameLine = null;
        continue;
      }
    }

    const mMercadona = line.match(
      /^(\d{1,2})\s+([A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9.,/%+\-'\s]{2,52}?)\s+(?:(\d{1,3}[.,]\d{2})\s+)?(\d{1,3}[.,]\d{2})\s*(?:€|E|EUR|[A-Z*])?$/
    );
    if (mMercadona) {
      const qty = Math.max(1, Number(mMercadona[1]) || 1);
      const name = mMercadona[2].trim();
      const totalPrice = parseSpanishNumber(mMercadona[4]);
      const unitPrice = mMercadona[3]
        ? parseSpanishNumber(mMercadona[3])
        : Number((totalPrice / qty).toFixed(2));
      if (totalPrice > 0 && totalPrice < 600 && /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{2,}/.test(name)) {
        items.push(buildLineItem(name, qty, unitPrice, totalPrice, date));
        pendingNameLine = null;
        continue;
      }
    }

    const mGeneric = line.match(
      /^([A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9.,/%+\-'\s]{2,52}?)\s+(?:[xX](\d{1,2})\s+)?(?:(\d{1,3}[.,]\d{2})\s+)?(\d{1,3}[.,]\d{2})\s*(?:€|E|EUR|[A-Z*])?$/
    );
    if (mGeneric) {
      const name = mGeneric[1].trim();
      const qty = Math.max(1, Number(mGeneric[2]) || 1);
      const totalPrice = parseSpanishNumber(mGeneric[4]);
      const unitPrice = mGeneric[3]
        ? parseSpanishNumber(mGeneric[3])
        : Number((totalPrice / qty).toFixed(2));
      if (totalPrice > 0 && totalPrice < 600 && /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{2,}/.test(name)) {
        items.push(buildLineItem(name, qty, unitPrice, totalPrice, date));
        pendingNameLine = null;
        continue;
      }
    }

    const nameOnlyMatch = line.match(
      /^(?:(\d{1,2})\s+)?([A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9.,/%+\-'\s]{2,46})$/
    );
    if (nameOnlyMatch && !/\d+[.,]\d{2}/.test(line)) {
      pendingNameLine = {
        qty: Math.max(1, Number(nameOnlyMatch[1]) || 1),
        name: nameOnlyMatch[2].trim(),
      };
    } else {
      pendingNameLine = null;
    }
  }

  const itemsSum = Number(items.reduce((acc, it) => acc + it.totalPrice, 0).toFixed(2));
  const total = explicitTotal > 0 ? explicitTotal : itemsSum;

  return {
    merchant,
    date,
    total,
    items,
    sourceEngine: 'offline-parser',
  };
}

function hydrateReceiptResponse(
  raw: Record<string, unknown>,
  todayISO: string,
  usedModel?: string
): ParsedReceiptDraft {
  const merchant =
    typeof raw.merchant === 'string' && raw.merchant.trim() ? raw.merchant.trim() : 'Supermercado';
  const date =
    typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : todayISO;

  const validGroups: GroceryItemGroup[] = [
    'comida_base',
    'caprichos_bebidas',
    'hogar_limpieza',
    'higiene',
    'otros',
  ];

  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items: ReceiptLineItem[] = rawItems.map((entry) => {
    const it = (entry ?? {}) as Record<string, unknown>;
    const name = typeof it.name === 'string' && it.name.trim() ? it.name.trim() : 'Producto';
    const quantity = Math.max(0.01, Number(it.quantity) || 1);
    const totalPrice = Math.max(0, Number(it.totalPrice) || Number(it.unitPrice) || 0);
    const unitPrice =
      Number(it.unitPrice) > 0 ? Number(it.unitPrice) : Number((totalPrice / quantity).toFixed(2));
    const fallbackMeta = guessGroceryMetadata(name);
    const group: GroceryItemGroup = validGroups.includes(it.group as GroceryItemGroup)
      ? (it.group as GroceryItemGroup)
      : fallbackMeta.group;
    const isFresh = typeof it.isFresh === 'boolean' ? it.isFresh : fallbackMeta.isFresh;
    const shelfLifeDays =
      isFresh && Number(it.shelfLifeDays) > 0
        ? Math.round(Number(it.shelfLifeDays))
        : fallbackMeta.shelfLifeDays;

    return {
      id: uid('item'),
      name,
      normalizedName:
        typeof it.normalizedName === 'string' && it.normalizedName.trim()
          ? normalizeProductName(it.normalizedName)
          : normalizeProductName(name) || name.toLowerCase(),
      quantity,
      unitPrice,
      totalPrice,
      group,
      isFresh,
      shelfLifeDays,
      estimatedExpiryDate: isFresh && shelfLifeDays ? addDaysISO(date, shelfLifeDays) : undefined,
      pantryStatus: isFresh ? 'fresh' : undefined,
    };
  });

  const sum = Number(items.reduce((acc, i) => acc + i.totalPrice, 0).toFixed(2));
  const total = Number(raw.total) > 0 ? Number(raw.total) : sum;

  return {
    merchant,
    date,
    total,
    items,
    sourceEngine: 'ai-vision',
    usedModel,
  };
}

function extractJSONFromModelText(rawText: string): Record<string, unknown> {
  const withoutThink = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const withoutFences = withoutThink.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(withoutFences) as Record<string, unknown>;
  } catch {
    const start = withoutFences.indexOf('{');
    const end = withoutFences.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(withoutFences.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('La IA no devolvió un JSON válido.');
  }
}

async function discoverGroqVisionModels(apiKey: string): Promise<string[]> {
  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { data?: Array<{ id?: string }> };
    const ids = (json.data ?? []).map((m) => m.id ?? '').filter(Boolean);
    return ids.filter((id) => /qwen.*(27b|vl|3\.)|vision|llama-4/i.test(id));
  } catch {
    return [];
  }
}

async function sliceTallImageForVision(
  dataUrl: string
): Promise<Array<{ mimeType: string; base64Data: string }>> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => {
      const comma = dataUrl.indexOf(',');
      resolve([
        { mimeType: 'image/jpeg', base64Data: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl },
      ]);
    };
    img.onload = () => {
      const { width, height } = img;
      if (height <= width * 1.75) {
        const comma = dataUrl.indexOf(',');
        resolve([
          { mimeType: 'image/jpeg', base64Data: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl },
        ]);
        return;
      }

      const slices: Array<{ mimeType: string; base64Data: string }> = [];
      const segments: Array<[number, number]> = [
        [0, Math.round(height * 0.56)],
        [Math.round(height * 0.44), height],
      ];

      for (const [y0, y1] of segments) {
        const segH = Math.max(1, y1 - y0);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = segH;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.drawImage(img, 0, y0, width, segH, 0, 0, width, segH);
        const out = canvas.toDataURL('image/jpeg', 0.92);
        const comma = out.indexOf(',');
        slices.push({
          mimeType: 'image/jpeg',
          base64Data: comma >= 0 ? out.slice(comma + 1) : out,
        });
      }
      resolve(
        slices.length > 0
          ? slices
          : [
              {
                mimeType: 'image/jpeg',
                base64Data: dataUrl.slice(dataUrl.indexOf(',') + 1),
              },
            ]
      );
    };
    img.src = dataUrl;
  });
}

async function runOpenAICompatibleVisionJSON(params: {
  endpoint: string;
  apiKey: string;
  models: string[];
  prompt: string;
  images?: Array<{ mimeType: string; base64Data: string }>;
  extractedText?: string;
}): Promise<{ data: Record<string, unknown>; usedModel: string }> {
  const userContent: Array<
    { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }
  > = [{ type: 'text', text: params.prompt }];

  for (const img of params.images ?? []) {
    if (img.base64Data && img.mimeType.startsWith('image/')) {
      userContent.push({
        type: 'image_url',
        image_url: { url: `data:${img.mimeType};base64,${img.base64Data}` },
      });
    }
  }
  if (params.extractedText) {
    userContent.push({ type: 'text', text: `\nTexto extraído:\n${params.extractedText}` });
  }

  let lastErr: unknown = null;
  for (const model of params.models) {
    for (const useJsonMode of [true, false]) {
      try {
        const body: Record<string, unknown> = {
          model,
          temperature: 0.1,
          max_completion_tokens: 4096,
          messages: [{ role: 'user', content: userContent }],
        };
        if (useJsonMode) body.response_format = { type: 'json_object' };

        const res = await fetch(params.endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${params.apiKey}`,
          },
          body: JSON.stringify(body),
        });

        if (!res.ok) {
          const errTxt = await res.text().catch(() => '');
          if (res.status === 404 || /model_not_found|does not exist/i.test(errTxt)) {
            lastErr = new Error(errTxt || `HTTP ${res.status}`);
            break;
          }
          throw new Error(errTxt || `HTTP ${res.status}`);
        }
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const rawText = data.choices?.[0]?.message?.content?.trim() ?? '';
        return { data: extractJSONFromModelText(rawText), usedModel: model };
      } catch (err) {
        lastErr = err;
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('No se pudo analizar con la IA.');
}

async function runMultimodalAI(params: {
  rawApiKey: string;
  prompt: string;
  mimeType?: string;
  base64Data?: string;
  previewUrl?: string | null;
  extractedText?: string;
}): Promise<{ data: Record<string, unknown>; usedModel: string }> {
  const apiKey = params.rawApiKey.trim();

  let visionImages: Array<{ mimeType: string; base64Data: string }> = [];
  if (params.previewUrl && params.mimeType?.startsWith('image/')) {
    visionImages = await sliceTallImageForVision(params.previewUrl);
  } else if (params.base64Data && params.mimeType) {
    visionImages = [{ mimeType: params.mimeType, base64Data: params.base64Data }];
  }

  if (apiKey.startsWith('gsk_')) {
    const baseModels = ['qwen/qwen3.8-27b', 'meta-llama/llama-4-scout-17b-16e-instruct'];
    try {
      return await runOpenAICompatibleVisionJSON({
        endpoint: 'https://api.groq.com/openai/v1/chat/completions',
        apiKey,
        models: baseModels,
        prompt: params.prompt,
        images: visionImages,
        extractedText: params.extractedText,
      });
    } catch {
      const discovered = (await discoverGroqVisionModels(apiKey)).filter(
        (m) => !baseModels.includes(m)
      );
      if (discovered.length > 0) {
        return runOpenAICompatibleVisionJSON({
          endpoint: 'https://api.groq.com/openai/v1/chat/completions',
          apiKey,
          models: discovered,
          prompt: params.prompt,
          images: visionImages,
          extractedText: params.extractedText,
        });
      }
      throw new Error('Ningún modelo de visión disponible en tu cuenta de Groq respondió.');
    }
  }

  if (apiKey.startsWith('sk-or-')) {
    return runOpenAICompatibleVisionJSON({
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey,
      models: ['google/gemini-2.5-flash', 'meta-llama/llama-4-scout'],
      prompt: params.prompt,
      images: visionImages,
      extractedText: params.extractedText,
    });
  }

  if (apiKey.startsWith('sk-')) {
    return runOpenAICompatibleVisionJSON({
      endpoint: 'https://api.openai.com/v1/chat/completions',
      apiKey,
      models: ['gpt-4o-mini', 'gpt-4o'],
      prompt: params.prompt,
      images: visionImages,
      extractedText: params.extractedText,
    });
  }

  const isVertexExpress = apiKey.startsWith('AQ.');
  const genAI = new GoogleGenAI(isVertexExpress ? { vertexai: true, apiKey } : { apiKey });
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
    { text: params.prompt },
  ];
  for (const img of visionImages) {
    parts.push({ inlineData: { mimeType: img.mimeType, data: img.base64Data } });
  }
  if (params.extractedText) {
    parts.push({ text: `\nTexto extraído:\n${params.extractedText}` });
  }

  let lastErr: unknown = null;
  for (const model of ['gemini-2.5-flash', 'gemini-2.0-flash']) {
    try {
      const result = await genAI.models.generateContent({
        model,
        contents: [{ role: 'user', parts }],
        config: { responseMimeType: 'application/json', temperature: 0.1 },
      });
      return { data: extractJSONFromModelText(result.text ?? ''), usedModel: model };
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('No se pudo conectar con Gemini.');
}

export async function analyzeReceiptInput(params: {
  file?: File | null;
  rawText?: string;
  visionApiKey?: string;
  onProgress?: (status: string) => void;
}): Promise<{
  draft: ParsedReceiptDraft;
  previewUrl: string | null;
  rawExtractedText?: string;
  warning?: string;
}> {
  const todayISO = toISODate();
  let mimeType: string | undefined;
  let base64Data: string | undefined;
  let previewUrl: string | null = null;
  let extractedText = params.rawText?.trim() ?? '';

  if (params.file) {
    params.onProgress?.('Preparando imagen / documento...');
    const prep = await prepareFileForScan(params.file);
    mimeType = prep.mimeType;
    base64Data = prep.base64Data;
    previewUrl = prep.previewUrl;

    if (mimeType === 'application/pdf' && !extractedText) {
      params.onProgress?.('Extrayendo texto del PDF...');
      try {
        extractedText = await extractPdfTextOffline(params.file);
      } catch {
        // Vision AI fallback
      }
    }
  }

  // 1. Vision AI (Groq / Gemini / OpenRouter / OpenAI)
  if (params.visionApiKey?.trim()) {
    params.onProgress?.('Analizando ticket en alta resolución con IA de visión...');
    const { data: parsed, usedModel } = await runMultimodalAI({
      rawApiKey: params.visionApiKey,
      prompt: `${RECEIPT_PROMPT}\nFecha actual: ${todayISO}`,
      mimeType,
      base64Data,
      previewUrl,
      extractedText: extractedText || undefined,
    });
    return {
      draft: hydrateReceiptResponse(parsed, todayISO, usedModel),
      previewUrl,
      rawExtractedText: extractedText || undefined,
    };
  }

  // 2. Local Spanish OCR + Veri*Factu QR reader
  if (!extractedText && (previewUrl || params.file) && mimeType?.startsWith('image/')) {
    let qrInfo: FiscalQRInfo | null = null;
    if (previewUrl) {
      params.onProgress?.('Buscando QR fiscal (Veri*Factu)...');
      qrInfo = await extractFiscalQRFromImage(previewUrl);
    }
    try {
      const ocrText = await extractImageTextOCR(previewUrl ?? params.file!, params.onProgress);
      if (ocrText.trim() || qrInfo) {
        const parsed = parseReceiptTextOffline(ocrText, todayISO, qrInfo);
        return {
          draft: { ...parsed, sourceEngine: 'local-ocr' },
          previewUrl,
          rawExtractedText: ocrText || qrInfo?.raw,
          warning:
            parsed.items.length === 0
              ? 'OCR completado, pero la foto tenía poco contraste. Puedes pegar una clave gratuita de Groq/Gemini en Ajustes para lectura IA precisa.'
              : undefined,
        };
      }
    } catch (err) {
      return {
        draft: {
          merchant: qrInfo?.merchant || '',
          date: qrInfo?.date || todayISO,
          total: qrInfo?.total || 0,
          items: [],
          sourceEngine: 'local-ocr',
        },
        previewUrl,
        warning: `Error OCR local: ${err instanceof Error ? err.message : 'red'}.`,
      };
    }
  }

  if (extractedText) {
    return {
      draft: parseReceiptTextOffline(extractedText, todayISO),
      previewUrl,
      rawExtractedText: extractedText,
    };
  }

  return {
    draft: {
      merchant: '',
      date: todayISO,
      total: 0,
      items: [],
      sourceEngine: 'offline-parser',
    },
    previewUrl,
    warning: 'No se detectó texto nítido. Rellena las líneas viendo el ticket al lado o añade una clave IA en Ajustes.',
  };
}
