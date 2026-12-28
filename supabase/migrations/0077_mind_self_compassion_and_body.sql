-- Two new hero sessions for Sind (report change 14): a self-compassion
-- break and a "what can my body do" exercise. Idempotent by slug.
insert into public.mental_sessions
  (slug, category, title, subtitle, duration_seconds, body_md, visual_pattern, locale, is_hero)
values
  ('self-compassion-break-da', 'recovery', 'Vær på din egen side', 'Når du er hård ved dig selv · 3 min', 180, $body$## Hvad du laver

Du øver dig i at tale til dig selv, som du ville tale til en ven. Det er ikke at give op, og det er ikke at lyve for dig selv. Det tager presset af, så du kan tænke klart.

## Sig det, som det er

Tænk på det, der fylder lige nu. En dårlig træning, en dag der skred, noget du sagde. Sig det stille: "Det her er svært lige nu." Ikke værre, end det er. Ikke mindre.

## Du er ikke den eneste

Alle, der prøver på noget, rammer det her. Det er ikke et tegn på, at der er noget galt med dig. Det hører med til at være i gang.

## Hvad ville du sige til en ven?

Forestil dig en, du holder af, i præcis samme situation. Hvad ville du sige? I hvilken tone? Sig det samme til dig selv. Samme ord, samme tone.

## Inden du går videre

Én ting, du har brug for nu. Hvile, mad, en gåtur, en snak. Vælg den, og gør den.

Bliver det for meget undervejs, så stop. Du kan altid vende tilbage.$body$, 'still_focus', 'da', true),
  ('what-my-body-can-do-da', 'recovery', 'Hvad kan min krop?', 'Blikket væk fra spejlet · 3 min', 180, $body$## Hvad du laver

Du flytter blikket fra, hvordan kroppen ser ud, til hvad den kan. Tre minutter. Ingen tal, intet spejl.

## I dag

Hvad har din krop gjort for dig i dag? Båret dig op ad en trappe. Holdt et barn. Løftet en stang. Fået dig gennem en arbejdsdag. Find tre ting. Små ting tæller.

## Sanserne

Hvad har du smagt, hørt eller mærket i dag, som var godt? Varm kaffe. Kold luft. Musik. Det er også kroppen.

## Sammen med andre

Et kram, et håndtryk, et grin. Hvad har din krop gjort muligt mellem dig og et andet menneske i denne uge?

## Én ting, du er glad for

Vælg én ting, din krop kan, som du ikke vil undvære. Sig den højt, eller skriv den i journalen.

Gør det ondt at tænke på kroppen i dag, så stop her. Det er helt i orden.$body$, 'still_focus', 'da', true),
  ('self-compassion-break-en', 'recovery', 'Be on your own side', 'When you''re hard on yourself · 3 min', 180, $body$## What you're doing

You practise talking to yourself the way you would talk to a friend. It isn't giving up, and it isn't lying to yourself. It takes the pressure off so you can think clearly.

## Say it as it is

Think of what is weighing on you right now. A bad session, a day that slipped, something you said. Say it quietly: "This is hard right now." No worse than it is. No smaller.

## You're not the only one

Everyone who tries at something runs into this. It isn't a sign that something is wrong with you. It comes with being in the middle of it.

## What would you say to a friend?

Picture someone you care about in exactly the same spot. What would you say? In what tone? Say the same to yourself. Same words, same tone.

## Before you move on

One thing you need now. Rest, food, a walk, a talk. Pick it, and do it.

If it gets to be too much along the way, stop. You can always come back.$body$, 'still_focus', 'en', true),
  ('what-my-body-can-do-en', 'recovery', 'What can my body do?', 'Eyes off the mirror · 3 min', 180, $body$## What you're doing

You move your eyes from how your body looks to what it can do. Three minutes. No numbers, no mirror.

## Today

What has your body done for you today? Carried you up a flight of stairs. Held a child. Lifted a bar. Got you through a working day. Find three things. Small ones count.

## The senses

What have you tasted, heard or felt today that was good? Hot coffee. Cold air. Music. That is your body too.

## With other people

A hug, a handshake, a laugh. What has your body made possible between you and another person this week?

## One thing you're glad of

Pick one thing your body can do that you wouldn't want to be without. Say it out loud, or write it in the journal.

If it hurts to think about your body today, stop here. That is perfectly fine.$body$, 'still_focus', 'en', true)
on conflict (slug) do nothing;
