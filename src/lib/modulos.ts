/** Los módulos de LCF OS. */
export type Modulo = {
  ruta: string;
  nombre: string;
  /** Nombre corto para la barra del celular. */
  corto: string;
  descripcion: string;
  etapa: number;
  /** Los de uso diario quedan a la vista; el resto va en "Más". */
  principal: boolean;
};

export const MODULOS: readonly Modulo[] = [
  // Uso diario: siempre a la vista.
  {
    ruta: "pedidos",
    nombre: "Pedidos y ventas",
    corto: "Pedidos",
    descripcion: "Pedidos desde que se toman hasta que se entregan",
    etapa: 3,
    principal: true,
  },
  {
    ruta: "clientes",
    nombre: "Clientes",
    corto: "Clientes",
    descripcion: "Clientes, contactos y seguimiento comercial",
    etapa: 3,
    principal: true,
  },
  {
    ruta: "cobros",
    nombre: "Cobros",
    corto: "Cobros",
    descripcion: "Cobros y cuentas por cobrar",
    etapa: 4,
    principal: true,
  },
  // En "Más".
  {
    ruta: "productos",
    nombre: "Productos y precios",
    corto: "Productos",
    descripcion: "Catálogo y listas de precios",
    etapa: 3,
    principal: false,
  },
  {
    ruta: "entregas",
    nombre: "Entregas",
    corto: "Entregas",
    descripcion: "Hojas de ruta y estado de entregas",
    etapa: 6,
    principal: false,
  },
  {
    ruta: "compras",
    nombre: "Compras y proveedores",
    corto: "Compras",
    descripcion: "Proveedores, compras y pagos",
    etapa: 5,
    principal: false,
  },
  {
    ruta: "gastos",
    nombre: "Gastos",
    corto: "Gastos",
    descripcion: "Gastos operativos con comprobante",
    etapa: 5,
    principal: false,
  },
  {
    ruta: "inventario",
    nombre: "Inventario",
    corto: "Inventario",
    descripcion: "Stock, mermas y ajustes",
    etapa: 5,
    principal: false,
  },
  {
    ruta: "facturas",
    nombre: "Facturación",
    corto: "Facturas",
    descripcion: "Facturas emitidas en SIFEN vinculadas a cada venta",
    etapa: 4,
    principal: false,
  },
  {
    ruta: "finanzas",
    nombre: "Finanzas",
    corto: "Finanzas",
    descripcion: "Caja, bancos y rentabilidad",
    etapa: 4,
    principal: false,
  },
  {
    ruta: "agenda",
    nombre: "Agenda",
    corto: "Agenda",
    descripcion: "Tareas y recordatorios",
    etapa: 6,
    principal: false,
  },
  {
    ruta: "reportes",
    nombre: "Resumen",
    corto: "Resumen",
    descripcion: "Ventas, ganancia, gastos y lo más vendido",
    etapa: 3,
    principal: false,
  },
  {
    ruta: "ajustes",
    nombre: "Ajustes",
    corto: "Ajustes",
    descripcion: "Margen, redondeo, hora de corte y datos de transferencia",
    etapa: 4,
    principal: false,
  },
];

export const MODULOS_PRINCIPALES = MODULOS.filter((m) => m.principal);
export const MODULOS_MAS = MODULOS.filter((m) => !m.principal);

export function buscarModulo(ruta: string): Modulo | undefined {
  return MODULOS.find((m) => m.ruta === ruta);
}

/** Ruta del módulo activo a partir del pathname ("/cobros/123" → "cobros"). */
export function moduloDeRuta(pathname: string): string | undefined {
  const primero = pathname.split("/").filter(Boolean)[0];
  return primero && buscarModulo(primero) ? primero : undefined;
}
