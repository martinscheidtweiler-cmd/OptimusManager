alter table public.horses add column if not exists planning_sort_order integer not null default 0;
create or replace function public.stable_board_reorder_horses(p_ids uuid[]) returns void language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null or not public.optimus_is_manager_admin() then raise exception 'Access denied'; end if;
 if cardinality(p_ids) is null or cardinality(p_ids)=0 then return; end if;
 if (select count(*) from public.horses where id=any(p_ids))<>cardinality(p_ids) then raise exception 'Invalid horse list'; end if;
 update public.horses h set planning_sort_order=u.pos::integer from unnest(p_ids) with ordinality u(id,pos) where h.id=u.id;
end $$;
revoke all on function public.stable_board_reorder_horses(uuid[]) from public,anon;
grant execute on function public.stable_board_reorder_horses(uuid[]) to authenticated;
notify pgrst,'reload schema';