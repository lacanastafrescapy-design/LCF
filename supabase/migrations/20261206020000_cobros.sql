-- =============================================================================
-- LCF OS · Etapa 4b · Cobros
--
--   * Cobros (COB-00001): cada transferencia o pago de un cliente, con foto del
--     comprobante en Storage. Nada se borra: se anula con motivo.
--   * El saldo se calcula siempre desde los documentos: lo que debe el cliente son
--     sus pedidos con precios cerrados (no anulados) menos sus cobros vigentes.
--   * Cobranza por pedido: los cobros cubren los pedidos del más viejo al más nuevo.
--   * Empresas: entregas por ciclo de cobro (MIPAC cada 8; vacío = cada pedido).
-- =============================================================================

insert into public.secuencias (tipo, prefijo, digitos) values ('cobro', 'COB', 5);

alter table public.clientes
  add column entregas_por_ciclo smallint
    check (entregas_por_ciclo is null or entregas_por_ciclo between 1 and 60);
comment on column public.clientes.entregas_por_ciclo is
  'Cada cuántas entregas se le cobra (empresas). Vacío = se cobra cada pedido.';
grant update (entregas_por_ciclo) on public.clientes to authenticated;

-- -----------------------------------------------------------------------------
-- Cobros
-- -----------------------------------------------------------------------------

create table public.cobros (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique default lcf.siguiente_numero('cobro'),
  cliente_id uuid not null references public.clientes (id) on delete restrict,
  fecha date not null default lcf.hoy(),
  monto bigint not null check (monto > 0 and monto <= 1000000000000),
  medio text not null default 'transferencia'
    check (medio in ('transferencia', 'efectivo', 'otro')),
  referencia text check (referencia is null or length(trim(referencia)) between 1 and 80),
  comprobante text check (comprobante is null or comprobante ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'),
  notas text check (notas is null or length(notas) <= 500),
  estado text not null default 'vigente' check (estado in ('vigente', 'anulado')),
  anulado_en timestamptz,
  anulado_por uuid references public.usuarios (id) on delete restrict,
  motivo_anulacion text,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid() references public.usuarios (id) on delete restrict,
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references public.usuarios (id) on delete restrict,
  constraint cobros_anulado_con_motivo check (
    (estado = 'anulado') = (motivo_anulacion is not null and length(trim(motivo_anulacion)) between 3 and 500)
  ),
  constraint cobros_anulado_con_responsable check (
    (estado = 'anulado') = (anulado_en is not null and anulado_por is not null)
  ),
  -- Una transferencia se identifica por su número de operación o por la foto del comprobante.
  constraint cobros_transferencia_identificada check (
    medio <> 'transferencia' or referencia is not null or comprobante is not null
  ),
  -- El comprobante se guarda en la carpeta del cliente.
  constraint cobros_comprobante_del_cliente check (
    comprobante is null or split_part(comprobante, '/', 1) = cliente_id::text
  )
);
create index cobros_cliente_idx on public.cobros (cliente_id, fecha desc);
create index cobros_fecha_idx on public.cobros (fecha desc);
-- La misma transferencia (número de operación) ni el mismo comprobante se cargan dos veces,
-- ni siquiera a otro cliente.
create unique index cobros_referencia_unica on public.cobros (medio, lower(trim(referencia)))
  where referencia is not null and estado = 'vigente';
create unique index cobros_comprobante_unico on public.cobros (comprobante)
  where comprobante is not null and estado = 'vigente';
-- Para las vistas de saldo.
create index pedidos_cerrados_cliente_idx on public.pedidos (cliente_id, fecha_entrega, numero)
  where cerrado_en is not null and estado <> 'anulado';

create trigger cobros_sin_borrado before delete on public.cobros
  for each row execute function lcf.impedir_modificacion();
create trigger cobros_fecha before insert or update of fecha on public.cobros
  for each row execute function lcf.exigir_fecha_operacion('fecha');
create trigger cobros_marcar_actualizacion before update on public.cobros
  for each row execute function lcf.marcar_actualizacion();
create trigger cobros_auditoria after insert or update on public.cobros
  for each row execute function lcf.registrar_auditoria();

create function public.registrar_cobro(p_clave uuid, p_datos jsonb) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  existente text;
  nuevo uuid;
  cliente_existe boolean;
  fecha_cobro date := coalesce((p_datos ->> 'fecha')::date, lcf.hoy());
  restriccion text;
begin
  perform lcf.exigir_permiso('cobros.registrar');
  select registro_id into existente
    from public.claves_idempotencia
   where clave = p_clave and operacion = 'cobros.registrar' and usuario_id = auth.uid();
  if existente is not null then
    return existente::uuid;
  end if;

  -- Se puede cobrar a un cliente dado de baja: puede seguir debiendo.
  select true into cliente_existe
    from public.clientes where id = (p_datos ->> 'cliente_id')::uuid;
  if cliente_existe is null then
    raise exception using errcode = 'foreign_key_violation', message = 'El cliente no existe.';
  end if;
  if fecha_cobro > lcf.hoy() + 1 then
    raise exception using errcode = 'check_violation', message = 'La fecha del cobro no puede ser futura.';
  end if;

  begin
    insert into public.cobros (cliente_id, fecha, monto, medio, referencia, comprobante, notas)
    values (
      (p_datos ->> 'cliente_id')::uuid,
      fecha_cobro,
      (p_datos ->> 'monto')::bigint,
      coalesce(nullif(p_datos ->> 'medio', ''), 'transferencia'),
      nullif(trim(p_datos ->> 'referencia'), ''),
      nullif(p_datos ->> 'comprobante', ''),
      nullif(trim(p_datos ->> 'notas'), '')
    )
    returning id into nuevo;
    insert into public.claves_idempotencia (clave, operacion, registro_id)
    values (p_clave, 'cobros.registrar', nuevo::text);
  exception when unique_violation then
    get stacked diagnostics restriccion = constraint_name;
    select registro_id into existente
      from public.claves_idempotencia
     where clave = p_clave and operacion = 'cobros.registrar' and usuario_id = auth.uid();
    if existente is not null then
      return existente::uuid;
    end if;
    if restriccion = 'cobros_referencia_unica' then
      raise exception using errcode = 'unique_violation',
        message = 'Ese número de operación ya está cargado en otro cobro.';
    elsif restriccion = 'cobros_comprobante_unico' then
      raise exception using errcode = 'unique_violation',
        message = 'Ese comprobante ya está cargado en otro cobro.';
    end if;
    raise exception using errcode = 'unique_violation',
      message = 'No se pudo registrar: el formulario ya se usó. Recargá la página.';
  end;
  return nuevo;
end;
$$;

create function public.anular_cobro(p_id uuid, p_motivo text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform lcf.exigir_permiso('cobros.anular');
  if p_motivo is null or length(trim(p_motivo)) < 3 then
    raise exception using errcode = 'check_violation', message = 'Escribí el motivo de la anulación.';
  end if;
  update public.cobros
     set estado = 'anulado', anulado_en = now(), anulado_por = auth.uid(),
         motivo_anulacion = trim(p_motivo)
   where id = p_id and estado = 'vigente';
  if not found then
    raise exception using errcode = 'no_data_found', message = 'El cobro no existe o ya está anulado.';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- Saldos (siempre calculados, nunca guardados)
-- -----------------------------------------------------------------------------

-- Cada pedido con precios cerrados y cuánto de él cubren los cobros del cliente,
-- del pedido más viejo al más nuevo.
create view public.cobranza_pedidos
with (security_invoker = true)
as
with deuda as (
  select
    p.id as pedido_id,
    p.cliente_id,
    p.numero,
    p.fecha_entrega,
    p.total,
    sum(p.total) over (
      partition by p.cliente_id order by p.fecha_entrega, p.numero
      rows between unbounded preceding and current row
    ) as acumulado
  from public.pedidos p
  where p.cerrado_en is not null and p.estado <> 'anulado' and lcf.tiene_permiso('cobros.ver')
),
pagado as (
  select cliente_id, sum(monto) as pagado
  from public.cobros where estado = 'vigente'
  group by cliente_id
)
select
  d.pedido_id,
  d.cliente_id,
  d.numero,
  d.fecha_entrega,
  d.total,
  greatest(0, least(d.total, coalesce(pg.pagado, 0) - (d.acumulado - d.total)))::bigint as cubierto,
  (d.total - greatest(0, least(d.total, coalesce(pg.pagado, 0) - (d.acumulado - d.total))))::bigint
    as pendiente
from deuda d
left join pagado pg on pg.cliente_id = d.cliente_id;

comment on view public.cobranza_pedidos is
  'Pedidos cerrados con lo cubierto por cobros (del más viejo al más nuevo) y lo pendiente.';

-- Saldo por cliente: positivo = nos debe; negativo = saldo a favor del cliente.
create view public.saldos_clientes
with (security_invoker = true)
as
select
  c.id as cliente_id,
  c.numero,
  c.nombre,
  c.tipo,
  c.telefono,
  c.entregas_por_ciclo,
  coalesce(d.facturado, 0)::bigint as vendido,
  coalesce(pg.pagado, 0)::bigint as cobrado,
  (coalesce(d.facturado, 0) - coalesce(pg.pagado, 0))::bigint as saldo,
  coalesce(pe.pedidos_pendientes, 0)::int as pedidos_pendientes,
  pe.pendiente_desde,
  pg.ultimo_cobro
from public.clientes c
left join (
  select cliente_id, sum(total) as facturado
  from public.pedidos
  where cerrado_en is not null and estado <> 'anulado'
  group by cliente_id
) d on d.cliente_id = c.id
left join (
  select cliente_id, sum(monto) as pagado, max(fecha) as ultimo_cobro
  from public.cobros where estado = 'vigente'
  group by cliente_id
) pg on pg.cliente_id = c.id
left join (
  select cliente_id, count(*) as pedidos_pendientes, min(fecha_entrega) as pendiente_desde
  from public.cobranza_pedidos where pendiente > 0
  group by cliente_id
) pe on pe.cliente_id = c.id
where (d.facturado is not null or pg.pagado is not null) and lcf.tiene_permiso('cobros.ver');

comment on view public.saldos_clientes is
  'Vendido (pedidos cerrados), cobrado y saldo por cliente. Calculado, nunca guardado.';

-- -----------------------------------------------------------------------------
-- Comprobantes en Storage (privado)
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprobantes', 'comprobantes', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy comprobantes_ver on storage.objects
  for select to authenticated
  using (bucket_id = 'comprobantes' and lcf.tiene_permiso('cobros.ver'));
create policy comprobantes_subir on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'comprobantes'
    and lcf.tiene_permiso('cobros.registrar')
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'
  );

-- -----------------------------------------------------------------------------
-- Permisos y seguridad
-- -----------------------------------------------------------------------------

insert into public.permisos (codigo, descripcion) values
  ('cobros.ver', 'Ver cobros, saldos y comprobantes'),
  ('cobros.registrar', 'Registrar cobros con su comprobante'),
  ('cobros.anular', 'Anular cobros con motivo');

insert into public.permisos_rol (rol, permiso)
select r.rol, p.codigo
  from (values ('duenio'), ('socio')) as r (rol)
  cross join public.permisos p
 where p.codigo like 'cobros.%';
insert into public.permisos_rol (rol, permiso) values
  ('administracion', 'cobros.ver'),
  ('administracion', 'cobros.registrar');

alter table public.cobros enable row level security;
revoke all on public.cobros, public.cobranza_pedidos, public.saldos_clientes from anon, authenticated;
grant select on public.cobros, public.cobranza_pedidos, public.saldos_clientes to authenticated;

create policy cobros_ver on public.cobros
  for select to authenticated using (lcf.tiene_permiso('cobros.ver'));

revoke execute on function
  public.registrar_cobro(uuid, jsonb),
  public.anular_cobro(uuid, text)
  from public, anon;
grant execute on function
  public.registrar_cobro(uuid, jsonb),
  public.anular_cobro(uuid, text)
  to authenticated;
