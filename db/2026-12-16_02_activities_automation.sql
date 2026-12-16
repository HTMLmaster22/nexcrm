-- New tables for the sales workspace: activities (tasks, calls, meetings, notes, status changes),
-- automation rules, follow-up sequences. Nothing existing is changed.

create table if not exists public.activities (
  id            bigint generated always as identity primary key,
  org_id        uuid references public.organizations(id) on delete cascade,
  lead_id       bigint references public.leads(id) on delete cascade,
  type          text not null check (type in ('task','call','meeting','note','whatsapp','email','status','system')),
  title         text,
  body          text,
  due_at        timestamptz,
  done_at       timestamptz,
  outcome       text,
  assigned_to   uuid,
  assigned_name text,
  created_by    uuid default auth.uid(),
  created_name  text,
  source        text not null default 'user' check (source in ('user','automation','system')),
  rule_id       bigint,
  meta          jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);
create index if not exists activities_lead_time on public.activities (lead_id, created_at desc);
create index if not exists activities_org_open  on public.activities (org_id, due_at) where done_at is null and due_at is not null;
create index if not exists activities_org_time  on public.activities (org_id, created_at desc);
alter table public.activities enable row level security;
revoke all on public.activities from anon, authenticated;
grant select, insert, update, delete on public.activities to authenticated;
drop policy if exists activities_access on public.activities;
create policy activities_access on public.activities for all
  using      (is_super_admin() or org_id in (select get_user_org_ids()) or (org_id is null and created_by = auth.uid()))
  with check ((is_super_admin() or org_id in (select get_user_org_ids()) or (org_id is null and created_by = auth.uid()))
              and (lead_id is null or exists (select 1 from public.leads l where l.id = activities.lead_id and l.org_id is not distinct from activities.org_id)));

create or replace function public.nx_can_manage(p_org uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select is_super_admin() or exists (
    select 1 from org_members m where m.org_id = p_org and m.user_id = auth.uid() and m.role in ('admin','manager'))
$$;
revoke all on function public.nx_can_manage(uuid) from public, anon;
grant execute on function public.nx_can_manage(uuid) to authenticated;

create table if not exists public.automation_rules (
  id          bigint generated always as identity primary key,
  org_id      uuid not null references public.organizations(id) on delete cascade,
  name        text not null,
  enabled     boolean not null default true,
  trigger     text not null check (trigger in ('lead_created','status_changed','no_activity','sequence')),
  config      jsonb not null default '{}'::jsonb,
  actions     jsonb not null default '[]'::jsonb,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  last_run_at timestamptz,
  run_count   integer not null default 0,
  last_error  text
);
create index if not exists automation_rules_org on public.automation_rules (org_id) where enabled;
alter table public.automation_rules enable row level security;
revoke all on public.automation_rules from anon, authenticated;
grant select, insert, update, delete on public.automation_rules to authenticated;
drop policy if exists automation_rules_read on public.automation_rules;
create policy automation_rules_read on public.automation_rules for select
  using (is_super_admin() or org_id in (select get_user_org_ids()));
drop policy if exists automation_rules_insert on public.automation_rules;
create policy automation_rules_insert on public.automation_rules for insert with check (nx_can_manage(org_id));
drop policy if exists automation_rules_update on public.automation_rules;
create policy automation_rules_update on public.automation_rules for update using (nx_can_manage(org_id)) with check (nx_can_manage(org_id));
drop policy if exists automation_rules_delete on public.automation_rules;
create policy automation_rules_delete on public.automation_rules for delete using (nx_can_manage(org_id));

create table if not exists public.automation_log (
  id         bigint generated always as identity primary key,
  rule_id    bigint not null references public.automation_rules(id) on delete cascade,
  org_id     uuid not null,
  lead_id    bigint not null,
  step       text not null default '',
  created_at timestamptz not null default now(),
  unique (rule_id, lead_id, step)
);
create index if not exists automation_log_org_time on public.automation_log (org_id, created_at desc);
alter table public.automation_log enable row level security;
revoke all on public.automation_log from anon, authenticated;
grant select on public.automation_log to authenticated;
drop policy if exists automation_log_read on public.automation_log;
create policy automation_log_read on public.automation_log for select
  using (is_super_admin() or org_id in (select get_user_org_ids()));

create table if not exists public.sequence_enrollments (
  id          bigint generated always as identity primary key,
  rule_id     bigint not null references public.automation_rules(id) on delete cascade,
  org_id      uuid not null,
  lead_id     bigint not null references public.leads(id) on delete cascade,
  started_at  timestamptz not null default now(),
  stopped_at  timestamptz,
  stop_reason text,
  unique (rule_id, lead_id)
);
create index if not exists sequence_enrollments_open on public.sequence_enrollments (rule_id) where stopped_at is null;
alter table public.sequence_enrollments enable row level security;
revoke all on public.sequence_enrollments from anon, authenticated;
grant select, insert, update, delete on public.sequence_enrollments to authenticated;
drop policy if exists sequence_enrollments_access on public.sequence_enrollments;
create policy sequence_enrollments_access on public.sequence_enrollments for all
  using      (is_super_admin() or org_id in (select get_user_org_ids()))
  with check ((is_super_admin() or org_id in (select get_user_org_ids()))
              and exists (select 1 from public.leads l where l.id = sequence_enrollments.lead_id and l.org_id = sequence_enrollments.org_id)
              and exists (select 1 from public.automation_rules r where r.id = sequence_enrollments.rule_id and r.org_id = sequence_enrollments.org_id and r.trigger = 'sequence'));

-- ── Engine ────────────────────────────────────────────────────────────────
create or replace function public.nx_fill(p_text text, p_name text, p_company text)
returns text language sql immutable set search_path to 'public' as $$
  select replace(replace(coalesce(p_text, ''), '{name}', coalesce(p_name, '')), '{company}', coalesce(p_company, ''))
$$;

create or replace function public.nx_apply_actions(p_rule bigint, p_lead bigint, p_actions jsonb, p_step text)
returns integer
language plpgsql security definer set search_path to 'public' as $function$
declare
  r public.automation_rules; l public.leads; a jsonb; v_n int; v_done int := 0;
  v_uid uuid; v_uname text; v_type text;
begin
  select * into r from automation_rules where id = p_rule;
  select * into l from leads where id = p_lead;
  if r.id is null or l.id is null or l.org_id is distinct from r.org_id then return 0; end if;

  insert into automation_log (rule_id, org_id, lead_id, step) values (r.id, r.org_id, l.id, coalesce(p_step, ''))
  on conflict (rule_id, lead_id, step) do nothing;
  get diagnostics v_n = row_count;
  if v_n = 0 then return 0; end if;

  for a in select * from jsonb_array_elements(coalesce(p_actions, '[]'::jsonb)) loop
    if a->>'do' = 'task' then
      v_uid := null; v_uname := null;
      if coalesce(a->>'assign', 'owner') = 'owner' and coalesce(l.assigned, '') <> '' then
        select p.id, coalesce(p.full_name, p.email) into v_uid, v_uname
          from profiles p join org_members m on m.user_id = p.id
         where m.org_id = r.org_id and (p.full_name = l.assigned or p.email = l.assigned) limit 1;
      end if;
      if v_uid is null then
        select p.id, coalesce(p.full_name, p.email) into v_uid, v_uname from profiles p where p.id = r.created_by;
      end if;
      v_type := case when a->>'type' in ('call','meeting','whatsapp','email','task') then a->>'type' else 'task' end;
      if v_type in ('call','whatsapp') and coalesce(btrim(l.phone), '') in ('', '-', '—') then continue; end if;
      if v_type = 'email' and coalesce(btrim(l.email), '') = '' then continue; end if;
      insert into activities (org_id, lead_id, type, title, due_at, assigned_to, assigned_name, created_by, created_name, source, rule_id)
      values (r.org_id, l.id, v_type, nullif(nx_fill(a->>'title', l.name, l.company), ''),
              now() + make_interval(days => least(greatest(coalesce((a->>'due_days')::int, 0), 0), 365)),
              v_uid, v_uname, r.created_by, r.name, 'automation', r.id);
      v_done := v_done + 1;
    elsif a->>'do' = 'status' and coalesce(a->>'to', '') in ('New','In Progress','Qualified','Converted','Unqualified') then
      if l.status is distinct from a->>'to' then
        insert into activities (org_id, lead_id, type, title, done_at, created_by, created_name, source, rule_id, meta)
        values (r.org_id, l.id, 'status', null, now(), r.created_by, r.name, 'automation', r.id,
                jsonb_build_object('from', l.status, 'to', a->>'to'));
        update leads set status = a->>'to' where id = l.id;
        l.status := a->>'to';
        v_done := v_done + 1;
      end if;
    elsif a->>'do' = 'assign' and coalesce(a->>'to', '') <> '' then
      update leads set assigned = a->>'to' where id = l.id;
      l.assigned := a->>'to';
      v_done := v_done + 1;
    elsif a->>'do' = 'note' and coalesce(a->>'text', '') <> '' then
      insert into activities (org_id, lead_id, type, body, done_at, created_by, created_name, source, rule_id)
      values (r.org_id, l.id, 'note', nx_fill(a->>'text', l.name, l.company), now(), r.created_by, r.name, 'automation', r.id);
      v_done := v_done + 1;
    end if;
  end loop;

  update automation_rules set run_count = run_count + 1, last_run_at = now(), last_error = null where id = r.id;
  return v_done;
end $function$;

create or replace function public.nx_automation_tick(p_org uuid default null)
returns integer
language plpgsql security definer set search_path to 'public' as $function$
declare
  r public.automation_rules; rec record; st jsonb; v_total int := 0;
  v_days int; v_statuses text[]; v_stop text[]; v_open int; v_cap int;
begin
  for r in select * from automation_rules where enabled and (p_org is null or org_id = p_org) order by id loop
    begin
      v_cap := least(greatest(coalesce((r.config->>'max_open')::int, case when r.trigger = 'no_activity' then 50 else 100 end), 1), 500);
      select count(*) into v_open from activities where rule_id = r.id and done_at is null and due_at is not null;
      if r.trigger = 'lead_created' then
        for rec in
          select l.id from leads l
           where l.org_id = r.org_id and l.created_at > r.created_at
             and (coalesce(r.config->>'source', '') = '' or l.source = r.config->>'source')
             and not exists (select 1 from automation_log g where g.rule_id = r.id and g.lead_id = l.id and g.step = 'created')
           order by l.id limit least(200, greatest(v_cap - v_open, 0))
        loop
          v_total := v_total + nx_apply_actions(r.id, rec.id, r.actions, 'created');
        end loop;

      elsif r.trigger = 'status_changed' then
        for rec in
          select a.id as act_id, a.lead_id from activities a join leads l on l.id = a.lead_id
           where a.org_id = r.org_id and a.type = 'status' and a.source <> 'automation' and a.created_at > r.created_at
             and (coalesce(r.config->>'to', '') = '' or a.meta->>'to' = r.config->>'to')
             and l.status = a.meta->>'to' and l.org_id = r.org_id
             and not exists (select 1 from automation_log g where g.rule_id = r.id and g.lead_id = a.lead_id and g.step = 'status:' || a.id)
           order by a.id limit 200
        loop
          v_total := v_total + nx_apply_actions(r.id, rec.lead_id, r.actions, 'status:' || rec.act_id);
        end loop;

      elsif r.trigger = 'no_activity' then
        v_days := least(greatest(coalesce((r.config->>'days')::int, 7), 1), 365);
        select coalesce(array_agg(x), array['New','In Progress']) into v_statuses
          from jsonb_array_elements_text(coalesce(r.config->'statuses', '[]'::jsonb)) x;
        if array_length(v_statuses, 1) is null then v_statuses := array['New','In Progress']; end if;
        for rec in
          select l.id, t.last_touch
            from leads l
            cross join lateral (
              select greatest(l.created_at,
                              coalesce((select max(a.created_at) from activities a where a.lead_id = l.id and a.source = 'user'), l.created_at),
                              coalesce((select max(a.done_at) from activities a where a.lead_id = l.id), l.created_at)) as last_touch) t
           where l.org_id = r.org_id and l.status = any (v_statuses)
             and t.last_touch < now() - make_interval(days => v_days)
             and not exists (select 1 from activities a where a.lead_id = l.id and a.done_at is null and a.due_at is not null)
             and not exists (select 1 from automation_log g where g.rule_id = r.id and g.lead_id = l.id and g.step = 'idle:' || to_char(t.last_touch, 'YYYYMMDD'))
           order by t.last_touch desc
           limit greatest(v_cap - v_open, 0)
        loop
          v_total := v_total + nx_apply_actions(r.id, rec.id, r.actions, 'idle:' || to_char(rec.last_touch, 'YYYYMMDD'));
        end loop;

      elsif r.trigger = 'sequence' then
        select coalesce(array_agg(x), array['Qualified','Converted','Unqualified']) into v_stop
          from jsonb_array_elements_text(coalesce(r.config->'stop_statuses', '[]'::jsonb)) x;
        if array_length(v_stop, 1) is null then v_stop := array['Qualified','Converted','Unqualified']; end if;

        if coalesce((r.config->>'auto')::boolean, false) then
          insert into sequence_enrollments (rule_id, org_id, lead_id, started_at)
          select r.id, r.org_id, l.id, l.created_at from leads l
           where l.org_id = r.org_id and l.created_at > r.created_at and not (l.status = any (v_stop))
          on conflict (rule_id, lead_id) do nothing;
        end if;

        update sequence_enrollments e set stopped_at = now(), stop_reason = 'status'
          from leads l
         where e.rule_id = r.id and e.stopped_at is null and l.id = e.lead_id and l.status = any (v_stop);
        update sequence_enrollments e set stopped_at = now(), stop_reason = 'answered'
         where e.rule_id = r.id and e.stopped_at is null
           and exists (select 1 from activities a
                        where a.lead_id = e.lead_id and a.outcome in ('reached','replied','booked')
                          and coalesce(a.done_at, a.created_at) > e.started_at);

        for st in select * from jsonb_array_elements(coalesce(r.config->'steps', '[]'::jsonb)) loop
          select count(*) into v_open from activities where rule_id = r.id and done_at is null and due_at is not null;
          for rec in
            select e.lead_id from sequence_enrollments e join leads l on l.id = e.lead_id and l.org_id = r.org_id
             where e.rule_id = r.id and e.stopped_at is null
               and e.started_at + make_interval(days => least(greatest(coalesce((st->>'day')::int, 1), 0), 365)) <= now()
               and not exists (select 1 from automation_log g where g.rule_id = r.id and g.lead_id = e.lead_id and g.step = 'seq:' || (st->>'day'))
             order by e.id limit least(200, greatest(v_cap - v_open, 0))
          loop
            v_total := v_total + nx_apply_actions(r.id, rec.lead_id,
              jsonb_build_array(jsonb_build_object('do', 'task', 'type', coalesce(st->>'type', 'call'),
                                                   'title', coalesce(st->>'title', ''), 'due_days', 0, 'assign', 'owner')),
              'seq:' || (st->>'day'));
          end loop;
        end loop;
      end if;
    exception when others then
      update automation_rules set last_error = left(sqlerrm, 300) where id = r.id;
    end;
  end loop;
  return v_total;
end $function$;

revoke all on function public.nx_apply_actions(bigint, bigint, jsonb, text) from public, anon, authenticated;
revoke all on function public.nx_automation_tick(uuid) from public, anon, authenticated;

-- The app calls this right after a lead is added or moved, so rules feel instant.
create or replace function public.nx_automation_run(p_org uuid)
returns integer
language plpgsql security definer set search_path to 'public' as $function$
begin
  if p_org is null or not (is_super_admin() or p_org in (select get_user_org_ids())) then return 0; end if;
  return nx_automation_tick(p_org);
end $function$;
revoke all on function public.nx_automation_run(uuid) from public, anon;
grant execute on function public.nx_automation_run(uuid) to authenticated;
