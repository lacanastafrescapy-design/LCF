# 0005 · Cobros y saldos

**Estado:** aceptada (06/12/2026)

## Contexto

Los clientes pagan de a poco, por transferencia y mandando el comprobante por WhatsApp.
Las empresas se cobran por ciclo (MIPAC cada 8 entregas). El dueño quiere ver "a quién
cobrarle" y tener cada comprobante guardado.

## Decisión

- Un **cobro** es un documento propio (COB-00001) del cliente, con monto, medio, número de
  operación y foto del comprobante en Supabase Storage (bucket privado `comprobantes`,
  carpeta = cliente). Nada se borra: se anula con motivo.
- **No se aplican cobros a pedidos a mano.** El saldo se calcula siempre: pedidos con
  precios cerrados (no anulados) menos cobros vigentes. Para mostrar qué pedidos faltan,
  la vista `cobranza_pedidos` reparte lo cobrado del pedido más viejo al más nuevo.
  Un pago de más queda como saldo a favor.
- Un pedido cuenta como deuda recién cuando se cierran sus precios (antes el total es
  estimado).
- `clientes.entregas_por_ciclo`: con ciclo > 1 el cliente aparece "en ciclo" hasta tener
  esa cantidad de pedidos pendientes.
- Duplicados: clave de idempotencia por formulario; número de operación único por medio;
  el mismo comprobante no se usa dos veces; una transferencia exige número o foto.
- Las vistas de saldo solo devuelven filas a quien tiene `cobros.ver`.

## Consecuencias

- Simple de usar: se carga el pago y el saldo se acomoda solo.
- Si un cliente quiere pagar un pedido puntual antes que otro más viejo, el reparto
  automático no lo refleja; el saldo total sigue siendo correcto. Si hace falta, se
  agrega la aplicación manual más adelante.
- Storage Free de Supabase (1 GB): las fotos se achican en el celular (máx. 1600 px).
