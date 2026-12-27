-- Mad uden tal som standard for nye medlemmer.
--
-- Baggrund: reports/Helhedssundhed og træningsfokus i HQ.md, ændring 4.
-- Forsigtighedsprincip: kalorietælling er ikke påvist skadelig for voksne
-- uden sårbarhed, men kan fastholde symptomer hos sårbare. Tal bliver
-- derfor et tilvalg (ét tryk på Mad) frem for udgangspunktet.
--
-- Toms beslutning 2026-12-27: kun nye medlemmer. Nuværende medlemmer
-- beholder den visning, de har.
--
-- 1. Appen læser nu "ingen række" som talfri. Hvert nuværende medlem uden
--    række får derfor en række, der fastholder tal, som de ser i dag.
--    Medlemmer med en række røres ikke.
-- 2. Nye rækker skjuler tal, medmindre andet er valgt.
--
-- SKAL køres, før koden udrulles: ellers ser nuværende medlemmer uden
-- række talfri mad, indtil migrationen er kørt.

insert into public.member_body (member_id, hide_numbers)
select m.id, false
from public.members m
on conflict (member_id) do nothing;

alter table public.member_body alter column hide_numbers set default true;
