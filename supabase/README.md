# Supabase backend

The migration in `migrations/202612020001_marketplace_core.sql` creates the marketplace schema, RLS policies, vendor approval transaction, and private/public storage buckets. It does not create demo data or bypass Supabase Auth.

## Apply locally

1. Install the Supabase CLI and run `supabase start`.
2. Run `supabase db reset` to apply migrations to the local database.
3. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from `supabase status`.
4. Create the first administrator using the local Supabase SQL editor after registering the admin account:

   ```sql
   update public.profiles
   set role = 'admin'
   where id = (select id from auth.users where email = 'admin@example.com');
   ```

   Run this as the database owner; normal authenticated clients cannot change their own role.

## Deploy

Link the CLI to a Supabase project, review the migration, then run `supabase db push`. Configure email confirmation and password reset redirect URLs in the Supabase Auth dashboard. Configure payment secrets only in Supabase Edge Function secrets; never expose service-role or Razorpay secret keys in `VITE_*` values.

## Current scope

The frontend now has a Supabase client, auth session/profile loading, email sign-up/sign-in/password-reset requests, live published-product/category reads, and a vendor application form that stores submitted information and private files. When credentials are absent, the storefront uses the original demo catalog for local preview; with credentials present, it uses published database products and shows catalog errors instead of silently switching back to demo data.

Still required for acceptance: apply and validate the migration against your project; connect cart and wishlist persistence; implement secure order creation and multi-vendor splits; add payment-intent/verification Edge Functions for Razorpay and COD; complete product, customer, vendor, and admin dashboards and CRUD; implement returns/refunds/payouts; configure email and storage; and run role/RLS and responsive end-to-end checks. Do not launch the demo portal screens as if they were finished dashboards.
