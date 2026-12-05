-- =============================================================================
-- LCF OS · Etapa 4a · Proveedores y "Pedido a Juanca"
--
--   * Proveedores (PRV-0001) con baja por motivo, nunca borrados.
--   * Pedido al proveedor (OC-0001): junta los pedidos tomados de una fecha de entrega
--     y los marca confirmados. Un pedido entra en un solo pedido al proveedor.
--   * Días de reparto en ajustes (por defecto lunes, martes, miércoles y viernes).
-- =============================================================================

insert into public.secuencias (tipo, prefijo, digitos) values
  ('proveedor', 'PRV', 4),
  ('pedido_proveedor', 'OC', 4);

alter table public.ajustes
  add column dias_reparto smallint[] not null default '{1,2,3,5}'
    check (dias_reparto <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[] and cardinality(dias_reparto) > 0);
grant update (dias_reparto) on public.ajustes to authenticated;

-- -----------------------------------------------------------------------------
-- Proveedores
-- -----------------------------------------------------------------------------

create table public.proveedores (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique default lcf.siguiente_numero('proveedor'),
  nombre text not null check (length(trim(nombre)) between 2 and 120),
  telefono text check (telefono ~ '^595[0-9]{8,10}$'),
  notas text check (notas is null or length(notas) <= 500),
  activo boolean not null default true,
  motivo_baja text,
  dado_de_baja_por uuid references public.usuarios (id) on delete restrict,
  dado_de_baja_en timestamptz,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid() references public.usuarios (id) on delete restrict,
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references public.usuarios (id) on delete restrict,
  constraint proveedores_baja_con_motivo check (
    activo or (motivo_baja is not null and length(trim(motivo_baja)) >= 3)
  )
);

create trigger proveedores_sin_borrado before delete on public.proveedores
  for each row execute function lcf.impedir_modificacion();
create trigger proveedores_marcar_actualizacion before update on public.proveedores
  for each row execute function lcf.marcar_actualizacion();
create trigger proveedores_registrar_baja before update on public.proveedores
  for each row execute function lcf.registrar_baja();
create trigger proveedores_auditoria after insert or update on public.proveedores
  for each row execute function lcf.registrar_auditoria();

create function public.crear_proveedor(p_clave uuid, p_datos jsonb) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  existente text;
  nuevo uuid;
begin
  perform lcf.exigir_permiso('proveedores.editar');
  select registro_id into existente
    from public.claves_idempotencia
   where clave = p_clave and operacion = 'proveedores.crear' and usuario_id = auth.uid();
  if existente is not null then
    return existente::uuid;
  end if;
  begin
    insert into public.proveedores (nombre, telefono, notas)
    values (
      trim(p_datos ->> 'nombre'),
      nullif(p_datos ->> 'telefono', ''),
      nullif(trim(p_datos ->> 'notas'), '')
    )
    returning id into nuevo;
    insert into public.claves_idempotencia (clave, operacion, registro_id)
    values (p_clave, 'proveedores.crear', nuevo::text);
  exception when unique_violation then
    select registro_id into existente
      from public.claves_idempotencia
     where clave = p_clave and operacion = 'proveedores.crear' and usuario_id = auth.uid();
    if existente is null then
      raise;
    end if;
    return existente::uuid;
  end;
  return nuevo;
end;
$$;

-- -----------------------------------------------------------------------------
-- Pedido al proveedor
-- -----------------------------------------------------------------------------

create table public.pedidos_proveedor (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique default lcf.siguiente_numero('pedido_proveedor'),
  proveedor_id uuid not null references public.proveedores (id) on delete restrict,
  fecha_entrega date not null,
  estado text not null default 'enviado' check (estado in ('enviado', 'anulado')),
  anulado_en timestamptz,
  anulado_por uuid references public.usuarios (id) on delete restrict,
  motivo_anulacion text,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid() references public.usuarios (id) on delete restrict,
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references public.usuarios (id) on delete restrict,
  constraint pedidos_proveedor_anulado_con_motivo check (
    (estado = 'anulado') = (motivo_anulacion is not null and length(trim(motivo_anulacion)) >= 3)
  )
);
create index pedidos_proveedor_fecha_idx on public.pedidos_proveedor (fecha_entrega desc);

create trigger pedidos_proveedor_sin_borrado before delete on public.pedidos_proveedor
  for each row execute function lcf.impedir_modificacion();
create trigger pedidos_proveedor_fecha before insert or update of fecha_entrega on public.pedidos_proveedor
  for each row execute function lcf.exigir_fecha_operacion('fecha_entrega');
create trigger pedidos_proveedor_marcar_actualizacion before update on public.pedidos_proveedor
  for each row execute function lcf.marcar_actualizacion();
create trigger pedidos_proveedor_auditoria after insert or update on public.pedidos_proveedor
  for each row execute function lcf.registrar_auditoria();

alter table public.pedidos
  add column pedido_proveedor_id uuid references public.pedidos_proveedor (id) on delete restrict;
create index pedidos_pedido_proveedor_idx on public.pedidos (pedido_proveedor_id);

-- Junta los pedidos sin enviar de una fecha de entrega (tomados o confirmados, no anulados)
-- en un pedido al proveedor. Los tomados pasan a confirmados.
create function public.armar_pedido_proveedor(p_clave uuid, p_proveedor uuid, p_fecha date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  existente text;
  nuevo uuid;
  activo_prov boolean;
  cantidad int;
begin
  perform lcf.exigir_permiso('proveedores.pedir');
  select registro_id into existente
    from public.claves_idempotencia
   where clave = p_clave and operacion = 'proveedores.pedir' and usuario_id = auth.uid();
  if existente is not null then
    return existente::uuid;
  end if;

  select activo into activo_prov from public.proveedores where id = p_proveedor;
  if activo_prov is null then
    raise exception using errcode = 'foreign_key_violation', message = 'El proveedor no existe.';
  elsif not activo_prov then
    raise exception using errcode = 'check_violation', message = 'El proveedor está desactivado.';
  end if;

  perform 1 from public.pedidos
   where fecha_entrega = p_fecha and estado in ('tomado', 'confirmado')
     and pedido_proveedor_id is null
   for update;
  get diagnostics cantidad = row_count;
  if cantidad = 0 then
    raise exception using errcode = 'check_violation',
      message = 'No hay pedidos nuevos para esa fecha.';
  end if;

  insert into public.pedidos_proveedor (proveedor_id, fecha_entrega)
  values (p_proveedor, p_fecha)
  returning id into nuevo;

  update public.pedidos
     set pedido_proveedor_id = nuevo,
         estado = case when estado = 'tomado' then 'confirmado' else estado end,
         confirmado_en = case when estado = 'tomado' then now() else confirmado_en end,
         confirmado_por = case when estado = 'tomado' then auth.uid() else confirmado_por end
   where fecha_entrega = p_fecha and estado in ('tomado', 'confirmado')
     and pedido_proveedor_id is null;

  insert into public.claves_idempotencia (clave, operacion, registro_id)
  values (p_clave, 'proveedores.pedir', nuevo::text);
  return nuevo;
end;
$$;

-- -----------------------------------------------------------------------------
-- Permisos y seguridad
-- -----------------------------------------------------------------------------

insert into public.permisos (codigo, descripcion) values
  ('proveedores.ver', 'Ver proveedores y pedidos a proveedores'),
  ('proveedores.editar', 'Dar de alta, editar y desactivar proveedores'),
  ('proveedores.pedir', 'Armar y enviar el pedido al proveedor');

insert into public.permisos_rol (rol, permiso)
select r.rol, p.codigo
  from (values ('duenio'), ('socio')) as r (rol)
  cross join public.permisos p
 where p.codigo like 'proveedores.%';
insert into public.permisos_rol (rol, permiso) values ('administracion', 'proveedores.ver');

alter table public.proveedores enable row level security;
alter table public.pedidos_proveedor enable row level security;
revoke all on public.proveedores, public.pedidos_proveedor from anon, authenticated;
grant select on public.proveedores, public.pedidos_proveedor to authenticated;
grant update (nombre, telefono, notas, activo, motivo_baja) on public.proveedores to authenticated;

create policy proveedores_ver on public.proveedores
  for select to authenticated using (lcf.tiene_permiso('proveedores.ver'));
create policy proveedores_editar on public.proveedores
  for update to authenticated
  using (lcf.tiene_permiso('proveedores.editar'))
  with check (lcf.tiene_permiso('proveedores.editar'));
create policy pedidos_proveedor_ver on public.pedidos_proveedor
  for select to authenticated using (lcf.tiene_permiso('proveedores.ver'));

revoke execute on function
  public.crear_proveedor(uuid, jsonb),
  public.armar_pedido_proveedor(uuid, uuid, date)
  from public, anon;
grant execute on function
  public.crear_proveedor(uuid, jsonb),
  public.armar_pedido_proveedor(uuid, uuid, date)
  to authenticated;
