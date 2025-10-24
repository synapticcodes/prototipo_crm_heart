alter table public.ais
  rename column entidade to agente;

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'ais_entidade_key'
  ) then
    alter table public.ais rename constraint ais_entidade_key to ais_agente_key;
  end if;
end $$;

do $$
begin
  if exists (
    select 1
    from pg_class
    where relname = 'ais_entidade_idx'
  ) then
    execute 'alter index public.ais_entidade_idx rename to ais_agente_idx';
  end if;
end $$;
