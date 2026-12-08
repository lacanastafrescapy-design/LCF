-- =============================================================================
-- LCF OS · Etapa 4c y 4d · Gastos (y pagos a proveedores) · Facturas guardadas
--
--   * Egresos (EGR-00001): todo dinero que sale de la empresa, con categoría:
--       - proveedor: pago a Juanca u otro proveedor (salda el costo de los pedidos,
--         no es un gasto del resultado);
--       - retiro_socio: dinero para el dueño (no es gasto);
--       - combustible, envases, colaboradores, otros: gastos operativos.
--   * Facturas: las emite el dueño en el sistema gratuito de la DNIT; acá se guarda
--     el número, el monto y el PDF, vinculadas al cliente y al pedido.
--   * Archivos en el bucket privado "documentos" (egresos/… y facturas/…).
-- =============================================================================

insert into public.secuencias (tipo, prefijo, digitos) values ('egreso', 'EGR', 5);

-- -----------------------------------------------------------------------------
-- Egresos
-- -----------------------------------------------------------------------------

create table public.egresos (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique default lcf.siguiente_numero('egreso'),
  fecha date not null default lcf.hoy(),
  categoria text not null check (
    categoria in ('proveedor', 'combustible', 'envases', 'colaboradores', 'otros', 'retiro_socio')
  ),
  proveedor_id uuid references public.proveedores (id) on delete restrict,
  monto bigint not null check (monto > 0 and monto <= 1000000000000),
  medio text not null default 'efectivo' check (medio in ('transferencia', 'efectivo', 'otro')),
  descripcion text check (descripcion is null or length(trim(descripcion)) between 1 and 200),
  comprobante text check (
    comprobante is null or comprobante ~ '^egresos/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'
  ),
  estado text not null default 'vigente' check (estado in ('vigente', 'anulado')),
  anulado_en timestamptz,
  anulado_por uuid references public.usuarios (id) on delete restrict,
  motivo_anulacion text,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid() references public.usuarios (id) on delete restrict,
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references public.usuarios (id) on delete restrict,
  constraint egresos_anulado_con_motivo check (
    (estado = 'anulado') = (motivo_anulacion is not null and length(trim(motivo_anulacion)) between 3 and 500)
  ),
  constraint egresos_anulado_con_responsable check (
    (estado = 'anulado') = (anulado_en is not null and anulado_por is not null)
  ),
  constraint egresos_proveedor_solo_en_pagos check (
    (categoria = 'proveedor') = (proveedor_id is not null)
  ),
  constraint egresos_otros_con_descripcion check (
    categoria not in ('otros', 'colaboradores') or descripcion is not null
  )
);
create index egresos_fecha_idx on public.egresos (fecha desc);
create index egresos_proveedor_idx on public.egresos (proveedor_id, fecha desc);
create unique index egresos_comprobante_unico on public.egresos (comprobante)
  where comprobante is not null and estado = 'vigente';

create trigger egresos_sin_borrado before delete on public.egresos
  for each row execute function lcf.impedir_modificacion();
create trigger egresos_fecha before insert or update of fecha on public.egresos
  for each row execute function lcf.exigir_fecha_operacion('fecha');
create trigger egresos_marcar_actualizacion before update on public.egresos
  for each row execute function lcf.marcar_actualizacion();
create trigger egresos_auditoria after insert or update on public.egresos
  for each row execute function lcf.registrar_auditoria();

create function public.registrar_egreso(p_clave uuid, p_datos jsonb) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  existente text;
  nuevo uuid;
  fecha_egreso date := coalesce((p_datos ->> 'fecha')::date, lcf.hoy());
  restriccion text;
begin
  perform lcf.exigir_permiso('gastos.registrar');
  select registro_id into existente
    from public.claves_idempotencia
   where clave = p_clave and operacion = 'gastos.registrar' and usuario_id = auth.uid();
  if existente is not null then
    return existente::uuid;
  end if;
  if fecha_egreso > lcf.hoy() + 1 then
    raise exception using errcode = 'check_violation', message = 'La fecha no puede ser futura.';
  end if;

  begin
    insert into public.egresos (fecha, categoria, proveedor_id, monto, medio, descripcion, comprobante)
    values (
      fecha_egreso,
      p_datos ->> 'categoria',
      nullif(p_datos ->> 'proveedor_id', '')::uuid,
      (p_datos ->> 'monto')::bigint,
      coalesce(nullif(p_datos ->> 'medio', ''), 'efectivo'),
      nullif(trim(p_datos ->> 'descripcion'), ''),
      nullif(p_datos ->> 'comprobante', '')
    )
    returning id into nuevo;
    insert into public.claves_idempotencia (clave, operacion, registro_id)
    values (p_clave, 'gastos.registrar', nuevo::text);
  exception when unique_violation then
    get stacked diagnostics restriccion = constraint_name;
    select registro_id into existente
      from public.claves_idempotencia
     where clave = p_clave and operacion = 'gastos.registrar' and usuario_id = auth.uid();
    if existente is not null then
      return existente::uuid;
    end if;
    if restriccion = 'egresos_comprobante_unico' then
      raise exception using errcode = 'unique_violation',
        message = 'Ese comprobante ya está cargado en otro gasto.';
    end if;
    raise exception using errcode = 'unique_violation',
      message = 'No se pudo registrar: el formulario ya se usó. Recargá la página.';
  end;
  return nuevo;
end;
$$;

create function public.anular_egreso(p_id uuid, p_motivo text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform lcf.exigir_permiso('gastos.anular');
  if p_motivo is null or length(trim(p_motivo)) < 3 then
    raise exception using errcode = 'check_violation', message = 'Escribí el motivo de la anulación.';
  end if;
  update public.egresos
     set estado = 'anulado', anulado_en = now(), anulado_por = auth.uid(),
         motivo_anulacion = trim(p_motivo)
   where id = p_id and estado = 'vigente';
  if not found then
    raise exception using errcode = 'no_data_found', message = 'El gasto no existe o ya está anulado.';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Facturas (emitidas en la DNIT; acá se guardan)
-- -----------------------------------------------------------------------------

create table public.facturas (
  id uuid primary key default gen_random_uuid(),
  numero text not null check (numero ~ '^[0-9]{3}-[0-9]{3}-[0-9]{7}$'),
  cliente_id uuid not null references public.clientes (id) on delete restrict,
  pedido_id uuid references public.pedidos (id) on delete restrict,
  fecha date not null default lcf.hoy(),
  monto bigint not null check (monto > 0 and monto <= 1000000000000),
  con_nombre boolean not null default true,
  pdf text check (pdf is null or pdf ~ '^facturas/[0-9a-f-]{36}\.pdf$'),
  notas text check (notas is null or length(notas) <= 500),
  estado text not null default 'vigente' check (estado in ('vigente', 'anulada')),
  anulado_en timestamptz,
  anulado_por uuid references public.usuarios (id) on delete restrict,
  motivo_anulacion text,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid() references public.usuarios (id) on delete restrict,
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references public.usuarios (id) on delete restrict,
  constraint facturas_anulada_con_motivo check (
    (estado = 'anulada') = (motivo_anulacion is not null and length(trim(motivo_anulacion)) between 3 and 500)
  ),
  constraint facturas_anulada_con_responsable check (
    (estado = 'anulada') = (anulado_en is not null and anulado_por is not null)
  )
);
-- Un número de factura es único (aunque se anule, el número ya se usó en la DNIT).
create unique index facturas_numero_unico on public.facturas (numero);
-- Un pedido tiene una sola factura vigente.
create unique index facturas_pedido_unico on public.facturas (pedido_id)
  where pedido_id is not null and estado = 'vigente';
create index facturas_cliente_idx on public.facturas (cliente_id, fecha desc);
create index facturas_fecha_idx on public.facturas (fecha desc);

create trigger facturas_sin_borrado before delete on public.facturas
  for each row execute function lcf.impedir_modificacion();
create trigger facturas_fecha before insert or update of fecha on public.facturas
  for each row execute function lcf.exigir_fecha_operacion('fecha');
create trigger facturas_marcar_actualizacion before update on public.facturas
  for each row execute function lcf.marcar_actualizacion();
create trigger facturas_auditoria after insert or update on public.facturas
  for each row execute function lcf.registrar_auditoria();

create function public.registrar_factura(p_clave uuid, p_datos jsonb) returns uuid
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
    insert into public.facturas (numero, cliente_id, pedido_id, fecha, monto, con_nombre, pdf, notas)
    values (
      trim(p_datos ->> 'numero'),
      cliente,
      pedido,
      coalesce((p_datos ->> 'fecha')::date, lcf.hoy()),
      (p_datos ->> 'monto')::bigint,
      coalesce((p_datos ->> 'con_nombre')::boolean, true),
      nullif(p_datos ->> 'pdf', ''),
      nullif(trim(p_datos ->> 'notas'), '')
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
    elsif restriccion = 'facturas_pedido_unico' then
      raise exception using errcode = 'unique_violation', message = 'Ese pedido ya tiene una factura.';
    end if;
    raise exception using errcode = 'unique_violation',
      message = 'No se pudo registrar: el formulario ya se usó. Recargá la página.';
  end;
  return nuevo;
end;
$$;

create function public.anular_factura(p_id uuid, p_motivo text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform lcf.exigir_permiso('facturas.anular');
  if p_motivo is null or length(trim(p_motivo)) < 3 then
    raise exception using errcode = 'check_violation', message = 'Escribí el motivo de la anulación.';
  end if;
  update public.facturas
     set estado = 'anulada', anulado_en = now(), anulado_por = auth.uid(),
         motivo_anulacion = trim(p_motivo)
   where id = p_id and estado = 'vigente';
  if not found then
    raise exception using errcode = 'no_data_found', message = 'La factura no existe o ya está anulada.';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Archivos (privado)
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documentos', 'documentos', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy documentos_ver on storage.objects
  for select to authenticated
  using (
    bucket_id = 'documentos' and (
      (name like 'egresos/%' and lcf.tiene_permiso('gastos.ver'))
      or (name like 'facturas/%' and lcf.tiene_permiso('facturas.ver'))
    )
  );
create policy documentos_subir on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'documentos' and (
      (name ~ '^egresos/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$' and lcf.tiene_permiso('gastos.registrar'))
      or (name ~ '^facturas/[0-9a-f-]{36}\.pdf$' and lcf.tiene_permiso('facturas.registrar'))
    )
  );

-- -----------------------------------------------------------------------------
-- Permisos y seguridad
-- -----------------------------------------------------------------------------

insert into public.permisos (codigo, descripcion) values
  ('gastos.ver', 'Ver gastos, pagos a proveedores y retiros'),
  ('gastos.registrar', 'Registrar gastos, pagos a proveedores y retiros'),
  ('gastos.anular', 'Anular gastos con motivo'),
  ('facturas.ver', 'Ver facturas y sus PDF'),
  ('facturas.registrar', 'Guardar facturas emitidas'),
  ('facturas.anular', 'Anular facturas con motivo');

insert into public.permisos_rol (rol, permiso)
select r.rol, p.codigo
  from (values ('duenio'), ('socio')) as r (rol)
  cross join public.permisos p
 where p.codigo like 'gastos.%' or p.codigo like 'facturas.%';
insert into public.permisos_rol (rol, permiso) values
  ('administracion', 'gastos.ver'),
  ('administracion', 'gastos.registrar'),
  ('administracion', 'facturas.ver'),
  ('administracion', 'facturas.registrar');

alter table public.egresos enable row level security;
alter table public.facturas enable row level security;
revoke all on public.egresos, public.facturas from anon, authenticated;
grant select on public.egresos, public.facturas to authenticated;

create policy egresos_ver on public.egresos
  for select to authenticated using (lcf.tiene_permiso('gastos.ver'));
create policy facturas_ver on public.facturas
  for select to authenticated using (lcf.tiene_permiso('facturas.ver'));

revoke execute on function
  public.registrar_egreso(uuid, jsonb),
  public.anular_egreso(uuid, text),
  public.registrar_factura(uuid, jsonb),
  public.anular_factura(uuid, text)
  from public, anon;
grant execute on function
  public.registrar_egreso(uuid, jsonb),
  public.anular_egreso(uuid, text),
  public.registrar_factura(uuid, jsonb),
  public.anular_factura(uuid, text)
  to authenticated;
