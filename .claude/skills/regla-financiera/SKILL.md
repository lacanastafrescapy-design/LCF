---
name: regla-financiera
description: Reglas para escribir lógica de dinero en LCF OS (montos, saldos, cobros, pagos). Usar siempre que el código calcule o guarde montos.
---

# Lógica de dinero

- Guaraníes enteros siempre. Usá `src/lib/dinero.ts` (`sumarGs`, `subtotalRenglon`, `formatearGs`, `interpretarGs`). Nunca `parseFloat` ni `toFixed` para montos.
- Redondeo solo en el subtotal de cada renglón; los totales son la suma de subtotales.
- Los saldos se calculan desde los documentos (pedidos, facturas, cobros, aplicaciones); nunca se guardan como número editable.
- Un cobro aplicado no puede superar el monto del cobro ni el saldo del documento.
- Nada se borra: se anula con motivo y genera su contramovimiento cuando corresponda.
- Cada operación que crea dinero lleva clave de idempotencia.
- Solo cuentas de la empresa. Dinero que sale para el dueño: categoría "retiro de socio".
- No se inventan datos comerciales: si falta un dato (precio, cliente), se pide, no se supone.
- Pruebas obligatorias: cero, montos grandes, redondeo, duplicado, anulación, fecha anterior al 01/12/2026.
