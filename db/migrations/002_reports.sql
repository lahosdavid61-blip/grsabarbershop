create function studio.analytics(p_from date,p_to date) returns jsonb language sql stable set search_path=studio,pg_catalog as $$
with dates as (select p_from+i as day from generate_series(0,p_to-p_from) i), shifts as (
  select d.day,h.staff_id,greatest(h.opens,b.opens) op,least(h.closes,b.closes) cl
  from dates d join hours h on h.staff_id is not null and h.weekday=extract(isodow from d.day)
  join staff member on member.id=h.staff_id and member.active
  cross join lateral (
    select opens,closes from holidays where day=d.day and opens is not null
    union all select w.opens,w.closes from hours w where w.staff_id is null and w.weekday=extract(isodow from d.day) and not exists(select 1 from holidays x where x.day=d.day)
  ) b
), working as (
  select staff_id,range_agg(tstzrange((day+op) at time zone 'Europe/Belgrade',(day+cl) at time zone 'Europe/Belgrade','[)')) as times from shifts where cl>op group by staff_id
), capacity as (
  select w.staff_id, w.times - coalesce((select range_agg(tstzrange(b.starts,b.ends,'[)')) from blocks b where (b.staff_id is null or b.staff_id=w.staff_id) and w.times && tstzrange(b.starts,b.ends,'[)')),'{}'::tstzmultirange) as times from working w
), open_ranges as (select staff_id,unnest(times) r from capacity),
period as (select * from appointments where (starts at time zone 'Europe/Belgrade')::date between p_from and p_to),
busy as (select o.r*tstzrange(a.busy_from,a.busy_to,'[)') r from open_ranges o join period a on a.staff_id=o.staff_id and a.status in ('confirmed','completed','pending') and o.r && tstzrange(a.busy_from,a.busy_to,'[)')),
clients as (select distinct regexp_replace(phone,'[^0-9]','','g') phone from period where status='completed'),
repeat_clients as (select c.phone from clients c join appointments a on regexp_replace(a.phone,'[^0-9]','','g')=c.phone where a.status='completed' and (a.starts at time zone 'Europe/Belgrade')::date<=p_to group by c.phone having count(*)>1)
select jsonb_build_object('count',(select count(*) from period),'cancelRate',(select round(100.0*count(*) filter(where status='cancelled')/nullif(count(*),0),1) from period),
'occupancy',(select round(100.0*coalesce((select sum(extract(epoch from upper(r)-lower(r))) from busy),0)/nullif(sum(extract(epoch from upper(r)-lower(r))),0),1) from open_ranges),
'returning',(select count(*) from repeat_clients),'top',(select name->>'sr' from period where status<>'cancelled' group by service_id,name->>'sr' order by count(*) desc,name->>'sr' limit 1));
$$;
revoke execute on function studio.analytics(date,date) from public;
