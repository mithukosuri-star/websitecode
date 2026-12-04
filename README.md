# Coders' Club BBIT website

React, TypeScript and Vite power the public site and the `/admin` dashboard. Supabase provides authentication, data, row-level security (RLS) and public image storage; Vercel serves the SPA.

## Local development

Use Node.js 22.18+ (the test runner uses Node's TypeScript stripping) and npm:

```sh
npm ci
cp .env.example .env
# Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to a development project.
npm run dev
```

Visit the URL printed by Vite; the dashboard is at `/admin`. Without Supabase configuration, database-backed sections and forms are unavailable. All `VITE_` values are public: **never put a service-role key, password or other secret there**.

```sh
npm run lint
npm test                 # offline unit tests
npm run build
```

CI runs these three checks. See [supabase/README.md](supabase/README.md) for migrations, policies, provisioning, integration tests and deployment precautions.

## Content and deployment

Events, projects and the public member roster come from Supabase. Admin edits to projects appear on the public site after a reload or window focus. The contact form writes to the admin inbox; users may also email the club directly. Built-in event registrations go to the dashboard; Google Form responses remain in Google Forms.

Deploy the Vite build to Vercel with the public Supabase environment variables configured for the deployment. `vercel.json` rewrites application routes such as `/admin/events` to the SPA. Apply and verify database migrations **before** deploying a frontend that depends on them. Use a separate staging project and back up production first.
