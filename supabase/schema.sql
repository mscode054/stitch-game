-- STITCH Daily Word-Overlap Game — Supabase Schema & O(1) Aggregations
-- Safe to re-run (idempotent). Includes backfill from public.stitch_scores.

create table if not exists public.stitch_scores (
  id bigint generated always as identity primary key,
  puzzle_number integer not null,
  client_id text not null,
  score integer not null check (score >= 0 and score <= 2500),
  seams text[] not null default '{}'::text[],
  loop_closed boolean not null default false,
  created_at timestamptz not null default now(),
  constraint stitch_scores_puzzle_client_key unique (puzzle_number, client_id)
);

alter table public.stitch_scores enable row level security;
alter table public.stitch_scores add column if not exists date_key text;
alter table public.stitch_scores add column if not exists mode text not null default 'daily';

-- Pre-aggregated O(1) tables (zero public direct policies; accessed via SECURITY DEFINER RPCs)
create table if not exists public.stitch_puzzle_aggregates (
  puzzle_number integer primary key,
  total_players integer not null default 0,
  loops_closed integer not null default 0
);

alter table public.stitch_puzzle_aggregates enable row level security;

create table if not exists public.stitch_score_buckets (
  puzzle_number integer not null,
  bucket integer not null,
  player_count integer not null default 0,
  primary key (puzzle_number, bucket)
);

alter table public.stitch_score_buckets enable row level security;

create table if not exists public.stitch_seam_counts (
  puzzle_number integer not null,
  seam text not null,
  usage_count integer not null default 0,
  primary key (puzzle_number, seam)
);

alter table public.stitch_seam_counts enable row level security;

-- Idempotent backfill from existing raw submissions
delete from public.stitch_puzzle_aggregates;
insert into public.stitch_puzzle_aggregates (puzzle_number, total_players, loops_closed)
select
  puzzle_number,
  count(*)::integer as total_players,
  count(*) filter (where loop_closed)::integer as loops_closed
from public.stitch_scores
group by puzzle_number;

delete from public.stitch_score_buckets;
insert into public.stitch_score_buckets (puzzle_number, bucket, player_count)
select
  puzzle_number,
  least(505, greatest(0, (score / 5) * 5))::integer as bucket,
  count(*)::integer as player_count
from public.stitch_scores
group by puzzle_number, least(505, greatest(0, (score / 5) * 5));

delete from public.stitch_seam_counts;
insert into public.stitch_seam_counts (puzzle_number, seam, usage_count)
select
  sub.puzzle_number,
  sub.seam,
  count(*)::integer as usage_count
from (
  select distinct
    puzzle_number,
    client_id,
    upper(trim(s)) as seam
  from public.stitch_scores
  cross join lateral unnest(coalesce(seams, '{}'::text[])) as s
  where length(trim(s)) > 0
) sub
group by sub.puzzle_number, sub.seam;

-- O(1) Stats RPC: reads ONLY pre-aggregated tables (never scans stitch_scores)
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
  v_total_players integer := 0;
  v_loops_closed integer := 0;
  v_better_than_pct integer := null;
  v_top_percentile integer := null;
  v_player_bucket integer;
  v_strictly_below integer := 0;
  v_others integer;
  v_curve jsonb := '[]'::jsonb;
  v_seam_counts jsonb := '{}'::jsonb;
begin
  select
    coalesce(total_players, 0),
    coalesce(loops_closed, 0)
  into v_total_players, v_loops_closed
  from public.stitch_puzzle_aggregates
  where puzzle_number = p_puzzle_number;

  v_total_players := coalesce(v_total_players, 0);
  v_loops_closed := coalesce(v_loops_closed, 0);

  if v_total_players >= 2 and p_player_score is not null then
    v_player_bucket := least(505, greatest(0, (p_player_score / 5) * 5));
    select coalesce(sum(player_count), 0)::integer
    into v_strictly_below
    from public.stitch_score_buckets
    where puzzle_number = p_puzzle_number
      and bucket < v_player_bucket;

    v_others := greatest(1, v_total_players - 1);
    v_better_than_pct := least(
      100,
      greatest(0, round((v_strictly_below::numeric / v_others::numeric) * 100)::integer)
    );
    v_top_percentile := least(99, greatest(1, 100 - v_better_than_pct));
  end if;

  if v_total_players > 0 then
    with pts as (
      select i, (i * 10.0)::double precision as x
      from generate_series(0, 50) as g(i)
    ),
    raw_kde as (
      select
        pts.i,
        coalesce(
          sum(
            b.player_count * exp(
              -0.5 * power((pts.x - least(500.0, b.bucket::double precision)) / 42.0, 2)
            )
          ),
          0.0
        ) as density
      from pts
      left join public.stitch_score_buckets b
        on b.puzzle_number = p_puzzle_number
      group by pts.i
    ),
    peak as (
      select greatest(max(density), 1e-9) as max_density
      from raw_kde
    )
    select jsonb_agg(
      round((raw_kde.density / peak.max_density)::numeric, 4)
      order by raw_kde.i
    )
    into v_curve
    from raw_kde, peak;
  else
    select jsonb_agg(0 order by g.i)
    into v_curve
    from generate_series(0, 50) as g(i);
  end if;

  select coalesce(jsonb_object_agg(seam, usage_count), '{}'::jsonb)
  into v_seam_counts
  from public.stitch_seam_counts
  where puzzle_number = p_puzzle_number;

  return jsonb_build_object(
    'puzzleNumber', p_puzzle_number,
    'totalPlayers', v_total_players,
    'loopsClosed', v_loops_closed,
    'betterThanPct', v_better_than_pct,
    'topPercentile', v_top_percentile,
    'distributionCurve', coalesce(v_curve, '[]'::jsonb),
    'seamCounts', coalesce(v_seam_counts, '{}'::jsonb),
    'source', 'supabase'
  );
end;
$$;

-- O(1) Score Submission RPC: inserts idempotently & updates aggregates on insert
drop function if exists public.submit_stitch_score(integer, text, integer, text[], boolean);
drop function if exists public.submit_stitch_score(integer, text, text, integer, text[], boolean, text);

create or replace function public.submit_stitch_score(
  p_puzzle_number integer,
  p_client_id text,
  p_score integer,
  p_seams text[],
  p_loop_closed boolean,
  p_date_key text default null,
  p_mode text default 'daily'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean_seams text[];
  v_bucket integer;
begin
  select coalesce(array_agg(distinct upper(trim(s))), '{}'::text[])
  into v_clean_seams
  from unnest(coalesce(p_seams, '{}'::text[])) as s
  where length(trim(s)) > 0;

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
    p_client_id,
    greatest(0, least(2500, p_score)),
    v_clean_seams,
    coalesce(p_loop_closed, false),
    coalesce(nullif(trim(p_mode), ''), 'daily')
  )
  on conflict (puzzle_number, client_id) do nothing;

  if found then
    insert into public.stitch_puzzle_aggregates (puzzle_number, total_players, loops_closed)
    values (
      p_puzzle_number,
      1,
      case when coalesce(p_loop_closed, false) then 1 else 0 end
    )
    on conflict (puzzle_number) do update set
      total_players = public.stitch_puzzle_aggregates.total_players + 1,
      loops_closed = public.stitch_puzzle_aggregates.loops_closed +
        case when coalesce(p_loop_closed, false) then 1 else 0 end;

    v_bucket := least(505, greatest(0, (greatest(0, p_score) / 5) * 5));
    insert into public.stitch_score_buckets (puzzle_number, bucket, player_count)
    values (p_puzzle_number, v_bucket, 1)
    on conflict (puzzle_number, bucket) do update set
      player_count = public.stitch_score_buckets.player_count + 1;

    insert into public.stitch_seam_counts (puzzle_number, seam, usage_count)
    select p_puzzle_number, s, 1
    from (select distinct s from unnest(v_clean_seams) as s) dedup
    on conflict (puzzle_number, seam) do update set
      usage_count = public.stitch_seam_counts.usage_count + 1;
  end if;

  return public.get_stitch_puzzle_stats(p_puzzle_number, p_score);
end;
$$;

revoke all on function public.get_stitch_puzzle_stats(integer, integer) from public;
grant execute on function public.get_stitch_puzzle_stats(integer, integer) to anon, authenticated, service_role;

revoke all on function public.submit_stitch_score(integer, text, integer, text[], boolean, text, text) from public;
grant execute on function public.submit_stitch_score(integer, text, integer, text[], boolean, text, text) to anon, authenticated, service_role;
