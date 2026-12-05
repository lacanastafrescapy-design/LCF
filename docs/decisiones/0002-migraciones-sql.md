# 0002 · Migraciones en SQL como única fuente del esquema

- Fecha: 2026-12-05
- Estado: aceptada

## Decisión

El esquema se define con migraciones SQL escritas a mano en `supabase/migrations/`, en el formato de
Supabase CLI. No se usa `drizzle-kit push` ni migraciones generadas.

## Motivos

- Las reglas críticas (RLS, triggers de auditoría, fecha mínima, numeración) son SQL de todas formas.
- Una sola fuente de verdad, legible y revisable en cada pull request.
- Se prueban contra PostgreSQL real en CI (`tests/db`), con una imitación mínima de Supabase.

## Consecuencias

- Drizzle se usa solo como cliente tipado para consultas; sus definiciones de tabla deben coincidir
  con las migraciones (se agregará una prueba que lo verifique cuando existan las primeras tablas de negocio).
- Una migración publicada en main no se edita (lo bloquea un hook de Claude Code): se crea otra.
