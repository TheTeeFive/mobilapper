-- Kjøres én gang i Supabase: SQL Editor → lim inn alt → Run.
-- Lager én felles tabell som alle appene kan bruke til delte data.
-- Tabellen kan ikke leses direkte; man må kjenne den lange, tilfeldige id-en
-- (som bare finnes i delingslenken) for å lese eller endre noe.

create table if not exists public.delt_data (
  app        text not null,
  id         text not null,
  innhold    jsonb not null default '{}'::jsonb,
  oppdatert  timestamptz not null default now(),
  primary key (app, id)
);

alter table public.delt_data enable row level security;
-- Ingen policies med vilje: all tilgang går via funksjonene under.

create or replace function public.hent_data(p_app text, p_id text)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select innhold from public.delt_data where app = p_app and id = p_id;
$$;

create or replace function public.lagre_data(p_app text, p_id text, p_innhold jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if length(p_id) < 20 then
    raise exception 'Ugyldig id';
  end if;
  if pg_column_size(p_innhold) > 500000 then
    raise exception 'For mye data';
  end if;
  insert into public.delt_data (app, id, innhold, oppdatert)
  values (p_app, p_id, p_innhold, now())
  on conflict (app, id) do update set innhold = excluded.innhold, oppdatert = now();
end;
$$;

revoke all on function public.hent_data(text, text) from public;
revoke all on function public.lagre_data(text, text, jsonb) from public;
grant execute on function public.hent_data(text, text) to anon, authenticated;
grant execute on function public.lagre_data(text, text, jsonb) to anon, authenticated;
