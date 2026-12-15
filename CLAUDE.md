# LCF OS · La Canasta Fresca

Centro de operaciones de una distribuidora de frutas y verduras en Paraguay.
Idioma del producto y del dominio: español de Paraguay (voseo). Moneda: guaraníes, enteros. Zona horaria: America/Asuncion.

## Reglas de negocio que nunca se rompen

- Inicio de operaciones: **2026-12-01**. Ninguna operación con fecha anterior (trigger `lcf.exigir_fecha_operacion`).
- Única excepción a "no importar datos de las planillas": la carga de "Gestión 2027" del 15/12/2026 (decisión 0007), por archivo y sin datos en el repositorio. No inventar datos comerciales. Datos de prueba: solo ficticios y evidentes.
- Finanzas solo de la empresa. Dinero para el dueño = "retiro de socio".
- Nada se borra: se anula o desactiva con motivo. Claves foráneas `on delete restrict`.
- Toda tabla de negocio tiene auditoría (`lcf.registrar_auditoria`) y RLS.
- Toda operación que crea registros usa clave de idempotencia. Sin duplicados de ventas, compras ni cobros.
- **Costo cero**: el único gasto del proyecto es Claude. No agregar servicios ni dependencias pagas.

## Cómo se trabaja

- Por etapas, con aprobación del dueño antes de avanzar (skill `etapa`). Entregas chicas.
- Siempre en una rama + pull request. Nunca push a `main`. Nunca tocar producción desde una sesión.
- Esquema: migraciones SQL en `supabase/migrations/` (skill `nueva-migracion`). Nunca editar una migración que ya está en main.
- Dinero: skill `regla-financiera` y `src/lib/dinero.ts`.
- Antes de terminar: `npm run typecheck && npm run lint && npm test`. Si tocaste la base: `npm run db:local && npm run test:db`.
- Subagentes: `especialista-db` en cambios de esquema, `revisor-seguridad` en auth/permisos/integraciones, `tester` al cerrar un módulo, `revisor-ux` al cerrar pantallas. No en cada cambio: consumen uso.

## Mapa

- `src/app/` pantallas (Next.js App Router) · `src/lib/` dinero, fechas, módulos · `src/modules/<modulo>/` reglas, validación, acciones, consultas
- `supabase/migrations/` SQL versionado · `tests/db/` pruebas de base contra PostgreSQL real (`tests/db/supabase-stub.sql` imita lo que trae Supabase)
- `docs/decisiones/` decisiones de arquitectura · `.claude/` hooks, subagentes, skills
- Publicación: Cloudflare Workers con `@opennextjs/cloudflare` (`wrangler.jsonc`, `open-next.config.ts`). Netlify no se usa.
