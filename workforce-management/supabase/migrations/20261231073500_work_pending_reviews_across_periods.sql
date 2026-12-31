-- Keep existing permissions, row locks and access checks. Refuse to patch a changed definition.
DO $$ BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.wm_decide_request(uuid,text,text)'::regprocedure) IS DISTINCT FROM '5d97708f62e15f93eaa8cdd02ad6823c' THEN
  RAISE EXCEPTION 'Unexpected wm_decide_request version';
 END IF;
END $$;
CREATE OR REPLACE FUNCTION public.wm_decide_request(p_request uuid, p_decision text, p_note text DEFAULT ''::text)
 RETURNS wm_requests
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_row public.wm_requests%rowtype; v_actor uuid:=auth.uid(); v_total numeric; v_used numeric; v_need numeric; v_policy public.wm_leave_policies%rowtype; v_day date; v_balances jsonb; v_item jsonb; v_from timestamptz; v_until timestamptz; v_year int;
begin
 if v_actor is null or p_decision not in ('approved','rejected') then raise exception '審核資料不正確'; end if;
 select * into v_row from public.wm_requests where id=p_request for update;
 if not found or not wm_private.can_manage(v_row.tenant_id) then raise exception '沒有審核權限'; end if;
 if not wm_private.can_approve_kind(v_row.tenant_id,v_row.member_id,v_row.kind) then raise exception '沒有此類申請的審核權限' using errcode='42501';end if;
 if v_row.status<>'pending' then raise exception '這筆申請已處理，不能重複審核'; end if;

 if v_row.kind='leave' and p_decision='approved' then
  select * into v_policy from public.wm_leave_policies
    where id=v_row.leave_policy_id and tenant_id=v_row.tenant_id;
  if not found then
   select * into v_policy from public.wm_leave_policies
    where tenant_id=v_row.tenant_id and leave_kind=v_row.leave_kind
    and effective_from<=(v_row.starts_at at time zone 'Asia/Taipei')::date
    order by effective_from desc limit 1;
  end if;
  if v_policy.id is not null and v_policy.balance_required then
   -- Serialize with new leave submission and entitlement modifications.
   perform 1 from public.wm_members where tenant_id=v_row.tenant_id and id=v_row.member_id for update;
   v_day:=(v_row.starts_at at time zone 'Asia/Taipei')::date;
   while (v_day::timestamp at time zone 'Asia/Taipei') < v_row.ends_at loop
    v_balances:=wm_private.leave_balance_core(v_row.tenant_id,v_row.member_id,v_day);
    select e into v_item from jsonb_array_elements(v_balances) e
     where e->>'kind'=v_row.leave_kind;
    if v_item is null then raise exception '找不到請假年度的有效額度規則';end if;
    if (v_item->>'granted_hours')::numeric+(v_item->>'carryover_hours')::numeric
     -(v_item->>'approved_hours')::numeric-(v_item->>'pending_hours')::numeric < -0.001
    then raise exception '假別可用額度不足（含待審預留時數）';end if;
    v_day:=(v_item->>'ends_before')::date;
   end loop;
  elsif v_policy.id is null then
   -- Without a policy, use only the overlap with each Taiwan calendar year.
   PERFORM 1 FROM public.wm_members WHERE tenant_id=v_row.tenant_id AND id=v_row.member_id FOR UPDATE;
   v_year:=extract(year from v_row.starts_at at time zone 'Asia/Taipei')::int;
   v_from:=make_timestamptz(v_year,1,1,0,0,0,'Asia/Taipei');
   WHILE v_from < v_row.ends_at LOOP
    v_until:=make_timestamptz(v_year+1,1,1,0,0,0,'Asia/Taipei');
    SELECT hours INTO v_total FROM public.wm_leave_entitlements
     WHERE tenant_id=v_row.tenant_id AND member_id=v_row.member_id
      AND year=v_year AND leave_kind=v_row.leave_kind FOR UPDATE;
    IF v_total IS NOT NULL THEN
     SELECT coalesce(sum(extract(epoch FROM (least(ends_at,v_until)-greatest(starts_at,v_from)))/3600),0)
      INTO v_used FROM public.wm_requests
      WHERE tenant_id=v_row.tenant_id AND member_id=v_row.member_id
       AND kind='leave' AND leave_kind=v_row.leave_kind AND status='approved'
       AND starts_at<v_until AND ends_at>v_from;
     v_need:=extract(epoch FROM (least(v_row.ends_at,v_until)-greatest(v_row.starts_at,v_from)))/3600;
     IF v_used+v_need>v_total THEN RAISE EXCEPTION '% 年假別可用時數不足',v_year; END IF;
    END IF;
    v_from:=v_until; v_year:=v_year+1;
   END LOOP;
  end if;
 end if;
 update public.wm_requests set status=p_decision,reviewer_id=v_actor,decided_at=clock_timestamp(),decision_note=left(coalesce(p_note,''),500) where id=p_request returning * into v_row;
 insert into public.wm_request_actions(tenant_id,request_id,actor_id,action,note) values(v_row.tenant_id,v_row.id,v_actor,p_decision,p_note);
 return v_row;
end $function$;
DO $$ BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.wm_list_leave_amendments(uuid)'::regprocedure) IS DISTINCT FROM '7412a4380c28f41e92f21409d0892d6c' THEN
  RAISE EXCEPTION 'Unexpected wm_list_leave_amendments version';
 END IF;
END $$;
CREATE OR REPLACE FUNCTION public.wm_list_leave_amendments(p_tenant uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF auth.uid() IS NULL OR wm_private.my_role(p_tenant) IS NULL
 THEN RAISE EXCEPTION '沒有查看此企業資料的權限' USING ERRCODE='42501'; END IF;
 RETURN COALESCE((
 SELECT jsonb_agg(to_jsonb(a) ||
  jsonb_build_object('completed_steps',(
   SELECT count(*) FROM public.wm_leave_amendment_steps s WHERE s.amendment_id=a.id)
  ) ORDER BY a.requested_at DESC)
 FROM (
   SELECT am.id,am.request_id,am.member_id,am.original_starts_at,am.original_ends_at,
    am.proposed_starts_at,am.proposed_ends_at,am.reason,am.status,am.requested_at,
    am.decided_at,am.decision_note,am.required_steps
   FROM public.wm_leave_amendments am
   WHERE am.tenant_id=p_tenant AND (wm_private.member_visible(p_tenant,am.member_id) or wm_private.can_approve_kind(p_tenant,am.member_id,'leave_amendment'))
   AND (am.status='pending' OR am.id IN (
     SELECT recent.id FROM public.wm_leave_amendments recent
     WHERE recent.tenant_id=p_tenant AND (wm_private.member_visible(p_tenant,recent.member_id)
       OR wm_private.can_approve_kind(p_tenant,recent.member_id,'leave_amendment'))
     ORDER BY recent.requested_at DESC,recent.id DESC LIMIT 200
   ))
   ORDER BY am.requested_at DESC,am.id DESC
 ) a),'[]'::jsonb);
END $function$;
DO $$ BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.wm_list_leave_cancellations(uuid)'::regprocedure) IS DISTINCT FROM 'f01ad3f3004b99547ba159c80e005861' THEN
  RAISE EXCEPTION 'Unexpected wm_list_leave_cancellations version';
 END IF;
END $$;
CREATE OR REPLACE FUNCTION public.wm_list_leave_cancellations(p_tenant uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_actor uuid:=auth.uid();v_result jsonb;
BEGIN
 IF v_actor IS NULL OR wm_private.my_role(p_tenant) IS NULL
 THEN RAISE EXCEPTION '無法查看此企業假勤取消紀錄' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(row) ORDER BY row.requested_at DESC),'[]'::jsonb)
 INTO v_result
 FROM (
  SELECT c.id,c.request_id,c.member_id,c.status,c.reason,
   c.requested_at,c.decided_at,c.decision_note,r.starts_at,r.ends_at,r.leave_kind
  FROM public.wm_leave_cancellations c
   JOIN public.wm_requests r ON r.id=c.request_id AND r.tenant_id=c.tenant_id
  WHERE c.tenant_id=p_tenant
   AND (wm_private.member_visible(p_tenant,c.member_id) or wm_private.can_approve_kind(p_tenant,c.member_id,'leave_cancellation'))
  AND (c.status='pending' OR c.id IN (
     SELECT recent.id FROM public.wm_leave_cancellations recent
     WHERE recent.tenant_id=p_tenant AND (wm_private.member_visible(p_tenant,recent.member_id)
       OR wm_private.can_approve_kind(p_tenant,recent.member_id,'leave_cancellation'))
     ORDER BY recent.requested_at DESC,recent.id DESC LIMIT 100
   ))
   ORDER BY c.requested_at DESC,c.id DESC
 ) row;
 RETURN v_result;
END $function$;

