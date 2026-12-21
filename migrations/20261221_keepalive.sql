-- Keep-alive do Supabase (plano gratuito pausa apos 7 dias sem atividade no banco)
-- Tabela propria, 1 linha, sem nenhum dado pessoal do casal.
-- Rodar uma vez no SQL Editor do Supabase.

create table if not exists public.keepalive (
  id integer primary key,
  criado_em timestamptz not null default now()
);

insert into public.keepalive (id) values (1)
on conflict (id) do nothing;

alter table public.keepalive enable row level security;

drop policy if exists "keepalive leitura publica" on public.keepalive;
create policy "keepalive leitura publica"
  on public.keepalive
  for select
  to anon
  using (true);

grant select on public.keepalive to anon;
