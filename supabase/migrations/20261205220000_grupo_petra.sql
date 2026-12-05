-- =============================================================================
-- LCF OS · Etapa 4 · Clasificación de clientes y Grupo Petra
--
--   * Nuevo tipo de cliente 'petra' (Grupo Petra).
--   * Los clientes del Grupo Petra no pagan envío: la base lo impide.
-- =============================================================================

alter table public.clientes drop constraint clientes_tipo_check;
alter table public.clientes add constraint clientes_tipo_check
  check (tipo in ('particular', 'empresa', 'petra', 'gastronomia', 'otro'));

create function lcf.sin_envio_grupo_petra() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.envio <> 0 and exists (
    select 1 from public.clientes c where c.id = new.cliente_id and c.tipo = 'petra'
  ) then
    raise exception using errcode = 'check_violation',
      message = 'Los clientes del Grupo Petra no pagan envío.';
  end if;
  return new;
end;
$$;

create trigger pedidos_sin_envio_petra before insert or update of envio, cliente_id on public.pedidos
  for each row execute function lcf.sin_envio_grupo_petra();

revoke execute on function lcf.sin_envio_grupo_petra() from public;
