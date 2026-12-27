-- Madlogning giver ikke længere point for striber.
--
-- Baggrund: rapporten om helhedssundhed og træningsfokus (2026-12-27), ændring 3.
-- Pres og skyld er de hyppigst rapporterede utilsigtede følger af
-- kost-apps, og belønning for at logge mad hver dag nævnes af brugere
-- med spiseforstyrrelse som fastholdende. Forsigtighedsprincip.
--
-- 0015 gav +10 for et måltid med foto og +50 ved 3/7/14/30 dages
-- madstribe. Her fjernes stribe-delen; +10 for foto er uændret.
-- Allerede tildelte point ('cooking_streak_<N>') røres ikke.
-- Rettigheder fra 0074 følger med ved create or replace.

create or replace function public.award_nutrition_log_reps()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.photo_path is not null then
    insert into public.reps_transactions
      (member_id, delta, reason, reference_type, reference_id)
    select new.member_id, 10, 'Måltid logget med foto',
           'nutrition_log_photo', new.id
    where not exists (
      select 1 from public.reps_transactions
      where reference_type = 'nutrition_log_photo'
        and reference_id   = new.id
    );
  end if;

  return new;
end;
$$;
