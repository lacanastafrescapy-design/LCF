-- =============================================================================
-- LCF OS · Etapa 3 · Pedidos y ventas
--
--   * Pedido con número PED-000001, cliente, fecha de entrega, renglones y envío.
--   * Estados: tomado → confirmado → entregado. Anular exige motivo y permiso.
--   * El renglón guarda el precio del momento: cambiar el catálogo no altera pedidos.
--   * Todo cambio pasa por funciones que verifican permisos; nada se borra.
--   * Alta con clave de idempotencia: un doble envío crea un solo pedido.
-- =============================================================================

insert into public.secuencias (tipo, prefijo, digitos) values ('pedido', 'PED', 6);

create function lcf.hoy() returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/Asuncion')::date;
$$;

create table public.pedidos (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique default lcf.siguiente_numero('pedido'),
  cliente_id uuid not null references public.clientes (id) on delete restrict,
  fecha date not null default lcf.hoy(),
  fecha_entrega date not null,
  estado text not null default 'tomado'
    check (estado in ('tomado', 'confirmado', 'entregado', 'anulado')),
  envio bigint not null default 0 check (envio >= 0),
  subtotal bigint not null default 0 check (subtotal >= 0),
  total bigint not null default 0 check (total >= 0),
  notas text check (notas is null or length(notas) <= 1000),
  confirmado_en timestamptz,
  confirmado_por uuid references public.usuarios (id) on delete restrict,
  entregado_en timestamptz,
  entregado_por uuid references public.usuarios (id) on delete restrict,
  anulado_en timestamptz,
  anulado_por uuid references public.usuarios (id) on delete restrict,
  motivo_anulacion text,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid() references public.usuarios (id) on delete restrict,
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references public.usuarios (id) on delete restrict,
  constraint pedidos_entrega_posterior check (fecha_entrega >= fecha),
  constraint pedidos_total check (total = subtotal + envio),
  constraint pedidos_anulado_con_motivo check (
    (estado = 'anulado') = (motivo_anulacion is not null and length(trim(motivo_anulacion)) >= 3)
  )
);
comment on table public.pedidos is 'Pedidos de clientes. No se borran: se anulan con motivo.';

create index pedidos_entrega_idx on public.pedidos (fecha_entrega, estado);
create index pedidos_cliente_idx on public.pedidos (cliente_id, fecha desc);
create index pedidos_fecha_idx on public.pedidos (fecha desc);

create table public.pedido_renglones (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.pedidos (id) on delete restrict,
  producto_id uuid not null references public.productos (id) on delete restrict,
  -- Copia del producto al momento del pedido.
  descripcion text not null,
  unidad text not null,
  cantidad numeric(12, 3) not null check (cantidad > 0),
  precio_unitario bigint not null check (precio_unitario >= 0),
  subtotal bigint not null check (subtotal >= 0),
  orden smallint not null default 0,
  -- Un renglón quitado de un pedido no se borra: queda inactivo.
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid() references public.usuarios (id) on delete restrict,
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references public.usuarios (id) on delete restrict,
  constraint pedido_renglones_subtotal check (subtotal = round(cantidad * precio_unitario))
);
create index pedido_renglones_pedido_idx on public.pedido_renglones (pedido_id, orden);
create index pedido_renglones_producto_idx on public.pedido_renglones (producto_id) where activo;

create trigger pedidos_sin_borrado before delete on public.pedidos
  for each row execute function lcf.impedir_modificacion();
create trigger pedidos_fecha before insert or update of fecha on public.pedidos
  for each row execute function lcf.exigir_fecha_operacion('fecha');
create trigger pedidos_fecha_entrega before insert or update of fecha_entrega on public.pedidos
  for each row execute function lcf.exigir_fecha_operacion('fecha_entrega');
create trigger pedidos_marcar_actualizacion before update on public.pedidos
  for each row execute function lcf.marcar_actualizacion();
create trigger pedidos_auditoria after insert or update on public.pedidos
  for each row execute function lcf.registrar_auditoria();

create trigger pedido_renglones_sin_borrado before delete on public.pedido_renglones
  for each row execute function lcf.impedir_modificacion();
create trigger pedido_renglones_marcar_actualizacion before update on public.pedido_renglones
  for each row execute function lcf.marcar_actualizacion();
create trigger pedido_renglones_auditoria after insert or update on public.pedido_renglones
  for each row execute function lcf.registrar_auditoria();

-- -----------------------------------------------------------------------------
-- Funciones internas
-- -----------------------------------------------------------------------------

create function lcf.exigir_permiso(p_permiso text) returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if auth.uid() is null or not lcf.tiene_permiso(p_permiso) then
    raise exception using errcode = 'insufficient_privilege',
      message = 'No tenés permiso para hacer esto.';
  end if;
end;
$$;

-- Graba los renglones de un pedido a partir de un arreglo JSON:
-- [{ "id"?: uuid, "producto_id": uuid, "cantidad": numeric, "precio_unitario"?: bigint }]
-- Sin precio usa el precio vigente del producto. Los renglones activos que no vienen
-- en el arreglo quedan inactivos. Recalcula el total del pedido.
create function lcf.grabar_renglones(p_pedido uuid, p_renglones jsonb) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r jsonb;
  prod record;
  v_cant numeric(12, 3);
  v_precio bigint;
  conservados uuid[] := '{}';
  idx int := 0;
  id_renglon uuid;
begin
  if jsonb_typeof(p_renglones) is distinct from 'array' or jsonb_array_length(p_renglones) = 0 then
    raise exception using errcode = 'check_violation',
      message = 'El pedido tiene que tener al menos un producto.';
  end if;

  for r in select * from jsonb_array_elements(p_renglones) loop
    idx := idx + 1;
    select pr.id, pr.nombre, pr.unidad, pr.precio, pr.activo into prod
      from public.productos pr where pr.id = (r ->> 'producto_id')::uuid;
    if prod.id is null then
      raise exception using errcode = 'foreign_key_violation',
        message = 'Uno de los productos no existe.';
    end if;
    v_cant := (r ->> 'cantidad')::numeric(12, 3);
    if v_cant is null or v_cant <= 0 then
      raise exception using errcode = 'check_violation',
        message = format('La cantidad de %s tiene que ser mayor a cero.', prod.nombre);
    end if;
    v_precio := coalesce((r ->> 'precio_unitario')::bigint, prod.precio);

    id_renglon := nullif(r ->> 'id', '')::uuid;
    if id_renglon is not null then
      update public.pedido_renglones
         set cantidad = v_cant,
             precio_unitario = v_precio,
             subtotal = round(v_cant * v_precio),
             orden = idx,
             activo = true
       where pedido_renglones.id = id_renglon and pedido_renglones.pedido_id = p_pedido
         and pedido_renglones.producto_id = prod.id;
      if not found then
        raise exception using errcode = 'check_violation',
          message = 'Un renglón no corresponde a este pedido.';
      end if;
    else
      if not prod.activo then
        raise exception using errcode = 'check_violation',
          message = format('%s está desactivado y no se puede agregar.', prod.nombre);
      end if;
      insert into public.pedido_renglones
        (pedido_id, producto_id, descripcion, unidad, cantidad, precio_unitario, subtotal, orden)
      values (p_pedido, prod.id, prod.nombre, prod.unidad, v_cant, v_precio, round(v_cant * v_precio), idx)
      returning id into id_renglon;
    end if;
    conservados := conservados || id_renglon;
  end loop;

  update public.pedido_renglones
     set activo = false
   where pedido_id = p_pedido and activo and not (id = any (conservados));

  update public.pedidos p
     set subtotal = s.suma, total = s.suma + p.envio
    from (select coalesce(sum(subtotal), 0) as suma
            from public.pedido_renglones where pedido_id = p_pedido and activo) s
   where p.id = p_pedido;
end;
$$;

-- -----------------------------------------------------------------------------
-- API: crear, actualizar y cambiar de estado
-- -----------------------------------------------------------------------------

-- p_datos: { cliente_id, fecha_entrega, envio?, notas?, renglones: [...] }
create function public.crear_pedido(p_clave uuid, p_datos jsonb) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  existente text;
  nuevo uuid;
  cliente_activo boolean;
begin
  perform lcf.exigir_permiso('pedidos.crear');

  select registro_id into existente
    from public.claves_idempotencia
   where clave = p_clave and operacion = 'pedidos.crear' and usuario_id = auth.uid();
  if existente is not null then
    return existente::uuid;
  end if;

  select activo into cliente_activo from public.clientes where id = (p_datos ->> 'cliente_id')::uuid;
  if cliente_activo is null then
    raise exception using errcode = 'foreign_key_violation', message = 'El cliente no existe.';
  elsif not cliente_activo then
    raise exception using errcode = 'check_violation', message = 'El cliente está desactivado.';
  end if;

  begin
    insert into public.pedidos (cliente_id, fecha_entrega, envio, total, notas)
    values (
      (p_datos ->> 'cliente_id')::uuid,
      (p_datos ->> 'fecha_entrega')::date,
      coalesce((p_datos ->> 'envio')::bigint, 0),
      coalesce((p_datos ->> 'envio')::bigint, 0),
      nullif(trim(p_datos ->> 'notas'), '')
    )
    returning id into nuevo;

    perform lcf.grabar_renglones(nuevo, p_datos -> 'renglones');

    insert into public.claves_idempotencia (clave, operacion, registro_id)
    values (p_clave, 'pedidos.crear', nuevo::text);
  exception when unique_violation then
    select registro_id into existente
      from public.claves_idempotencia
     where clave = p_clave and operacion = 'pedidos.crear' and usuario_id = auth.uid();
    if existente is null then
      raise;
    end if;
    return existente::uuid;
  end;
  return nuevo;
end;
$$;

-- Solo mientras el pedido no fue entregado ni anulado. El cliente no se cambia.
create function public.actualizar_pedido(p_id uuid, p_datos jsonb) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  estado_actual text;
begin
  perform lcf.exigir_permiso('pedidos.editar');
  select estado into estado_actual from public.pedidos where id = p_id for update;
  if estado_actual is null then
    raise exception using errcode = 'no_data_found', message = 'El pedido no existe.';
  elsif estado_actual not in ('tomado', 'confirmado') then
    raise exception using errcode = 'check_violation',
      message = format('Un pedido %s ya no se puede modificar.', estado_actual);
  end if;

  update public.pedidos
     set fecha_entrega = (p_datos ->> 'fecha_entrega')::date,
         envio = coalesce((p_datos ->> 'envio')::bigint, 0),
         total = subtotal + coalesce((p_datos ->> 'envio')::bigint, 0),
         notas = nullif(trim(p_datos ->> 'notas'), '')
   where id = p_id;
  perform lcf.grabar_renglones(p_id, p_datos -> 'renglones');
end;
$$;

-- Estados: confirmado (desde tomado), entregado (desde tomado o confirmado),
-- anulado (desde cualquiera salvo anulado, con motivo y permiso de anular).
create function public.cambiar_estado_pedido(p_id uuid, p_estado text, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actual text;
begin
  select estado into actual from public.pedidos where id = p_id for update;
  if actual is null then
    raise exception using errcode = 'no_data_found', message = 'El pedido no existe.';
  end if;

  if p_estado = 'confirmado' and actual = 'tomado' then
    perform lcf.exigir_permiso('pedidos.editar');
    update public.pedidos
       set estado = 'confirmado', confirmado_en = now(), confirmado_por = auth.uid()
     where id = p_id;
  elsif p_estado = 'entregado' and actual in ('tomado', 'confirmado') then
    perform lcf.exigir_permiso('pedidos.entregar');
    update public.pedidos
       set estado = 'entregado', entregado_en = now(), entregado_por = auth.uid()
     where id = p_id;
  elsif p_estado = 'anulado' and actual <> 'anulado' then
    perform lcf.exigir_permiso('pedidos.anular');
    if p_motivo is null or length(trim(p_motivo)) < 3 then
      raise exception using errcode = 'check_violation',
        message = 'Para anular un pedido escribí el motivo.';
    end if;
    update public.pedidos
       set estado = 'anulado', anulado_en = now(), anulado_por = auth.uid(),
           motivo_anulacion = trim(p_motivo)
     where id = p_id;
  else
    raise exception using errcode = 'check_violation',
      message = format('No se puede pasar un pedido de %s a %s.', actual, p_estado);
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Permisos
-- -----------------------------------------------------------------------------

insert into public.permisos (codigo, descripcion) values
  ('pedidos.ver', 'Ver pedidos'),
  ('pedidos.crear', 'Tomar pedidos'),
  ('pedidos.editar', 'Modificar y confirmar pedidos no entregados'),
  ('pedidos.entregar', 'Marcar pedidos como entregados'),
  ('pedidos.anular', 'Anular pedidos con motivo');

insert into public.permisos_rol (rol, permiso)
select r.rol, p.codigo
  from (values ('duenio'), ('socio')) as r (rol)
  cross join public.permisos p
 where p.codigo like 'pedidos.%';

insert into public.permisos_rol (rol, permiso) values
  ('administracion', 'pedidos.ver'),
  ('administracion', 'pedidos.editar'),
  ('administracion', 'pedidos.entregar'),
  ('ventas', 'pedidos.ver'),
  ('ventas', 'pedidos.crear'),
  ('ventas', 'pedidos.editar'),
  ('reparto', 'pedidos.ver'),
  ('reparto', 'pedidos.entregar');

-- -----------------------------------------------------------------------------
-- Seguridad: solo lectura directa; toda escritura pasa por las funciones.
-- -----------------------------------------------------------------------------

alter table public.pedidos enable row level security;
alter table public.pedido_renglones enable row level security;
revoke all on public.pedidos, public.pedido_renglones from anon, authenticated;
grant select on public.pedidos, public.pedido_renglones to authenticated;

create policy pedidos_ver on public.pedidos
  for select to authenticated using (lcf.tiene_permiso('pedidos.ver'));
create policy pedido_renglones_ver on public.pedido_renglones
  for select to authenticated using (lcf.tiene_permiso('pedidos.ver'));

revoke execute on function
  public.crear_pedido(uuid, jsonb),
  public.actualizar_pedido(uuid, jsonb),
  public.cambiar_estado_pedido(uuid, text, text)
  from public, anon;
grant execute on function
  public.crear_pedido(uuid, jsonb),
  public.actualizar_pedido(uuid, jsonb),
  public.cambiar_estado_pedido(uuid, text, text)
  to authenticated;

revoke execute on function lcf.grabar_renglones(uuid, jsonb), lcf.exigir_permiso(text)
  from public;
grant execute on function lcf.hoy() to authenticated, service_role;
