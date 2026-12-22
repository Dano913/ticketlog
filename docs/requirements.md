# Requirements Specification — Cesto (TicketLog)

## 1. Document information

- Project: Cesto / TicketLog (`ticketlog`) — Tickets
- Document version: 0.1
- Date: 2026-12-22
- Status: In Review
- Prepared by: OpenCode (TASK-038, Personal OS Engineering)
- Approved by: Pendiente

## 2. Purpose and context

- **Problem**: digitalizar tickets de compra para controlar gastos, nevera,
  precios e inflación personal.
- **Users**: uso personal de Daniel.
- **Outcome**: tickets registrados por cámara/PDF/texto/QR/OCR/IA, historial,
  nevera/caducidades, precios y reposición; datos compartidos con Velt vía Gist.

## 3. Scope

### Included

- Escaneo de tickets: cámara, PDF, texto pegado, QR fiscal (`jsqr`), OCR
  local español (`tesseract.js`) y visión con IA opcional.
- Historial/búsqueda por tienda/producto y totales mensuales.
- Nevera/caducidades (estimación, congelar, abierto, gasto).
- Precios/inflación personal, cesta por categorías y lista de reposición.
- Sync con Gist privado `tickets_compra.json` y `summaryByMonth` para Velt.
- Import/export backup (`TICKETLOG1:`), ajustes, demo/reset y PWA offline.

### Excluded / future

- Backend propio, SSO y PostgreSQL (Fase B Personal OS).
- Rediseño de seguridad de pairing/Gist (propuesta separada).
- Tests automatizados y lint (pendientes de añadir).

## 4. Functional requirements

| ID | Requirement | Priority | Acceptance criteria | Status |
|---|---|---|---|---|
| FR-001 | Escanear ticket por cámara/PDF/texto/QR/OCR/IA | Must | Datos extraídos y ticket creado | Implementado; verificado por build; UI no validada manualmente |
| FR-002 | Historial, búsqueda y totales mensuales | Must | Tickets consultables y totales por mes | Implementado; sin tests automáticos |
| FR-003 | Nevera/caducidades y gasto asociado | Should | Productos con estados/avisos y gasto estimado | Implementado; sin tests automáticos |
| FR-004 | Precios, inflación personal y cesta | Should | Evolución por producto/categoría y top cambios | Implementado; sin tests automáticos |
| FR-005 | Reposición/lista de compra | Should | Lista sugerida basada en consumo/nevera | Implementado; sin tests automáticos |
| FR-006 | Sync Gist y pairing | Should | `tickets_compra.json` + `summaryByMonth` compartidos | Implementado; rediseño de seguridad pendiente |
| FR-007 | Import/export backup y PWA | Must | Backup restaurable; PWA offline | Implementado |

## 5. Non-functional requirements

| ID | Category | Requirement | Verification method |
|---|---|---|---|
| NFR-001 | Maintainability | Build TypeScript/Vite sin errores | `npm run build` |
| NFR-002 | Reliability | Persistencia local + backup export | Manual; tests pendientes |
| NFR-003 | Security | Sin secretos en Git; pairing de un solo uso; sync Personal OS cifrado AES-GCM; token/clave IA/frase solo en sesión | `pos project verify ticketlog`; tests `syncCrypto` |
| NFR-004 | Privacy | Documentar envío de tickets a IA de terceros | Revisión pendiente |

## 6. Data requirements

- Entidades: tickets, líneas/productos, categorías, nevera, precios, ajustes.
- Persistencia local: `localStorage` (`ticketlog_app_v1`); export
  `TICKETLOG1:`.
- Gist compartido: `tickets_compra.json` con `summaryByMonth` consumido por
  Velt; contrato sin versionado formal.

## 7. Interfaces and integrations

- UI React/PWA; OCR/QR/PDF local y proveedores IA opcionales (Groq/Gemini/
  OpenRouter/OpenAI) con clave del usuario.
- API GitHub Gist para sync con token personal.
- `publicar.sh` a GitHub Pages (`push --force`; solo con aprobación).

## 8. Acceptance and validation

- Gate `./pos project verify ticketlog` (build) en PASS.
- Evidencia en `docs/testing-strategy.md` y TASK-038.
- Validación manual de escaneo/OCR/IA y UI pendiente.

## 9. Open questions

| ID | Question | Impact | Status |
|---|---|---|---|
| Q-001 | ¿Backend Personal OS o cifrado cliente para sync? | Alto | Propuesta pendiente |
| Q-002 | ¿Versionar contrato `tickets_compra.json` con Velt? | Medio | Open |
| Q-003 | ¿Añadir oxlint/Vitest en próxima tarea? | Medio | Open |

## 10. Change history

| Version | Date | Change | Approved by |
|---|---|---|---|
| 0.1 | 2026-12-22 | Documento inicial (TASK-038) | Pendiente |
