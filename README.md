# TicketLog — Mini-app de Tickets, Nevera y Precios

Mini-aplicación PWA independiente (PC + Móvil) alojada en **GitHub Pages** (`https://dano913.github.io/ticketlog/`).
Forma parte del ecosistema modular conectado mediante un **único GitHub Gist privado**:

- Escribe y sincroniza el archivo **`tickets_compra.json`** dentro de tu GitHub Gist.
- Exporta un bloque estructurado **`summaryByMonth`** (`foodTotal`, `snacksTotal`, `householdTotal`, `hygieneTotal`, `total`, `byMerchant`) para que la app padre de Finanzas (**CashLog**) importe tus gastos de supermercado y hogar automáticamente.

## Funciones
1. **📸 Escáner de Tickets:** cámara en directo (PC y móvil), subida de PDFs digitales (Mercadona, Lidl, Carrefour), texto pegado, lector de QR fiscal Veri\*Factu, OCR local en español y soporte automático para claves de IA de visión (Groq `gsk_*`, Gemini `AIza*`/`AQ.*`, OpenRouter `sk-or-*`, OpenAI `sk-*`).
2. **🧾 Historial de Tickets:** buscador profundo por tienda o producto concreto dentro de cualquier ticket, y totales mensuales.
3. **🧊 Nevera y Caducidades:** estimación automática de vida útil de frescos desde la fecha del ticket con botones de 1 toque (**❄️ Congelar +90d**, **🔓 Abierto 4d**, **+2d**, **✅ Gastado**).
4. **📈 Precios y Cesta:** radar de inflación personal comparando precios unitarios entre compras y radiografía de la cesta (*Comida base* vs *Caprichos/Bebidas* vs *Limpieza* vs *Higiene*).

## Desarrollo y Publicación

```bash
npm install
npm run dev
./publicar.sh
```
