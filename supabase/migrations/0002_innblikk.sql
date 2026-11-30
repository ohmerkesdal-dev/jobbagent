-- Innblikk: bedriftens interne notis.
-- Lederen jobber via en hemmelig redaksjonslenke (admin_token). Avdelingslederne får hver sin
-- bidragslenke, og hver mottaker får en personlig leselenke, så vi kan telle hvem som har lest.
-- All tilgang går via Next-serverruter med service role-nøkkel. RLS er på uten policies.

create table innblikk_bedrifter (
  id uuid primary key default gen_random_uuid(),
  navn text not null,
  admin_token text not null unique,
  opprettet timestamptz not null default now()
);

create table innblikk_mottakere (
  id uuid primary key default gen_random_uuid(),
  bedrift_id uuid not null references innblikk_bedrifter(id) on delete cascade,
  navn text not null,
  epost text not null,
  avdeling text not null default '',
  aktiv boolean not null default true,
  lese_token text not null unique,
  opprettet timestamptz not null default now(),
  unique (bedrift_id, epost)
);

create table innblikk_avdelinger (
  id uuid primary key default gen_random_uuid(),
  bedrift_id uuid not null references innblikk_bedrifter(id) on delete cascade,
  navn text not null,
  leder_navn text not null default '',
  leder_epost text not null default '',
  bidrag_token text not null unique,
  opprettet timestamptz not null default now(),
  unique (bedrift_id, navn)
);

create table innblikk_utgaver (
  id uuid primary key default gen_random_uuid(),
  bedrift_id uuid not null references innblikk_bedrifter(id) on delete cascade,
  tittel text not null,
  notis jsonb not null,
  antall_mottakere int not null default 0,
  sendt timestamptz not null default now()
);

-- Et bidrag hører til en avdeling. brukt_i settes når bidraget er med i en sendt notis.
create table innblikk_bidrag (
  id uuid primary key default gen_random_uuid(),
  avdeling_id uuid not null references innblikk_avdelinger(id) on delete cascade,
  tekst text not null,
  brukt_i uuid references innblikk_utgaver(id) on delete set null,
  opprettet timestamptz not null default now()
);

create table innblikk_lesinger (
  utgave_id uuid not null references innblikk_utgaver(id) on delete cascade,
  mottaker_id uuid not null references innblikk_mottakere(id) on delete cascade,
  lest timestamptz not null default now(),
  primary key (utgave_id, mottaker_id)
);

create table innblikk_sporsmal (
  id uuid primary key default gen_random_uuid(),
  utgave_id uuid not null references innblikk_utgaver(id) on delete cascade,
  mottaker_id uuid references innblikk_mottakere(id) on delete set null,
  tekst text not null,
  opprettet timestamptz not null default now()
);

create index on innblikk_mottakere (bedrift_id);
create index on innblikk_avdelinger (bedrift_id);
create index on innblikk_utgaver (bedrift_id, sendt desc);
create index on innblikk_bidrag (avdeling_id, opprettet desc);
create index on innblikk_sporsmal (utgave_id);

alter table innblikk_bedrifter enable row level security;
alter table innblikk_mottakere enable row level security;
alter table innblikk_avdelinger enable row level security;
alter table innblikk_utgaver enable row level security;
alter table innblikk_bidrag enable row level security;
alter table innblikk_lesinger enable row level security;
alter table innblikk_sporsmal enable row level security;
