-- CongkakCube schema (Step 1)
-- Safe to run once in Supabase SQL Editor. Uses separate congkak_* tables.

create table if not exists public.congkak_presets (
    id bigint generated always as identity primary key,
    name text not null check (length(trim(name)) between 1 and 80),
    pit_count integer not null default 7 check (pit_count between 5 and 7),
    stones_per_pit integer not null default 7 check (stones_per_pit between 3 and 10),
    p1_color text not null default '#22C55E' check (p1_color ~ '^#[0-9A-Fa-f]{6}$'),
    p2_color text not null default '#3B82F6' check (p2_color ~ '^#[0-9A-Fa-f]{6}$'),
    board_color text not null default '#D97706' check (board_color ~ '^#[0-9A-Fa-f]{6}$'),
    bot_level text not null default 'smart' check (bot_level in ('easy', 'smart')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.congkak_matches (
    id bigint generated always as identity primary key,
    preset_id bigint not null references public.congkak_presets(id) on delete cascade,
    mode text not null default 'bot' check (mode in ('bot', 'pvp')),
    p1_name text not null default 'Player 1' check (length(trim(p1_name)) between 1 and 40),
    p2_name text not null default 'Bot Cube' check (length(trim(p2_name)) between 1 and 40),
    p1_score integer not null default 0 check (p1_score >= 0),
    p2_score integer not null default 0 check (p2_score >= 0),
    winner text not null default 'in_progress' check (winner in ('in_progress', 'p1', 'p2', 'draw')),
    board_state text,
    moves_count integer not null default 0 check (moves_count >= 0),
    note text not null default '' check (length(note) <= 240),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists congkak_matches_preset_idx
    on public.congkak_matches (preset_id);

alter table public.congkak_presets enable row level security;
alter table public.congkak_matches enable row level security;

-- Starter brick trays (idempotent: skips if already present)
insert into public.congkak_presets (name, pit_count, stones_per_pit, p1_color, p2_color, board_color, bot_level)
select 'Classic Kampung 7', 7, 7, '#22C55E', '#3B82F6', '#D97706', 'smart'
where not exists (select 1 from public.congkak_presets where name = 'Classic Kampung 7');

insert into public.congkak_presets (name, pit_count, stones_per_pit, p1_color, p2_color, board_color, bot_level)
select 'Turbo Pocket 5', 5, 4, '#EF4444', '#FACC15', '#0D9488', 'easy'
where not exists (select 1 from public.congkak_presets where name = 'Turbo Pocket 5');

insert into public.congkak_presets (name, pit_count, stones_per_pit, p1_color, p2_color, board_color, bot_level)
select 'Brick Royale 6', 6, 5, '#A855F7', '#F97316', '#16A34A', 'smart'
where not exists (select 1 from public.congkak_presets where name = 'Brick Royale 6');