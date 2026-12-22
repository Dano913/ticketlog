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
  (457 ms); PWA precachea 12 entradas; avisos de chunks >500 kB
  (`pdf.worker` 1.232,30 kB, `index` 621,32 kB / 159,33 kB gzip).
- **Lint**: no configurado todavía.
- **Unit tests (sync)**: `npm test` (`src/utils/syncCrypto.test.ts`, runner nativo de Node 24, 11 tests):
  pairing v2 sin token, prefijos cruzados, legacy v1, rechazo de códigos inválidos, AES-GCM
  ida/vuelta, sal/IV únicos, frase incorrecta/manipulación, sobre/legacy y `schemaVersion`.
  Resultado 2026-12-22: **11 passed (~1.0 s)**.
- **Unit tests (lógica de app)**: pendientes; candidatos `utils/format.ts`, `utils/sync.ts`
  (merge/backup/pairing) y parsers de `utils/scanner.ts` con fixtures (texto,
  PDF, QR) sin cámara.
- **Manual**: validación UI/escaneo pendiente.

## 4. Quality gates

Configurados en `.pos-quality.json` y ejecutables con
`./pos project verify ticketlog`:

| Gate | Command | Evidence 2026-12-22 |
|---|---|---|
| test | `npm test` | 11 passed, ~1.0 s |
| build | `npm run build` | exit 0, 457 ms |

Comprobaciones del framework: proyecto registrado, Git, secretos, `.env` no
trackeado, `git diff --check`, documentación mínima.

## 5. Execution

```bash
cd ~/Documentos/GitHub/ticketlog
npm test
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
  - Tests unitarios de `format.ts`, merge en `sync.ts` y `scanner.ts` con fixtures (pairing/cifrado ya cubiertos en `syncCrypto.test.ts`).
  - Test de contrato `tickets_compra.json`/`summaryByMonth` compartido con Velt.
  - Validación manual UI/PWA y CI futuro.
