-- Vendor clients cannot approve or feature their own products, or request more
-- than their delivered, unpaid earnings.
create or replace function public.guard_vendor_product_moderation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.is_admin() then return new; end if;
  if new.vendor_id <> (select auth.uid()) or not public.is_approved_vendor() then
    raise exception 'approved vendor access required';
  end if;
  if tg_op='INSERT' then
    if new.status not in ('draft','pending') or new.is_featured then
      raise exception 'new products must be submitted for admin review';
    end if;
    new.status := 'pending';
    new.is_featured := false;
  elsif new.status is distinct from old.status or new.is_featured is distinct from old.is_featured then
    raise exception 'product moderation fields are admin managed';
  end if;
  return new;
end
$$;
create trigger vendor_product_moderation_guard before insert or update on public.products
for each row execute function public.guard_vendor_product_moderation();

create or replace function public.request_vendor_payout(requested_amount numeric)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  vendor uuid := (select auth.uid());
  earned numeric(12,2);
  allocated numeric(12,2);
  payout_id uuid;
begin
  if vendor is null or not public.is_approved_vendor() then raise exception 'approved vendor access required'; end if;
  if requested_amount is null or requested_amount <= 0 then raise exception 'payout amount must be positive'; end if;
  select coalesce(sum(s.vendor_earning),0) into earned
  from public.suborders s where s.vendor_id=vendor and s.status='delivered';
  select coalesce(sum(p.amount),0) into allocated
  from public.payouts p where p.vendor_id=vendor and p.status in ('requested','approved','paid');
  if requested_amount > earned-allocated then raise exception 'requested amount exceeds available delivered earnings'; end if;
  insert into public.payouts(vendor_id,amount,status) values(vendor,requested_amount,'requested') returning id into payout_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
    values(vendor,'payout_requested','payout',payout_id,jsonb_build_object('amount',requested_amount));
  return payout_id;
end
$$;

create or replace function public.review_marketplace_product(product_id uuid, decision public.product_status, reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare product_row public.products%rowtype;
begin
  if not public.is_admin() then raise exception 'admin access required'; end if;
  if decision not in ('published','rejected') then raise exception 'invalid product review decision'; end if;
  if decision='rejected' and coalesce(trim(reason),'')='' then raise exception 'rejection reason required'; end if;
  select * into product_row from public.products where id=product_id for update;
  if not found then raise exception 'product not found'; end if;
  update public.products set status=decision,rejection_reason=reason,updated_at=now() where id=product_id;
  insert into public.notifications(user_id,kind,title,body)
    values(product_row.vendor_id,'product_review','Product '||decision::text,coalesce(reason,product_row.name));
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details)
    values((select auth.uid()),'product_'||decision::text,'product',product_id,jsonb_build_object('reason',reason));
end
$$;

-- Server-calculated COD checkout: validates prices and stock, splits into vendor
-- suborders, snapshots the delivery address, allocates commissions, then clears cart.
create or replace function public.place_cod_order(delivery_address_id uuid, coupon_code text default null, customer_message text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  customer uuid := (select auth.uid());
  cart_row public.carts%rowtype;
  address_row public.addresses%rowtype;
  item record;
  vendor_row record;
  parent_order_id uuid;
  child_order_id uuid;
  coupon_row public.coupons%rowtype;
  coupon_key uuid;
  subtotal_amount numeric(12,2) := 0;
  discount_amount numeric(12,2) := 0;
  shipping_amount numeric(12,2) := 0;
  tax_amount numeric(12,2) := 0;
  total_amount numeric(12,2) := 0;
  line_amount numeric(12,2);
  applied_rate numeric(5,2);
  order_number_value text;
begin
  if customer is null then raise exception 'sign in is required'; end if;
  select * into cart_row from public.carts where user_id=customer for update;
  if not found then raise exception 'cart is empty'; end if;
  select * into address_row from public.addresses where id=delivery_address_id and user_id=customer;
  if not found then raise exception 'choose one of your saved delivery addresses'; end if;
  if not exists(select 1 from public.cart_items where cart_id=cart_row.id) then raise exception 'cart is empty'; end if;

  for item in
    select ci.id as cart_item_id,ci.quantity,ci.product_id,ci.variant_id,p.vendor_id,p.category_id,p.name,p.sku,p.price,p.sale_price,p.status,p.stock_quantity as product_stock,v.sku as variant_sku,v.price_delta,v.stock_quantity as variant_stock,v.is_active as variant_active
    from public.cart_items ci join public.products p on p.id=ci.product_id
    left join public.product_variants v on v.id=ci.variant_id
    where ci.cart_id=cart_row.id
    for update of ci,p
  loop
    if item.status<>'published' then raise exception 'a cart product is no longer available'; end if;
    if item.variant_id is not null and (item.variant_active is distinct from true or item.variant_stock<item.quantity) then raise exception 'a selected product variant is out of stock'; end if;
    if item.variant_id is null and item.product_stock<item.quantity then raise exception 'a product is out of stock'; end if;
    line_amount:=round((coalesce(item.sale_price,item.price)+coalesce(item.price_delta,0))*item.quantity,2);
    subtotal_amount:=subtotal_amount+line_amount;
    if item.variant_id is null then
      update public.products set stock_quantity=stock_quantity-item.quantity,updated_at=now() where id=item.product_id and stock_quantity>=item.quantity;
    else
      update public.product_variants set stock_quantity=stock_quantity-item.quantity where id=item.variant_id and product_id=item.product_id and is_active and stock_quantity>=item.quantity;
    end if;
    if not found then raise exception 'inventory changed during checkout; review your cart'; end if;
  end loop;

  if coupon_code is not null and btrim(coupon_code)<>'' then
    select * into coupon_row from public.coupons where code=upper(btrim(coupon_code)) for update;
    if not found or not coupon_row.is_active or coupon_row.starts_at>now() or (coupon_row.expires_at is not null and coupon_row.expires_at<=now()) or (coupon_row.usage_limit is not null and coupon_row.used_count>=coupon_row.usage_limit) then
      raise exception 'coupon is invalid or expired';
    end if;
    if subtotal_amount<coupon_row.minimum_order then raise exception 'order does not meet the coupon minimum'; end if;
    if coupon_row.discount_type='percentage' then
      discount_amount:=round(subtotal_amount*coupon_row.discount_value/100,2);
      if coupon_row.maximum_discount is not null then discount_amount:=least(discount_amount,coupon_row.maximum_discount); end if;
    else
      discount_amount:=coupon_row.discount_value;
    end if;
    discount_amount:=least(subtotal_amount,discount_amount);
    coupon_key:=coupon_row.id;
  end if;
  -- Shipping/tax stay zero until the admin-configured calculation is implemented.
  total_amount:=greatest(0,subtotal_amount-discount_amount)+shipping_amount+tax_amount;
  insert into public.orders(customer_id,address_snapshot,subtotal,discount_total,shipping_total,tax_total,grand_total,coupon_id,status,payment_method,payment_status,customer_note)
    values(customer,to_jsonb(address_row),subtotal_amount,discount_amount,shipping_amount,tax_amount,total_amount,coupon_key,'pending','cod','pending',customer_message)
    returning id,order_number into parent_order_id,order_number_value;

  if coupon_key is not null then update public.coupons set used_count=used_count+1 where id=coupon_key; end if;

  for vendor_row in
    select p.vendor_id,
      sum(round((coalesce(p.sale_price,p.price)+coalesce(v.price_delta,0))*ci.quantity,2))::numeric(12,2) as vendor_subtotal,
      sum(round((coalesce(p.sale_price,p.price)+coalesce(v.price_delta,0))*ci.quantity*coalesce(cm.rate,10)/100,2))::numeric(12,2) as fee
    from public.cart_items ci join public.products p on p.id=ci.product_id
    left join public.product_variants v on v.id=ci.variant_id
    left join lateral (
      select c.rate from public.commissions c
      where (c.vendor_id=p.vendor_id or c.vendor_id is null) and (c.category_id=p.category_id or c.category_id is null)
      order by (c.vendor_id=p.vendor_id) desc,(c.category_id=p.category_id) desc,c.created_at desc limit 1
    ) cm on true
    where ci.cart_id=cart_row.id group by p.vendor_id
  loop
    insert into public.suborders(order_id,vendor_id,status,subtotal,commission_rate,commission_amount,vendor_earning)
      values(parent_order_id,vendor_row.vendor_id,'pending',vendor_row.vendor_subtotal,
        case when vendor_row.vendor_subtotal=0 then 0 else round(vendor_row.fee*100/vendor_row.vendor_subtotal,2) end,
        vendor_row.fee,greatest(0,vendor_row.vendor_subtotal-vendor_row.fee))
      returning id into child_order_id;
    for item in
      select ci.quantity,ci.product_id,ci.variant_id,p.name,p.sku,p.price,p.sale_price,v.sku as variant_sku,v.size,v.color,v.price_delta
      from public.cart_items ci join public.products p on p.id=ci.product_id left join public.product_variants v on v.id=ci.variant_id
      where ci.cart_id=cart_row.id and p.vendor_id=vendor_row.vendor_id
    loop
      line_amount:=round((coalesce(item.sale_price,item.price)+coalesce(item.price_delta,0))*item.quantity,2);
      insert into public.order_items(suborder_id,product_id,variant_id,product_name,sku,unit_price,quantity,line_total,attributes)
        values(child_order_id,item.product_id,item.variant_id,item.name,coalesce(item.variant_sku,item.sku),round(coalesce(item.sale_price,item.price)+coalesce(item.price_delta,0),2),item.quantity,line_amount,jsonb_build_object('size',item.size,'color',item.color));
    end loop;
    insert into public.notifications(user_id,kind,title,body) values(vendor_row.vendor_id,'new_order','New marketplace order',order_number_value);
  end loop;
  insert into public.payments(order_id,method,status,amount) values(parent_order_id,'cod','pending',total_amount);
  insert into public.notifications(user_id,kind,title,body) values(customer,'order_created','Order placed',order_number_value);
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details) values(customer,'cod_order_created','order',parent_order_id,jsonb_build_object('order_number',order_number_value,'grand_total',total_amount));
  delete from public.cart_items where cart_id=cart_row.id;
  return jsonb_build_object('order_id',parent_order_id,'order_number',order_number_value,'grand_total',total_amount);
end
$$;

create or replace function public.review_vendor_payout(payout_id uuid, decision text, review_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare payout_row public.payouts%rowtype;
begin
  if not public.is_admin() then raise exception 'admin access required'; end if;
  if decision not in ('approved','rejected') then raise exception 'invalid payout decision'; end if;
  select * into payout_row from public.payouts where id=payout_id for update;
  if not found or payout_row.status<>'requested' then raise exception 'payout request is not awaiting review'; end if;
  update public.payouts set status=decision,reviewed_by=(select auth.uid()),reviewed_at=now() where id=payout_id;
  insert into public.notifications(user_id,kind,title,body) values(payout_row.vendor_id,'payout_review','Payout request '||decision,coalesce(review_note,''));
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details) values((select auth.uid()),'payout_'||decision,'payout',payout_id,jsonb_build_object('note',review_note));
end
$$;

create or replace function public.record_vendor_payout_payment(payout_id uuid, payment_reference text)
returns void language plpgsql security definer set search_path = '' as $$
declare payout_row public.payouts%rowtype;
begin
  if not public.is_admin() then raise exception 'admin access required'; end if;
  if coalesce(trim(payment_reference),'')='' then raise exception 'payment reference is required'; end if;
  select * into payout_row from public.payouts where id=payout_id for update;
  if not found or payout_row.status<>'approved' then raise exception 'only approved payouts can be recorded as paid'; end if;
  update public.payouts set status='paid',payment_reference=trim(payment_reference),paid_at=now() where id=payout_id;
  insert into public.notifications(user_id,kind,title,body) values(payout_row.vendor_id,'payout_paid','Payout sent',trim(payment_reference));
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details) values((select auth.uid()),'payout_paid','payout',payout_id,jsonb_build_object('reference',trim(payment_reference),'amount',payout_row.amount));
end
$$;

revoke insert, update, delete on public.payouts from authenticated;
grant select on public.payouts to authenticated;
grant execute on function public.request_vendor_payout(numeric) to authenticated;
grant execute on function public.review_marketplace_product(uuid, public.product_status, text) to authenticated;
grant execute on function public.place_cod_order(uuid, text, text) to authenticated;
grant execute on function public.review_vendor_payout(uuid,text,text) to authenticated;
grant execute on function public.record_vendor_payout_payment(uuid,text) to authenticated;

