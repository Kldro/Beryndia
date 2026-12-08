begin;

create table if not exists public.beryndia_guides (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) <= 100 and title ~ '[^[:space:]]'),
  author text not null check (char_length(author) <= 40 and author ~ '[^[:space:]]'),
  class_id text not null default '' check (char_length(class_id) <= 100),
  body text not null check (char_length(body) <= 6000 and body ~ '[^[:space:]]'),
  stats jsonb,
  created_at timestamptz not null default now(),
  constraint beryndia_guides_stats_valid check (
    case
      when stats is null then true
      when jsonb_typeof(stats) <> 'object' then false
      else stats <> '{}'::jsonb
        and stats - array['strength', 'agility', 'adventure'] = '{}'::jsonb
        and not jsonb_path_exists(stats, 'strict $.* ? (@.type() != "number")')
        and not jsonb_path_exists(
          stats,
          'strict $.* ? (@.type() == "number") ? (@ < 0 || @ > 9007199254740991 || @ % 1 != 0)'
        )
    end
  )
);

alter table public.beryndia_guides add column if not exists equipment jsonb;
alter table public.beryndia_guides drop constraint if exists beryndia_guides_equipment_valid;
alter table public.beryndia_guides add constraint beryndia_guides_equipment_valid check (
  case
    when equipment is null then true
    when jsonb_typeof(equipment) <> 'object' then false
    else equipment ?& array['catalog', 'id']
      and equipment - array['catalog', 'id'] = '{}'::jsonb
      and jsonb_typeof(equipment->'catalog') = 'string'
      and equipment->>'catalog' in ('weapons', 'relics', 'rifts', 'bosses')
      and (equipment->>'catalog' <> 'weapons' or class_id = '')
      and jsonb_typeof(equipment->'id') = 'string'
      and equipment->>'id' ~ '^[a-z0-9][a-z0-9-]{0,99}$'
  end
);

create index if not exists beryndia_guides_created_idx
  on public.beryndia_guides (created_at desc, id desc);

alter table public.beryndia_guides enable row level security;

revoke all on table public.beryndia_guides from public, anon, authenticated;
grant select on table public.beryndia_guides to anon;
grant insert (title, author, class_id, body, stats, equipment) on table public.beryndia_guides to anon;

drop policy if exists "public guide read" on public.beryndia_guides;
create policy "public guide read" on public.beryndia_guides
  for select to anon using (true);

drop policy if exists "public guide creation" on public.beryndia_guides;
create policy "public guide creation" on public.beryndia_guides
  for insert to anon with check (true);

notify pgrst, 'reload schema';
commit;
