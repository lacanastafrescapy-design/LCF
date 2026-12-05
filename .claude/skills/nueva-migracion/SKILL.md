---
name: nueva-migracion
description: Crear o cambiar tablas de la base de LCF OS con migración SQL, RLS, auditoría y pruebas. Usar ante cualquier cambio de esquema.
---

# Nueva migración

1. Creá `supabase/migrations/AAAAMMDDHHMMSS_<descripcion>.sql` (hora UTC actual). Nunca edites una migración que ya está en main.
2. Por cada tabla nueva:
   - `id uuid primary key default gen_random_uuid()` y, si es un documento, `numero text not null unique default lcf.siguiente_numero('<tipo>')` con su fila en `secuencias`.
   - Columnas `creado_en`, `creado_por default auth.uid()`, `actualizado_en`, `actualizado_por` + trigger `lcf.marcar_actualizacion`.
   - Montos `bigint` con `check (monto >= 0)` cuando corresponda; cantidades `numeric(12,3)`.
   - FKs `on delete restrict`. Documentos: `estado` con `anulado`, `motivo_anulacion`, `anulado_por`, `anulado_en`; trigger `lcf.impedir_modificacion` para DELETE.
   - Fecha de operación + trigger `lcf.exigir_fecha_operacion('<columna>')`.
   - Trigger `lcf.registrar_auditoria()`.
   - `enable row level security`, `revoke all ... from anon, authenticated`, grants mínimos y políticas con `lcf.tiene_permiso('<modulo>.<accion>')`.
   - Permisos nuevos en `permisos` y asignados en `permisos_rol`.
3. Restricciones únicas que eviten duplicados del negocio.
4. Pruebas en `tests/db/<modulo>.test.ts`: RLS por rol, duplicados, fecha mínima, auditoría, no borrado.
5. `npm run db:local && npm run test:db`.
6. Pedí revisión al subagente `especialista-db`.
