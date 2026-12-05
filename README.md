# LCF OS

Centro de operaciones de **La Canasta Fresca**: clientes, pedidos, facturación, cobros, compras,
gastos, finanzas, productos, inventario, entregas, agenda y reportes.

- Inicio de operaciones: 01/12/2026. El sistema arranca vacío: no importa datos anteriores.
- Costo: planes gratuitos de Supabase, Netlify, GitHub y Google. El único gasto es Claude.
- Stack: Next.js + TypeScript + Tailwind · PostgreSQL (Supabase) · Vitest · GitHub Actions.

## Estado

| Etapa | Contenido                                               | Estado    |
| ----- | ------------------------------------------------------- | --------- |
| 1     | Auditoría y arquitectura                                | Hecha     |
| 2     | Fundaciones: esqueleto, núcleo de base, CI, Claude Code | En curso  |
| 3     | Clientes, productos y pedidos                           | Pendiente |

## Desarrollo

Requiere Node.js 22 y PostgreSQL 16 (solo para las pruebas de base).

```bash
npm install
npm run dev          # http://localhost:3000
npm run typecheck
npm run lint
npm test             # pruebas unitarias
npm run db:local     # levanta un PostgreSQL local descartable (Linux/macOS)
npm run test:db      # pruebas de la base: RLS, auditoría, fecha mínima, numeración
```

## Base de datos

Las migraciones están en `supabase/migrations/` y son la única fuente del esquema.
Se aplican a Supabase desde GitHub Actions cuando el proyecto de Supabase exista (próxima entrega).

El primer usuario Dueño se crea una sola vez con `lcf.crear_primer_duenio(id, email, nombre)`.

Ver `docs/decisiones/` para el porqué de cada decisión.
