-- Idempotent starter challenges, undated Open Beacons, and Raid Legacies
do $$
declare
  c_canal uuid;
  c_bike uuid;
  c_bench uuid;
  c_legacy1 uuid;
  c_legacy2 uuid;
begin
  if exists (select 1 from public.challenges limit 1) then
    return;
  end if;

  insert into public.challenges (
    creator_name, title, goal, template_key, place_label, lat, lng,
    nhs_steps, status, starts_at, duration_mins, backup_plan,
    handshake_code, accessibility_tags
  ) values (
    'Maya R.',
    'Regent''s Canal Towpath Sweep & Coffee',
    'Clear litter along 800m of towpath together, spot wildlife along the water, and finish with flasks of tea by the lock.',
    'green_sweep',
    'Mile End Lock Footbridge, London',
    51.5256, -0.0372,
    array[1, 2, 4, 5]::smallint[],
    'scheduled',
    now() + interval '3 days',
    90,
    'If heavy rain, meet under the Pavilion Cafe canopy for litter-picker repair & tea.',
    'C4N7',
    array['Beginner-Friendly', 'Step-Free Access', 'Kid-Friendly']
  ) returning id into c_canal;

  insert into public.kanban_cards (challenge_id, kind, title, lane, is_required, claimed_by_name, sort_order) values
    (c_canal, 'role', 'First-Timer Welcomer', 'ready', true, 'Maya R.', 1),
    (c_canal, 'role', 'Safety & Sharps Lead', 'claimed', true, 'Sam K.', 2),
    (c_canal, 'role', '2x Eager Neighbours', 'needed', true, null, 3),
    (c_canal, 'gear', '4x Litter Pickers & Gloves', 'ready', true, 'Maya R.', 4),
    (c_canal, 'gear', 'Roll of Heavy-Duty Bin Bags', 'claimed', true, 'Priya T.', 5),
    (c_canal, 'gear', 'Flask of Tea & Biscuits', 'needed', false, null, 6),
    (c_canal, 'prep', 'Confirm Council Bag Drop Point', 'ready', true, 'Sam K.', 7);

  insert into public.challenges (
    creator_name, title, goal, template_key, place_label, lat, lng,
    nhs_steps, status, starts_at, duration_mins, backup_plan,
    handshake_code, accessibility_tags
  ) values (
    'Dev P.',
    'Beginner Bike Puncture & Brake Clinic',
    'No date locked yet! Looking for 1 patient mechanic mentor and 3-5 locals who want to learn how to fix a flat tyre without stress.',
    'fix_it_clinic',
    'Victoria Park Bandstand, London',
    51.5366, -0.0398,
    array[1, 3, 4]::smallint[],
    'open_undated',
    null,
    90,
    'Move under the covered bandstand roof if drizzling.',
    'B1K3',
    array['Beginner-Friendly', 'Step-Free Access']
  ) returning id into c_bike;

  insert into public.kanban_cards (challenge_id, kind, title, lane, is_required, claimed_by_name, sort_order) values
    (c_bike, 'prep', 'Squad Votes & Locks Date/Time', 'needed', true, null, 1),
    (c_bike, 'role', 'Patient Bike Mechanic Mentor', 'needed', true, null, 2),
    (c_bike, 'role', 'First-Timer Learner (Bring a Bike)', 'claimed', true, 'Dev P.', 3),
    (c_bike, 'gear', 'Track Pump & Tyre Levers', 'claimed', true, 'Dev P.', 4),
    (c_bike, 'gear', 'Spare Patch Kits & Allen Keys', 'needed', true, null, 5),
    (c_bike, 'gear', 'Wet Wipes for Oily Hands', 'needed', false, null, 6);

  insert into public.date_proposals (challenge_id, proposed_by_name, proposed_start, duration_mins) values
    (c_bike, 'Dev P.', now() + interval '6 days', 90),
    (c_bike, 'Dev P.', now() + interval '13 days', 90);

  insert into public.challenges (
    creator_name, title, goal, template_key, place_label, lat, lng,
    nhs_steps, status, starts_at, duration_mins, backup_plan,
    handshake_code, accessibility_tags
  ) values (
    'Hannah L.',
    'Slow Sketch & Birdsong Loop (Phones Away)',
    'A gentle 60-minute loop noticing trees, birds, and architectural details. Zero drawing skill needed—just curiosity and pencils.',
    'first_timers',
    'London Fields West Gate, London',
    51.5408, -0.0604,
    array[1, 2, 3, 5]::smallint[],
    'open_undated',
    null,
    60,
    'Sketch window views from the nearby community library if raining.',
    'S8K5',
    array['Beginner-Friendly', 'Step-Free Access', 'Quiet/Introvert-Friendly']
  ) returning id into c_bench;

  insert into public.kanban_cards (challenge_id, kind, title, lane, is_required, claimed_by_name, sort_order) values
    (c_bench, 'prep', 'Lock a Sunday Morning Slot', 'needed', true, null, 1),
    (c_bench, 'role', 'Walk Pacer & Route Spotter', 'ready', true, 'Hannah L.', 2),
    (c_bench, 'role', '2x Curious First-Timers', 'needed', true, null, 3),
    (c_bench, 'gear', 'Spare Sketchpads & 2B Pencils', 'ready', true, 'Hannah L.', 4);

  insert into public.challenges (
    creator_name, title, goal, template_key, place_label, lat, lng,
    nhs_steps, status, starts_at, duration_mins, backup_plan,
    handshake_code, accessibility_tags, legacy_summary, completed_at
  ) values (
    'Tom W.',
    'Community Herb Planters Build',
    'Turn reclaimed pallets into 3 wheelchair-height rosemary, mint, and thyme planters for anyone on the street to snip.',
    'green_sweep',
    'Bethnal Green Gardens South Path, London',
    51.5279, -0.0558,
    array[1, 2, 3, 4, 5]::smallint[],
    'completed_legacy',
    now() - interval '12 days',
    120,
    'Done!',
    'H3R8',
    array['Beginner-Friendly', 'Step-Free Access'],
    '6 neighbours built and planted 3 raised herb beds in 2 hours. Two first-timers learned to use a cordless drill, and mint is already sprouting!',
    now() - interval '12 days'
  ) returning id into c_legacy1;

  insert into public.kanban_cards (challenge_id, kind, title, lane, is_required, claimed_by_name, sort_order) values
    (c_legacy1, 'role', 'Woodwork Mentor', 'ready', true, 'Tom W.', 1),
    (c_legacy1, 'role', 'Compost & Planting Lead', 'ready', true, 'Amina B.', 2),
    (c_legacy1, 'gear', '3x Heat-Treated Pallets & Screws', 'ready', true, 'Tom W.', 3),
    (c_legacy1, 'gear', 'Peat-Free Compost & Herb Plugs', 'ready', true, 'Amina B.', 4);

  insert into public.challenges (
    creator_name, title, goal, template_key, place_label, lat, lng,
    nhs_steps, status, starts_at, duration_mins, backup_plan,
    handshake_code, accessibility_tags, legacy_summary, completed_at
  ) values (
    'Elena G.',
    'Winter Soup & Sourdough Starter Swap',
    'Share jars of 4-year-old sourdough starter, teach simple folding technique, and enjoy a pot of lentil soup together.',
    'skill_swap',
    'St John''s Community Hall Courtyard, London',
    51.5318, -0.0510,
    array[1, 3, 4]::smallint[],
    'completed_legacy',
    now() - interval '26 days',
    90,
    'Indoor hall available.',
    'S0U9',
    array['Beginner-Friendly', 'Kid-Friendly'],
    '9 locals went home with live sourdough starters and handwritten recipe cards—3 people who had never spoken on the same street are now running a monthly bread club.',
    now() - interval '26 days'
  ) returning id into c_legacy2;

  insert into public.kanban_cards (challenge_id, kind, title, lane, is_required, claimed_by_name, sort_order) values
    (c_legacy2, 'role', 'Sourdough Mentor', 'ready', true, 'Elena G.', 1),
    (c_legacy2, 'gear', '10x Clean Jam Jars & Labels', 'ready', true, 'Chris D.', 2),
    (c_legacy2, 'gear', 'Big Pot of Lentil Soup', 'ready', true, 'Elena G.', 3);
end $$;
