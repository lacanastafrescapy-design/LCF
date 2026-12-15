# 0007 · Pasar de la planilla "Gestión 2027" a LCF OS con sus datos

- Fecha: 2026-12-15
- Estado: aceptada (cambia, una sola vez, la regla "no importar datos de las planillas")

## Contexto

Hasta el 15/12/2026 el día a día se cargó en la planilla de Google "Gestión 2027" (pedidos desde
el 30/11, clientes, precios, cobros y gastos). LCF OS arrancó vacío. El dueño decidió usar la app
desde ese día con los datos de la planilla.

## Decisión

- La base tiene `public.importar_planilla(datos, confirmar)`: solo para quien tiene
  `datos.importar` (dueño y socio). Con `confirmar = false` hace todo y lo deshace (vista previa).
- Cada fila queda anotada en `public.importados` por su clave de la planilla: subir el archivo otra
  vez solo agrega lo que falta. Clientes, productos y proveedores con el mismo nombre se reutilizan.
- Los datos **no** van al repositorio (es público): Claude arma el archivo desde la planilla y el
  dueño lo sube en Ajustes → Importar planilla.
- Pedidos del 30/11 ya cobrados no entran (son anteriores al inicio); los que faltaba cobrar entran
  con entrega 01/12 y una nota. El costo del proveedor (por pedido en la planilla) se reparte entre
  los productos según lo vendido. Cada pedido marcado "Pagado" pasa a un cobro por su total.
- Las deudas de antes de la planilla ("Cobro de deuda anterior") no entran: son anteriores al
  01/12 y siguen anotadas aparte.

## Consecuencias

- La planilla deja de ser donde se carga: a partir de la importación todo se carga en la app.
