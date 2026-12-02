# Chroma Beauty

Vite + React storefront for Chroma Beauty.

## Run locally

```sh
npm ci
npm run dev
```

Copy `.env.example` to `.env.local` and set your Supabase project URL and public anon key to enable the connected catalog and authentication. Without them, the storefront uses its local demo catalog.

## Publish on GitHub Pages

The `main` branch automatically builds and deploys to:

https://prernaingale501-bit.github.io/chroma-beauty/

The workflow is in `.github/workflows/deploy.yml`. Add these optional repository Actions variables under **Settings → Secrets and variables → Actions → Variables** for the live Supabase catalog/auth:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_RAZORPAY_KEY_ID` (only if the checkout is configured for Razorpay)

The anon key is intended for browser use; never add a Supabase service-role key or Razorpay secret to a `VITE_*` variable. Apply the database migrations and configure Supabase Auth redirect URLs separately; see [supabase/README.md](./supabase/README.md).

On the repository's **Settings → Pages**, select **GitHub Actions** as the build and deployment source if it is not already enabled. Each successful push to `main` redeploys the site.
