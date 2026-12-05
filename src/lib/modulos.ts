/** Los 12 módulos de LCF OS, en el orden del menú. */
export type Modulo = {
  ruta: string;
  nombre: string;
  descripcion: string;
  etapa: number;
};

export const MODULOS: readonly Modulo[] = [
  {
    ruta: "clientes",
    nombre: "Clientes",
    descripcion: "Clientes, contactos y seguimiento comercial",
    etapa: 3,
  },
  {
    ruta: "pedidos",
    nombre: "Pedidos y ventas",
    descripcion: "Pedidos desde que se toman hasta que se entregan",
    etapa: 3,
  },
  {
    ruta: "facturas",
    nombre: "Facturación",
    descripcion: "Facturas emitidas en SIFEN vinculadas a cada venta",
    etapa: 4,
  },
  { ruta: "cobros", nombre: "Cobros", descripcion: "Cobros y cuentas por cobrar", etapa: 4 },
  {
    ruta: "compras",
    nombre: "Compras y proveedores",
    descripcion: "Proveedores, compras y pagos",
    etapa: 5,
  },
  { ruta: "gastos", nombre: "Gastos", descripcion: "Gastos operativos con comprobante", etapa: 5 },
  { ruta: "finanzas", nombre: "Finanzas", descripcion: "Caja, bancos y rentabilidad", etapa: 4 },
  {
    ruta: "productos",
    nombre: "Productos y precios",
    descripcion: "Catálogo y listas de precios",
    etapa: 3,
  },
  { ruta: "inventario", nombre: "Inventario", descripcion: "Stock, mermas y ajustes", etapa: 5 },
  {
    ruta: "entregas",
    nombre: "Entregas",
    descripcion: "Hojas de ruta y estado de entregas",
    etapa: 6,
  },
  { ruta: "agenda", nombre: "Agenda", descripcion: "Tareas y recordatorios", etapa: 6 },
  {
    ruta: "reportes",
    nombre: "Reportes",
    descripcion: "Dashboard y reportes del negocio",
    etapa: 7,
  },
];

export function buscarModulo(ruta: string): Modulo | undefined {
  return MODULOS.find((m) => m.ruta === ruta);
}
