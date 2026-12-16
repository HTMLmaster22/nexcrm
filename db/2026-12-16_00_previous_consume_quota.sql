-- The consume_quota function as it was before 2026-12-16 (per-user limits from usage_limits). Kept for rollback.
CREATE OR REPLACE FUNCTION public.consume_quota(p_user uuid, p_kind text, p_units integer DEFAULT 1)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_tier text; v_lim public.usage_limits; v_day int; v_month int; v_gday int;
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
  select case
           when bool_or(o.plan_status = 'active') then 'paid'
           when bool_or(o.plan_status = 'trial' and (o.trial_ends_at is null or o.trial_ends_at > now())) then 'trial'
         end
    into v_tier
    from public.org_members m join public.organizations o on o.id = m.org_id
   where m.user_id = p_user;
  if v_tier is null then return jsonb_build_object('allowed', false, 'reason', 'no_plan'); end if;

  select * into v_lim from public.usage_limits where kind = p_kind and tier = v_tier;
  if not found then return jsonb_build_object('allowed', false, 'reason', 'unknown_kind', 'tier', v_tier); end if;

  perform pg_advisory_xact_lock(hashtext(p_user::text || ':' || p_kind));
  select coalesce(sum(units) filter (where created_at > now() - interval '24 hours'), 0)::int, coalesce(sum(units), 0)::int
    into v_day, v_month
    from public.usage_events
   where user_id = p_user and kind = p_kind and created_at > now() - interval '30 days';

  if v_day + v_units > v_lim.per_user_day then
    return jsonb_build_object('allowed', false, 'reason', 'day', 'tier', v_tier, 'remaining', greatest(least(v_lim.per_user_day - v_day, v_lim.per_user_month - v_month), 0));
  end if;
  if v_month + v_units > v_lim.per_user_month then
    return jsonb_build_object('allowed', false, 'reason', 'month', 'tier', v_tier, 'remaining', greatest(v_lim.per_user_month - v_month, 0));
  end if;
  if v_lim.global_day is not null then
    select coalesce(sum(units), 0)::int into v_gday from public.usage_events
     where kind = p_kind and tier = v_tier and created_at > now() - interval '24 hours';
    if v_gday + v_units > v_lim.global_day then
      return jsonb_build_object('allowed', false, 'reason', 'busy', 'tier', v_tier, 'remaining', 0);
    end if;
  end if;

  insert into public.usage_events (user_id, kind, units, tier) values (p_user, p_kind, v_units, v_tier);
  return jsonb_build_object('allowed', true, 'tier', v_tier,
    'remaining', least(v_lim.per_user_day - v_day - v_units, v_lim.per_user_month - v_month - v_units));
end $function$
;
