create or replace function public.stable_board_is_planner() returns boolean language sql stable security definer set search_path='' as $$ select auth.uid() is not null and exists(select 1 from public.optimus_task_people p where p.user_id=auth.uid() and p.active and p.role='planner') $$;
revoke all on function public.stable_board_is_planner() from public,anon;
grant execute on function public.stable_board_is_planner() to authenticated;
-- Stable board: isolated planning records, no changes to legacy riding plans.
create table public.stable_board_items (
 id uuid primary key default gen_random_uuid(),
 horse_id uuid not null references public.horses(id),
 day date not null,
 activity text not null check(activity in ('Walker','Flatwork','Jumping','Lunging','Field','Paddock','Hack','Handwalk','Competition','Vet','Farrier','Rest','Other')),
 person_id uuid references public.staff(id),
 published boolean not null default false,
 state text not null default 'planned' check(state in ('planned','started','done')),
 started_at timestamptz, finished_at timestamptz,
 unique nulls not distinct(horse_id,day,activity,published),
 check(published or state='planned')
);
alter table public.stable_board_items enable row level security;
revoke all on public.stable_board_items from public,anon,authenticated;
grant select,insert,update,delete on public.stable_board_items to authenticated;
create policy board_read on public.stable_board_items for select to authenticated using (public.optimus_is_stable_staff() and (published or public.optimus_is_manager_admin() or public.stable_board_is_planner()));
create policy board_admin on public.stable_board_items for all to authenticated using(public.optimus_is_manager_admin()) with check(public.optimus_is_manager_admin());
create policy board_draft on public.stable_board_items for all to authenticated using(not published and public.stable_board_is_planner()) with check(not published and public.stable_board_is_planner());
create or replace function public.stable_board_staff() returns table(id uuid,name text,role text) language sql stable security definer set search_path='' as $$ select s.id,s.name,s.role from public.staff s where s.active and public.optimus_is_stable_staff() order by s.name $$;
revoke all on function public.stable_board_staff() from public,anon;
grant execute on function public.stable_board_staff() to authenticated;
create or replace function public.stable_board_progress(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.optimus_is_stable_staff() then raise exception 'Access denied'; end if;
 update public.stable_board_items set state=case state when 'planned' then 'started' when 'started' then 'done' else 'done' end,
 started_at=coalesce(started_at,now()), finished_at=case when state='started' then now() else finished_at end
 where id=p_id and published and day=(now() at time zone 'Europe/Brussels')::date and state<>'done';
 if not found then raise exception 'No current activity'; end if;
end $$;
revoke all on function public.stable_board_progress(uuid) from public,anon;
grant execute on function public.stable_board_progress(uuid) to authenticated;
create or replace function public.stable_board_publish(p_week date) returns void language plpgsql security invoker set search_path='' as $$
begin
 if not public.optimus_is_manager_admin() then raise exception 'Access denied'; end if;
 if p_week <= (now() at time zone 'Europe/Brussels')::date then raise exception 'Only future weeks can be published'; end if;
 if not exists(select 1 from public.stable_board_items where day between p_week and p_week+6 and not published) then raise exception 'No draft'; end if;
 delete from public.stable_board_items where day between p_week and p_week+6 and published and state='planned';
 update public.stable_board_items set published=true where day between p_week and p_week+6 and not published;
end $$;
revoke all on function public.stable_board_publish(date) from public,anon;
grant execute on function public.stable_board_publish(date) to authenticated;
notify pgrst,'reload schema';