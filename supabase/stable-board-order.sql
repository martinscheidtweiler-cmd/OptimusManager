alter table public.stable_board_items add column if not exists sort_order integer not null default 0;
create or replace function public.stable_board_reorder(p_ids uuid[]) returns void language plpgsql security invoker set search_path='' as $$
declare n integer; scope_count integer;
begin
 if not (public.optimus_is_manager_admin() or public.stable_board_is_planner()) then raise exception 'Access denied'; end if;
 if coalesce(cardinality(p_ids),0)=0 then return; end if;
 select count(*),count(distinct (day,person_id,published)) into n,scope_count from public.stable_board_items where id=any(p_ids) and (not published or public.optimus_is_manager_admin());
 if n<>cardinality(p_ids) or scope_count<>1 then raise exception 'Invalid reorder scope'; end if;
 update public.stable_board_items b set sort_order=u.pos from unnest(p_ids) with ordinality u(id,pos) where b.id=u.id;
end $$;
revoke all on function public.stable_board_reorder(uuid[]) from public,anon;
grant execute on function public.stable_board_reorder(uuid[]) to authenticated;
notify pgrst,'reload schema';