alter table if exists public.consultas
  add column if not exists usuario_email text;
