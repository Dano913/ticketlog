# Project Plan — Cesto (TicketLog)

## 1. Document information

- Project: Cesto / TicketLog (`ticketlog`)
- Date: 2026-12-22
- Status: In Review
- Source: auditoría `docs/architecture/app-audits/2026-12-22-tickets.md`
  (TASK-030) + TASK-038.

## 2. Estado actual

- **Repositorio**: `~/Documentos/GitHub/ticketlog` (`Dano913/ticketlog`,
  `main`, commit `b4c88a4`), limpio y sincronizado; registrado en
  `projects.yaml`.
- **Funcionalidad**: escaneo de tickets (cámara/PDF/texto/QR/OCR/IA),
  historial, nevera/caducidades, precios/inflación/cesta, reposición, sync
  Gist con Velt, import/export y PWA.
- **Calidad**: `npm run build` OK (631 ms; avisos bundle >500 kB); **sin lint
  ni tests**; gate `build` en `.pos-quality.json`.
- **Documentación**: `docs/{requirements,project-plan,architecture,testing-strategy}.md`
  añadida; README con nombres antiguos (pendiente actualizar).
- **Copia antigua**: `~/.local/share/pos-archive/scratch-2026-12-22/ticket-tracker`
  (no editar; respaldo histórico).

## 3. Fases

### Fase A — Estabilización (2026-12-22)

- [x] Auditoría, confirmación de ruta canónica, clonado y registro (TASK-030/TASK-033).
- [x] Gate `.pos-quality.json` con `build`; `./pos project verify ticketlog` PASS.
- [x] Documentación estándar en `docs/`.
- [x] Verificación real de build.
- [ ] Añadir lint (`oxlint`) y tests (`format.ts`, `sync.ts`, parsers `scanner.ts`).
- [ ] Rediseño de seguridad de sync/pairing y privacidad de tickets/IA.
- [ ] Versionar contrato `tickets_compra.json`/`summaryByMonth` con Velt.
- [ ] Actualizar README/nombres a Cesto.

### Fase B — Evolución (pendiente de decisión)

- Refactor de `scanner.ts`/`PricesView`/`ScanView` con tests previos.
- Backend Personal OS o cifrado cliente para sync.
- Revisar `publicar.sh` (force push) y documentar rollback.
- Despliegue/SSO/PostgreSQL en fases posteriores.

## 4. Próximos pasos

1. Configurar `oxlint` y tests unitarios; añadir gates `lint`/`test`.
2. Aplicar la propuesta común de rediseño de pairing/Gist/sync.
3. Validación manual de escaneo/OCR/IA y UI.

## 5. Trazabilidad

- Framework: `docs/architecture/app-audits/2026-12-22-tickets.md`,
  `TASK-030`, `TASK-033`, `TASK-038`.
