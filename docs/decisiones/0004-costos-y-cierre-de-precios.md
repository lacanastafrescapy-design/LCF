# 0004 · Costos del proveedor y cierre de precios

Fecha: 2026-12-05 · Estado: aceptada

## Contexto

Los precios del catálogo son estimados. El precio real se fija al día siguiente, cuando el
proveedor (Juanca) informa el costo de cada pedido y se le suma un margen.

## Decisión

- Cada renglón guarda `costo_unitario` del proveedor; el pedido suma `costo` y marca
  `costo_completo`.
- El precio sugerido es `costo + margen`, redondeado hacia arriba (`ajustes`).
- "Cerrar" (`cerrado_en`) fija los precios definitivos y bloquea la edición. Es independiente
  del estado de entrega: se puede cerrar antes o después de entregar.
- Reabrir exige permiso `pedidos.reabrir` (dueño y socio) y motivo; queda quién y cuándo.
- Corregir un pedido ya entregado exige además `pedidos.cerrar`.
- Las ventas del Inicio cuentan pedidos cerrados (precios reales).

## Pendiente conocido

Hoy cualquier rol con `pedidos.ver` puede leer los costos (columnas de `pedidos` y
`pedido_renglones`). Solo usan la app el dueño y el socio. Antes de dar acceso a un usuario de
ventas o reparto, mover la lectura de costos a un permiso `pedidos.ver_costos` (grants por
columna + función `security definer`).
