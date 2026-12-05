-- =============================================================================
-- LCF OS · Núcleo
-- Configuración, roles y permisos, usuarios, auditoría, numeración de documentos,
-- claves de idempotencia y la regla de fecha mínima de operaciones (2026-12-01).
--
-- Reglas:
--   * Esta migración no se edita una vez aplicada. Los cambios van en una nueva.
--   * Nada se borra: los usuarios se desactivan; la auditoría es inmutable.
--   * Toda tabla tiene RLS activado. El rol anon no tiene acceso a nada.
-- =============================================================================

create schema if not exists lcf;
comment on schema lcf is 'Funciones internas de LCF OS';

revoke all on schema lcf from public;
grant usage on schema lcf to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Funciones genéricas
-- -----------------------------------------------------------------------------

-- Bloquea una operación (por ejemplo, borrar o modificar la auditoría).
create function lcf.impedir_modificacion() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception using
    errcode = 'insufficient_privilege',
    message = format('La tabla %s no admite %s. Anulá o desactivá el registro.', tg_table_name, lower(tg_op));
end;
$$;

-- Completa actualizado_en y actualizado_por en cada modificación.
create function lcf.marcar_actualizacion() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.actualizado_en := now();
  new.actualizado_por := auth.uid();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Auditoría (inmutable)
-- -----------------------------------------------------------------------------

create table public.auditoria (
  id bigint generated always as identity primary key,
  ocurrido_en timestamptz not null default now(),
  usuario_id uuid,
  tabla text not null,
  registro_id text not null,
  accion text not null check (accion in ('INSERT', 'UPDATE', 'DELETE')),
  antes jsonb,
  despues jsonb,
  cambios jsonb
);
comment on table public.auditoria is 'Registro inmutable de cada cambio: quién, cuándo, antes y después.';

create index auditoria_registro_idx on public.auditoria (tabla, registro_id, ocurrido_en desc);
create index auditoria_fecha_idx on public.auditoria (ocurrido_en desc);
create index auditoria_usuario_idx on public.auditoria (usuario_id, ocurrido_en desc);

create trigger auditoria_inmutable
  before update or delete on public.auditoria
  for each row execute function lcf.impedir_modificacion();

create trigger auditoria_sin_truncate
  before truncate on public.auditoria
  for each statement execute function lcf.impedir_modificacion();

-- Trigger genérico: se agrega a cada tabla de negocio.
-- Argumento opcional: nombre de la columna clave (por defecto "id").
create function lcf.registrar_auditoria() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  columna_clave text := coalesce(tg_argv[0], 'id');
  fila_antes jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  fila_despues jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  diferencias jsonb;
begin
  if tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(d.key, d.value), '{}'::jsonb)
      into diferencias
      from jsonb_each(fila_despues) as d
     where fila_antes -> d.key is distinct from d.value
       and d.key not in ('actualizado_en', 'actualizado_por');
    -- Una actualización que no cambia nada no se registra.
    if diferencias = '{}'::jsonb then
      return null;
    end if;
  end if;

  insert into public.auditoria (usuario_id, tabla, registro_id, accion, antes, despues, cambios)
  values (
    auth.uid(),
    tg_table_name,
    coalesce(fila_despues, fila_antes) ->> columna_clave,
    tg_op,
    fila_antes,
    fila_despues,
    diferencias
  );
  return null;
end;
$$;

-- -----------------------------------------------------------------------------
-- Configuración
-- -----------------------------------------------------------------------------

create table public.configuracion (
  clave text primary key check (clave ~ '^[a-z_]+$'),
  valor jsonb not null,
  descripcion text not null,
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid
);
comment on table public.configuracion is 'Parámetros generales del sistema.';

insert into public.configuracion (clave, valor, descripcion) values
  ('fecha_inicio_operaciones', '"2026-12-01"',
   'Inicio de operaciones de LCF OS. Ninguna operación puede tener fecha anterior. Solo cambia por migración.'),
  ('moneda', '"PYG"', 'Moneda del sistema: guaraníes, sin decimales.'),
  ('zona_horaria', '"America/Asuncion"', 'Zona horaria de las fechas de operación.');

-- La fecha de inicio no se cambia desde la aplicación.
create function lcf.proteger_fecha_inicio() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.clave = 'fecha_inicio_operaciones' then
    raise exception using
      errcode = 'insufficient_privilege',
      message = 'La fecha de inicio de operaciones no se puede modificar ni borrar.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger configuracion_proteger_fecha_inicio
  before update or delete on public.configuracion
  for each row execute function lcf.proteger_fecha_inicio();

create trigger configuracion_marcar_actualizacion
  before update on public.configuracion
  for each row execute function lcf.marcar_actualizacion();

create trigger configuracion_auditoria
  after insert or update or delete on public.configuracion
  for each row execute function lcf.registrar_auditoria('clave');

create function lcf.fecha_inicio() returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (valor #>> '{}')::date from public.configuracion where clave = 'fecha_inicio_operaciones';
$$;

-- Trigger genérico para tablas de operaciones: rechaza fechas anteriores al inicio.
-- Argumento: nombre de la columna de fecha (por defecto "fecha").
create function lcf.exigir_fecha_operacion() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  columna text := coalesce(tg_argv[0], 'fecha');
  valor date := (to_jsonb(new) ->> columna)::date;
  inicio date := lcf.fecha_inicio();
begin
  if valor is null then
    raise exception using errcode = 'not_null_violation',
      message = format('La columna %s es obligatoria.', columna);
  end if;
  if valor < inicio then
    raise exception using errcode = 'check_violation',
      message = format('La fecha %s es anterior al inicio de operaciones (%s).',
                       to_char(valor, 'DD/MM/YYYY'), to_char(inicio, 'DD/MM/YYYY'));
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Roles y permisos
-- -----------------------------------------------------------------------------

create table public.roles (
  codigo text primary key check (codigo ~ '^[a-z_]+$'),
  nombre text not null,
  descripcion text not null
);

create table public.permisos (
  codigo text primary key check (codigo ~ '^[a-z_]+\.[a-z_]+$'),
  descripcion text not null
);

create table public.permisos_rol (
  rol text not null references public.roles (codigo) on delete restrict,
  permiso text not null references public.permisos (codigo) on delete restrict,
  primary key (rol, permiso)
);

insert into public.roles (codigo, nombre, descripcion) values
  ('duenio', 'Dueño', 'Acceso total, incluidos usuarios, anulaciones y configuración.'),
  ('administracion', 'Administración', 'Ventas, facturas, cobros, compras, gastos y reportes.'),
  ('ventas', 'Ventas', 'Clientes, pedidos y agenda.'),
  ('reparto', 'Reparto', 'Entregas del día y cobros en efectivo.');

-- Permisos del núcleo. Cada módulo agrega los suyos en su propia migración.
insert into public.permisos (codigo, descripcion) values
  ('usuarios.ver', 'Ver la lista de usuarios'),
  ('usuarios.gestionar', 'Invitar usuarios, cambiar roles y desactivarlos'),
  ('configuracion.ver', 'Ver la configuración general'),
  ('configuracion.editar', 'Cambiar la configuración general'),
  ('auditoria.ver', 'Consultar el registro de auditoría');

insert into public.permisos_rol (rol, permiso)
select 'duenio', codigo from public.permisos;

insert into public.permisos_rol (rol, permiso) values
  ('administracion', 'usuarios.ver'),
  ('administracion', 'configuracion.ver'),
  ('administracion', 'auditoria.ver');

create trigger permisos_rol_auditoria
  after insert or update or delete on public.permisos_rol
  for each row execute function lcf.registrar_auditoria('rol');

-- -----------------------------------------------------------------------------
-- Usuarios (perfil de cada cuenta de Supabase Auth)
-- -----------------------------------------------------------------------------

create table public.usuarios (
  id uuid primary key references auth.users (id) on delete restrict,
  email text not null unique check (email = lower(email) and position('@' in email) > 1),
  nombre text not null check (length(trim(nombre)) > 0),
  rol text not null references public.roles (codigo) on delete restrict,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  creado_por uuid references public.usuarios (id) on delete restrict,
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references public.usuarios (id) on delete restrict
);
comment on table public.usuarios is 'Personas autorizadas a usar LCF OS. No se borran: se desactivan.';

create trigger usuarios_sin_borrado
  before delete on public.usuarios
  for each row execute function lcf.impedir_modificacion();

create trigger usuarios_marcar_actualizacion
  before update on public.usuarios
  for each row execute function lcf.marcar_actualizacion();

create trigger usuarios_auditoria
  after insert or update on public.usuarios
  for each row execute function lcf.registrar_auditoria();

-- Siempre tiene que quedar al menos un dueño activo.
create function lcf.mantener_un_duenio() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.rol = 'duenio' and old.activo and (new.rol <> 'duenio' or not new.activo) then
    if not exists (
      select 1 from public.usuarios
       where rol = 'duenio' and activo and id <> old.id
    ) then
      raise exception using errcode = 'check_violation',
        message = 'Tiene que quedar al menos un usuario Dueño activo.';
    end if;
  end if;
  return new;
end;
$$;

create trigger usuarios_mantener_un_duenio
  before update on public.usuarios
  for each row execute function lcf.mantener_un_duenio();

-- Funciones de permisos usadas por las políticas RLS.
create function lcf.rol_actual() returns text
language sql
stable
security definer
set search_path = ''
as $$
  select rol from public.usuarios where id = auth.uid() and activo;
$$;

create function lcf.tiene_permiso(permiso_buscado text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.usuarios u
      join public.permisos_rol pr on pr.rol = u.rol
     where u.id = auth.uid()
       and u.activo
       and pr.permiso = permiso_buscado
  );
$$;

-- Alta del primer dueño. Solo funciona mientras no exista ningún usuario.
-- Se ejecuta una vez, con la clave de servicio, al poner en marcha el sistema.
create function lcf.crear_primer_duenio(p_id uuid, p_email text, p_nombre text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.usuarios) then
    raise exception using errcode = 'insufficient_privilege',
      message = 'Ya existen usuarios. El primer dueño solo se crea una vez.';
  end if;
  insert into public.usuarios (id, email, nombre, rol)
  values (p_id, lower(trim(p_email)), trim(p_nombre), 'duenio');
end;
$$;

-- -----------------------------------------------------------------------------
-- Numeración de documentos (PED-000001, COB-000001, ...)
-- -----------------------------------------------------------------------------

create table public.secuencias (
  tipo text primary key check (tipo ~ '^[a-z_]+$'),
  prefijo text not null unique check (prefijo ~ '^[A-Z]{2,5}$'),
  ultimo bigint not null default 0 check (ultimo >= 0),
  digitos smallint not null default 6 check (digitos between 4 and 10)
);
comment on table public.secuencias is 'Contadores de numeración. Cada módulo registra su tipo de documento.';

create trigger secuencias_sin_borrado
  before delete on public.secuencias
  for each row execute function lcf.impedir_modificacion();

-- Devuelve el siguiente número. El bloqueo de fila evita números repetidos
-- y, como corre dentro de la transacción, un error no deja huecos.
create function lcf.siguiente_numero(p_tipo text) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  resultado text;
begin
  update public.secuencias
     set ultimo = ultimo + 1
   where tipo = p_tipo
  returning prefijo || '-' || lpad(ultimo::text, digitos, '0') into resultado;

  if resultado is null then
    raise exception using errcode = 'no_data_found',
      message = format('No existe la secuencia de documentos "%s".', p_tipo);
  end if;
  return resultado;
end;
$$;

-- -----------------------------------------------------------------------------
-- Claves de idempotencia: un formulario enviado dos veces se graba una sola vez.
-- La operación inserta su clave en la misma transacción; si ya existe, falla
-- con unique_violation y la aplicación devuelve el registro original.
-- -----------------------------------------------------------------------------

create table public.claves_idempotencia (
  clave uuid primary key,
  usuario_id uuid not null default auth.uid(),
  operacion text not null,
  registro_id text,
  creado_en timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Seguridad: permisos de tabla y políticas RLS
-- -----------------------------------------------------------------------------

alter table public.auditoria enable row level security;
alter table public.configuracion enable row level security;
alter table public.roles enable row level security;
alter table public.permisos enable row level security;
alter table public.permisos_rol enable row level security;
alter table public.usuarios enable row level security;
alter table public.secuencias enable row level security;
alter table public.claves_idempotencia enable row level security;

revoke all on
  public.auditoria, public.configuracion, public.roles, public.permisos,
  public.permisos_rol, public.usuarios, public.secuencias, public.claves_idempotencia
from anon, authenticated;

grant select on public.auditoria to authenticated;
grant select, update on public.configuracion to authenticated;
grant select on public.roles, public.permisos, public.permisos_rol to authenticated;
grant select, insert, update on public.usuarios to authenticated;
grant select, insert on public.claves_idempotencia to authenticated;
-- secuencias: sin acceso directo; solo mediante lcf.siguiente_numero().

create policy auditoria_ver on public.auditoria
  for select to authenticated
  using (lcf.tiene_permiso('auditoria.ver'));

create policy configuracion_ver on public.configuracion
  for select to authenticated
  using (lcf.tiene_permiso('configuracion.ver'));

create policy configuracion_editar on public.configuracion
  for update to authenticated
  using (lcf.tiene_permiso('configuracion.editar'))
  with check (lcf.tiene_permiso('configuracion.editar'));

create policy roles_ver on public.roles
  for select to authenticated using (lcf.rol_actual() is not null);
create policy permisos_ver on public.permisos
  for select to authenticated using (lcf.rol_actual() is not null);
create policy permisos_rol_ver on public.permisos_rol
  for select to authenticated using (lcf.rol_actual() is not null);

create policy usuarios_ver on public.usuarios
  for select to authenticated
  using (id = auth.uid() or lcf.tiene_permiso('usuarios.ver'));

create policy usuarios_alta on public.usuarios
  for insert to authenticated
  with check (lcf.tiene_permiso('usuarios.gestionar'));

create policy usuarios_editar on public.usuarios
  for update to authenticated
  using (lcf.tiene_permiso('usuarios.gestionar'))
  with check (lcf.tiene_permiso('usuarios.gestionar'));

create policy idempotencia_propia_ver on public.claves_idempotencia
  for select to authenticated using (usuario_id = auth.uid());
create policy idempotencia_propia_alta on public.claves_idempotencia
  for insert to authenticated
  with check (usuario_id = auth.uid() and lcf.rol_actual() is not null);

-- Funciones: nadie las ejecuta salvo los roles indicados.
revoke execute on all functions in schema lcf from public;
grant execute on function
  lcf.fecha_inicio(), lcf.rol_actual(), lcf.tiene_permiso(text), lcf.siguiente_numero(text)
to authenticated, service_role;
grant execute on function lcf.crear_primer_duenio(uuid, text, text) to service_role;
