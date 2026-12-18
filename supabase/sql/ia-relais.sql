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

-- 5 déc 2026 (décisions d'Hervé) : FORMULES. La recherche normale et le micro restent gratuits ; l'IA se compte ici, côté serveur.
--   gratuit : 3 questions / mois, payées par une ENVELOPPE À PART (free_cap_usd_month) : épuisée, le Premium n'est jamais touché ;
--   premium : 30 / mois ; famille : 100 / mois partagées par le foyer. Même modèle pour tous.
--   Tant que testers_only = true, RIEN de tout cela n'est ouvert : seuls les essayeurs passent (user_max_month).
alter table public.iri_ia_reglages add column if not exists free_per_month int not null default 5;
alter table public.iri_ia_reglages add column if not exists premium_per_month int not null default 30;
alter table public.iri_ia_reglages add column if not exists family_per_month int not null default 100;
alter table public.iri_ia_reglages add column if not exists free_cap_usd_month numeric not null default 2;

create table if not exists public.iri_ia_formules (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null check (plan in ('premium', 'famille')),
  foyer uuid,                      -- famille : même valeur pour tous les comptes du foyer (quota partagé)
  until timestamptz,               -- fin de validité ; vide = sans fin
  note text, created_at timestamptz not null default now()
);
create index if not exists iri_ia_formules_foyer on public.iri_ia_formules (foyer);
alter table public.iri_ia_formules enable row level security;
revoke all on public.iri_ia_formules from anon, authenticated;
grant select on public.iri_ia_formules to service_role;

-- Usage : formule au moment de la question, « compte dans le quota », « réponse allée au bout », « déjà corrigée »
alter table public.iri_ia_usage add column if not exists plan text;
alter table public.iri_ia_usage add column if not exists counted boolean not null default true;
alter table public.iri_ia_usage add column if not exists complete boolean not null default true;
alter table public.iri_ia_usage add column if not exists corrected boolean not null default false;
grant update on public.iri_ia_usage to service_role;

-- DONNER UNE FORMULE à la main (en attendant la vérification des achats Google Play) :
--   insert into public.iri_ia_formules (user_id, plan) select id, 'premium' from auth.users where email = 'adresse@exemple.fr'
--     on conflict (user_id) do update set plan = excluded.plan;
-- Dépense du mois, gratuits à part :
--   select coalesce(plan, 'essai') as formule, count(*) filter (where counted) as questions, round(sum(cost_usd)::numeric, 3) as usd
--   from public.iri_ia_usage where at >= date_trunc('month', now()) group by 1;

-- 5 déc 2026 : « Partager vers IriScope » (publication vue ailleurs → fiche de sortie) : lectures par compte et par 24 h
alter table public.iri_ia_reglages add column if not exists share_per_day int not null default 5;

-- 6 déc 2026 : réponses vues coupées chez Hervé. Raison de fin gardée pour le diagnostic, et un peu plus de marge de sortie
-- (la consigne demande toujours 6 lignes ; la limite ne sert que de filet). Ne touche pas une valeur réglée à la main.
alter table public.iri_ia_usage add column if not exists stop text;
-- CAUSE TROUVÉE : Opus 5.5 réfléchit toujours avant d'écrire et cette réflexion compte dans max_tokens : 450 coupait la réponse.
-- Limite large (filet seulement) + « effort » bas pour la vitesse et le coût ('low' | 'medium' | 'high').
update public.iri_ia_reglages set max_tokens_out = 3000 where id = 1 and max_tokens_out in (450, 600, 700);
alter table public.iri_ia_reglages alter column max_tokens_out set default 3000;
alter table public.iri_ia_reglages add column if not exists effort text not null default 'low';

-- 6 déc 2026 (décision d'Hervé) : « Chercher aussi sur le web », sur un bouton à part, compté comme une question.
alter table public.iri_ia_reglages add column if not exists web_enabled boolean not null default true;
alter table public.iri_ia_reglages add column if not exists web_max_uses int not null default 3;
-- 6 déc 2026 (Hervé « oui ») : 3 recherches par question au lieu de 2. Ne touche pas une valeur réglée à la main.
update public.iri_ia_reglages set web_max_uses = 3 where id = 1 and web_max_uses = 2;
alter table public.iri_ia_reglages add column if not exists usd_per_search numeric not null default 0.01;  -- 10 $ les 1 000 recherches (à vérifier sur la console)
alter table public.iri_ia_usage add column if not exists searches int not null default 0;

-- 6 déc 2026 (carte d'Hervé) : l'IA cherche d'elle-même sur le web quand IriScope n'a rien (false = seulement sur le bouton)
alter table public.iri_ia_reglages add column if not exists web_auto boolean not null default true;

-- 7 déc 2026 (2D, Hervé) : IA en deux temps. « comprendre » non décompté, plafonné par jour ; web une fois par question (parent) 
alter table public.iri_ia_reglages add column if not exists comprendre_per_day int not null default 60;
alter table public.iri_ia_usage add column if not exists parent bigint;
-- 8 déc 2026 (carte d'Hervé) : web automatique des versions 42 coupé
update public.iri_ia_reglages set web_auto = false where id = 1;
-- 11 déc 2026 (carte d'Hervé) : plafond des ESSAYEURS (lui seul) porté à 60 questions par mois. Les autres formules ne changent pas.
update public.iri_ia_reglages set user_max_month = 60 where id = 1;

-- 11 déc 2026 18 h (carte d'Hervé) : plus de seuil mensuel pour les ESSAYEURS (lui seul) pendant les essais.
-- 1000 = sans limite en pratique ; le plafond global de dépense du mois reste le garde-fou. Les autres formules ne changent pas.
update public.iri_ia_reglages set user_max_month = 1000 where id = 1;

-- 12 déc 2026 (Hervé) : la réponse disait « rien » (l'IA n'avait pas ce qui était demandé) → la recherche web de la même question n'est pas décomptée.
alter table public.iri_ia_usage add column if not exists rien boolean not null default false;

-- 12 déc 2026 (carte d'Hervé, 1 h 36) : RETOUR du web automatique. Quand IriScope n'a rien, l'IA cherche seule sur le web, une seule question comptée.
-- Sans effet sur les versions qui n'envoient pas web_auto (43 à 49). Retour au bouton seul : web_auto = false.
update public.iri_ia_reglages set web_auto = true where id = 1;

-- 12 déc 2026 : « J'ai compris » pour les non-essayeurs (ouverture à tous) : 10 par jour au plus.
alter table public.iri_ia_reglages add column if not exists comprendre_per_day_autres int not null default 10;

-- 12 déc 2026 (accord écrit d'Hervé : « Ok ouvre à tous avec 3 questions par mois ») : OUVERTURE à tous les membres, UNE seule fois (la colonne ouvert_le
-- empêche qu'une réinstallation rouvre ce qu'il aurait refermé). Formules : gratuit 3 / mois (enveloppe free_cap_usd_month à part), Premium 30, Famille 100 (rien dans
-- iri_ia_formules pour l'instant : tout le monde est « gratuit » côté serveur). Plafond dur du mois : cap_usd_month. Fermer : testers_only = true.
alter table public.iri_ia_reglages add column if not exists ouvert_le date;
update public.iri_ia_reglages set testers_only = false, ouvert_le = current_date where id = 1 and ouvert_le is null;

-- 12 déc 2026 : quota mensuel PROPRE à un essayeur (vide = user_max_month). Ex. : update public.iri_ia_testeurs set max_month = 100 where user_id = '…';
alter table public.iri_ia_testeurs add column if not exists max_month int;

-- 16 déc 2026 (carte d'Hervé, 14 h 27) : la console perso paie (crédit mensuel de 100 $) → plafonds montés.
-- Seulement depuis les anciennes valeurs : un réglage fait à la main plus tard n'est pas écrasé par une réinstallation.
update public.iri_ia_reglages set cap_usd_month = 60 where id = 1 and cap_usd_month in (10, 15);
update public.iri_ia_reglages set free_cap_usd_month = 20 where id = 1 and free_cap_usd_month = 2;

-- 18 déc 2026 (Hervé, 9 h 52 : « Et pour chacun, 5 questions gratuites. Pas 3, ça fait chiche. 5. ») : gratuits 3 → 5 par mois.
-- Seulement depuis l'ancienne valeur : un réglage fait à la main plus tard n'est pas écrasé par une réinstallation.
update public.iri_ia_reglages set free_per_month = 5 where id = 1 and free_per_month = 3;
