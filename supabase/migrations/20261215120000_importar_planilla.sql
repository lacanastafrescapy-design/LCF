-- =============================================================================
-- Importar la planilla "Gestión 2027" (una vez, al pasar de la planilla a LCF OS)
-- =============================================================================
-- El dueño decidió el 15/12/2026 empezar a usar LCF OS con los datos de la planilla
-- (reemplaza la regla "no importar datos de las planillas" para esta única carga).
--
-- Los datos NO viven en el repositorio (es público): llegan como un archivo que sube el dueño
-- desde Ajustes. Esta función los recibe ya ordenados y:
--   - Reutiliza lo que ya existe (mismo nombre de cliente, producto o proveedor).
--   - Anota cada fila importada en public.importados: importar dos veces no duplica nada.
--   - Con p_confirmar = false hace todo y lo deshace al final (vista previa con los números).
-- =============================================================================

insert into public.permisos (codigo, descripcion) values
  ('datos.importar', 'Importar los datos de la planilla de gestión');
insert into public.permisos_rol (rol, permiso) values
  ('duenio', 'datos.importar'),
  ('socio', 'datos.importar');

-- Lo que ya se importó, por su clave en la planilla ("cliente:oti", "pedido:2026-12-09|oti"…).
create table public.importados (
  origen text primary key check (origen ~ '^[a-z]+:.+$'),
  tabla text not null,
  registro_id uuid not null,
  importado_en timestamptz not null default now(),
  importado_por uuid default auth.uid() references public.usuarios (id) on delete restrict
);

create trigger importados_inmutable before update or delete on public.importados
  for each row execute function lcf.impedir_modificacion();

alter table public.importados enable row level security;
revoke all on public.importados from anon, authenticated;
grant select on public.importados to authenticated;
create policy importados_ver on public.importados
  for select to authenticated using (lcf.tiene_permiso('datos.importar'));

-- Id ya importado para una clave, o null.
create function lcf.importado(p_origen text) returns uuid
language sql
stable
set search_path = ''
as $$
  select registro_id from public.importados where origen = p_origen;
$$;

create function lcf.anotar_importado(p_origen text, p_tabla text, p_id uuid) returns void
language sql
set search_path = ''
as $$
  insert into public.importados (origen, tabla, registro_id) values (p_origen, p_tabla, p_id);
$$;

create function public.importar_planilla(p_datos jsonb, p_confirmar boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  x jsonb;
  r jsonb;
  v_id uuid;
  v_cliente uuid;
  v_producto uuid;
  v_proveedor uuid;
  v_fecha date;
  v_entrega date;
  v_estado text;
  v_cant numeric(12, 3);
  v_precio bigint;
  v_costo bigint;
  v_subtotal bigint;
  v_orden int;
  v_total_productos bigint;
  v_total_costo bigint;
  v_costo_completo boolean;
  v_envio bigint;
  v_hoy date := lcf.hoy();
  v_inicio date := lcf.fecha_inicio();
  -- Contadores de la vista previa / del resultado.
  n jsonb := jsonb_build_object(
    'proveedores_nuevos', 0, 'proveedores_existentes', 0,
    'clientes_nuevos', 0, 'clientes_existentes', 0,
    'productos_nuevos', 0, 'productos_existentes', 0,
    'pedidos_nuevos', 0, 'pedidos_ya_importados', 0, 'pedidos_monto', 0,
    'cobros_nuevos', 0, 'cobros_ya_importados', 0, 'cobros_monto', 0,
    'egresos_nuevos', 0, 'egresos_ya_importados', 0, 'egresos_monto', 0
  );
begin
  perform lcf.exigir_permiso('datos.importar');
  if jsonb_typeof(p_datos) is distinct from 'object' then
    raise exception using errcode = 'invalid_parameter_value',
      message = 'El archivo de la planilla no es válido.';
  end if;

  -- ---------------------------------------------------------------- Proveedores
  for x in select * from jsonb_array_elements(coalesce(p_datos -> 'proveedores', '[]'))
  loop
    if lcf.importado('proveedor:' || (x ->> 'clave')) is not null then
      n := jsonb_set(n, '{proveedores_existentes}', to_jsonb((n ->> 'proveedores_existentes')::int + 1));
      continue;
    end if;
    select id into v_id from public.proveedores
     where lower(trim(nombre)) = lower(trim(x ->> 'nombre')) limit 1;
    if v_id is null then
      insert into public.proveedores (nombre, notas)
      values (trim(x ->> 'nombre'), 'Importado de la planilla.')
      returning id into v_id;
      n := jsonb_set(n, '{proveedores_nuevos}', to_jsonb((n ->> 'proveedores_nuevos')::int + 1));
    else
      n := jsonb_set(n, '{proveedores_existentes}', to_jsonb((n ->> 'proveedores_existentes')::int + 1));
    end if;
    perform lcf.anotar_importado('proveedor:' || (x ->> 'clave'), 'proveedores', v_id);
  end loop;

  -- ---------------------------------------------------------------- Clientes
  for x in select * from jsonb_array_elements(coalesce(p_datos -> 'clientes', '[]'))
  loop
    if lcf.importado('cliente:' || (x ->> 'clave')) is not null then
      n := jsonb_set(n, '{clientes_existentes}', to_jsonb((n ->> 'clientes_existentes')::int + 1));
      continue;
    end if;
    select id into v_id from public.clientes
     where lower(trim(nombre)) = lower(trim(x ->> 'nombre')) limit 1;
    if v_id is null then
      insert into public.clientes (
        nombre, tipo, telefono, documento, razon_social, direccion, zona, notas,
        dias_pedido, presupuesto_fijo, entregas_por_ciclo, activo, motivo_baja
      ) values (
        trim(x ->> 'nombre'),
        coalesce(x ->> 'tipo', 'particular'),
        nullif(x ->> 'telefono', ''),
        nullif(x ->> 'documento', ''),
        nullif(trim(coalesce(x ->> 'razon_social', '')), ''),
        nullif(x ->> 'direccion', ''),
        nullif(x ->> 'zona', ''),
        nullif(x ->> 'notas', ''),
        coalesce(
          (select array_agg(d::smallint order by d::smallint)
             from jsonb_array_elements_text(coalesce(x -> 'dias_pedido', '[]')) d),
          '{}'),
        nullif((x ->> 'presupuesto_fijo')::bigint, 0),
        (x ->> 'entregas_por_ciclo')::smallint,
        coalesce((x ->> 'activo')::boolean, true),
        case when coalesce((x ->> 'activo')::boolean, true) then null
             else 'Pausado en la planilla.' end
      )
      returning id into v_id;
      n := jsonb_set(n, '{clientes_nuevos}', to_jsonb((n ->> 'clientes_nuevos')::int + 1));
    else
      n := jsonb_set(n, '{clientes_existentes}', to_jsonb((n ->> 'clientes_existentes')::int + 1));
    end if;
    perform lcf.anotar_importado('cliente:' || (x ->> 'clave'), 'clientes', v_id);
  end loop;

  -- ---------------------------------------------------------------- Productos
  for x in select * from jsonb_array_elements(coalesce(p_datos -> 'productos', '[]'))
  loop
    if lcf.importado('producto:' || (x ->> 'clave')) is not null then
      n := jsonb_set(n, '{productos_existentes}', to_jsonb((n ->> 'productos_existentes')::int + 1));
      continue;
    end if;
    select id into v_id from public.productos
     where lower(trim(nombre)) = lower(trim(x ->> 'nombre')) and unidad = x ->> 'unidad' limit 1;
    if v_id is null then
      insert into public.productos (nombre, categoria, unidad, precio, notas)
      values (
        trim(x ->> 'nombre'),
        coalesce(x ->> 'categoria', 'otros'),
        x ->> 'unidad',
        coalesce((x ->> 'precio')::bigint, 0),
        nullif(x ->> 'notas', '')
      )
      returning id into v_id;
      n := jsonb_set(n, '{productos_nuevos}', to_jsonb((n ->> 'productos_nuevos')::int + 1));
    else
      n := jsonb_set(n, '{productos_existentes}', to_jsonb((n ->> 'productos_existentes')::int + 1));
    end if;
    perform lcf.anotar_importado('producto:' || (x ->> 'clave'), 'productos', v_id);
  end loop;

  -- ---------------------------------------------------------------- Pedidos
  for x in select * from jsonb_array_elements(coalesce(p_datos -> 'pedidos', '[]'))
  loop
    if lcf.importado('pedido:' || (x ->> 'clave')) is not null then
      n := jsonb_set(n, '{pedidos_ya_importados}', to_jsonb((n ->> 'pedidos_ya_importados')::int + 1));
      continue;
    end if;
    v_cliente := lcf.importado('cliente:' || (x ->> 'cliente'));
    if v_cliente is null then
      raise exception using errcode = 'foreign_key_violation',
        message = format('El pedido %s es de un cliente que no está en el archivo.', x ->> 'clave');
    end if;
    -- Las fechas anteriores al inicio (30/11) entran el 01/12: solo vienen si falta cobrarlas.
    v_entrega := greatest((x ->> 'fecha_entrega')::date, v_inicio);
    v_fecha := least(v_entrega, greatest(v_hoy, v_inicio));
    v_estado := coalesce(x ->> 'estado', 'tomado');
    -- Grupo Petra no paga envío (la base lo pone en cero).
    v_envio := case when (select tipo from public.clientes where id = v_cliente) = 'petra' then 0
                    else coalesce((x ->> 'envio')::bigint, 0) end;

    insert into public.pedidos (
      cliente_id, fecha, fecha_entrega, estado, envio, notas,
      confirmado_en, confirmado_por, entregado_en, entregado_por
    ) values (
      v_cliente, v_fecha, v_entrega,
      case when v_estado = 'anulado' then 'tomado' else v_estado end,
      0, nullif(x ->> 'notas', ''),
      case when v_estado in ('confirmado', 'entregado') then now() end,
      case when v_estado in ('confirmado', 'entregado') then auth.uid() end,
      case when v_estado = 'entregado' then now() end,
      case when v_estado = 'entregado' then auth.uid() end
    )
    returning id into v_id;

    v_orden := 0;
    v_total_productos := 0;
    v_total_costo := 0;
    v_costo_completo := true;
    for r in select * from jsonb_array_elements(coalesce(x -> 'renglones', '[]'))
    loop
      v_producto := lcf.importado('producto:' || (r ->> 'producto'));
      if v_producto is null then
        raise exception using errcode = 'foreign_key_violation',
          message = format('El pedido %s tiene un producto que no está en el archivo.', x ->> 'clave');
      end if;
      v_cant := (r ->> 'cantidad')::numeric(12, 3);
      v_precio := coalesce((r ->> 'precio_unitario')::bigint, 0);
      v_costo := (r ->> 'costo_unitario')::bigint;
      v_subtotal := round(v_cant * v_precio)::bigint;
      insert into public.pedido_renglones (
        pedido_id, producto_id, descripcion, unidad, cantidad, precio_unitario, subtotal,
        costo_unitario, orden
      )
      select v_id, p.id, p.nombre, p.unidad, v_cant, v_precio, v_subtotal, v_costo, v_orden
        from public.productos p where p.id = v_producto;
      v_orden := v_orden + 1;
      v_total_productos := v_total_productos + v_subtotal;
      if v_costo is null then
        v_costo_completo := false;
      else
        v_total_costo := v_total_costo + round(v_cant * v_costo)::bigint;
      end if;
    end loop;

    if v_orden = 0 then
      raise exception using errcode = 'check_violation',
        message = format('El pedido %s no tiene productos.', x ->> 'clave');
    end if;

    update public.pedidos
       set envio = v_envio,
           subtotal = v_total_productos,
           total = v_total_productos + v_envio,
           costo = v_total_costo,
           costo_completo = v_costo_completo,
           cerrado_en = case when coalesce((x ->> 'cerrado')::boolean, false) then now() end,
           cerrado_por = case when coalesce((x ->> 'cerrado')::boolean, false) then auth.uid() end
     where id = v_id;

    if v_estado = 'anulado' then
      update public.pedidos
         set estado = 'anulado', anulado_en = now(), anulado_por = auth.uid(),
             motivo_anulacion = 'Cancelado en la planilla.'
       where id = v_id;
    else
      n := jsonb_set(n, '{pedidos_monto}',
        to_jsonb((n ->> 'pedidos_monto')::bigint + v_total_productos + v_envio));
    end if;

    perform lcf.anotar_importado('pedido:' || (x ->> 'clave'), 'pedidos', v_id);
    n := jsonb_set(n, '{pedidos_nuevos}', to_jsonb((n ->> 'pedidos_nuevos')::int + 1));
  end loop;

  -- ---------------------------------------------------------------- Cobros
  for x in select * from jsonb_array_elements(coalesce(p_datos -> 'cobros', '[]'))
  loop
    if lcf.importado('cobro:' || (x ->> 'clave')) is not null then
      n := jsonb_set(n, '{cobros_ya_importados}', to_jsonb((n ->> 'cobros_ya_importados')::int + 1));
      continue;
    end if;
    v_cliente := lcf.importado('cliente:' || (x ->> 'cliente'));
    if v_cliente is null then
      raise exception using errcode = 'foreign_key_violation',
        message = format('El cobro %s es de un cliente que no está en el archivo.', x ->> 'clave');
    end if;
    insert into public.cobros (cliente_id, fecha, monto, medio, referencia, notas)
    values (
      v_cliente,
      least(greatest((x ->> 'fecha')::date, v_inicio), greatest(v_hoy, v_inicio)),
      (x ->> 'monto')::bigint,
      coalesce(x ->> 'medio', 'otro'),
      case when coalesce(x ->> 'medio', 'otro') = 'transferencia'
           then coalesce(nullif(x ->> 'referencia', ''), left('Planilla ' || (x ->> 'clave'), 80)) end,
      coalesce(nullif(x ->> 'notas', ''), 'Importado de la planilla.')
    )
    returning id into v_id;
    perform lcf.anotar_importado('cobro:' || (x ->> 'clave'), 'cobros', v_id);
    n := jsonb_set(n, '{cobros_nuevos}', to_jsonb((n ->> 'cobros_nuevos')::int + 1));
    n := jsonb_set(n, '{cobros_monto}', to_jsonb((n ->> 'cobros_monto')::bigint + (x ->> 'monto')::bigint));
  end loop;

  -- ---------------------------------------------------------------- Gastos (egresos)
  for x in select * from jsonb_array_elements(coalesce(p_datos -> 'egresos', '[]'))
  loop
    if lcf.importado('egreso:' || (x ->> 'clave')) is not null then
      n := jsonb_set(n, '{egresos_ya_importados}', to_jsonb((n ->> 'egresos_ya_importados')::int + 1));
      continue;
    end if;
    v_proveedor := case when x ->> 'categoria' = 'proveedor'
                        then lcf.importado('proveedor:' || (x ->> 'proveedor')) end;
    if x ->> 'categoria' = 'proveedor' and v_proveedor is null then
      raise exception using errcode = 'foreign_key_violation',
        message = format('El pago %s es de un proveedor que no está en el archivo.', x ->> 'clave');
    end if;
    insert into public.egresos (fecha, categoria, proveedor_id, monto, medio, descripcion)
    values (
      least(greatest((x ->> 'fecha')::date, v_inicio), greatest(v_hoy, v_inicio)),
      x ->> 'categoria',
      v_proveedor,
      (x ->> 'monto')::bigint,
      coalesce(x ->> 'medio', 'otro'),
      left(nullif(trim(coalesce(x ->> 'descripcion', '')), ''), 200)
    )
    returning id into v_id;
    perform lcf.anotar_importado('egreso:' || (x ->> 'clave'), 'egresos', v_id);
    n := jsonb_set(n, '{egresos_nuevos}', to_jsonb((n ->> 'egresos_nuevos')::int + 1));
    n := jsonb_set(n, '{egresos_monto}', to_jsonb((n ->> 'egresos_monto')::bigint + (x ->> 'monto')::bigint));
  end loop;

  if not p_confirmar then
    -- Vista previa: se deshace todo y los números viajan en el mensaje.
    raise exception using errcode = 'P0001', message = 'VISTA_PREVIA ' || n::text;
  end if;
  return n;
end;
$$;

revoke execute on function public.importar_planilla(jsonb, boolean) from public, anon;
grant execute on function public.importar_planilla(jsonb, boolean) to authenticated;
revoke execute on function lcf.importado(text), lcf.anotar_importado(text, text, uuid) from public;
