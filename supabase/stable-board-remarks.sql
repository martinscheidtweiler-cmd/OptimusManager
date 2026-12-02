alter table public.stable_board_items add column if not exists remark text not null default '' check (char_length(remark)<=2000);
create or replace function public.stable_board_set_remark(p_id uuid,p_remark text) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.optimus_is_stable_staff() then raise exception 'Access denied'; end if;
 if char_length(coalesce(p_remark,''))>2000 then raise exception 'Remark too long'; end if;
 update public.stable_board_items set remark=coalesce(p_remark,'') where id=p_id and (public.optimus_is_manager_admin() or (not published and public.stable_board_is_planner()) or (published and day=(now() at time zone 'Europe/Brussels')::date));
 if not found then raise exception 'Activity unavailable'; end if;
end $$;
revoke all on function public.stable_board_set_remark(uuid,text) from public,anon;
grant execute on function public.stable_board_set_remark(uuid,text) to authenticated;
notify pgrst,'reload schema';