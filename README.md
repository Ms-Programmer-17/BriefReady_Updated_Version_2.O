# BriefReady — Think Together

**Read the request. See the gaps. Ask the right questions.**

BriefReady turns an informal project request into an evidence-based draft brief. The core review runs locally in the browser using TypeScript pattern matching and project-specific checklists. The local request-analysis engine does not call an AI API. Supabase Auth and the projects database are used for account access and saved projects.

## Features

- Paste a client request or load one of five sample requests, including a complete website brief designed to exercise every website checklist field.
- Auto-detect or manually select one of six project types: Website, App, Design, Online store, Content and Other.
- Classify checklist fields as Confirmed, Unclear or Missing.
- View matched phrases as evidence in the requirement cards and in the annotated original message.
- Flag known vague wording.
- Generate an editable brief using matched confirmed details; unresolved fields remain marked To be confirmed.
- Generate up to seven prioritised client questions.
- Switch between friendly and formal question wording.
* Copy the question pack or brief, or download the project brief as a PDF file.
* Enter a custom project name, which is used as the downloaded PDF filename.
- Responsive desktop and mobile interface.

## Technology

- React + TypeScript
- Vite
- Tailwind CSS utilities and a dedicated responsive CSS design system
* Lucide React icons
* jsPDF for downloadable PDF generation
* Embedded Noto Sans font for Indian rupee (₹) symbol support in PDFs
* Browser-side rules engine and checklist data
* Vitest for automated engine tests

## Run locally

Install Node.js (LTS), then run:

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (usually http://localhost:5173).

## Build and preview

```bash
npm run build
npm run preview
```

## Run tests

```bash
npm test
```

## Deploy

### Vercel
1. Push this project folder to a GitHub repository.
2. Sign in to Vercel and import that repository.
3. Select the Vite framework preset.
4. Set build command to `npm run build`.
5. Set output directory to `dist`.
6. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` as build environment variables, then deploy.

### Netlify
1. Import the GitHub repository.
2. Set build command to `npm run build`.
3. Set publish directory to `dist`.
4. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` as build environment variables.

## Architecture

```text
React interface
  ├── Request review, annotated message, brief and question pack
  ├── Client reply review and explicit approval
  ├── Shared detected-feature state for budget and deadline estimates
  ├── Supabase Auth and saved-project interactions
       |
       v
TypeScript rules engine
  ├── Project-type detection and checklist matching
  ├── Vague-term scan and clarity scoring
  ├── Client-reply matching and feature extraction
  └── Brief, budget and deadline calculations
       |
       v
Supabase
  ├── Auth with email confirmation
  ├── Per-user projects table protected by RLS
  └── Account deletion Edge Function
```

## Important interpretation and limitations

- A Confirmed result means a checklist pattern found a matching phrase in the original request. It does not mean the client has formally approved the requirement.
- Unclear wording is flagged when a matched phrase contains a known vague term.
- Missing means the current project's checklist did not find a matching phrase. It does not prove the detail is universally required.
- Pattern matching is deterministic and may miss unusual wording, synonyms, spelling errors or context. Review the quote and classification before sending a brief.
- The clarity score is the percentage of checklist fields classified Confirmed. It is a checklist coverage indicator, not project completion or a guarantee of request quality.
- The tone selector changes the wording of generated questions using a local text transformation; it is not an AI language model.
- Request and reply matching use local deterministic rules; they are not an AI model and may miss unusual wording. Supabase is used for authentication and saved-project storage.

## Team contributions

Confirm this description against the work actually completed by each member before final submission.

- **THATHAPPAGARI ANITHA — Team Leader:** product scope, checklist/rules engine, analysis logic, question and brief generation, test cases and documentation.
- **JAGADEESH KRISHNA — Team Member:** frontend/UI, responsive layout, result presentation, editing/export interactions, integration and deployment.

## AI and external-tool disclosure

This project uses React, TypeScript, Vite, Tailwind CSS and Lucide React. AI assistance was used during development; the team must review, understand, test and accurately disclose that assistance in the event submission. The request/reply matching engine does not call an external AI API or model. Supabase Auth, database storage and the account-deletion Edge Function provide the account and persistence services.

## Authentication and Supabase setup

BriefReady uses Supabase Auth for normal sign-up and sign-in. The sign-up form stores the supplied full name in the authenticated user's metadata. Email ownership confirmation is performed by Supabase; it must be enabled in the Supabase dashboard under **Authentication → Providers → Email → Confirm email**. Set the project Site URL and add the deployed application URL (and local development URL) to the allowed redirect URLs. The sign-up screen also offers **Resend confirmation** when the first message does not arrive. For dependable delivery to ordinary users (not only project-team addresses), configure a verified custom SMTP provider under **Project Settings → Authentication → SMTP Settings**. Verify the sender domain, sender email, SMTP host, port, username and password with that provider, then test delivery to an external mailbox and check spam/quarantine. The app can request or resend a confirmation message, but it cannot force delivery if Supabase SMTP is unconfigured, rate-limited or rejected by the recipient's mail provider.

Create a local `.env.local` file from `.env.example` and provide the project's **Supabase URL** and **publishable/anon key**. Never place a Supabase service-role key in frontend environment variables.

Run the SQL migration in `supabase/migrations/20261218000100_projects_rls.sql` in the Supabase SQL editor. It creates the expected `projects` table on a fresh setup and enables row-level security so signed-in users, including Supabase anonymous demo users, can only read, create, update and delete their own project records. If a `projects` table already exists, confirm that `user_id` is a UUID column referencing `auth.users(id)` before applying the policies.

Deploy the account-deletion function:

```bash
supabase functions deploy delete-account
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
```

The service-role key is used only inside the Edge Function. The function validates the caller's access token, deletes that user's saved project rows, and then deletes the Auth user. Do not expose the service-role key in `.env.local`, browser code, or a public repository.

The **Continue as demo** option uses Supabase anonymous sign-in. Enable it in the Supabase dashboard under **Authentication → Sign In / Providers → Anonymous Sign-Ins**. Demo visitors enter without an email address or confirmation email; Supabase creates an anonymous Auth user so RLS-protected project saving can work for that browser session. Anonymous demo data belongs to that guest user and is not a permanent named account. Normal users can still create an account with email confirmation or sign in with their existing email and password.

## Reply, budget and deadline workflow

The original request is analysed first. The budget and deadline panels use one shared detected-feature list, with default cost and effort estimates that can be edited. Client replies are analysed separately; detected answers and newly mentioned features are previewed and applied only after **Approve Improved Reply**. Approved feature additions update both budget and deadline estimates. The budget check includes a testing/revision allowance (10% of the feature estimate, with a ₹2,000 minimum). Deadline difficulty is assessed using the selected working days and hours per day.

Feature matching and default estimates are deterministic rules-based starting points, not quotations. Review and adjust them for the actual scope, complexity, team size and local rates.

## Supabase setup for a fresh project

1. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
2. In the Supabase dashboard, open **SQL Editor → New Query**, paste the contents of `supabase/migrations/20261218000100_projects_rls.sql`, and run it. This creates `public.projects`, enables Row Level Security, and refreshes the API schema cache.
3. Create the shared demo user in **Authentication → Users → Add user** using the demo email and password shown on the BriefReady sign-in page. Mark the email as confirmed when creating the user. The credentials are intentionally public for judging; all demo visitors share the same account and can see, update, or delete its saved demo projects.
4. For normal account deletion, deploy `supabase/functions/delete-account` and configure the `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` Edge Function secrets. Never put the service-role key in `.env.local` or frontend code.
5. For normal signup confirmation emails, configure an SMTP provider under Supabase Authentication settings. The Supabase default email service has sending limits and is not a substitute for production SMTP.
