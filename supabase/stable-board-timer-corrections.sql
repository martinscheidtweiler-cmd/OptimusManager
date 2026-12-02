create or replace function public.stable_board_timer_action(p_id uuid,p_action text,p_remark text) returns void language plpgsql security definer set search_path='' as $$
declare task public.stable_board_items%rowtype; stamp timestamptz:=now();
begin
 if auth.uid() is null or not public.optimus_is_stable_staff() then raise exception 'Access denied'; end if;
 if char_length(coalesce(p_remark,''))>2000 then raise exception 'Remark too long'; end if;
 select * into task from public.stable_board_items where id=p_id and published and day=(now() at time zone 'Europe/Brussels')::date for update;
 if not found then raise exception 'No current activity'; end if;
 if p_action='resume' and task.state='done' and task.started_at is not null and task.finished_at is not null then
 update public.stable_board_items set state='started',started_at=stamp-greatest(task.finished_at-task.started_at,interval '0'),finished_at=null,remark=coalesce(p_remark,'') where id=p_id;
 elsif p_action='restart' then
 update public.stable_board_items set state='started',started_at=stamp,finished_at=null,remark=coalesce(p_remark,'') where id=p_id;
 elsif p_action='reset' then
 update public.stable_board_items set state='planned',started_at=null,finished_at=null,remark=coalesce(p_remark,'') where id=p_id;
 else raise exception 'Invalid timer action'; end if;
end $$;
revoke all on function public.stable_board_timer_action(uuid,text,text) from public,anon;
grant execute on function public.stable_board_timer_action(uuid,text,text) to authenticated;
notify pgrst,'reload schema';