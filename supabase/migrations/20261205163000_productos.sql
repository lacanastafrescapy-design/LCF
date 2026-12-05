-- =============================================================================
-- LCF OS · Etapa 3 · Productos y precios
--
--   * Catálogo con unidad de venta y precio vigente en guaraníes (entero).
--   * Historial de precios inmutable: cada cambio guarda quién, cuándo, antes y después.
--   * Alta con clave de idempotencia. Nunca se borran: se desactivan con motivo.
-- =============================================================================

insert into public.secuencias (tipo, prefijo, digitos) values ('producto', 'PRD', 4);

create table public.productos (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique default lcf.siguiente_numero('producto'),
  nombre text not null check (length(trim(nombre)) between 2 and 80),
  categoria text not null default 'verduras'
    check (categoria in ('frutas', 'verduras', 'hortalizas', 'huevos', 'almacen', 'otros')),
  unidad text not null default 'kg'
    check (unidad in ('kg', 'unidad', 'docena', 'caja', 'bolsa', 'mazo', 'plancha', 'paquete', 'cacho')),
  -- Precio de venta vigente por unidad, en guaraníes.
  precio bigint not null check (precio >= 0),
  notas text check (notas is null or length(notas) <= 500),
  activo boolean not null default true,
  motivo_baja text,
  dado_de_baja_por uuid references public.usuarios (id) on delete restrict,
  dado_de_baja_en timestamptz,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid() references public.usuarios (id) on delete restrict,
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references public.usuarios (id) on delete restrict,
  constraint productos_baja_con_motivo check (
    activo or (motivo_baja is not null and length(trim(motivo_baja)) >= 3)
  )
);
comment on table public.productos is 'Catálogo de productos con precio vigente. No se borran: se desactivan.';

-- Sin productos repetidos con el mismo nombre y unidad (ej. "Tomate" por kg).
create unique index productos_nombre_unidad_unico on public.productos (lower(trim(nombre)), unidad);
create index productos_activos_idx on public.productos (activo, categoria, nombre);

create table public.precios_producto (
  id bigint generated always as identity primary key,
  producto_id uuid not null references public.productos (id) on delete restrict,
  precio_anterior bigint check (precio_anterior >= 0),
  precio_nuevo bigint not null check (precio_nuevo >= 0),
  cambiado_por uuid default auth.uid() references public.usuarios (id) on delete restrict,
  cambiado_en timestamptz not null default now()
);
comment on table public.precios_producto is 'Historial inmutable de precios de venta.';
create index precios_producto_idx on public.precios_producto (producto_id, cambiado_en desc);

-- Baja genérica: completa quién y cuándo; al reactivar limpia los datos de baja.
create function lcf.registrar_baja() returns trigger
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

-- Guarda cada precio nuevo en el historial.
create function lcf.historial_precio_producto() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or old.precio is distinct from new.precio then
    insert into public.precios_producto (producto_id, precio_anterior, precio_nuevo)
    values (new.id, case when tg_op = 'UPDATE' then old.precio end, new.precio);
  end if;
  return null;
end;
$$;

-- Permisos finos: cambiar precio, editar datos y dar de baja son permisos distintos.
create function lcf.controlar_cambio_producto() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  fijos text[] := array['activo', 'motivo_baja', 'dado_de_baja_por', 'dado_de_baja_en',
                        'precio', 'actualizado_en', 'actualizado_por'];
begin
  if auth.uid() is null then
    return new;
  end if;
  if old.precio is distinct from new.precio and not lcf.tiene_permiso('productos.precios') then
    raise exception using errcode = 'insufficient_privilege',
      message = 'No tenés permiso para cambiar precios.';
  end if;
  if (old.activo is distinct from new.activo or old.motivo_baja is distinct from new.motivo_baja)
     and not lcf.tiene_permiso('productos.desactivar') then
    raise exception using errcode = 'insufficient_privilege',
      message = 'No tenés permiso para desactivar o reactivar productos.';
  end if;
  if (to_jsonb(new) - fijos) is distinct from (to_jsonb(old) - fijos)
     and not lcf.tiene_permiso('productos.editar') then
    raise exception using errcode = 'insufficient_privilege',
      message = 'No tenés permiso para editar productos.';
  end if;
  return new;
end;
$$;

create trigger productos_sin_borrado
  before delete on public.productos
  for each row execute function lcf.impedir_modificacion();
create trigger productos_controlar_cambio
  before update on public.productos
  for each row execute function lcf.controlar_cambio_producto();
create trigger productos_marcar_actualizacion
  before update on public.productos
  for each row execute function lcf.marcar_actualizacion();
create trigger productos_registrar_baja
  before update on public.productos
  for each row execute function lcf.registrar_baja();
create trigger productos_historial_precio
  after insert or update on public.productos
  for each row execute function lcf.historial_precio_producto();
create trigger productos_auditoria
  after insert or update on public.productos
  for each row execute function lcf.registrar_auditoria();

create trigger precios_producto_inmutable
  before update or delete on public.precios_producto
  for each row execute function lcf.impedir_modificacion();

-- Alta con clave de idempotencia (misma lógica que clientes).
create function public.crear_producto(p_clave uuid, p_datos jsonb) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  existente text;
  nuevo uuid;
begin
  if auth.uid() is null or not lcf.tiene_permiso('productos.crear') then
    raise exception using errcode = 'insufficient_privilege',
      message = 'No tenés permiso para dar de alta productos.';
  end if;

  select registro_id into existente
    from public.claves_idempotencia
   where clave = p_clave and operacion = 'productos.crear' and usuario_id = auth.uid();
  if existente is not null then
    return existente::uuid;
  end if;

  begin
    insert into public.productos (nombre, categoria, unidad, precio, notas)
    values (
      trim(p_datos ->> 'nombre'),
      coalesce(p_datos ->> 'categoria', 'verduras'),
      coalesce(p_datos ->> 'unidad', 'kg'),
      (p_datos ->> 'precio')::bigint,
      nullif(trim(p_datos ->> 'notas'), '')
    )
    returning id into nuevo;

    insert into public.claves_idempotencia (clave, operacion, registro_id)
    values (p_clave, 'productos.crear', nuevo::text);
  exception when unique_violation then
    select registro_id into existente
      from public.claves_idempotencia
     where clave = p_clave and operacion = 'productos.crear' and usuario_id = auth.uid();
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
  ('productos.ver', 'Ver productos y precios'),
  ('productos.crear', 'Dar de alta productos'),
  ('productos.editar', 'Editar datos de productos'),
  ('productos.precios', 'Cambiar precios de venta'),
  ('productos.desactivar', 'Desactivar y reactivar productos');

insert into public.permisos_rol (rol, permiso)
select r.rol, p.codigo
  from (values ('duenio'), ('socio')) as r (rol)
  cross join public.permisos p
 where p.codigo like 'productos.%';

insert into public.permisos_rol (rol, permiso) values
  ('administracion', 'productos.ver'),
  ('administracion', 'productos.editar'),
  ('administracion', 'productos.precios'),
  ('ventas', 'productos.ver'),
  ('reparto', 'productos.ver');

-- -----------------------------------------------------------------------------
-- Seguridad
-- -----------------------------------------------------------------------------

alter table public.productos enable row level security;
alter table public.precios_producto enable row level security;
revoke all on public.productos, public.precios_producto from anon, authenticated;

grant select on public.productos, public.precios_producto to authenticated;
grant update (nombre, categoria, unidad, precio, notas, activo, motivo_baja)
  on public.productos to authenticated;

create policy productos_ver on public.productos
  for select to authenticated using (lcf.tiene_permiso('productos.ver'));

create policy productos_editar on public.productos
  for update to authenticated
  using (lcf.tiene_permiso('productos.editar') or lcf.tiene_permiso('productos.precios')
         or lcf.tiene_permiso('productos.desactivar'))
  with check (lcf.tiene_permiso('productos.editar') or lcf.tiene_permiso('productos.precios')
              or lcf.tiene_permiso('productos.desactivar'));

create policy precios_producto_ver on public.precios_producto
  for select to authenticated using (lcf.tiene_permiso('productos.ver'));

grant execute on function public.crear_producto(uuid, jsonb) to authenticated;
revoke execute on function public.crear_producto(uuid, jsonb) from public, anon;
revoke execute on function
  lcf.registrar_baja(), lcf.historial_precio_producto(), lcf.controlar_cambio_producto()
  from public;
