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
  `utils/sync.ts` (+258; sync Personal OS y backup), `utils/format.ts` (~330).
- **Datos/tipos**: `data/defaults.ts` (~242), `types/tickets.ts` (~96).
- **Despliegue**: GitHub Pages vía `publicar.sh` (`gh-pages`, `push --force`);
  PWA con service worker.

## 3. Component design

| Component | Responsibility | Inputs/Outputs | Notes |
|---|---|---|---|
| `TicketContext` | Estado global, tickets/nevera/precios y sync | localStorage / API Personal OS | Lógica a testear |
| `ScanView`/`CameraModal` | Captura y edición de tickets | Cámara/PDF/texto/QR | Monolito a dividir |
| `PricesView` | Precios, inflación personal y cesta | Tickets | Vista más grande |
| `FridgeView` | Nevera/caducidades y reposición | Tickets/productos | — |
| `utils/scanner` | Extracción local/IA de tickets | Imagen/PDF/texto | Parsers candidatos a tests |
| `utils/sync` | Merge de estados, backup y sync versionado | JSON local / API Personal OS | Cifrado AES-GCM en cliente |

## 4. Data and security

- Persistencia local en navegador; export/import JSON manual; PWA offline.
- **Sync Personal OS (Fase 2 ADR-007/ADR-008)**: `POST /auth/pair` con código de un solo uso generado en el PC (`pos sync pair --device "..." --scope tickets`) → token de dispositivo con scopes guardado solo en `sessionStorage`; `GET/PUT /sync/tickets` versionado (`baseVersion` → 409) con payload cifrado AES-GCM 256 + PBKDF2-SHA256 (sobre `pos-sync` v1, `schemaVersion: 1`) y frase de cifrado en `sessionStorage` (misma en Leson/Cesto/Velt para compartir datos). La app ya no usa GitHub Gist ni tokens de terceros. clave de visión IA sigue solo en `sessionStorage`.
- Servicio backend: `https://cachyos-dano.taildff672.ts.net:11443` (Tailscale, solo tailnet), auth central mínima, tokens revocables y auditoría (ver `docs/architecture/sync-service.md` del framework).
- Riesgos residuales: token/frase y clave de visión IA en `sessionStorage` (se pierden al cerrar la pestaña; exposición ante XSS mientras siga abierta); imágenes/PDF de tickets a IA de terceros solo con opt-in; sin OIDC/MFA ni PostgreSQL todavía (evolución Fase 3/4).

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
| Token/frase en sesión expuestos ante XSS | Medio | sessionStorage + HTTPS Tailscale; no persistir en localStorage |
| Tickets/datos de compra en tránsito/reposo | Medio | TLS Tailscale + cifrado AES-GCM cliente |
| Sin lint ni tests (scanner crítico) | Medio | Añadir oxlint/Vitest y fixtures |
| Monolitos (`PricesView`, `ScanView`, `scanner.ts`) | Medio | Refactor incremental con tests |
| `publicar.sh` force push | Medio | Solo con aprobación y remoto verificado |

## 7. Change history

| Version | Date | Change | Approved by |
|---|---|---|---|
| 0.1 | 2026-12-22 | Documento inicial (TASK-038) | Pendiente |
