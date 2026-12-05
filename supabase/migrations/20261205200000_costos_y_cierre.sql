-- =============================================================================
-- LCF OS · Etapa 4a · Costos del proveedor, margen y cierre de precios
--
--   * Ajustes del negocio: margen, redondeo, hora de corte y datos de transferencia.
--   * Cada renglón guarda el costo unitario del proveedor; el pedido suma su costo.
--   * "Cerrar" fija los precios definitivos (bloquea la edición). Reabrir exige motivo.
--   * Se puede corregir cantidades y precios también después de entregar,
--     mientras el pedido no esté cerrado.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Ajustes (una sola fila)
-- -----------------------------------------------------------------------------

create table public.ajustes (
  id boolean primary key default true check (id),
  margen_porcentaje numeric(6, 2) not null default 0
    check (margen_porcentaje >= 0 and margen_porcentaje <= 500),
  redondeo integer not null default 100 check (redondeo in (1, 50, 100, 500, 1000)),
  hora_corte time not null default '20:00',
  datos_transferencia text check (datos_transferencia is null or length(datos_transferencia) <= 1000),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references public.usuarios (id) on delete restrict
);
comment on table public.ajustes is 'Ajustes generales del negocio. Una sola fila.';

insert into public.ajustes (id) values (true);

create trigger ajustes_sin_borrado before delete on public.ajustes
  for each row execute function lcf.impedir_modificacion();
create trigger ajustes_marcar_actualizacion before update on public.ajustes
  for each row execute function lcf.marcar_actualizacion();
create trigger ajustes_auditoria after insert or update on public.ajustes
  for each row execute function lcf.registrar_auditoria();

-- -----------------------------------------------------------------------------
-- Costos y cierre
-- -----------------------------------------------------------------------------

alter table public.pedido_renglones
  add column costo_unitario bigint check (costo_unitario is null or costo_unitario >= 0),
  add column costo_subtotal bigint
    generated always as (round(cantidad * costo_unitario)::bigint) stored;

alter table public.pedidos
  add column costo bigint not null default 0 check (costo >= 0),
  add column costo_completo boolean not null default false,
  add column cerrado_en timestamptz,
  add column cerrado_por uuid references public.usuarios (id) on delete restrict,
  add column motivo_reapertura text
    check (motivo_reapertura is null or length(trim(motivo_reapertura)) >= 3),
  add column reabierto_en timestamptz,
  add column reabierto_por uuid references public.usuarios (id) on delete restrict,
  add constraint pedidos_cierre_con_responsable check ((cerrado_en is null) = (cerrado_por is null)),
  add constraint pedidos_cerrado_no_anulado check (not (cerrado_en is not null and estado = 'anulado'));

create index pedidos_sin_cerrar_idx on public.pedidos (fecha_entrega)
  where cerrado_en is null and estado <> 'anulado';

-- Recalcula subtotal, total y costo a partir de los renglones activos.
create function lcf.recalcular_pedido(p_pedido uuid) returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.pedidos p
     set subtotal = s.suma,
         total = s.suma + p.envio,
         costo = s.costo,
         costo_completo = s.completo
    from (select coalesce(sum(r.subtotal), 0) as suma,
                 coalesce(sum(r.costo_subtotal), 0) as costo,
                 count(*) > 0 and bool_and(r.costo_unitario is not null) as completo
            from public.pedido_renglones r
           where r.pedido_id = p_pedido and r.activo) s
   where p.id = p_pedido;
end;
$$;

-- Igual que antes, y además guarda el costo unitario del proveedor si viene.
-- [{ "id"?: uuid, "producto_id": uuid, "cantidad": numeric,
--    "precio_unitario"?: bigint, "costo_unitario"?: bigint | null }]
-- Si "costo_unitario" no viene, el renglón existente conserva su costo.
create or replace function lcf.grabar_renglones(p_pedido uuid, p_renglones jsonb) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r jsonb;
  prod record;
  v_cant numeric(12, 3);
  v_precio bigint;
  v_costo bigint;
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
    v_costo := (r ->> 'costo_unitario')::bigint;

    id_renglon := nullif(r ->> 'id', '')::uuid;
    if id_renglon is not null then
      update public.pedido_renglones
         set cantidad = v_cant,
             precio_unitario = v_precio,
             subtotal = round(v_cant * v_precio),
             costo_unitario = case when r ? 'costo_unitario' then v_costo
                                   else pedido_renglones.costo_unitario end,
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
        (pedido_id, producto_id, descripcion, unidad, cantidad, precio_unitario, subtotal,
         costo_unitario, orden)
      values (p_pedido, prod.id, prod.nombre, prod.unidad, v_cant, v_precio,
              round(v_cant * v_precio), v_costo, idx)
      returning id into id_renglon;
    end if;
    conservados := conservados || id_renglon;
  end loop;

  update public.pedido_renglones
     set activo = false
   where pedido_id = p_pedido and activo and not (id = any (conservados));

  perform lcf.recalcular_pedido(p_pedido);
end;
$$;

-- Se puede modificar mientras no esté anulado ni cerrado (también ya entregado,
-- para corregir cantidades y precios reales).
create or replace function public.actualizar_pedido(p_id uuid, p_datos jsonb) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  ped record;
begin
  perform lcf.exigir_permiso('pedidos.editar');
  select estado, cerrado_en into ped from public.pedidos where id = p_id for update;
  if not found then
    raise exception using errcode = 'no_data_found', message = 'El pedido no existe.';
  elsif ped.estado = 'anulado' then
    raise exception using errcode = 'check_violation',
      message = 'Un pedido anulado ya no se puede modificar.';
  elsif ped.cerrado_en is not null then
    raise exception using errcode = 'check_violation',
      message = 'El pedido está cerrado. Reabrilo para corregirlo.';
  elsif ped.estado = 'entregado' then
    -- Corregir lo ya entregado cambia lo que debe el cliente: solo quien puede cerrar.
    perform lcf.exigir_permiso('pedidos.cerrar');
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

-- Fija los precios definitivos. Desde acá el pedido es deuda del cliente.
create function public.cerrar_pedido(p_id uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  ped record;
begin
  perform lcf.exigir_permiso('pedidos.cerrar');
  select estado, cerrado_en into ped from public.pedidos where id = p_id for update;
  if not found then
    raise exception using errcode = 'no_data_found', message = 'El pedido no existe.';
  elsif ped.estado = 'anulado' then
    raise exception using errcode = 'check_violation',
      message = 'Un pedido anulado no se puede cerrar.';
  elsif ped.cerrado_en is not null then
    return; -- ya estaba cerrado: no hace nada (doble clic)
  end if;
  update public.pedidos
     set cerrado_en = now(), cerrado_por = auth.uid()
   where id = p_id;
end;
$$;

create function public.reabrir_pedido(p_id uuid, p_motivo text) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  ped record;
begin
  perform lcf.exigir_permiso('pedidos.reabrir');
  if p_motivo is null or length(trim(p_motivo)) < 3 then
    raise exception using errcode = 'check_violation',
      message = 'Para reabrir un pedido escribí el motivo.';
  end if;
  select cerrado_en into ped from public.pedidos where id = p_id for update;
  if not found then
    raise exception using errcode = 'no_data_found', message = 'El pedido no existe.';
  elsif ped.cerrado_en is null then
    raise exception using errcode = 'check_violation', message = 'El pedido no está cerrado.';
  end if;
  update public.pedidos
     set cerrado_en = null, cerrado_por = null, motivo_reapertura = trim(p_motivo),
         reabierto_en = now(), reabierto_por = auth.uid()
   where id = p_id;
end;
$$;

-- Anular un pedido cerrado lo saca del cierre (la auditoría guarda que estuvo cerrado).
create or replace function public.cambiar_estado_pedido(p_id uuid, p_estado text, p_motivo text default null)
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
           motivo_anulacion = trim(p_motivo), cerrado_en = null, cerrado_por = null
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

update public.permisos
   set descripcion = 'Modificar y confirmar pedidos no cerrados (los entregados, solo con permiso de cerrar)'
 where codigo = 'pedidos.editar';

insert into public.permisos (codigo, descripcion) values
  ('pedidos.cerrar', 'Cerrar precios de un pedido y enviar el detalle'),
  ('pedidos.reabrir', 'Reabrir un pedido cerrado con motivo'),
  ('ajustes.editar', 'Cambiar margen, redondeo, corte y datos de transferencia');

insert into public.permisos_rol (rol, permiso) values
  ('duenio', 'pedidos.cerrar'),
  ('duenio', 'pedidos.reabrir'),
  ('duenio', 'ajustes.editar'),
  ('socio', 'pedidos.cerrar'),
  ('socio', 'pedidos.reabrir'),
  ('socio', 'ajustes.editar'),
  ('administracion', 'pedidos.cerrar');

-- -----------------------------------------------------------------------------
-- Seguridad
-- -----------------------------------------------------------------------------

alter table public.ajustes enable row level security;
revoke all on public.ajustes from anon, authenticated;
grant select on public.ajustes to authenticated;
grant update (margen_porcentaje, redondeo, hora_corte, datos_transferencia)
  on public.ajustes to authenticated;

create policy ajustes_ver on public.ajustes
  for select to authenticated using (auth.uid() is not null);
create policy ajustes_editar on public.ajustes
  for update to authenticated
  using (lcf.tiene_permiso('ajustes.editar'))
  with check (lcf.tiene_permiso('ajustes.editar'));

revoke execute on function public.cerrar_pedido(uuid), public.reabrir_pedido(uuid, text)
  from public, anon;
grant execute on function public.cerrar_pedido(uuid), public.reabrir_pedido(uuid, text)
  to authenticated;
revoke execute on function lcf.recalcular_pedido(uuid) from public;
