-- Chroma marketplace foundation. Apply with `supabase db push` after linking a project.
create extension if not exists pgcrypto;

create type public.app_role as enum ('customer', 'vendor', 'admin');
create type public.vendor_status as enum ('pending', 'needs_info', 'approved', 'rejected', 'suspended');
create type public.product_status as enum ('draft', 'pending', 'published', 'rejected', 'archived');
create type public.order_status as enum ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'returned', 'refunded');
create type public.payment_status as enum ('pending', 'authorized', 'paid', 'failed', 'refunded');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null default 'customer',
  full_name text not null default '',
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.vendor_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  status public.vendor_status not null default 'pending',
  full_name text not null,
  email text not null,
  phone text not null,
  business_name text not null,
  store_name text not null,
  description text not null default '',
  business_category text not null,
  address text not null,
  city text not null,
  state text not null,
  postal_code text not null,
  country text not null,
  gst_number text,
  pan_number text,
  bank_details jsonb not null default '{}'::jsonb,
  logo_path text,
  banner_path text,
  review_reason text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.vendor_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.vendor_applications(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  document_type text not null,
  storage_path text not null,
  created_at timestamptz not null default now(),
  unique(application_id, storage_path)
);

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null unique references public.profiles(id) on delete cascade,
  name text not null,
  slug text not null unique,
  description text not null default '',
  logo_path text,
  banner_path text,
  email text,
  phone text,
  address jsonb not null default '{}'::jsonb,
  is_open boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories(id) on delete set null,
  name text not null,
  slug text not null unique,
  description text not null default '',
  image_path text,
  display_order integer not null default 0,
  is_visible boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text not null default '',
  logo_path text,
  is_featured boolean not null default false,
  created_at timestamptz not null default now()
);
insert into public.categories(name,slug,display_order) values
  ('Men','men',1),('Women','women',2),('Kids','kids',3),('Clothing','clothing',4),
  ('Footwear','footwear',5),('Beauty','beauty',6),('Jewellery','jewellery',7),
  ('Accessories','accessories',8),('Ethnic Wear','ethnic-wear',9),('Western Wear','western-wear',10)
on conflict(slug) do update set display_order=excluded.display_order, is_visible=true;

create table public.products (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.profiles(id),
  category_id uuid references public.categories(id) on delete set null,
  brand_id uuid references public.brands(id) on delete set null,
  name text not null,
  slug text not null unique,
  description text not null default '',
  specifications jsonb not null default '{}'::jsonb,
  sku text not null,
  price numeric(12,2) not null check (price >= 0),
  sale_price numeric(12,2) check (sale_price is null or (sale_price >= 0 and sale_price <= price)),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  status public.product_status not null default 'pending',
  rejection_reason text,
  is_featured boolean not null default false,
  rating numeric(3,2) not null default 0 check (rating between 0 and 5),
  review_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(vendor_id, sku)
);
create index products_vendor_status_idx on public.products(vendor_id, status);
create index products_category_status_idx on public.products(category_id, status);
create index products_search_idx on public.products using gin (to_tsvector('simple', name || ' ' || description));

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  storage_path text not null,
  alt_text text not null default '',
  display_order integer not null default 0,
  unique(product_id, display_order)
);
create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  sku text not null unique,
  size text,
  color text,
  color_hex text,
  price_delta numeric(12,2) not null default 0,
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  is_active boolean not null default true
);

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  label text not null default 'Home',
  recipient text not null,
  phone text not null,
  line1 text not null,
  line2 text,
  city text not null,
  state text not null,
  postal_code text not null,
  country text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index addresses_user_idx on public.addresses(user_id);

create table public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  updated_at timestamptz not null default now()
);
create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts(id) on delete cascade,
  product_id uuid not null references public.products(id),
  variant_id uuid references public.product_variants(id) on delete set null,
  quantity integer not null check (quantity > 0),
  created_at timestamptz not null default now(),
  unique(cart_id, product_id, variant_id)
);
create table public.wishlists (
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id, product_id)
);
create table public.recently_viewed (
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key(user_id, product_id)
);

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  discount_type text not null check (discount_type in ('percentage','fixed')),
  discount_value numeric(12,2) not null check (discount_value > 0),
  minimum_order numeric(12,2) not null default 0,
  maximum_discount numeric(12,2),
  usage_limit integer,
  used_count integer not null default 0,
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default ('CH-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12))),
  customer_id uuid not null references public.profiles(id),
  address_snapshot jsonb not null,
  subtotal numeric(12,2) not null check (subtotal >= 0),
  discount_total numeric(12,2) not null default 0 check (discount_total >= 0),
  shipping_total numeric(12,2) not null default 0 check (shipping_total >= 0),
  tax_total numeric(12,2) not null default 0 check (tax_total >= 0),
  grand_total numeric(12,2) not null check (grand_total >= 0),
  coupon_id uuid references public.coupons(id),
  status public.order_status not null default 'pending',
  payment_method text not null check (payment_method in ('razorpay','cod')),
  payment_status public.payment_status not null default 'pending',
  customer_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_customer_date_idx on public.orders(customer_id, created_at desc);
create table public.suborders (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  vendor_id uuid not null references public.profiles(id),
  status public.order_status not null default 'pending',
  subtotal numeric(12,2) not null check (subtotal >= 0),
  commission_rate numeric(5,2) not null check (commission_rate between 0 and 100),
  commission_amount numeric(12,2) not null check (commission_amount >= 0),
  vendor_earning numeric(12,2) not null check (vendor_earning >= 0),
  shipping_provider text,
  tracking_number text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(order_id, vendor_id)
);
create index suborders_vendor_date_idx on public.suborders(vendor_id, created_at desc);
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  suborder_id uuid not null references public.suborders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  variant_id uuid references public.product_variants(id) on delete set null,
  product_name text not null,
  sku text not null,
  unit_price numeric(12,2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  line_total numeric(12,2) not null check (line_total >= 0),
  attributes jsonb not null default '{}'::jsonb
);
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  method text not null check (method in ('razorpay','cod')),
  status public.payment_status not null default 'pending',
  amount numeric(12,2) not null check (amount >= 0),
  gateway_order_id text,
  gateway_payment_id text,
  gateway_signature text,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.commissions (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete cascade,
  vendor_id uuid references public.profiles(id) on delete cascade,
  rate numeric(5,2) not null check (rate between 0 and 100),
  created_at timestamptz not null default now(),
  check (category_id is not null or vendor_id is not null or rate >= 0)
);
create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.profiles(id),
  amount numeric(12,2) not null check (amount > 0),
  status text not null default 'requested' check (status in ('requested','approved','rejected','paid')),
  payment_reference text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  check (status <> 'paid' or (payment_reference is not null and paid_at is not null))
);
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  customer_id uuid not null references public.profiles(id),
  order_item_id uuid references public.order_items(id),
  rating integer not null check (rating between 1 and 5),
  title text not null default '',
  body text not null default '',
  is_approved boolean not null default false,
  created_at timestamptz not null default now(),
  unique(customer_id, order_item_id)
);
create table public.returns (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items(id),
  customer_id uuid not null references public.profiles(id),
  reason text not null,
  status text not null default 'requested' check (status in ('requested','approved','rejected','received','refunded')),
  resolution_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  return_id uuid references public.returns(id),
  amount numeric(12,2) not null check (amount >= 0),
  status text not null default 'pending' check (status in ('pending','processed','failed')),
  gateway_reference text,
  processed_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_date_idx on public.notifications(user_id, created_at desc);
create table public.banners (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  image_path text not null,
  href text,
  starts_at timestamptz,
  ends_at timestamptz,
  display_order integer not null default 0,
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.shipping_records (
  id uuid primary key default gen_random_uuid(),
  suborder_id uuid not null references public.suborders(id) on delete cascade,
  provider text,
  tracking_number text,
  status text not null default 'pending',
  shipped_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  subject text not null,
  message text not null,
  status text not null default 'open' check (status in ('open','in_progress','resolved','closed')),
  assigned_to uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.website_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Product/store assets are public; identity and business verification files stay private.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values
  ('product-media','product-media',true,10485760,array['image/jpeg','image/png','image/webp']),
  ('store-media','store-media',true,10485760,array['image/jpeg','image/png','image/webp']),
  ('vendor-documents','vendor-documents',false,15728640,array['application/pdf','image/jpeg','image/png']),
  ('vendor-application-media','vendor-application-media',false,10485760,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
create policy "public product media read" on storage.objects for select using (bucket_id in ('product-media','store-media'));

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin' and is_active)
$$;
create or replace function public.is_approved_vendor()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p join public.vendor_applications v on v.user_id=p.id where p.id=(select auth.uid()) and p.is_active and v.status='approved')
$$;
create policy "approved vendors upload product and store media" on storage.objects for insert to authenticated
  with check (bucket_id in ('product-media','store-media') and public.is_approved_vendor() and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "vendors manage own media" on storage.objects for update to authenticated
  using (bucket_id in ('product-media','store-media') and (storage.foldername(name))[1]=(select auth.uid())::text and public.is_approved_vendor())
  with check (bucket_id in ('product-media','store-media') and (storage.foldername(name))[1]=(select auth.uid())::text and public.is_approved_vendor());
create policy "vendors upload own verification docs" on storage.objects for insert to authenticated
  with check (bucket_id='vendor-documents' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "owners and admins read verification docs" on storage.objects for select to authenticated
  using (bucket_id='vendor-documents' and ((storage.foldername(name))[1]=(select auth.uid())::text or public.is_admin()));
create policy "owners replace own verification docs" on storage.objects for update to authenticated
  using (bucket_id='vendor-documents' and (storage.foldername(name))[1]=(select auth.uid())::text)
  with check (bucket_id='vendor-documents' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "applicants manage own application images" on storage.objects for all to authenticated
  using (bucket_id='vendor-application-media' and (storage.foldername(name))[1]=(select auth.uid())::text)
  with check (bucket_id='vendor-application-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "admins review application images" on storage.objects for select to authenticated
  using (bucket_id='vendor-application-media' and public.is_admin());
create or replace function public.bootstrap_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, full_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name','')) on conflict (id) do nothing;
  return new;
end
$$;
create trigger auth_user_profile_created after insert on auth.users for each row execute function public.bootstrap_profile();

create or replace function public.notify_admin_new_vendor_application()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications(user_id,kind,title,body)
  select id,'vendor_application','New vendor application',new.store_name||' submitted an application'
  from public.profiles where role='admin' and is_active;
  return new;
end
$$;
create trigger vendor_application_admin_notice after insert on public.vendor_applications for each row execute function public.notify_admin_new_vendor_application();

-- Vendor status and role are changed together by this admin-only transaction.
create or replace function public.review_vendor_application(application_id uuid, decision public.vendor_status, reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare app public.vendor_applications%rowtype;
begin
  if not public.is_admin() then raise exception 'admin access required'; end if;
  if decision not in ('approved','rejected','needs_info') then raise exception 'invalid review decision'; end if;
  if decision='rejected' and coalesce(trim(reason),'')='' then raise exception 'rejection reason required'; end if;
  select * into app from public.vendor_applications where id=application_id for update;
  if not found then raise exception 'application not found'; end if;
  update public.vendor_applications set status=decision, review_reason=reason, reviewed_by=(select auth.uid()), reviewed_at=now(), updated_at=now() where id=application_id;
  if decision='approved' then
    update public.profiles set role='vendor', updated_at=now() where id=app.user_id;
    insert into public.stores(vendor_id,name,slug,description) values(app.user_id,app.store_name,lower(regexp_replace(app.store_name,'[^a-zA-Z0-9]+','-','g')),app.description) on conflict(vendor_id) do nothing;
  end if;
  insert into public.notifications(user_id,kind,title,body) values(app.user_id,'vendor_application', 'Vendor application '||decision::text, coalesce(reason,''));
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,details) values((select auth.uid()),'vendor_application_'||decision::text,'vendor_application',application_id,jsonb_build_object('reason',reason));
end
$$;

-- Every table uses RLS. Policies below expose only public catalog data and owner-scoped records.
do $$ declare t text; begin
  foreach t in array array['profiles','vendor_applications','vendor_documents','stores','categories','brands','products','product_images','product_variants','addresses','carts','cart_items','wishlists','recently_viewed','coupons','orders','suborders','order_items','payments','commissions','payouts','reviews','returns','refunds','notifications','banners','shipping_records','support_tickets','website_settings','audit_logs'] loop
    execute format('alter table public.%I enable row level security',t);
  end loop;
end $$;

create policy "profiles read self or admin" on public.profiles for select using (id=(select auth.uid()) or public.is_admin());
create policy "profiles update self or admin" on public.profiles for update using (id=(select auth.uid()) or public.is_admin()) with check (id=(select auth.uid()) or public.is_admin());
create policy "admin manages profiles" on public.profiles for all using (public.is_admin()) with check (public.is_admin());
create policy "applications owner create" on public.vendor_applications for insert with check (user_id=(select auth.uid()) and status='pending');
create policy "applications owner or admin read" on public.vendor_applications for select using (user_id=(select auth.uid()) or public.is_admin());
create policy "applications owner update pending" on public.vendor_applications for update using ((user_id=(select auth.uid()) and status in ('pending','needs_info')) or public.is_admin()) with check ((user_id=(select auth.uid()) and status in ('pending','needs_info')) or public.is_admin());
create policy "admin manages vendor documents" on public.vendor_documents for all using (public.is_admin()) with check (public.is_admin());
create policy "owner manages vendor documents" on public.vendor_documents for all using (owner_id=(select auth.uid()) and exists(select 1 from public.vendor_applications a where a.id=application_id and a.user_id=(select auth.uid()))) with check (owner_id=(select auth.uid()) and exists(select 1 from public.vendor_applications a where a.id=application_id and a.user_id=(select auth.uid())));
create policy "public reads open stores" on public.stores for select using (is_open or vendor_id=(select auth.uid()) or public.is_admin());
create policy "vendor manages own store" on public.stores for all using (vendor_id=(select auth.uid()) and public.is_approved_vendor()) with check (vendor_id=(select auth.uid()) and public.is_approved_vendor());
create policy "public reads visible categories" on public.categories for select using (is_visible or public.is_admin());
create policy "admin manages categories" on public.categories for all using (public.is_admin()) with check (public.is_admin());
create policy "public reads brands" on public.brands for select using (true);
create policy "admin manages brands" on public.brands for all using (public.is_admin()) with check (public.is_admin());
create policy "public reads published products" on public.products for select using (status='published' or vendor_id=(select auth.uid()) or public.is_admin());
create policy "approved vendor manages own products" on public.products for all using (vendor_id=(select auth.uid()) and public.is_approved_vendor()) with check (vendor_id=(select auth.uid()) and public.is_approved_vendor());
create policy "public reads product images" on public.product_images for select using (exists(select 1 from public.products p where p.id=product_id and (p.status='published' or p.vendor_id=(select auth.uid()) or public.is_admin())));
create policy "vendor manages own product images" on public.product_images for all using (exists(select 1 from public.products p where p.id=product_id and p.vendor_id=(select auth.uid()) and public.is_approved_vendor())) with check (exists(select 1 from public.products p where p.id=product_id and p.vendor_id=(select auth.uid()) and public.is_approved_vendor()));
create policy "public reads active variants" on public.product_variants for select using (is_active and exists(select 1 from public.products p where p.id=product_id and p.status='published') or exists(select 1 from public.products p where p.id=product_id and (p.vendor_id=(select auth.uid()) or public.is_admin())));
create policy "vendor manages own variants" on public.product_variants for all using (exists(select 1 from public.products p where p.id=product_id and p.vendor_id=(select auth.uid()) and public.is_approved_vendor())) with check (exists(select 1 from public.products p where p.id=product_id and p.vendor_id=(select auth.uid()) and public.is_approved_vendor()));
create policy "owners manage addresses" on public.addresses for all using (user_id=(select auth.uid()) or public.is_admin()) with check (user_id=(select auth.uid()) or public.is_admin());
create policy "owners manage carts" on public.carts for all using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy "owners manage cart items" on public.cart_items for all using (exists(select 1 from public.carts c where c.id=cart_id and c.user_id=(select auth.uid()))) with check (exists(select 1 from public.carts c where c.id=cart_id and c.user_id=(select auth.uid())));
create policy "owners manage wishlist" on public.wishlists for all using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy "owners manage recently viewed" on public.recently_viewed for all using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy "public reads active coupons" on public.coupons for select using (is_active and starts_at<=now() and (expires_at is null or expires_at>now()) or public.is_admin());
create policy "admin manages coupons" on public.coupons for all using (public.is_admin()) with check (public.is_admin());
create policy "customer reads own orders" on public.orders for select using (customer_id=(select auth.uid()) or public.is_admin());
create policy "admin manages orders" on public.orders for all using (public.is_admin()) with check (public.is_admin());
create policy "vendor reads own suborders" on public.suborders for select using (vendor_id=(select auth.uid()) or public.is_admin());
create policy "admin manages suborders" on public.suborders for all using (public.is_admin()) with check (public.is_admin());
create policy "customer reads own order items" on public.order_items for select using (exists(select 1 from public.suborders s join public.orders o on o.id=s.order_id where s.id=suborder_id and (o.customer_id=(select auth.uid()) or s.vendor_id=(select auth.uid()) or public.is_admin())));
create policy "admin manages order items" on public.order_items for all using (public.is_admin()) with check (public.is_admin());
create policy "customer reads own payments" on public.payments for select using (exists(select 1 from public.orders o where o.id=order_id and (o.customer_id=(select auth.uid()) or public.is_admin())));
create policy "admin manages payments" on public.payments for all using (public.is_admin()) with check (public.is_admin());
create policy "vendors read own commissions" on public.commissions for select using (vendor_id=(select auth.uid()) or public.is_admin());
create policy "admin manages commissions" on public.commissions for all using (public.is_admin()) with check (public.is_admin());
create policy "vendors manage own payouts" on public.payouts for select using (vendor_id=(select auth.uid()) or public.is_admin());
create policy "vendors request payout" on public.payouts for insert with check (vendor_id=(select auth.uid()) and public.is_approved_vendor() and status='requested');
create policy "admin manages payouts" on public.payouts for all using (public.is_admin()) with check (public.is_admin());
create policy "public reads approved reviews" on public.reviews for select using (is_approved or customer_id=(select auth.uid()) or public.is_admin());
create policy "customers create reviews" on public.reviews for insert with check (customer_id=(select auth.uid()));
create policy "customers update own reviews" on public.reviews for update using (customer_id=(select auth.uid()) or public.is_admin()) with check (customer_id=(select auth.uid()) or public.is_admin());
create policy "customers read own returns" on public.returns for select using (customer_id=(select auth.uid()) or public.is_admin() or exists(select 1 from public.order_items i join public.suborders s on s.id=i.suborder_id where i.id=order_item_id and s.vendor_id=(select auth.uid())));
create policy "customers request own returns" on public.returns for insert with check (customer_id=(select auth.uid()));
create policy "admin manages returns" on public.returns for all using (public.is_admin()) with check (public.is_admin());
create policy "owners read own refunds" on public.refunds for select using (exists(select 1 from public.orders o where o.id=order_id and o.customer_id=(select auth.uid())) or public.is_admin());
create policy "admin manages refunds" on public.refunds for all using (public.is_admin()) with check (public.is_admin());
create policy "owners read notifications" on public.notifications for select using (user_id=(select auth.uid()) or public.is_admin());
create policy "owners update notifications" on public.notifications for update using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy "admin creates notifications" on public.notifications for insert with check (public.is_admin());
create policy "public reads active banners" on public.banners for select using (is_active and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now()) or public.is_admin());
create policy "admin manages banners" on public.banners for all using (public.is_admin()) with check (public.is_admin());
create policy "participants read shipping" on public.shipping_records for select using (exists(select 1 from public.suborders s join public.orders o on o.id=s.order_id where s.id=suborder_id and (o.customer_id=(select auth.uid()) or s.vendor_id=(select auth.uid()) or public.is_admin())));
create policy "vendors update own shipping" on public.shipping_records for update using (exists(select 1 from public.suborders s where s.id=suborder_id and s.vendor_id=(select auth.uid()) and public.is_approved_vendor())) with check (exists(select 1 from public.suborders s where s.id=suborder_id and s.vendor_id=(select auth.uid()) and public.is_approved_vendor()));
create policy "admin manages shipping" on public.shipping_records for all using (public.is_admin()) with check (public.is_admin());
create policy "users manage own support tickets" on public.support_tickets for select using (user_id=(select auth.uid()) or public.is_admin());
create policy "users create support tickets" on public.support_tickets for insert with check (user_id=(select auth.uid()));
create policy "admin manages support" on public.support_tickets for all using (public.is_admin()) with check (public.is_admin());
create policy "public reads public settings" on public.website_settings for select using (key in ('storefront','shipping','policies'));
create policy "admin manages settings" on public.website_settings for all using (public.is_admin()) with check (public.is_admin());
create policy "admin reads audit logs" on public.audit_logs for select using (public.is_admin());
create policy "authenticated audit insert" on public.audit_logs for insert with check (actor_id=(select auth.uid()) or public.is_admin());

-- No client may directly mutate orders, payment status, stock, commissions, or vendor approval.
revoke insert, update, delete on public.orders, public.suborders, public.order_items, public.payments from anon, authenticated;
revoke update, delete on public.vendor_applications from authenticated;
revoke update, delete on public.payouts from authenticated;
-- Role, activation state, and timestamps can only be changed by trusted admin functions.
revoke update on public.profiles from authenticated;
grant update(full_name, phone) on public.profiles to authenticated;
grant execute on function public.review_vendor_application(uuid, public.vendor_status, text) to authenticated;

