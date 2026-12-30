-- IriScope : Espace bar (30 déc 2026, maquette 2 validée par Hervé). Un bar envoie son affiche depuis iriscope-app.fr/bar/,
-- sans compte ; la fonction « espace-bar » la lit et range ses concerts dans les fiches à vérifier.
-- VERROUILLÉ par défaut : enabled = false. Rien n'est lisible depuis le site : tout passe par la fonction (clé de service).
create table if not exists public.iri_bar_reglages (
  id int primary key default 1 check (id = 1),
  enabled boolean not null default false,       -- INTERRUPTEUR de l'Espace bar
  cap_usd_month numeric not null default 5,     -- enveloppe du mois pour la lecture des affiches (dollars), à part de celle des membres
  lire_ip_jour int not null default 8,          -- lectures par connexion internet et par 24 h
  lire_jour int not null default 150,           -- lectures en tout par 24 h
  updated_at timestamptz not null default now()
);
insert into public.iri_bar_reglages (id) values (1) on conflict do nothing;

-- Un établissement. cle = empreinte du code gardé par le navigateur du patron (jamais le code lui-même).
-- contact : sert à Hervé seul, en cas de doute ; jamais publié.
create table if not exists public.iri_bars (
  id uuid primary key default gen_random_uuid(),
  cle text not null unique,
  nom text not null, adresse text, commune text not null, cp text,
  lat numeric not null, lon numeric not null,
  contact text, accord_at timestamptz not null default now(),
  verifie boolean not null default false,       -- true après la première vérification : les affiches suivantes passent sans attente
  created_at timestamptz not null default now()
);

create table if not exists public.iri_bar_concerts (
  ev text primary key,                          -- identifiant de la fiche dans IriScope
  bar uuid not null references public.iri_bars(id) on delete cascade,
  titre text not null, debut text not null, heure text, libre boolean not null default false,
  at timestamptz not null default now()
);
create index if not exists iri_bar_concerts_bar on public.iri_bar_concerts (bar, debut);

-- Journal des lectures et des envois : sert aux plafonds. ip = empreinte, jamais l'adresse.
create table if not exists public.iri_bar_usage (
  id bigserial primary key,
  at timestamptz not null default now(),
  ip text, kind text not null,
  input_tokens int not null default 0, output_tokens int not null default 0, cost_usd numeric not null default 0
);
create index if not exists iri_bar_usage_at on public.iri_bar_usage (at);

alter table public.iri_bar_reglages enable row level security;
alter table public.iri_bars enable row level security;
alter table public.iri_bar_concerts enable row level security;
alter table public.iri_bar_usage enable row level security;
-- Aucune règle d'accès : seule la clé de service (la fonction) lit et écrit.
revoke all on public.iri_bar_reglages, public.iri_bars, public.iri_bar_concerts, public.iri_bar_usage from anon, authenticated;
grant select on public.iri_bar_reglages to service_role;
grant select, insert, update, delete on public.iri_bars, public.iri_bar_concerts to service_role;
grant select, insert, update on public.iri_bar_usage to service_role;
grant usage, select on sequence public.iri_bar_usage_id_seq to service_role;
notify pgrst, 'reload schema';

-- Marquer un bar comme vérifié (ses affiches suivantes passent sans attente) :
--   update public.iri_bars set verifie = true where nom ilike '%temple rock%';
-- Voir les bars et leur contact : select nom, commune, contact, verifie, created_at from public.iri_bars order by created_at desc;
