-- =============================================================================
-- LCF OS · Etapa 3 · Actividad de clientes (para el Inicio)
--
-- Vista con el último pedido de cada cliente activo. Usa los permisos de quien
-- consulta (security_invoker): solo la ve quien puede ver clientes y pedidos.
-- =============================================================================

create view public.actividad_clientes
with (security_invoker = true)
as
select
  c.id,
  c.numero,
  c.nombre,
  c.telefono,
  c.zona,
  c.creado_en,
  max(p.fecha_entrega) filter (where p.estado <> 'anulado') as ultimo_pedido,
  count(p.id) filter (where p.estado <> 'anulado') as cantidad_pedidos,
  coalesce(sum(p.total) filter (where p.estado = 'entregado'), 0) as total_entregado
from public.clientes c
left join public.pedidos p on p.cliente_id = c.id
where c.activo
group by c.id;

comment on view public.actividad_clientes is
  'Último pedido, cantidad de pedidos y total entregado por cliente activo.';

revoke all on public.actividad_clientes from anon, authenticated;
grant select on public.actividad_clientes to authenticated;
