-- =============================================================================
-- Facturas desde e-Kuatia'i (botón "LCF Facturar")
--   * La factura se sigue emitiendo en el sistema gratuito de la DNIT.
--   * El marcador del navegador trae número, CDC, nombre del receptor y PDF;
--     la app la guarda y sube el PDF a Google Drive.
--   * cdc: código de control de la DNIT (44 dígitos), único.
--   * receptor: nombre o razón social tal como salió en la factura (nombre del PDF).
--   * drive_id: archivo del PDF en Google Drive, cuando ya se subió.
-- =============================================================================

alter table public.facturas
  add column cdc text check (cdc is null or cdc ~ '^[0-9]{44}$'),
  add column receptor text check (receptor is null or length(trim(receptor)) between 2 and 160),
  add column drive_id text check (drive_id is null or drive_id ~ '^[A-Za-z0-9_-]{10,200}$');

create unique index facturas_cdc_unico on public.facturas (cdc) where cdc is not null;

-- Misma función que antes, ahora también guarda cdc y receptor.
create or replace function public.registrar_factura(p_clave uuid, p_datos jsonb) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  existente text;
  nuevo uuid;
  cliente uuid := (p_datos ->> 'cliente_id')::uuid;
  pedido uuid := nullif(p_datos ->> 'pedido_id', '')::uuid;
  cliente_del_pedido uuid;
  restriccion text;
begin
  perform lcf.exigir_permiso('facturas.registrar');
  select registro_id into existente
    from public.claves_idempotencia
   where clave = p_clave and operacion = 'facturas.registrar' and usuario_id = auth.uid();
  if existente is not null then
    return existente::uuid;
  end if;
  if pedido is not null then
    select cliente_id into cliente_del_pedido
      from public.pedidos where id = pedido and estado <> 'anulado';
    if cliente_del_pedido is null then
      raise exception using errcode = 'foreign_key_violation', message = 'El pedido no existe o está anulado.';
    elsif cliente_del_pedido <> cliente then
      raise exception using errcode = 'check_violation', message = 'El pedido es de otro cliente.';
    end if;
  end if;
  if coalesce((p_datos ->> 'fecha')::date, lcf.hoy()) > lcf.hoy() + 1 then
    raise exception using errcode = 'check_violation', message = 'La fecha no puede ser futura.';
  end if;

  begin
    insert into public.facturas (numero, cliente_id, pedido_id, fecha, monto, con_nombre, pdf, notas, cdc, receptor)
    values (
      trim(p_datos ->> 'numero'),
      cliente,
      pedido,
      coalesce((p_datos ->> 'fecha')::date, lcf.hoy()),
      (p_datos ->> 'monto')::bigint,
      coalesce((p_datos ->> 'con_nombre')::boolean, true),
      nullif(p_datos ->> 'pdf', ''),
      nullif(trim(p_datos ->> 'notas'), ''),
      nullif(trim(p_datos ->> 'cdc'), ''),
      nullif(trim(p_datos ->> 'receptor'), '')
    )
    returning id into nuevo;
    insert into public.claves_idempotencia (clave, operacion, registro_id)
    values (p_clave, 'facturas.registrar', nuevo::text);
  exception when unique_violation then
    get stacked diagnostics restriccion = constraint_name;
    select registro_id into existente
      from public.claves_idempotencia
     where clave = p_clave and operacion = 'facturas.registrar' and usuario_id = auth.uid();
    if existente is not null then
      return existente::uuid;
    end if;
    if restriccion = 'facturas_numero_unico' then
      raise exception using errcode = 'unique_violation', message = 'Ese número de factura ya está cargado.';
    elsif restriccion = 'facturas_cdc_unico' then
      raise exception using errcode = 'unique_violation', message = 'Esa factura ya está guardada.';
    elsif restriccion = 'facturas_pedido_unico' then
      raise exception using errcode = 'unique_violation', message = 'Ese pedido ya tiene una factura.';
    end if;
    raise exception using errcode = 'unique_violation',
      message = 'No se pudo registrar: el formulario ya se usó. Recargá la página.';
  end;
  return nuevo;
end;
$$;

-- Anota en qué archivo de Drive quedó el PDF. Solo una vez por factura.
create function public.marcar_factura_en_drive(p_id uuid, p_drive_id text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform lcf.exigir_permiso('facturas.registrar');
  if p_drive_id is null or p_drive_id !~ '^[A-Za-z0-9_-]{10,200}$' then
    raise exception using errcode = 'check_violation', message = 'El archivo de Drive no es válido.';
  end if;
  update public.facturas
     set drive_id = p_drive_id
   where id = p_id and estado = 'vigente' and drive_id is null;
  if not found then
    if exists (select 1 from public.facturas where id = p_id and drive_id = p_drive_id) then
      return;
    end if;
    raise exception using errcode = 'no_data_found',
      message = 'La factura no existe, está anulada o ya tiene su PDF en Drive.';
  end if;
end;
$$;

revoke execute on function public.marcar_factura_en_drive(uuid, text) from public, anon;
grant execute on function public.marcar_factura_en_drive(uuid, text) to authenticated;
