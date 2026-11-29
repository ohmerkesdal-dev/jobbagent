-- Bedriftsmodulen: kompetansebrief + arrangementer (besøksdager, bedpres, messer).
-- All tilgang går via Next-serverruter med service role-nøkkel. RLS er på uten
-- policies, så anon-nøkkelen kan verken lese eller skrive noe her.

create extension if not exists pgcrypto;

create table bedrifter (
  id uuid primary key default gen_random_uuid(),
  navn text not null,
  kontakt_epost text,
  admin_token text not null unique,
  opprettet timestamptz not null default now()
);

create table kompetansebriefer (
  id uuid primary key default gen_random_uuid(),
  bedrift_id uuid not null references bedrifter(id) on delete cascade,
  input jsonb not null,
  datagrunnlag jsonb not null,
  brief jsonb not null,
  opprettet timestamptz not null default now()
);

create table arrangementer (
  id uuid primary key default gen_random_uuid(),
  bedrift_id uuid not null references bedrifter(id) on delete cascade,
  tittel text not null,
  type text not null check (type in (
    'besoksdag', 'bedpres', 'karrieremesse', 'skolebesok',
    'middag', 'konferanse', 'traineeprogram', 'annet'
  )),
  dato date,
  internship_beskrivelse text,
  innsjekk_kode text not null unique,
  opprettet timestamptz not null default now()
);

-- Én rad per student per bedrift: profilen bygges opp på tvers av bedriftens
-- arrangementer, men deles aldri med andre bedrifter.
create table deltakere (
  id uuid primary key default gen_random_uuid(),
  bedrift_id uuid not null references bedrifter(id) on delete cascade,
  epost text not null,
  navn text not null,
  studiested text,
  studieretning text,
  aarstrinn text,
  interesser text,
  drommerolle text,
  samtykke_tidspunkt timestamptz not null,
  opprettet timestamptz not null default now(),
  oppdatert timestamptz not null default now(),
  unique (bedrift_id, epost)
);

create table innsjekker (
  id uuid primary key default gen_random_uuid(),
  arrangement_id uuid not null references arrangementer(id) on delete cascade,
  deltaker_id uuid not null references deltakere(id) on delete cascade,
  drommearbeidsgiver boolean not null default false,
  notat text,
  sjekket_inn timestamptz not null default now(),
  unique (arrangement_id, deltaker_id)
);

create index on kompetansebriefer (bedrift_id, opprettet desc);
create index on arrangementer (bedrift_id, opprettet desc);
create index on innsjekker (deltaker_id);

alter table bedrifter enable row level security;
alter table kompetansebriefer enable row level security;
alter table arrangementer enable row level security;
alter table deltakere enable row level security;
alter table innsjekker enable row level security;
