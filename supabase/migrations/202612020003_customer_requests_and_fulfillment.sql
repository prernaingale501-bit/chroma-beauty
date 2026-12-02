create table public.cancellation_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  customer_id uuid not null references public.profiles(id),
  reason text not null,
  status text not null default 'requested' check (status in ('requested','approved','rejected')),
  review_note text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.cancellation_requests enable row level security;
create policy "customers read own cancellation requests" on public.cancellation_requests for select using (customer_id=(select auth.uid()) or public.is_admin());
create policy "admin manages cancellation requests" on public.cancellation_requests for all using (public.is_admin()) with check (public.is_admin());

create or replace function public.request_order_cancellation(target_order_id uuid, cancellation_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare order_row public.orders%rowtype; request_id uuid;
begin
  if (select auth.uid()) is null then raise exception 'sign in is required'; end if;
  if coalesce(trim(cancellation_reason),'')='' then raise exception 'cancellation reason is required'; end if;
  select * into order_row from public.orders where id=target_order_id and customer_id=(select auth.uid()) for update;
  if not found then raise exception 'order not found'; end if;
  if order_row.status not in ('pending','confirmed') then raise exception 'this order is no longer eligible for cancellation'; end if;
  if exists(select 1 from public.cancellation_requests where order_id=target_order_id and status='requested') then raise exception 'a cancellation request is already open'; end if;
  insert into public.cancellation_requests(order_id,customer_id,reason) values(target_order_id,(select auth.uid()),cancellation_reason) returning id into request_id;
  insert into public.notifications(user_id,kind,title,body) select id,'cancellation_request','Customer cancellation request',order_row.order_number from public.profiles where role='admin' and is_active;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details) values((select auth.uid()),'cancellation_requested','order',target_order_id,jsonb_build_object('reason',cancellation_reason));
  return request_id;
end
$$;
create policy "customers cannot create cancellation rows directly" on public.cancellation_requests for insert with check (false);
grant execute on function public.request_order_cancellation(uuid,text) to authenticated;

-- A return must refer to an item in the signed-in customer's delivered order.
drop policy if exists "customers request own returns" on public.returns;
create policy "customers request own returns" on public.returns for insert with check (
  customer_id=(select auth.uid()) and exists(
    select 1 from public.order_items i
    join public.suborders s on s.id=i.suborder_id
    join public.orders o on o.id=s.order_id
    where i.id=order_item_id and o.customer_id=(select auth.uid()) and s.status='delivered'
  )
);

create or replace function public.request_item_return(target_order_item uuid, return_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare request_id uuid; customer uuid := (select auth.uid());
begin
  if customer is null then raise exception 'sign in is required'; end if;
  if coalesce(trim(return_reason),'')='' then raise exception 'return reason is required'; end if;
  if not exists(
    select 1 from public.order_items i join public.suborders s on s.id=i.suborder_id join public.orders o on o.id=s.order_id
    where i.id=target_order_item and o.customer_id=customer and s.status='delivered'
  ) then raise exception 'only items in your delivered orders can be returned'; end if;
  if exists(select 1 from public.returns where order_item_id=target_order_item and status not in ('rejected')) then raise exception 'a return is already open for this item'; end if;
  insert into public.returns(order_item_id,customer_id,reason) values(target_order_item,customer,return_reason) returning id into request_id;
  insert into public.notifications(user_id,kind,title,body) select id,'return_request','Customer return request',target_order_item::text from public.profiles where role='admin' and is_active;
  return request_id;
end
$$;
revoke insert on public.returns from authenticated;
grant execute on function public.request_item_return(uuid,text) to authenticated;

create or replace function public.update_suborder_fulfillment(target_suborder uuid, next_status public.order_status, carrier text default null, tracking text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare suborder_row public.suborders%rowtype; parent_id uuid;
begin
  if not public.is_approved_vendor() then raise exception 'approved vendor access required'; end if;
  select * into suborder_row from public.suborders where id=target_suborder and vendor_id=(select auth.uid()) for update;
  if not found then raise exception 'suborder not found'; end if;
  if not ((suborder_row.status='pending' and next_status='confirmed') or
          (suborder_row.status='confirmed' and next_status='processing') or
          (suborder_row.status='processing' and next_status='shipped') or
          (suborder_row.status='shipped' and next_status='delivered')) then
    raise exception 'invalid fulfillment status transition';
  end if;
  if next_status='shipped' and coalesce(trim(tracking),'')='' then raise exception 'tracking number is required before shipping'; end if;
  update public.suborders set status=next_status,shipping_provider=coalesce(carrier,shipping_provider),tracking_number=coalesce(tracking,tracking_number),updated_at=now() where id=target_suborder returning order_id into parent_id;
  insert into public.shipping_records(suborder_id,provider,tracking_number,status,shipped_at,delivered_at)
    values(target_suborder,carrier,tracking,next_status::text,case when next_status='shipped' then now() end,case when next_status='delivered' then now() end);
  update public.orders set status=case
    when not exists(select 1 from public.suborders where order_id=parent_id and status<>'delivered') then 'delivered'::public.order_status
    when exists(select 1 from public.suborders where order_id=parent_id and status='shipped') then 'shipped'::public.order_status
    when exists(select 1 from public.suborders where order_id=parent_id and status in ('confirmed','processing')) then 'processing'::public.order_status
    else status end,updated_at=now() where id=parent_id;
  insert into public.notifications(user_id,kind,title,body) select customer_id,'order_status','Order status updated',next_status::text from public.orders where id=parent_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details) values((select auth.uid()),'suborder_status_'||next_status::text,'suborder',target_suborder,jsonb_build_object('carrier',carrier,'tracking',tracking));
end
$$;
grant execute on function public.update_suborder_fulfillment(uuid,public.order_status,text,text) to authenticated;

create or replace function public.set_customer_active(target_customer uuid, active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin access required'; end if;
  update public.profiles set is_active=active,updated_at=now() where id=target_customer and role='customer';
  if not found then raise exception 'customer profile not found'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details) values((select auth.uid()),case when active then 'customer_activated' else 'customer_deactivated' end,'profile',target_customer,jsonb_build_object('is_active',active));
end
$$;

create or replace function public.set_vendor_account_status(target_vendor uuid, active boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare app public.vendor_applications%rowtype;
begin
  if not public.is_admin() then raise exception 'admin access required'; end if;
  select * into app from public.vendor_applications where user_id=target_vendor for update;
  if not found or app.status not in ('approved','suspended') then raise exception 'vendor is not approved'; end if;
  update public.vendor_applications set status=case when active then 'approved'::public.vendor_status else 'suspended'::public.vendor_status end,updated_at=now(),reviewed_by=(select auth.uid()),reviewed_at=now() where user_id=target_vendor;
  update public.profiles set is_active=active,role='vendor',updated_at=now() where id=target_vendor;
  insert into public.notifications(user_id,kind,title,body) values(target_vendor,'vendor_account',case when active then 'Vendor account reactivated' else 'Vendor account suspended' end,'Contact marketplace support if you need help.');
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details) values((select auth.uid()),case when active then 'vendor_reactivated' else 'vendor_suspended' end,'profile',target_vendor,'{}'::jsonb);
end
$$;
grant execute on function public.set_customer_active(uuid,boolean) to authenticated;
grant execute on function public.set_vendor_account_status(uuid,boolean) to authenticated;

create policy "admin manages public catalog media" on storage.objects for all to authenticated
  using (public.is_admin() and bucket_id in ('product-media','store-media'))
  with check (public.is_admin() and bucket_id in ('product-media','store-media'));

