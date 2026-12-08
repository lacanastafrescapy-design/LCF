# 0006 · Gastos, pagos a proveedores y facturas guardadas

**Estado:** aceptada (06/12/2026)

## Decisión

- Todo dinero que sale va a `egresos` con una categoría. Solo los gastos operativos
  (combustible, bolsas, colaboradores, otros) restan del resultado. El pago a Juanca salda
  el costo ya cargado en los pedidos (no se resta dos veces) y el retiro de socio no es gasto.
- "Falta pagar a Juanca" = costo de los pedidos cerrados − pagos a proveedores. Se calcula.
- Facturas: se emiten en el sistema gratuito de la DNIT. La app guarda número (único, aunque
  se anule), cliente, pedido (una factura vigente por pedido), monto, si va con nombre y el
  PDF. Se comparten desde el celular con el nombre "fecha del pedido + cliente".
- Archivos en el bucket privado `documentos` (`egresos/…`, `facturas/…`), con permisos por
  carpeta.
- Resultado del día (reparto 50/50 de los martes): venta de productos − costo, ÷ 2. Los envíos
  quedan aparte.

## Pendiente

- Cuenta restringida para quien reparte los martes (falta su nombre y correo).
