-- IriScope : relais IA « Demande à IriScope » (1.05.42). VERROUILLÉ par défaut : enabled = false.
-- Seul Hervé met enabled = true (après son feu vert écrit) ; la liste iri_ia_testeurs limite à quelques comptes.
-- Rien n'est lisible depuis l'appli : tout passe par la fonction « demande-iriscope » (clé de service, côté serveur).
create table if not exists public.iri_ia_reglages (
  id int primary key default 1 check (id = 1),
  enabled boolean not null default false,          -- INTERRUPTEUR GÉNÉRAL (coupé)
  testers_only boolean not null default true,      -- true = seulement les comptes de iri_ia_testeurs
  cap_usd_month numeric not null default 10,       -- PLAFOND DUR du mois (dollars) : au-delà, plus aucun appel
  user_max_month int not null default 30,          -- questions max par compte et par mois
  model text not null default 'claude-opus-5-5',   -- Opus pour la démo (Sonnet : 'claude-sonnet-5-5', 2 $ et 10 $)
  usd_per_m_in numeric not null default 4,         -- tarifs en $ par million de tokens (à vérifier avant ouverture)
  usd_per_m_out numeric not null default 20,
  max_tokens_out int not null default 700,
  updated_at timestamptz not null default now()
);
insert into public.iri_ia_reglages (id) values (1) on conflict do nothing;

create table if not exists public.iri_ia_testeurs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  note text, created_at timestamptz not null default now()
);

create table if not exists public.iri_ia_usage (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now(),
  input_tokens int not null default 0, output_tokens int not null default 0,
  cost_usd numeric not null default 0, kind text
);
create index if not exists iri_ia_usage_at on public.iri_ia_usage (at);
create index if not exists iri_ia_usage_user on public.iri_ia_usage (user_id, at);

alter table public.iri_ia_reglages enable row level security;
alter table public.iri_ia_testeurs enable row level security;
alter table public.iri_ia_usage enable row level security;
revoke all on public.iri_ia_reglages, public.iri_ia_testeurs, public.iri_ia_usage from anon, authenticated;
-- Aucune politique : seule la clé de service (fonction Edge) lit et écrit.
-- Depuis fin mai 2026, Supabase ne donne plus d'office les droits sur les nouvelles tables (même à la clé de service) :
grant select on public.iri_ia_reglages, public.iri_ia_testeurs to service_role;
grant select, insert on public.iri_ia_usage to service_role;
grant usage, select on sequence public.iri_ia_usage_id_seq to service_role;

-- Coût du mois en cours (pour le tableau de bord d'Hervé) :
-- select coalesce(sum(cost_usd),0) from iri_ia_usage where at >= date_trunc('month', now());

-- AJOUTER / RETIRER UN ESSAYEUR (sans nouvelle version de l'appli), par adresse e-mail du compte :
--   insert into public.iri_ia_testeurs (user_id, note) select id, 'essayeur' from auth.users where email = 'adresse@exemple.fr' on conflict do nothing;
--   delete from public.iri_ia_testeurs where user_id = (select id from auth.users where email = 'adresse@exemple.fr');
-- Voir la liste : select u.email, t.note from public.iri_ia_testeurs t join auth.users u on u.id = t.user_id;
-- DÉVERROUILLER (feu vert d'Hervé du 5 déc, lui seul d'abord) : update public.iri_ia_reglages set enabled = true where id = 1;
-- RECOUPER : update public.iri_ia_reglages set enabled = false where id = 1;

-- 5 déc 2026 : réponses de 6 lignes au plus → 450 tokens suffisent (plus rapide, plafond par appel plus bas). Ne touche pas une valeur réglée à la main.
update public.iri_ia_reglages set max_tokens_out = 450 where id = 1 and max_tokens_out = 700;
