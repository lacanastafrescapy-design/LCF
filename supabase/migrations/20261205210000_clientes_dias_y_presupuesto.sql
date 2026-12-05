-- =============================================================================
-- LCF OS · Etapa 4 · Clientes: días de pedido y presupuesto fijo
--
--   * dias_pedido: días en que suele pedir (1 = lunes … 7 = domingo). Vacío = cualquier día.
--   * presupuesto_fijo: monto por entrega de clientes con pedido fijo (empresas).
-- =============================================================================

alter table public.clientes
  add column dias_pedido smallint[] not null default '{}'
    check (dias_pedido <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  add column presupuesto_fijo bigint check (presupuesto_fijo is null or presupuesto_fijo > 0);

comment on column public.clientes.dias_pedido is '1 = lunes … 7 = domingo. Vacío = cualquier día.';
comment on column public.clientes.presupuesto_fijo is 'Monto fijo por entrega (pedidos por presupuesto).';

create or replace function public.crear_cliente(p_clave uuid, p_datos jsonb) returns uuid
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
      direccion, zona, ubicacion_url, notas, dias_pedido, presupuesto_fijo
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
      nullif(trim(p_datos ->> 'notas'), ''),
      coalesce(
        (select array_agg(d::smallint order by d::smallint)
           from jsonb_array_elements_text(coalesce(p_datos -> 'dias_pedido', '[]'::jsonb)) d),
        '{}'
      ),
      (p_datos ->> 'presupuesto_fijo')::bigint
    )
    returning id into nuevo;

    insert into public.claves_idempotencia (clave, operacion, registro_id)
    values (p_clave, 'clientes.crear', nuevo::text);
  exception when unique_violation then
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

grant update (dias_pedido, presupuesto_fijo) on public.clientes to authenticated;
