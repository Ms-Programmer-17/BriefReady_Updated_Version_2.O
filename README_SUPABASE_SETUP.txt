BRIEFREADY - REQUIRED SUPABASE DATABASE SETUP

The website cannot save projects until the Supabase projects table exists.

1. Open your Supabase project (BriefReady).
2. Select SQL Editor -> New Query.
3. Open RUN_THIS_SQL_IN_SUPABASE.sql from this project folder.
4. Copy the entire file contents into the Supabase SQL Editor.
5. Click Run and wait for the successful completion message.
6. Refresh the BriefReady website. My Projects should now load from the database.

The SQL creates public.projects, enables Row Level Security, and creates policies
so each signed-in account can read/write only its own projects. It also asks
PostgREST to reload its schema cache.

Do not paste the Supabase service-role key or database password into the browser
or .env.local. The VITE_SUPABASE_PUBLISHABLE_KEY is intended for frontend use.
