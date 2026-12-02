create extension if not exists btree_gist;
set local search_path = studio, public, extensions;
revoke all on schema studio from public;

create table settings (id boolean primary key default true check(id), data jsonb not null default '{}');
insert into settings default values;
create table admins (user_id uuid primary key, role text not null check(role in ('owner','manager')));
create table services (
  id uuid primary key default gen_random_uuid(), name jsonb not null, description jsonb not null,
  price integer not null check(price>=0), minutes integer not null check(minutes between 5 and 600),
  buffer_before integer not null default 0 check(buffer_before between 0 and 120),
  buffer_after integer not null default 0 check(buffer_after between 0 and 120),
  active boolean not null default false
);
create table staff (id uuid primary key default gen_random_uuid(), name text not null, active boolean not null default false);
create table assignments (staff_id uuid references staff on delete cascade,service_id uuid references services on delete cascade,primary key(staff_id,service_id));
-- ISO weekday. Multiple non-overlapping rows represent split shifts and lunch breaks.
create table hours (
  id uuid primary key default gen_random_uuid(), staff_id uuid references staff, weekday smallint not null check(weekday between 1 and 7),
  opens time not null, closes time not null check(closes>opens)
);
create table holidays (id uuid primary key default gen_random_uuid(),day date not null unique,opens time,closes time,
  check((opens is null and closes is null) or (opens is not null and closes is not null and closes>opens)));
create table blocks (id uuid primary key default gen_random_uuid(),staff_id uuid references staff,starts timestamptz not null,
  ends timestamptz not null check(ends>starts),reason text not null default '');
create table assets (id uuid primary key default gen_random_uuid(),kind text not null check(kind in ('gallery','hero','logo','logo_dark','before','after')),
  category text not null check(category in ('haircuts','salon','details','team')),caption jsonb not null,pair_id uuid,
  approved_source text not null,permission_note text not null,published boolean default false not null,
  image bytea not null, added_at timestamptz not null default now());
create unique index one_brand_asset on assets(kind) where published and kind in ('logo','logo_dark','hero');
create table appointments (
  id uuid primary key default gen_random_uuid(),request_key uuid unique not null,
  service_id uuid not null references services,staff_id uuid not null references staff,
  name jsonb not null,barber text not null,price integer not null,starts timestamptz not null,ends timestamptz not null,
  busy_from timestamptz not null,busy_to timestamptz not null,
  customer_name text not null,phone text not null,email text not null default '',note text not null default '',
  lang text not null check(lang in ('sr','hu','en')),status text not null check(status in ('pending','confirmed','completed','cancelled','no_show')),
  created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
  check(busy_from<=starts and starts<ends and ends<=busy_to),
  exclude using gist (staff_id with =, tstzrange(busy_from,busy_to,'[)') with &&) where (status in ('pending','confirmed','completed'))
);
create index appointments_calendar on appointments(starts);
create table notices (id uuid primary key default gen_random_uuid(),appointment_id uuid not null references appointments on delete cascade,
  event text not null, channel text not null check(channel in ('email','sms','owner')),state text not null default 'queued',
  deliver_at timestamptz not null default now(),attempts int not null default 0,provider_ref text,claimed_at timestamptz,
  version_at timestamptz not null,unique(appointment_id,event,channel,version_at));
create index notices_work on notices(deliver_at) where state='queued';
create table rate_limits (key text primary key, hits integer not null, expires timestamptz not null);
create table audit (id bigint generated always as identity primary key,actor uuid,action text not null,subject uuid,at timestamptz not null default now());

-- All writes that affect a calendar take this transaction lock; the exclusion constraint is independent.
create function studio.calendar_lock() returns void language sql as $$ select pg_advisory_xact_lock(474621); $$;
create function studio.slots(p_service uuid,p_staff uuid,p_day date,p_ignore uuid default null,p_manual boolean default false)
returns table(starts timestamptz) language sql stable set search_path=studio,pg_catalog as $$
with cfg as (
  select data, 'Europe/Belgrade'::text z, now() as clock from settings
), selected as (
  select s.*,cfg.data,cfg.z,cfg.clock from services s cross join cfg join assignments a on a.service_id=s.id
  join staff b on b.id=a.staff_id
  where s.id=p_service and b.id=p_staff and s.active and b.active and (p_manual or cfg.data->>'calendar_mode'='internal')
    and coalesce((cfg.data->>'hours_verified')::boolean,false)
    and p_day between (cfg.clock at time zone cfg.z)::date and (cfg.clock at time zone cfg.z)::date+coalesce((cfg.data->>'horizon_days')::int,45)
), business as (
  select opens,closes from holidays where day=p_day and opens is not null
  union all select opens,closes from hours where staff_id is null and weekday=extract(isodow from p_day)
  and not exists(select 1 from holidays where day=p_day)
), shifts as (
  select greatest(h.opens,b.opens) as op,least(h.closes,b.closes) as cl
  from hours h cross join business b where h.staff_id=p_staff and h.weekday=extract(isodow from p_day)
), candidates as (
  select distinct t as start_at,t-make_interval(mins=>s.buffer_before) as low,
  t+make_interval(mins=>s.minutes+s.buffer_after) as high
  from selected s cross join shifts w cross join lateral generate_series(
    ((p_day+w.op) at time zone s.z)+make_interval(mins=>s.buffer_before),
    ((p_day+w.cl) at time zone s.z)-make_interval(mins=>s.minutes+s.buffer_after),
    make_interval(mins=>greatest(1,coalesce((s.data->>'step_minutes')::int,15)))) t
  where t >= s.clock + make_interval(mins=>case when p_manual then 0 else coalesce((s.data->>'lead_minutes')::int,120) end)
)
select start_at from candidates c where not exists(
  select 1 from blocks b where (b.staff_id is null or b.staff_id=p_staff) and tstzrange(b.starts,b.ends,'[)') && tstzrange(c.low,c.high,'[)')
) and not exists(
  select 1 from appointments a where a.staff_id=p_staff and a.status in ('confirmed','pending','completed')
  and a.id is distinct from p_ignore and tstzrange(a.busy_from,a.busy_to,'[)') && tstzrange(c.low,c.high,'[)')
) order by start_at;
$$;
do $$
declare item record;
begin
  for item in select tablename from pg_tables where schemaname='studio' loop
    execute format('alter table studio.%I enable row level security',item.tablename);
  end loop;
end $$;
revoke all on all tables in schema studio from public;
revoke execute on all functions in schema studio from public;
alter default privileges in schema studio revoke execute on functions from public;
