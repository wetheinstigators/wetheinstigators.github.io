-- Support multi-person roles and multi-provider materials on kanban_cards
ALTER TABLE public.kanban_cards
  ADD COLUMN IF NOT EXISTS target_count integer NOT NULL DEFAULT 1
    CHECK (target_count >= 1 AND target_count <= 20),
  ADD COLUMN IF NOT EXISTS claimants jsonb NOT NULL DEFAULT '[]'::jsonb;

-- Backfill claimants array from existing single claimed_by / claimed_by_name fields
UPDATE public.kanban_cards
SET claimants = jsonb_build_array(
  jsonb_build_object(
    'user_id', COALESCE(claimed_by::text, 'seed-' || lower(regexp_replace(claimed_by_name, '[^a-zA-Z0-9]+', '', 'g'))),
    'display_name', claimed_by_name
  )
)
WHERE claimants = '[]'::jsonb
  AND claimed_by_name IS NOT NULL
  AND length(trim(claimed_by_name)) > 0;

-- Upgrade seeded Regent's Canal Towpath Sweep & Coffee cards:
-- Remove generic "2x Eager Neighbours" filler; replace with multi-person "Litter Picker" role (target 4)
UPDATE public.kanban_cards
SET
  kind = 'role',
  title = 'Litter Picker',
  target_count = 4,
  lane = 'claimed',
  claimed_by_name = 'Maya R.',
  claimants = '[
    {"user_id": "seed-mayar", "display_name": "Maya R."},
    {"user_id": "seed-samk", "display_name": "Sam K."}
  ]'::jsonb,
  sort_order = 1
WHERE id = 'c421158e-adea-4f58-869a-9db8d0382b3e';

UPDATE public.kanban_cards
SET title = 'Litter Pickers & Gloves', target_count = 1, lane = 'ready', sort_order = 3
WHERE id = 'a1a1e943-63b2-4e4f-b5f7-a9e9b02d8547';

UPDATE public.kanban_cards
SET title = 'Heavy-Duty Bin Bags', target_count = 1, lane = 'ready', sort_order = 4
WHERE id = 'e24bd491-ba66-4c2e-88e2-2a3bac338ccd';

UPDATE public.kanban_cards
SET title = 'Flask of Tea & Biscuits', target_count = 1, lane = 'needed', is_required = false, sort_order = 5
WHERE id = '46c2083f-0981-47d4-9d29-0f0766bfb1d0';

UPDATE public.kanban_cards
SET lane = 'ready', sort_order = 2
WHERE id = '8fae7b73-6650-4e50-90bc-51bbb618ed27';

DELETE FROM public.kanban_cards
WHERE id IN (
  '74a6382c-13ca-4e5b-a8b5-70c1bc38ab43',
  '3e949b4a-d16d-4ebc-b53c-61bce0e3ca6a'
);

-- Upgrade seeded Victoria Park Sketch Walk
UPDATE public.kanban_cards
SET
  title = 'Sketcher & Walker',
  target_count = 4,
  lane = 'claimed',
  claimed_by_name = 'Hannah L.',
  claimants = '[{"user_id": "seed-hannahl", "display_name": "Hannah L."}]'::jsonb
WHERE id = '649cb831-b540-47df-9dab-d4cc4eeef582';

-- Upgrade seeded Bethnal Green Bike Fix-It
UPDATE public.kanban_cards
SET title = 'Bike Mechanic', target_count = 2
WHERE id = '2c720733-7277-46ed-b5fc-09a1574112d6';

UPDATE public.kanban_cards
SET title = 'Bike Owner (Learning)', target_count = 3
WHERE id = '10a28968-d655-4b48-9cd0-33ff80436908';
