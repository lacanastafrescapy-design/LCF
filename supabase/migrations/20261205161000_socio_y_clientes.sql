-- =============================================================================
-- LCF OS · Etapa 3 · Rol Socio y módulo Clientes
--
--   * Rol "socio": mismos permisos que el dueño (para el socio que comparte la gestión).
--   * Clientes: alta con clave de idempotencia, edición, desactivación con motivo.
--     Nunca se borran. Toda modificación queda en la auditoría.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Rol Socio
-- -----------------------------------------------------------------------------

insert into public.roles (codigo, nombre, descripcion) values
  ('socio', 'Socio', 'Mismos permisos que el dueño. Cada acción queda registrada a su nombre.');

-- -----------------------------------------------------------------------------
-- Clientes
-- -----------------------------------------------------------------------------

insert into public.secuencias (tipo, prefijo, digitos) values ('cliente', 'CLI', 4);

create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique default lcf.siguiente_numero('cliente'),
  nombre text not null check (length(trim(nombre)) between 2 and 120),
  tipo text not null default 'particular'
    check (tipo in ('particular', 'empresa', 'gastronomia', 'otro')),
  -- Teléfono para WhatsApp en formato internacional sin "+": 5959XXXXXXXX.
  telefono text check (telefono ~ '^595[0-9]{8,10}$'),
  documento text check (documento ~ '^[0-9]{3,10}(-[0-9])?$'),
  razon_social text check (razon_social is null or length(trim(razon_social)) between 2 and 160),
  requiere_factura boolean not null default false,
  direccion text check (direccion is null or length(direccion) <= 300),
  zona text check (zona is null or length(zona) <= 80),
  ubicacion_url text check (ubicacion_url is null or ubicacion_url ~ '^https://'),
  notas text check (notas is null or length(notas) <= 1000),
  activo boolean not null default true,
  motivo_baja text,
  dado_de_baja_por uuid references public.usuarios (id) on delete restrict,
  dado_de_baja_en timestamptz,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid() references public.usuarios (id) on delete restrict,
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references public.usuarios (id) on delete restrict,
  -- Un cliente inactivo siempre tiene motivo.
  constraint clientes_baja_con_motivo check (
    activo or (motivo_baja is not null and length(trim(motivo_baja)) >= 3)
  ),
  -- Si pide factura, tiene que tener RUC o CI.
  constraint clientes_factura_con_documento check (not requiere_factura or documento is not null)
);
comment on table public.clientes is 'Clientes de La Canasta Fresca. No se borran: se desactivan con motivo.';

-- Un RUC o CI no se repite entre clientes.
create unique index clientes_documento_unico on public.clientes (documento) where documento is not null;
create index clientes_nombre_idx on public.clientes (lower(nombre));
create index clientes_telefono_idx on public.clientes (telefono) where telefono is not null;
create index clientes_activos_idx on public.clientes (activo, nombre);

-- Completa quién y cuándo dio de baja; al reactivar limpia los datos de baja.
create function lcf.registrar_baja_cliente() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.activo and not new.activo then
    new.dado_de_baja_por := auth.uid();
    new.dado_de_baja_en := now();
  elsif not old.activo and new.activo then
    new.motivo_baja := null;
    new.dado_de_baja_por := null;
    new.dado_de_baja_en := null;
  end if;
  return new;
end;
$$;

create trigger clientes_sin_borrado
  before delete on public.clientes
  for each row execute function lcf.impedir_modificacion();

create trigger clientes_marcar_actualizacion
  before update on public.clientes
  for each row execute function lcf.marcar_actualizacion();

create trigger clientes_registrar_baja
  before update on public.clientes
  for each row execute function lcf.registrar_baja_cliente();

create trigger clientes_auditoria
  after insert or update on public.clientes
  for each row execute function lcf.registrar_auditoria();

-- -----------------------------------------------------------------------------
-- Alta con clave de idempotencia: si el mismo formulario llega dos veces
-- (doble clic, mala señal), devuelve el cliente ya creado en vez de duplicarlo.
-- Es la única vía de alta: el INSERT directo sobre la tabla no está permitido, así
-- nadie elige el número ni figura como creador otra persona.
-- -----------------------------------------------------------------------------

create function public.crear_cliente(p_clave uuid, p_datos jsonb) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  existente text;
  nuevo uuid;
begin
  if auth.uid() is null or not lcf.tiene_permiso('clientes.crear') then
    raise exception using errcode = 'insufficient_privilege',
      message = 'No tenés permiso para dar de alta clientes.';
  end if;

  select registro_id into existente
    from public.claves_idempotencia
   where clave = p_clave and operacion = 'clientes.crear' and usuario_id = auth.uid();
  if existente is not null then
    return existente::uuid;
  end if;

  begin
    insert into public.clientes (
      nombre, tipo, telefono, documento, razon_social, requiere_factura,
      direccion, zona, ubicacion_url, notas
    ) values (
      trim(p_datos ->> 'nombre'),
      coalesce(p_datos ->> 'tipo', 'particular'),
      nullif(p_datos ->> 'telefono', ''),
      nullif(p_datos ->> 'documento', ''),
      nullif(trim(p_datos ->> 'razon_social'), ''),
      coalesce((p_datos ->> 'requiere_factura')::boolean, false),
      nullif(trim(p_datos ->> 'direccion'), ''),
      nullif(trim(p_datos ->> 'zona'), ''),
      nullif(trim(p_datos ->> 'ubicacion_url'), ''),
      nullif(trim(p_datos ->> 'notas'), '')
    )
    returning id into nuevo;

    insert into public.claves_idempotencia (clave, operacion, registro_id)
    values (p_clave, 'clientes.crear', nuevo::text);
  exception when unique_violation then
    -- Otro envío con la misma clave ganó la carrera: se deshace este alta.
    select registro_id into existente
      from public.claves_idempotencia
     where clave = p_clave and operacion = 'clientes.crear' and usuario_id = auth.uid();
    if existente is null then
      raise;
    end if;
    return existente::uuid;
  end;
  return nuevo;
end;
$$;

-- -----------------------------------------------------------------------------
-- Permisos
-- -----------------------------------------------------------------------------

insert into public.permisos (codigo, descripcion) values
  ('clientes.ver', 'Ver clientes'),
  ('clientes.crear', 'Dar de alta clientes'),
  ('clientes.editar', 'Editar datos de clientes'),
  ('clientes.desactivar', 'Desactivar y reactivar clientes');

-- El socio recibe todos los permisos existentes (núcleo + clientes).
insert into public.permisos_rol (rol, permiso)
select 'socio', codigo from public.permisos;

insert into public.permisos_rol (rol, permiso) values
  ('duenio', 'clientes.ver'),
  ('duenio', 'clientes.crear'),
  ('duenio', 'clientes.editar'),
  ('duenio', 'clientes.desactivar'),
  ('administracion', 'clientes.ver'),
  ('administracion', 'clientes.editar'),
  ('ventas', 'clientes.ver'),
  ('ventas', 'clientes.crear'),
  ('ventas', 'clientes.editar'),
  ('reparto', 'clientes.ver');

-- -----------------------------------------------------------------------------
-- Seguridad
-- -----------------------------------------------------------------------------

alter table public.clientes enable row level security;
revoke all on public.clientes from anon, authenticated;

grant select on public.clientes to authenticated;
-- Sin INSERT directo: el alta pasa por public.crear_cliente().
-- Solo estas columnas se pueden cambiar; número y datos de creación quedan fijos.
grant update (
  nombre, tipo, telefono, documento, razon_social, requiere_factura,
  direccion, zona, ubicacion_url, notas, activo, motivo_baja
) on public.clientes to authenticated;

create policy clientes_ver on public.clientes
  for select to authenticated
  using (lcf.tiene_permiso('clientes.ver'));

-- Editar datos o cambiar el estado. Desactivar o reactivar exige además su permiso.
create policy clientes_editar on public.clientes
  for update to authenticated
  using (lcf.tiene_permiso('clientes.editar') or lcf.tiene_permiso('clientes.desactivar'))
  with check (lcf.tiene_permiso('clientes.editar') or lcf.tiene_permiso('clientes.desactivar'));

create function lcf.controlar_cambio_estado_cliente() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.activo is distinct from new.activo and auth.uid() is not null
     and not lcf.tiene_permiso('clientes.desactivar') then
    raise exception using errcode = 'insufficient_privilege',
      message = 'No tenés permiso para desactivar o reactivar clientes.';
  end if;
  if old.activo = new.activo and old.motivo_baja is distinct from new.motivo_baja
     and auth.uid() is not null and not lcf.tiene_permiso('clientes.desactivar') then
    raise exception using errcode = 'insufficient_privilege',
      message = 'No tenés permiso para cambiar el motivo de baja.';
  end if;
  if (to_jsonb(new) - array['activo', 'motivo_baja', 'dado_de_baja_por', 'dado_de_baja_en',
                            'actualizado_en', 'actualizado_por'])
     is distinct from
     (to_jsonb(old) - array['activo', 'motivo_baja', 'dado_de_baja_por', 'dado_de_baja_en',
                            'actualizado_en', 'actualizado_por'])
     and auth.uid() is not null and not lcf.tiene_permiso('clientes.editar') then
    raise exception using errcode = 'insufficient_privilege',
      message = 'No tenés permiso para editar clientes.';
  end if;
  return new;
end;
$$;

create trigger clientes_controlar_cambio_estado
  before update on public.clientes
  for each row execute function lcf.controlar_cambio_estado_cliente();

grant execute on function public.crear_cliente(uuid, jsonb) to authenticated;
revoke execute on function public.crear_cliente(uuid, jsonb) from public, anon;
revoke execute on function lcf.registrar_baja_cliente(), lcf.controlar_cambio_estado_cliente()
  from public;
