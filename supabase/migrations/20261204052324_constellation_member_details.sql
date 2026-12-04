-- Coder Club BBIT · constellation nodes & personal details on public.members
-- Applied to project qdwbpalyfcgasqmrukvg as migration `constellation_member_details` (20261204052324).

alter table public.members drop constraint if exists members_group_name_check;
alter table public.members add constraint members_group_name_check
  check (group_name in ('Leadership', 'Domain leads', 'Faculty & mentors', 'Divisions', 'Core team', 'Member'));

alter table public.members
  add column if not exists phone text not null default '',
  add column if not exists instagram_url text,
  add column if not exists constellation_key text unique,
  add column if not exists show_in_constellation boolean not null default true,
  add column if not exists node_x numeric(5,2) check (node_x is null or (node_x >= 4 and node_x <= 96)),
  add column if not exists node_y numeric(5,2) check (node_y is null or (node_y >= 6 and node_y <= 94)),
  add column if not exists connect_to jsonb not null default '[]'::jsonb check (jsonb_typeof(connect_to) = 'array');

update public.members
set constellation_key = 'akash',
    node_x = coalesce(node_x, 50),
    node_y = coalesce(node_y, 48),
    connect_to = case when connect_to = '[]'::jsonb then '["surojit","abhishek","bithika","kuntal","rishu","arjun"]'::jsonb else connect_to end,
    photo_url = coalesce(photo_url, '/team/akash-kumar.webp'),
    bio = case when bio = '' then 'Core club leadership · Adobe India Hackathon Top 100' else bio end
where lower(name) = 'akash kumar' and constellation_key is null;

update public.members
set constellation_key = 'surojit',
    node_x = coalesce(node_x, 34),
    node_y = coalesce(node_y, 35),
    connect_to = case when connect_to = '[]'::jsonb then '["akash","abhishek","div-tech","div-mgmt","munshi"]'::jsonb else connect_to end,
    photo_url = coalesce(photo_url, '/team/surojit-roy.jpg'),
    bio = case when bio = '' then 'Operations, mentorship circles & campus execution' else bio end
where lower(name) = 'surojit roy' and constellation_key is null;

update public.members
set constellation_key = 'abhishek',
    node_x = coalesce(node_x, 66),
    node_y = coalesce(node_y, 35),
    connect_to = case when connect_to = '[]'::jsonb then '["akash","surojit","div-mkt","jyotipriyo"]'::jsonb else connect_to end,
    photo_url = coalesce(photo_url, '/team/abhishek-kumar-singh.webp'),
    bio = case when bio = '' then 'Club secretariat, member registry & sessions coordination' else bio end
where lower(name) = 'abhishek kumar singh' and constellation_key is null;

update public.members
set constellation_key = 'bithika',
    node_x = coalesce(node_x, 24),
    node_y = coalesce(node_y, 57),
    connect_to = case when connect_to = '[]'::jsonb then '["akash","div-design","kuntal"]'::jsonb else connect_to end,
    photo_url = coalesce(photo_url, '/team/bithika-purkait.jpg'),
    bio = case when bio = '' then 'Visual systems, motion & JU Doubleslash Top 10 finalist' else bio end
where lower(name) = 'bithika purkait' and constellation_key is null;

update public.members
set constellation_key = 'kuntal',
    node_x = coalesce(node_x, 50),
    node_y = coalesce(node_y, 72),
    connect_to = case when connect_to = '[]'::jsonb then '["akash","bithika","rishu","div-design"]'::jsonb else connect_to end,
    photo_url = coalesce(photo_url, '/team/kuntal-mondal.webp'),
    bio = case when bio = '' then 'Design systems, editorial documentation & curriculum' else bio end
where lower(name) = 'kuntal mondal' and constellation_key is null;

update public.members
set constellation_key = 'rishu',
    node_x = coalesce(node_x, 76),
    node_y = coalesce(node_y, 57),
    connect_to = case when connect_to = '[]'::jsonb then '["akash","kuntal","div-photo"]'::jsonb else connect_to end,
    photo_url = coalesce(photo_url, '/team/rishu-raj.jpg'),
    bio = case when bio = '' then 'Event cinematography, visual archive & media production' else bio end
where lower(name) = 'rishu raj' and constellation_key is null;

insert into public.members (
  name, role, group_name, department, year, bio, constellation_key, show_in_constellation, node_x, node_y, connect_to, is_active, sort_order
) values
  (
    'Prof. (Dr.) Munshi Yusuf Alam',
    'Faculty Director (Advisory)',
    'Faculty & mentors',
    'CSE',
    'Professor',
    'Professor · Department of CSE · Director, Faculty (Advisory)',
    'munshi',
    true,
    20,
    22,
    '["surojit","arjun"]'::jsonb,
    true,
    6
  ),
  (
    'Mr. Arjun Chatterjee',
    'SPOC of Coders'' Club',
    'Faculty & mentors',
    'BBIT',
    'Faculty SPOC',
    'Single Point of Contact · Budge Budge Institute of Technology',
    'arjun',
    true,
    50,
    17,
    '["akash","munshi","jyotipriyo"]'::jsonb,
    true,
    7
  ),
  (
    'Mr. Jyotipriyo Khanra',
    'Faculty Director (Advisory)',
    'Faculty & mentors',
    'CSE',
    'Assistant Professor',
    'Assistant Professor · Department of CSE · Director, Faculty (Advisory)',
    'jyotipriyo',
    true,
    80,
    22,
    '["abhishek","arjun"]'::jsonb,
    true,
    8
  ),
  (
    'Technical Team',
    'Execution Division 01',
    'Divisions',
    'Engineering',
    'Club Division',
    'The backbone of all events — technical setups, DSA labs, AV configurations & on-site engineering.',
    'div-tech',
    true,
    15,
    43,
    '["surojit","bithika"]'::jsonb,
    true,
    9
  ),
  (
    'Designer & Editor',
    'Execution Division 02',
    'Divisions',
    'Design',
    'Club Division',
    'The creative engine — promotional posters, UI craft, digital assets & video edits.',
    'div-design',
    true,
    33,
    82,
    '["bithika","kuntal"]'::jsonb,
    true,
    10
  ),
  (
    'Management & Planning',
    'Execution Division 03',
    'Divisions',
    'Operations',
    'Club Division',
    'The core strategists — event conceptualization, deployment timelines & execution.',
    'div-mgmt',
    true,
    50,
    88,
    '["surojit","kuntal"]'::jsonb,
    true,
    11
  ),
  (
    'Photo & Videography',
    'Execution Division 04',
    'Divisions',
    'Media',
    'Club Division',
    'The visual archivers — campus photography, event coverage & archival storytelling.',
    'div-photo',
    true,
    68,
    82,
    '["rishu","kuntal"]'::jsonb,
    true,
    12
  ),
  (
    'Marketing & Promotion',
    'Execution Division 05',
    'Divisions',
    'Outreach',
    'Club Division',
    'The voice of the club — cross-campus outreach, social media & promotional campaigns.',
    'div-mkt',
    true,
    85,
    43,
    '["abhishek","rishu"]'::jsonb,
    true,
    13
  )
on conflict (constellation_key) do nothing;
