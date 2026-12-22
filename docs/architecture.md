# Architecture Specification — Cesto (TicketLog)

## 1. Document information

- Project: Cesto / TicketLog (`ticketlog`)
- Version: 0.1
- Date: 2026-12-22
- Status: In Review
- Author: OpenCode (TASK-038)
- Approved by: Pendiente

## 2. Overview

- **Frontend**: React 19 + TypeScript + Vite 8 + Tailwind CSS 4 +
  `vite-plugin-pwa` (autoUpdate); `@google/genai`, `jsqr`, `tesseract.js`,
  `pdfjs-dist`, `lucide-react`. ~5.509 líneas en `src`.
- **Vistas**: `App.tsx` (~208), `ScanView` (~683), `PricesView` (~911),
  `FridgeView` (~528), `SettingsView` (~433), `TicketsView` (~227),
  `CameraModal` (~177).
- **Estado**: `TicketContext.tsx` (~429) con `localStorage`
  (`ticketlog_app_v1`).
- **Lógica**: `utils/scanner.ts` (~987; cámara/QR/OCR/PDF/IA),
  `utils/sync.ts` (~258; Gist y pairing), `utils/format.ts` (~330).
- **Datos/tipos**: `data/defaults.ts` (~242), `types/tickets.ts` (~96).
- **Despliegue**: GitHub Pages vía `publicar.sh` (`gh-pages`, `push --force`);
  PWA con service worker.

## 3. Component design

| Component | Responsibility | Inputs/Outputs | Notes |
|---|---|---|---|
| `TicketContext` | Estado global, tickets/nevera/precios y sync | localStorage/Gist | Lógica a testear |
| `ScanView`/`CameraModal` | Captura y edición de tickets | Cámara/PDF/texto/QR | Monolito a dividir |
| `PricesView` | Precios, inflación personal y cesta | Tickets | Vista más grande |
| `FridgeView` | Nevera/caducidades y reposición | Tickets/productos | — |
| `utils/scanner` | Extracción local/IA de tickets | Imagen/PDF/texto | Parsers candidatos a tests |
| `utils/sync` | Merge Gist, backup y pairing | JSON local/Gist | Rediseño de seguridad pendiente |

## 4. Data and security

- Persistencia local en navegador; backup `TICKETLOG1:`; PWA offline.
- Gist privado compartido con Velt (mismo token/Gist):
  `tickets_compra.json` con `summaryByMonth` consumido por finanzas.
- Riesgos: token GitHub y API key de visión en `localStorage`; pairing
  `*PAIR:` Base64 con `{token, gistId}` (no cifrado); tickets en Gist sin
  cifrado; imágenes/PDF enviados a proveedores IA de terceros si se activa;
  contrato compartido sin esquema versionado formal.
- Sin secretos en Git; localStorage/Gist fuera de `backup-nucleo`.

- **Fase 1 ADR-007 (2026-12-22)**: pairing v2 (`TICKETLOGPAIR:`) solo con `{v:2, g}` (sin token); códigos legacy v1 aceptados temporalmente con aviso; contenido del Gist cifrado AES-GCM/PBKDF2-SHA256 con sobre versionado `pos-sync` (`schemaVersion: 1`); token y clave de visión IA y frase de cifrado se guardan solo en `sessionStorage` (se migran desde `localStorage` y se eliminan de ahí). OCR/PDF local por defecto; IA de visión opt-in por ticket.

## 5. Quality attributes

| Attribute | Approach | Verification |
|---|---|---|
| Maintainability | TypeScript + build Vite/PWA | Gate build |
| Reliability | Persistencia local y backup JSON | Manual; tests pendientes |
| Security | Revisión/rediseño sync y claves IA | Propuesta pendiente |
| Performance | PWA; bundle principal 615,17 kB (157,27 kB gzip) | Aviso build >500 kB |

## 6. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Pairing Base64 expone token/Gist | Alto | Rediseño sync/pairing (propuesta común) |
| Tickets/datos de compra sin cifrar | Alto | Cifrado cliente o backend propio |
| Sin lint ni tests (scanner crítico) | Medio | Añadir oxlint/Vitest y fixtures |
| Monolitos (`PricesView`, `ScanView`, `scanner.ts`) | Medio | Refactor incremental con tests |
| `publicar.sh` force push | Medio | Solo con aprobación y remoto verificado |

## 7. Change history

| Version | Date | Change | Approved by |
|---|---|---|---|
| 0.1 | 2026-12-22 | Documento inicial (TASK-038) | Pendiente |
