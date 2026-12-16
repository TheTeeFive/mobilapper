-- Husstander med innlogging (e-post og passord via Supabase Auth).
-- Kjøres i Supabase: SQL Editor → lim inn alt → Run. Trygt å kjøre flere ganger.
-- Det gamle oppsettet (supabase-oppsett.sql, tabellen delt_data) beholdes; det
-- trengs for å flytte gamle data inn i en husstand, og av de andre appene.
--
-- Hvem ser hva: hver husstand ser bare sine egne data. Alt er låst med
-- Row Level Security (RLS); man må være innlogget og medlem av husstanden.
-- Det som lagres om hver bruker: e-post (i Supabase Auth), navn, og hvilken
-- husstand man er med i. Resten er det husstanden selv legger inn i appene.

create table if not exists public.husstand (
  id         uuid primary key default gen_random_uuid(),
  navn       text not null check (length(navn) between 1 and 80),
  kode       text not null unique,
  laget_av   uuid references auth.users(id) on delete set null,
  opprettet  timestamptz not null default now()
);

create table if not exists public.husstand_medlem (
  husstand_id uuid not null references public.husstand(id) on delete cascade,
  bruker_id   uuid not null references auth.users(id) on delete cascade,
  navn        text not null check (length(navn) between 1 and 60),
  app_bruker  text,          -- hvilken person i appen (f.eks. «Tim») kontoen hører til
  rolle       text not null default 'medlem' check (rolle in ('eier', 'medlem')),
  lagt_til    timestamptz not null default now(),
  primary key (husstand_id, bruker_id)
);
create index if not exists husstand_medlem_bruker on public.husstand_medlem (bruker_id);

create table if not exists public.husstand_data (
  husstand_id uuid not null references public.husstand(id) on delete cascade,
  app         text not null,
  sti         text not null,
  innhold     jsonb,         -- null betyr slettet (slik at sletting også sendes live)
  oppdatert   timestamptz not null default now(),
  primary key (husstand_id, app, sti)
);

alter table public.husstand        enable row level security;
alter table public.husstand_medlem enable row level security;
alter table public.husstand_data   enable row level security;

-- Er den innloggede brukeren med i husstanden?
create or replace function public.er_medlem(p_husstand uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.husstand_medlem
    where husstand_id = p_husstand and bruker_id = auth.uid()
  );
$$;
revoke all on function public.er_medlem(uuid) from public, anon;
grant execute on function public.er_medlem(uuid) to authenticated;

-- Tilgangsregler
drop policy if exists "medlem leser husstand" on public.husstand;
create policy "medlem leser husstand" on public.husstand
  for select to authenticated using (public.er_medlem(id));
drop policy if exists "medlem endrer navn" on public.husstand;
create policy "medlem endrer navn" on public.husstand
  for update to authenticated using (public.er_medlem(id)) with check (public.er_medlem(id));

drop policy if exists "medlem ser medlemmer" on public.husstand_medlem;
create policy "medlem ser medlemmer" on public.husstand_medlem
  for select to authenticated using (public.er_medlem(husstand_id));
drop policy if exists "endre seg selv" on public.husstand_medlem;
create policy "endre seg selv" on public.husstand_medlem
  for update to authenticated using (bruker_id = auth.uid()) with check (bruker_id = auth.uid());
drop policy if exists "forlate husstand" on public.husstand_medlem;
create policy "forlate husstand" on public.husstand_medlem
  for delete to authenticated using (bruker_id = auth.uid());

drop policy if exists "medlem leser data" on public.husstand_data;
create policy "medlem leser data" on public.husstand_data
  for select to authenticated using (public.er_medlem(husstand_id));
drop policy if exists "medlem lager data" on public.husstand_data;
create policy "medlem lager data" on public.husstand_data
  for insert to authenticated with check (public.er_medlem(husstand_id) and coalesce(pg_column_size(innhold), 0) < 500000);
drop policy if exists "medlem endrer data" on public.husstand_data;
create policy "medlem endrer data" on public.husstand_data
  for update to authenticated using (public.er_medlem(husstand_id))
  with check (public.er_medlem(husstand_id) and coalesce(pg_column_size(innhold), 0) < 500000);
drop policy if exists "medlem sletter data" on public.husstand_data;
create policy "medlem sletter data" on public.husstand_data
  for delete to authenticated using (public.er_medlem(husstand_id));

-- Supabase gir i utgangspunktet alle rettigheter på nye tabeller; vi strammer inn.
revoke all on public.husstand, public.husstand_medlem, public.husstand_data from anon, authenticated;
grant select on public.husstand to authenticated;
grant update (navn) on public.husstand to authenticated;
grant select, delete on public.husstand_medlem to authenticated;
grant update (navn, app_bruker) on public.husstand_medlem to authenticated;
grant select, insert, update, delete on public.husstand_data to authenticated;

-- Lager en kort kode uten tegn som er lette å blande (0/O, 1/I/L).
create or replace function public.ny_husstandskode()
returns text
language plpgsql
set search_path = public
as $$
declare
  tegn constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  k text;
  b bytea;
begin
  loop
    k := '';
    b := uuid_send(gen_random_uuid());
    for i in 0..5 loop
      k := k || substr(tegn, 1 + (get_byte(b, i) % length(tegn)), 1);
    end loop;
    exit when not exists (select 1 from public.husstand where kode = k);
  end loop;
  return k;
end;
$$;
revoke all on function public.ny_husstandskode() from public, anon;

-- Lag en ny husstand. Den som lager den, blir eier.
create or replace function public.lag_husstand(p_navn text, p_mitt_navn text)
returns table (id uuid, navn text, kode text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  h public.husstand;
begin
  if auth.uid() is null then raise exception 'Ikke innlogget'; end if;
  insert into public.husstand (navn, kode, laget_av)
  values (left(trim(p_navn), 80), public.ny_husstandskode(), auth.uid())
  returning * into h;
  insert into public.husstand_medlem (husstand_id, bruker_id, navn, rolle)
  values (h.id, auth.uid(), left(trim(p_mitt_navn), 60), 'eier');
  return query select h.id, h.navn, h.kode;
end;
$$;

-- Bli med i en husstand med koden (bindestrek og små bokstaver er greit).
create or replace function public.bli_med_i_husstand(p_kode text, p_mitt_navn text)
returns table (id uuid, navn text, kode text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  h public.husstand;
begin
  if auth.uid() is null then raise exception 'Ikke innlogget'; end if;
  perform pg_sleep(0.5); -- gjør det tregt å prøve mange koder
  select * into h from public.husstand
  where kode = upper(regexp_replace(p_kode, '[^A-Za-z0-9]', '', 'g'));
  if h.id is null then raise exception 'Fant ingen husstand med den koden'; end if;
  insert into public.husstand_medlem (husstand_id, bruker_id, navn)
  values (h.id, auth.uid(), left(trim(p_mitt_navn), 60))
  on conflict (husstand_id, bruker_id) do nothing;
  return query select h.id, h.navn, h.kode;
end;
$$;

-- Ny kode (den gamle slutter å virke). Bare for medlemmer.
create or replace function public.ny_kode_for_husstand(p_husstand uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare k text;
begin
  if not public.er_medlem(p_husstand) then raise exception 'Ingen tilgang'; end if;
  k := public.ny_husstandskode();
  update public.husstand set kode = k where id = p_husstand;
  return k;
end;
$$;

-- Flytter data fra den gamle løsningen (delt_data, rom-lenke) inn i husstanden.
-- Man må kjenne den lange rom-id-en (den ligger bare på telefonene som brukte appen).
create or replace function public.flytt_fra_rom(p_husstand uuid, p_app text, p_rom text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare n integer;
begin
  if not public.er_medlem(p_husstand) then raise exception 'Ingen tilgang'; end if;
  if length(p_rom) < 20 or p_rom like '%/%' then raise exception 'Ugyldig rom'; end if;
  insert into public.husstand_data (husstand_id, app, sti, innhold, oppdatert)
  select p_husstand, p_app, substr(d.id, length(p_rom) + 2), d.innhold, d.oppdatert
  from public.delt_data d
  where d.app = p_app and left(d.id, length(p_rom) + 1) = p_rom || '/'
  on conflict (husstand_id, app, sti) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Slett hele husstanden med alle data. Bare eieren kan gjøre dette.
create or replace function public.slett_husstand(p_husstand uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.husstand_medlem
                 where husstand_id = p_husstand and bruker_id = auth.uid() and rolle = 'eier') then
    raise exception 'Bare den som laget husstanden, kan slette den';
  end if;
  delete from public.husstand where id = p_husstand;
end;
$$;

-- Slett min egen konto (e-post og navn). Husstander der man er eneste medlem slettes også.
create or replace function public.slett_min_konto()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Ikke innlogget'; end if;
  delete from public.husstand h
  where exists (select 1 from public.husstand_medlem m where m.husstand_id = h.id and m.bruker_id = me)
    and not exists (select 1 from public.husstand_medlem m where m.husstand_id = h.id and m.bruker_id <> me);
  delete from auth.users where id = me;
end;
$$;

revoke all on function public.lag_husstand(text, text) from public, anon;
revoke all on function public.bli_med_i_husstand(text, text) from public, anon;
revoke all on function public.ny_kode_for_husstand(uuid) from public, anon;
revoke all on function public.flytt_fra_rom(uuid, text, text) from public, anon;
revoke all on function public.slett_husstand(uuid) from public, anon;
revoke all on function public.slett_min_konto() from public, anon;
grant execute on function public.lag_husstand(text, text) to authenticated;
grant execute on function public.bli_med_i_husstand(text, text) to authenticated;
grant execute on function public.ny_kode_for_husstand(uuid) to authenticated;
grant execute on function public.flytt_fra_rom(uuid, text, text) to authenticated;
grant execute on function public.slett_husstand(uuid) to authenticated;
grant execute on function public.slett_min_konto() to authenticated;

-- Live-oppdatering: endringer i husstand_data og husstand_medlem sendes til de andre i husstanden.
-- Realtime følger tilgangsreglene over, så andre husstander får ingenting.
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'husstand_data') then
    alter publication supabase_realtime add table public.husstand_data;
  end if;
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'husstand_medlem') then
    alter publication supabase_realtime add table public.husstand_medlem;
  end if;
end $$;
