-- STITCH Supabase PostgreSQL Schema & Safe Public RPCs
-- Run this once in the Supabase SQL Editor.
-- Works BOTH with server-side adapters (SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)
-- AND directly from static hosting like GoDaddy/Netlify/Cloudflare (VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY).

create table if not exists public.stitch_scores (
  id bigint generated always as identity primary key,
  puzzle_number integer not null check (puzzle_number >= 1 and puzzle_number <= 50000),
  date_key text not null,
  client_id text not null check (char_length(client_id) between 4 and 128),
  score integer not null check (score >= 0 and score <= 2000),
  seams text[] not null default '{}',
  loop_closed boolean not null default false,
  mode text not null default 'daily' check (mode in ('daily', 'archive')),
  created_at timestamptz not null default now(),
  constraint stitch_scores_unique_player_per_puzzle unique (puzzle_number, client_id)
);

create index if not exists idx_stitch_scores_puzzle
  on public.stitch_scores (puzzle_number);

-- Lock down direct table access from anon clients; all client reads/writes go through RPCs below.
alter table public.stitch_scores enable row level security;

create or replace function public.get_stitch_puzzle_stats(
  p_puzzle_number integer,
  p_player_score integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total integer;
  v_below integer;
  v_above integer;
  v_better_than integer := null;
  v_top_pct integer := null;
  v_curve jsonb := '[]'::jsonb;
  v_seams jsonb := '{}'::jsonb;
begin
  select count(*)::integer
    into v_total
    from public.stitch_scores
   where puzzle_number = p_puzzle_number;

  if v_total >= 2 and p_player_score is not null then
    select
      count(*) filter (where score < p_player_score)::integer,
      count(*) filter (where score > p_player_score)::integer
      into v_below, v_above
      from public.stitch_scores
     where puzzle_number = p_puzzle_number;

    v_better_than := greatest(0, least(100, round((v_below::numeric / (v_total - 1)) * 100)::integer));
    v_top_pct := greatest(1, least(99, round(((v_above + 1)::numeric / v_total) * 100)::integer));
  end if;

  if v_total >= 2 then
    with pts as (
      select
        gs.idx,
        (gs.idx::double precision / 50.0) * 500.0 as x
      from generate_series(0, 50) as gs(idx)
    ),
    densities as (
      select
        pts.idx,
        sum(exp(-0.5 * power((pts.x - least(500.0, greatest(0.0, s.score::double precision))) / 42.0, 2))) as density
      from pts
      cross join public.stitch_scores s
      where s.puzzle_number = p_puzzle_number
      group by pts.idx
    ),
    max_d as (
      select max(density) as m from densities
    )
    select coalesce(
      jsonb_agg(
        case
          when max_d.m > 0 then round((densities.density / max_d.m)::numeric, 4)
          else 0
        end
        order by densities.idx
      ),
      '[]'::jsonb
    )
      into v_curve
      from densities, max_d;
  end if;

  select coalesce(jsonb_object_agg(seam, cnt), '{}'::jsonb)
    into v_seams
    from (
      select unnest(seams) as seam, count(*)::integer as cnt
      from public.stitch_scores
      where puzzle_number = p_puzzle_number
      group by 1
    ) t;

  return jsonb_build_object(
    'puzzleNumber', p_puzzle_number,
    'totalPlayers', v_total,
    'betterThanPct', v_better_than,
    'topPercentile', v_top_pct,
    'distributionCurve', v_curve,
    'seamCounts', v_seams,
    'source', 'supabase'
  );
end;
$$;

create or replace function public.submit_stitch_score(
  p_puzzle_number integer,
  p_date_key text,
  p_client_id text,
  p_score integer,
  p_seams text[],
  p_loop_closed boolean default false,
  p_mode text default 'daily'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_puzzle_number < 1 or p_puzzle_number > 50000 then
    raise exception 'Invalid puzzle_number';
  end if;
  if p_score < 0 or p_score > 2000 then
    raise exception 'Invalid score';
  end if;
  if char_length(trim(p_client_id)) < 4 or char_length(trim(p_client_id)) > 128 then
    raise exception 'Invalid client_id';
  end if;
  if coalesce(array_length(p_seams, 1), 0) < 1 or array_length(p_seams, 1) > 5 then
    raise exception 'Invalid seams';
  end if;

  insert into public.stitch_scores (
    puzzle_number,
    date_key,
    client_id,
    score,
    seams,
    loop_closed,
    mode
  )
  values (
    p_puzzle_number,
    p_date_key,
    trim(p_client_id),
    p_score,
    p_seams,
    coalesce(p_loop_closed, false),
    case when p_mode = 'archive' then 'archive' else 'daily' end
  )
  on conflict (puzzle_number, client_id) do nothing;

  return public.get_stitch_puzzle_stats(p_puzzle_number, p_score);
end;
$$;

grant execute on function public.get_stitch_puzzle_stats(integer, integer) to anon, authenticated;
grant execute on function public.submit_stitch_score(integer, text, text, integer, text[], boolean, text) to anon, authenticated;
