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

-- ---------------------------------------------------------------------------
-- Del 2 (lagt til for Hverdag og Synkstatus). Trygt å kjøre hele fila på nytt.

-- Henter alle dokumenter som starter med et prefiks (f.eks. '<rom-id>/').
-- Prefikset må starte med en lang, tilfeldig id, så man kan ikke liste andres data.
create or replace function public.liste_data(p_app text, p_prefiks text)
returns table (id text, innhold jsonb, oppdatert timestamptz)
language plpgsql
security definer
set search_path = public
as $$
begin
  if length(split_part(p_prefiks, '/', 1)) < 20 then
    raise exception 'Ugyldig prefiks';
  end if;
  return query
    select d.id, d.innhold, d.oppdatert from public.delt_data d
    where d.app = p_app and left(d.id, length(p_prefiks)) = p_prefiks;
end;
$$;

create or replace function public.slett_data(p_app text, p_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if length(p_id) < 20 then
    raise exception 'Ugyldig id';
  end if;
  delete from public.delt_data where app = p_app and id = p_id;
end;
$$;

-- Oversikt for Synkstatus-appen: bare antall og tidspunkt per app, ikke innhold.
create or replace function public.synk_oversikt()
returns table (app text, antall bigint, sist_endret timestamptz)
language sql
security definer
set search_path = public
as $$
  select d.app, count(*), max(d.oppdatert) from public.delt_data d group by d.app;
$$;

revoke all on function public.liste_data(text, text) from public;
revoke all on function public.slett_data(text, text) from public;
revoke all on function public.synk_oversikt() from public;
grant execute on function public.liste_data(text, text) to anon, authenticated;
grant execute on function public.slett_data(text, text) to anon, authenticated;
grant execute on function public.synk_oversikt() to anon, authenticated;
