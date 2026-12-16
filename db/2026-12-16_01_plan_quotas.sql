-- Spending limits by plan.
-- Before: limits were per user and the same for every paid plan (4,000 AI calls and 40 videos per user per month).
-- Now: one allowance per workspace per 30 days, set by the workspace's plan, plus any add-on packs.
-- Rollback: the previous consume_quota body is kept in 2026-12-16_00_previous_consume_quota.sql; usage_limits is left in place.

create table if not exists public.plan_allowances (
  plan          text    not null,
  kind          text    not null,
  per_org_month integer not null check (per_org_month >= 0),
  per_user_day  integer not null check (per_user_day >= 0),
  global_day    integer,
  primary key (plan, kind)
);
alter table public.plan_allowances enable row level security;
revoke all on public.plan_allowances from anon, authenticated;
grant select, insert, update, delete on public.plan_allowances to authenticated;
drop policy if exists plan_allowances_owner on public.plan_allowances;
create policy plan_allowances_owner on public.plan_allowances for all
  using (is_super_admin()) with check (is_super_admin());

create table if not exists public.org_addons (
  id         bigint generated always as identity primary key,
  org_id     uuid not null references public.organizations(id) on delete cascade,
  kind       text not null,
  units      integer not null check (units > 0),
  starts_at  timestamptz not null default now(),
  expires_at timestamptz not null,
  note       text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists org_addons_org_kind on public.org_addons (org_id, kind, expires_at);
alter table public.org_addons enable row level security;
revoke all on public.org_addons from anon, authenticated;
grant select, insert, update, delete on public.org_addons to authenticated;
drop policy if exists org_addons_read on public.org_addons;
create policy org_addons_read on public.org_addons for select
  using (is_super_admin() or org_id in (select get_user_org_ids()));
drop policy if exists org_addons_owner_write on public.org_addons;
create policy org_addons_owner_write on public.org_addons for all
  using (is_super_admin()) with check (is_super_admin());

alter table public.usage_events add column if not exists org_id uuid;
create index if not exists usage_events_org_kind_time on public.usage_events (org_id, kind, created_at desc);

insert into public.plan_allowances (plan, kind, per_org_month, per_user_day, global_day) values
  -- AI text: scoring, replies, call analysis, campaign and market writing
  ('trial','ai_text',20,10,100), ('starter','ai_text',50,25,null), ('pro','ai_text',300,100,null), ('agency','ai_text',1000,300,null), ('custom','ai_text',1000,300,null),
  -- AI video: add-on only
  ('trial','ai_video',0,0,0), ('starter','ai_video',0,0,null), ('pro','ai_video',0,0,null), ('agency','ai_video',0,0,null), ('custom','ai_video',0,0,null),
  -- Lead search (paid map lookups)
  ('trial','places',10,5,50), ('starter','places',30,15,null), ('pro','places',150,50,null), ('agency','places',500,100,null), ('custom','places',500,100,null),
  ('trial','places_ac',150,50,1000), ('starter','places_ac',500,150,null), ('pro','places_ac',2000,500,null), ('agency','places_ac',5000,1500,null), ('custom','places_ac',5000,1500,null),
  -- Verified contacts and phone reveals: add-on only
  ('trial','verified_leads',0,0,0), ('starter','verified_leads',0,0,null), ('pro','verified_leads',0,0,null), ('agency','verified_leads',0,0,null), ('custom','verified_leads',0,0,null),
  ('trial','phone_reveals',0,0,0), ('starter','phone_reveals',0,0,null), ('pro','phone_reveals',0,0,null), ('agency','phone_reveals',0,0,null), ('custom','phone_reveals',0,0,null),
  -- Campaign email through NexCRM's own sender
  ('trial','campaign_email',20,20,60), ('starter','campaign_email',300,100,null), ('pro','campaign_email',1500,500,null), ('agency','campaign_email',5000,1500,null), ('custom','campaign_email',5000,1500,null),
  -- Campaigns through the customer's own email, SMS or WhatsApp account (their cost; these are anti-abuse limits)
  ('trial','campaign_email_smtp',100,50,500), ('starter','campaign_email_smtp',3000,1000,null), ('pro','campaign_email_smtp',10000,2000,null), ('agency','campaign_email_smtp',30000,5000,null), ('custom','campaign_email_smtp',30000,5000,null),
  ('trial','campaign_sms',100,50,500), ('starter','campaign_sms',3000,1000,null), ('pro','campaign_sms',10000,2000,null), ('agency','campaign_sms',30000,5000,null), ('custom','campaign_sms',30000,5000,null),
  ('trial','campaign_whatsapp',100,50,500), ('starter','campaign_whatsapp',3000,1000,null), ('pro','campaign_whatsapp',10000,2000,null), ('agency','campaign_whatsapp',30000,5000,null), ('custom','campaign_whatsapp',30000,5000,null)
on conflict (plan, kind) do nothing;

create or replace function public.consume_quota(p_user uuid, p_kind text, p_units integer default 1)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_org uuid; v_plan text; v_tier text;
  v_lim public.plan_allowances;
  v_addon int; v_day int; v_month int; v_gday int; v_cap int;
  v_units int := greatest(coalesce(p_units, 1), 1);
begin
  if p_user is null then return jsonb_build_object('allowed', false, 'reason', 'no_user'); end if;

  if exists (select 1 from public.admins where user_id = p_user) then
    insert into public.usage_events (user_id, kind, units, tier) values (p_user, p_kind, v_units, 'owner');
    return jsonb_build_object('allowed', true, 'tier', 'owner');
  end if;
  if exists (select 1 from public.blocked_users where user_id = p_user) then
    return jsonb_build_object('allowed', false, 'reason', 'blocked');
  end if;

  -- The workspace that pays for this user: an active plan first, then a running trial.
  select o.id,
         case when o.plan_status = 'active' then lower(coalesce(nullif(o.plan, ''), 'starter')) else 'trial' end,
         case when o.plan_status = 'active' then 'paid' else 'trial' end
    into v_org, v_plan, v_tier
    from public.org_members m join public.organizations o on o.id = m.org_id
   where m.user_id = p_user
     and (o.plan_status = 'active'
          or (o.plan_status = 'trial' and (o.trial_ends_at is null or o.trial_ends_at > now())))
   order by (o.plan_status = 'active') desc,
            case lower(coalesce(o.plan, '')) when 'custom' then 4 when 'agency' then 3 when 'pro' then 2 else 1 end desc,
            o.created_at
   limit 1;
  if v_org is null then return jsonb_build_object('allowed', false, 'reason', 'no_plan'); end if;

  select * into v_lim from public.plan_allowances where plan = v_plan and kind = p_kind;
  if not found then
    select * into v_lim from public.plan_allowances where plan = 'starter' and kind = p_kind;
    if not found then return jsonb_build_object('allowed', false, 'reason', 'unknown_kind', 'tier', v_tier, 'plan', v_plan); end if;
  end if;

  perform pg_advisory_xact_lock(hashtext(v_org::text || ':' || p_kind));

  select coalesce(sum(units), 0)::int into v_addon
    from public.org_addons
   where org_id = v_org and kind = p_kind and starts_at <= now() and expires_at > now();
  v_cap := v_lim.per_org_month + v_addon;

  select coalesce(sum(units), 0)::int into v_month
    from public.usage_events
   where org_id = v_org and kind = p_kind and tier <> 'owner' and created_at > now() - interval '30 days';
  select coalesce(sum(units), 0)::int into v_day
    from public.usage_events
   where user_id = p_user and kind = p_kind and tier <> 'owner' and created_at > now() - interval '24 hours';

  if v_month + v_units > v_cap then
    return jsonb_build_object('allowed', false, 'reason', 'month', 'tier', v_tier, 'plan', v_plan,
                              'remaining', greatest(v_cap - v_month, 0), 'addon_needed', v_cap = 0);
  end if;
  -- A pack bought on top of the plan also lifts the daily limit for that pack's size.
  if v_day + v_units > greatest(v_lim.per_user_day, least(v_addon, v_cap)) then
    return jsonb_build_object('allowed', false, 'reason', 'day', 'tier', v_tier, 'plan', v_plan,
                              'remaining', 0);
  end if;
  if v_lim.global_day is not null then
    select coalesce(sum(units), 0)::int into v_gday from public.usage_events
     where kind = p_kind and tier = v_tier and created_at > now() - interval '24 hours';
    if v_gday + v_units > v_lim.global_day then
      return jsonb_build_object('allowed', false, 'reason', 'busy', 'tier', v_tier, 'plan', v_plan, 'remaining', 0);
    end if;
  end if;

  insert into public.usage_events (user_id, org_id, kind, units, tier) values (p_user, v_org, p_kind, v_units, v_tier);
  return jsonb_build_object('allowed', true, 'tier', v_tier, 'plan', v_plan,
                            'remaining', greatest(v_cap - v_month - v_units, 0));
end $function$;

-- Only the server-side functions may count usage.
revoke all on function public.consume_quota(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.consume_quota(uuid, text, integer) to service_role;

-- What a workspace has used and what it is allowed, for the billing screen.
create or replace function public.nx_usage(p_org uuid)
returns table (kind text, used integer, allowance integer, addon integer)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select a.kind,
         coalesce((select sum(e.units) from usage_events e
                    where e.org_id = p_org and e.kind = a.kind and e.tier <> 'owner'
                      and e.created_at > now() - interval '30 days'), 0)::int,
         a.per_org_month,
         coalesce((select sum(d.units) from org_addons d
                    where d.org_id = p_org and d.kind = a.kind and d.starts_at <= now() and d.expires_at > now()), 0)::int
    from organizations o
    join plan_allowances a
      on a.plan = case when o.plan_status = 'active' then lower(coalesce(nullif(o.plan, ''), 'starter')) else 'trial' end
   where o.id = p_org
     and (is_super_admin() or p_org in (select get_user_org_ids()))
$function$;
revoke all on function public.nx_usage(uuid) from public, anon;
grant execute on function public.nx_usage(uuid) to authenticated;

-- Silah Tamkeen keeps the verified-contact allowance it had before this change.
insert into public.org_addons (org_id, kind, units, expires_at, note)
select 'b51c9408-8bd2-4d16-bc85-887e64a891d9', k.kind, k.units, '2027-12-31', 'Carried over from the earlier per-user limits'
  from (values ('verified_leads', 600), ('phone_reveals', 100)) k(kind, units)
 where exists (select 1 from public.organizations o where o.id = 'b51c9408-8bd2-4d16-bc85-887e64a891d9')
   and not exists (select 1 from public.org_addons a where a.org_id = 'b51c9408-8bd2-4d16-bc85-887e64a891d9' and a.kind = k.kind);
