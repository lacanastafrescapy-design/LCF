# LCF OS

Centro de operaciones de **La Canasta Fresca**: clientes, pedidos, facturación, cobros, compras,
gastos, finanzas, productos, inventario, entregas, agenda y reportes.

- Inicio de operaciones: 01/12/2026. El sistema arranca vacío: no importa datos anteriores.
- Costo: planes gratuitos de Supabase, Cloudflare, GitHub y Google. El único gasto es Claude.
- Stack: Next.js + TypeScript + Tailwind · PostgreSQL (Supabase) · Cloudflare Workers · Vitest · GitHub Actions.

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
npm run cf:preview   # prueba local tal como corre en Cloudflare
```

## Base de datos

Las migraciones están en `supabase/migrations/` y son la única fuente del esquema. Se aplican a la
base de desarrollo con el workflow **Base de desarrollo** (GitHub Actions), que usa
`scripts/aplicar-migraciones.sh` y registra cada archivo aplicado con su hash en `lcf_control.migraciones`.

El primer usuario Dueño se da de alta una sola vez desde ese mismo workflow (Run workflow → correo y
nombre de la cuenta creada en Supabase Auth).

## Configuración

| Dónde                              | Variable                               | Qué es                                                           |
| ---------------------------------- | -------------------------------------- | ---------------------------------------------------------------- |
| `config-publica.ts` o `.env.local` | `NEXT_PUBLIC_SUPABASE_URL`             | URL del proyecto de Supabase (pública)                           |
| `config-publica.ts` o `.env.local` | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clave publicable (pública; sin sesión no da acceso a datos)      |
| Secreto de GitHub Actions          | `SUPABASE_DB_URL_DESARROLLO`           | Conexión a la base (Session pooler). Secreta: nunca en el código |

Ver `docs/decisiones/` para el porqué de cada decisión.
