create or replace function public.stable_board_approve_item(p_id uuid) returns void language plpgsql security invoker set search_path='' as $$
declare proposed public.stable_board_items%rowtype; existing public.stable_board_items%rowtype;
begin
 if auth.uid() is null or not public.optimus_is_manager_admin() then raise exception 'Access denied'; end if;
 select * into proposed from public.stable_board_items where id=p_id and not published for update;
 if not found then raise exception 'Proposal no longer exists'; end if;
 if proposed.day < (now() at time zone 'Europe/Brussels')::date then raise exception 'Cannot approve past activities'; end if;
 select * into existing from public.stable_board_items where horse_id=proposed.horse_id and day=proposed.day and activity=proposed.activity and published for update;
 if found then
  if existing.state <> 'planned' then raise exception 'Existing activity already started or completed'; end if;
  update public.stable_board_items set person_id=proposed.person_id,remark=case when proposed.remark='' then existing.remark else proposed.remark end where id=existing.id;
  delete from public.stable_board_items where id=proposed.id;
 else
  update public.stable_board_items set published=true where id=proposed.id;
 end if;
end $$;
revoke all on function public.stable_board_approve_item(uuid) from public,anon;
grant execute on function public.stable_board_approve_item(uuid) to authenticated;
notify pgrst,'reload schema';