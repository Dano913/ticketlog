# Testing Strategy — Cesto (TicketLog)

## 1. Document information

- Project: Cesto / TicketLog (`ticketlog`)
- Date: 2026-12-22
- Status: In Review

## 2. Scope and risk

- **Critical flows**: extracción de tickets (QR/OCR/PDF/IA), persistencia y
  backup, cálculo de precios/inflación/caducidades, sync/merge Gist,
  compartición de `summaryByMonth` con Velt.
- **Main risks**: tickets mal parseados, pérdida/duplicación en sync,
  regresiones en precios/categorías, fuga de token/datos de compra.
- **Out of scope (actual)**: E2E de cámara/OCR real y service worker/PWA.

## 3. Test levels

- **Build**: `npm run build` (`tsc -b && vite build`) — OK el 2026-12-22
  (631 ms); PWA precachea 12 entradas; avisos de chunks >500 kB
  (`pdf.worker` 1.232,30 kB, `index` 615,17 kB / 157,27 kB gzip).
- **Lint**: no configurado todavía.
- **Unit tests**: no existen; candidatos `utils/format.ts`, `utils/sync.ts`
  (merge/backup/pairing) y parsers de `utils/scanner.ts` con fixtures (texto,
  PDF, QR) sin cámara.
- **Manual**: validación UI/escaneo pendiente.

## 4. Quality gates

Configurados en `.pos-quality.json` y ejecutables con
`./pos project verify ticketlog`:

| Gate | Command | Evidence 2026-12-22 |
|---|---|---|
| build | `npm run build` | exit 0, 631 ms |

Comprobaciones del framework: proyecto registrado, Git, secretos, `.env` no
trackeado, `git diff --check`, documentación mínima.

## 5. Execution

```bash
cd ~/Documentos/GitHub/ticketlog
npm run build
cd ~/personal-os-engineering
./pos project verify ticketlog
```

- Registrar evidencia (fecha, resultado, commit) en la tarea del framework.
- CI: pendiente.

## 6. Test data and environments

- Datos demo en `src/data/defaults.ts`; estado local en `localStorage`.
- Build local con `node_modules` (copiados desde copia archivada; sin red ni
  claves). OCR/IA requieren fixtures específicos si se testean.
- Limitación: sin red de seguridad automática en parser, cálculos ni sync.

## 7. Defects and follow-up

- **Priority**: bloqueante si falla build o pérdida de tickets; alta si
  parser/precios/sync incorrectos; alta si expone token/Gist.
- **Pending coverage**:
  - Añadir oxlint y gate `lint`.
  - Tests unitarios de `format.ts`, `sync.ts` y `scanner.ts` con fixtures.
  - Test de contrato `tickets_compra.json`/`summaryByMonth` compartido con Velt.
  - Validación manual UI/PWA y CI futuro.
