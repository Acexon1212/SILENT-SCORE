# Backend configuration

The chat endpoint requires a valid Supabase Auth access token. The API verifies
that token against the configured Supabase Auth /user endpoint and then checks
the verified email against SILENT_OWNER_EMAILS. Never trust an email claim
decoded from an unverified JWT.

Required server-side settings:
- SUPABASE_URL: Supabase project URL.
- SUPABASE_ANON_KEY: Supabase legacy anon or publishable key, server-side only.
- SILENT_OWNER_EMAILS: comma-separated allowlist; private preview should contain
  only the owner exact email address.
- Existing SILENT_MODEL_API_KEY and SILENT_MODEL_ID remain server-side.

The frontend uses Supabase magic-link login with shouldCreateUser: false.
This prevents the login form from creating new users. The backend allowlist is
the authoritative access control even if another Supabase Auth user exists.

Rate limits: 10 chat requests per verified user per 60 seconds and 30 per direct
client IP per 60 seconds. The limiter is in-memory for the single free Render
instance; it resets on restart and is not a distributed quota system.

Keep the OpenRouter provider data_collection: deny setting unchanged.
