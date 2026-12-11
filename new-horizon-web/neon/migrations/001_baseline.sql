-- 001_baseline.sql
-- The base schema of the Neon "New_Horizons" project (public schema), taken
-- from production on 2026-12-10. Before this file, neon/migrations started at
-- 002, which only adds to tables that already exist, so a new database (a
-- restore target, a branch from scratch, local Postgres, CI) could not be built
-- from the repo.
--
-- Every statement is safe to re-run: on the live database, where these objects
-- already exist, it changes nothing. Neon-only pieces (pg_cron jobs, the
-- neon_auth.user link and signup trigger) apply only where those exist.
-- auth.uid() inside the admin functions comes from pg_session_jwt on Neon.

BEGIN;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
DO $e$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_session_jwt') THEN
    CREATE EXTENSION IF NOT EXISTS pg_session_jwt;
  END IF;
END $e$;

-- ── Types ───────────────────────────────────────────────────────
DO $t$ BEGIN CREATE TYPE public.application_status AS ENUM ('submitted', 'viewed', 'shortlisted', 'rejected', 'hired'); EXCEPTION WHEN duplicate_object THEN NULL; END $t$;
DO $t$ BEGIN CREATE TYPE public.connection_status AS ENUM ('pending', 'accepted', 'blocked'); EXCEPTION WHEN duplicate_object THEN NULL; END $t$;
DO $t$ BEGIN CREATE TYPE public.job_type AS ENUM ('full-time', 'part-time', 'contract', 'temporary'); EXCEPTION WHEN duplicate_object THEN NULL; END $t$;
DO $t$ BEGIN CREATE TYPE public.notification_type AS ENUM ('match', 'message', 'job', 'resource', 'system', 'security', 'admin'); EXCEPTION WHEN duplicate_object THEN NULL; END $t$;
DO $t$ BEGIN CREATE TYPE public.offense_type AS ENUM ('non-violent', 'violent', 'drug', 'financial', 'prefer_not_to_say'); EXCEPTION WHEN duplicate_object THEN NULL; END $t$;
DO $t$ BEGIN CREATE TYPE public.report_status AS ENUM ('pending', 'reviewing', 'resolved', 'dismissed'); EXCEPTION WHEN duplicate_object THEN NULL; END $t$;
DO $t$ BEGIN CREATE TYPE public.user_role AS ENUM ('member', 'moderator', 'admin', 'super_admin'); EXCEPTION WHEN duplicate_object THEN NULL; END $t$;

-- ── Tables ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid NOT NULL,
  email text NOT NULL,
  name text NOT NULL,
  avatar_initials text GENERATED ALWAYS AS (upper(("left"(split_part(TRIM(BOTH FROM name), ' '::text, 1), 1) || COALESCE(NULLIF("left"(split_part(TRIM(BOTH FROM name), ' '::text, 2), 1), ''::text), ''::text)))) STORED,
  age smallint,
  state text,
  phone_hash text,
  bio text,
  offense_type offense_type DEFAULT 'prefer_not_to_say'::offense_type NOT NULL,
  release_year smallint,
  interests text[] DEFAULT '{}'::text[] NOT NULL,
  role user_role DEFAULT 'member'::user_role NOT NULL,
  is_verified boolean DEFAULT false NOT NULL,
  is_banned boolean DEFAULT false NOT NULL,
  ban_reason text,
  ban_expires_at timestamp with time zone,
  profile_complete smallint DEFAULT 0 NOT NULL,
  login_attempts smallint DEFAULT 0 NOT NULL,
  locked_until timestamp with time zone,
  last_login timestamp with time zone,
  last_seen timestamp with time zone DEFAULT now() NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.admin_audit_log (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  admin_id uuid NOT NULL,
  action text NOT NULL,
  target_type text,
  target_id uuid,
  details jsonb DEFAULT '{}'::jsonb NOT NULL,
  ip_address inet,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.blog_posts (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  author_id uuid NOT NULL,
  title text NOT NULL,
  slug text,
  body text NOT NULL,
  excerpt text,
  category text DEFAULT 'Story'::text NOT NULL,
  emoji_icon text DEFAULT '✍️'::text NOT NULL,
  read_time smallint DEFAULT 5 NOT NULL,
  likes_count integer DEFAULT 0 NOT NULL,
  views_count integer DEFAULT 0 NOT NULL,
  comments_count integer DEFAULT 0 NOT NULL,
  is_published boolean DEFAULT false NOT NULL,
  is_featured boolean DEFAULT false NOT NULL,
  is_flagged boolean DEFAULT false NOT NULL,
  published_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.blog_comments (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  post_id uuid NOT NULL,
  author_id uuid NOT NULL,
  body text NOT NULL,
  is_flagged boolean DEFAULT false NOT NULL,
  flag_reason text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.blog_likes (
  user_id uuid NOT NULL,
  post_id uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.connections (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  requester_id uuid NOT NULL,
  recipient_id uuid NOT NULL,
  status connection_status DEFAULT 'pending'::connection_status NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  participant1_id uuid NOT NULL,
  participant2_id uuid NOT NULL,
  last_message text,
  last_message_at timestamp with time zone,
  unread_count_p1 integer DEFAULT 0 NOT NULL,
  unread_count_p2 integer DEFAULT 0 NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.jobs (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  title text NOT NULL,
  company text NOT NULL,
  logo_emoji text DEFAULT '💼'::text NOT NULL,
  location text NOT NULL,
  state text,
  job_type job_type DEFAULT 'full-time'::job_type NOT NULL,
  wage_min numeric(8,2),
  wage_max numeric(8,2),
  wage_display text,
  description text,
  requirements text[],
  tags text[] DEFAULT '{}'::text[] NOT NULL,
  felony_friendly boolean DEFAULT true NOT NULL,
  ban_the_box boolean DEFAULT false NOT NULL,
  apply_url text,
  is_active boolean DEFAULT true NOT NULL,
  posted_by uuid,
  views_count integer DEFAULT 0 NOT NULL,
  applications_count integer DEFAULT 0 NOT NULL,
  posted_at timestamp with time zone DEFAULT now() NOT NULL,
  expires_at timestamp with time zone DEFAULT (now() + '60 days'::interval) NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.job_applications (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  job_id uuid NOT NULL,
  user_id uuid NOT NULL,
  cover_text text,
  phone text,
  status application_status DEFAULT 'submitted'::application_status NOT NULL,
  notes text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.messages (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  conversation_id uuid NOT NULL,
  sender_id uuid NOT NULL,
  body text NOT NULL,
  body_hash text,
  is_read boolean DEFAULT false NOT NULL,
  is_deleted boolean DEFAULT false NOT NULL,
  is_flagged boolean DEFAULT false NOT NULL,
  flag_reason text,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  user_id uuid NOT NULL,
  type notification_type NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  data jsonb DEFAULT '{}'::jsonb NOT NULL,
  is_read boolean DEFAULT false NOT NULL,
  sent_push boolean DEFAULT false NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.profile_likes (
  liker_id uuid NOT NULL,
  liked_id uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.push_tokens (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  user_id uuid NOT NULL,
  token text NOT NULL,
  platform text NOT NULL,
  is_active boolean DEFAULT true NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.rate_limit_log (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  identifier text NOT NULL,
  action text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.reports (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  reporter_id uuid NOT NULL,
  reported_user uuid,
  reported_post uuid,
  reported_msg uuid,
  reason text NOT NULL,
  details text,
  status report_status DEFAULT 'pending'::report_status NOT NULL,
  reviewed_by uuid,
  resolution text,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  resolved_at timestamp with time zone
);

CREATE TABLE IF NOT EXISTS public.resources (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  name text NOT NULL,
  category text NOT NULL,
  description text,
  url text,
  phone text,
  state text,
  is_urgent boolean DEFAULT false NOT NULL,
  icon_emoji text DEFAULT '🔗'::text NOT NULL,
  badge_label text,
  sort_order integer DEFAULT 0 NOT NULL,
  is_active boolean DEFAULT true NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.saved_jobs (
  user_id uuid NOT NULL,
  job_id uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.security_events (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  user_id uuid,
  event_type text NOT NULL,
  severity text DEFAULT 'info'::text NOT NULL,
  details jsonb DEFAULT '{}'::jsonb NOT NULL,
  ip_address inet,
  device_fingerprint text,
  user_agent text,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.sentence_calculations (
  id uuid DEFAULT uuid_generate_v4() NOT NULL,
  user_id uuid,
  state text,
  sentence_years numeric(5,2),
  offense_type offense_type,
  start_date date,
  earliest_release date,
  latest_release date,
  pct_served smallint,
  created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- ── Keys and checks (add only when missing) ───────────────────
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admin_audit_log_pkey' AND conrelid = 'public.admin_audit_log'::regclass) THEN ALTER TABLE public.admin_audit_log ADD CONSTRAINT admin_audit_log_pkey PRIMARY KEY (id); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_comments_pkey' AND conrelid = 'public.blog_comments'::regclass) THEN ALTER TABLE public.blog_comments ADD CONSTRAINT blog_comments_pkey PRIMARY KEY (id); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_likes_pkey' AND conrelid = 'public.blog_likes'::regclass) THEN ALTER TABLE public.blog_likes ADD CONSTRAINT blog_likes_pkey PRIMARY KEY (user_id, post_id); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_posts_pkey' AND conrelid = 'public.blog_posts'::regclass) THEN ALTER TABLE public.blog_posts ADD CONSTRAINT blog_posts_pkey PRIMARY KEY (id); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'connections_pkey' AND conrelid = 'public.connections'::regclass) THEN ALTER TABLE public.connections ADD CONSTRAINT connections_pkey PRIMARY KEY (id); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'conversations_pkey' AND conrelid = 'public.conversations'::regclass) THEN ALTER TABLE public.conversations ADD CONSTRAINT conversations_pkey PRIMARY KEY (id); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'job_applications_pkey' AND conrelid = 'public.job_applications'::regclass) THEN ALTER TABLE public.job_applications ADD CONSTRAINT job_applications_pkey PRIMARY KEY (id); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'jobs_pkey' AND conrelid = 'public.jobs'::regclass) THEN ALTER TABLE public.jobs ADD CONSTRAINT jobs_pkey PRIMARY KEY (id); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_pkey' AND conrelid = 'public.messages'::regclass) THEN ALTER TABLE public.messages ADD CONSTRAINT messages_pkey PRIMARY KEY (id); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'notifications_pkey' AND conrelid = 'public.notifications'::regclass) THEN ALTER TABLE public.notifications ADD CONSTRAINT notifications_pkey PRIMARY KEY (id); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profile_likes_pkey' AND conrelid = 'public.profile_likes'::regclass) THEN ALTER TABLE public.profile_likes ADD CONSTRAINT profile_likes_pkey PRIMARY KEY (liker_id, liked_id); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_pkey' AND conrelid = 'public.profiles'::regclass) THEN ALTER TABLE public.profiles ADD CONSTRAINT profiles_pkey PRIMARY KEY (id); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'push_tokens_pkey' AND conrelid = 'public.push_tokens'::regclass) THEN ALTER TABLE public.push_tokens ADD CONSTRAINT push_tokens_pkey PRIMARY KEY (id); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rate_limit_log_pkey' AND conrelid = 'public.rate_limit_log'::regclass) THEN ALTER TABLE public.rate_limit_log ADD CONSTRAINT rate_limit_log_pkey PRIMARY KEY (id); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reports_pkey' AND conrelid = 'public.reports'::regclass) THEN ALTER TABLE public.reports ADD CONSTRAINT reports_pkey PRIMARY KEY (id); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'resources_pkey' AND conrelid = 'public.resources'::regclass) THEN ALTER TABLE public.resources ADD CONSTRAINT resources_pkey PRIMARY KEY (id); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'saved_jobs_pkey' AND conrelid = 'public.saved_jobs'::regclass) THEN ALTER TABLE public.saved_jobs ADD CONSTRAINT saved_jobs_pkey PRIMARY KEY (user_id, job_id); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'security_events_pkey' AND conrelid = 'public.security_events'::regclass) THEN ALTER TABLE public.security_events ADD CONSTRAINT security_events_pkey PRIMARY KEY (id); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sentence_calculations_pkey' AND conrelid = 'public.sentence_calculations'::regclass) THEN ALTER TABLE public.sentence_calculations ADD CONSTRAINT sentence_calculations_pkey PRIMARY KEY (id); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_comments_body_check' AND conrelid = 'public.blog_comments'::regclass) THEN ALTER TABLE public.blog_comments ADD CONSTRAINT blog_comments_body_check CHECK (((length(TRIM(BOTH FROM body)) >= 1) AND (length(TRIM(BOTH FROM body)) <= 1000))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_posts_body_check' AND conrelid = 'public.blog_posts'::regclass) THEN ALTER TABLE public.blog_posts ADD CONSTRAINT blog_posts_body_check CHECK (((length(body) >= 10) AND (length(body) <= 20000))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_posts_category_check' AND conrelid = 'public.blog_posts'::regclass) THEN ALTER TABLE public.blog_posts ADD CONSTRAINT blog_posts_category_check CHECK ((category = ANY (ARRAY['Story'::text, 'Legal'::text, 'Jobs'::text, 'Mental Health'::text, 'Business'::text, 'Resource'::text]))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_posts_excerpt_check' AND conrelid = 'public.blog_posts'::regclass) THEN ALTER TABLE public.blog_posts ADD CONSTRAINT blog_posts_excerpt_check CHECK ((length(excerpt) <= 300)); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_posts_read_time_check' AND conrelid = 'public.blog_posts'::regclass) THEN ALTER TABLE public.blog_posts ADD CONSTRAINT blog_posts_read_time_check CHECK (((read_time >= 1) AND (read_time <= 60))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_posts_slug_key' AND conrelid = 'public.blog_posts'::regclass) THEN ALTER TABLE public.blog_posts ADD CONSTRAINT blog_posts_slug_key UNIQUE (slug); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_posts_title_check' AND conrelid = 'public.blog_posts'::regclass) THEN ALTER TABLE public.blog_posts ADD CONSTRAINT blog_posts_title_check CHECK (((length(TRIM(BOTH FROM title)) >= 5) AND (length(TRIM(BOTH FROM title)) <= 200))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'connections_no_self' AND conrelid = 'public.connections'::regclass) THEN ALTER TABLE public.connections ADD CONSTRAINT connections_no_self CHECK ((requester_id <> recipient_id)); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'conversations_no_self' AND conrelid = 'public.conversations'::regclass) THEN ALTER TABLE public.conversations ADD CONSTRAINT conversations_no_self CHECK ((participant1_id <> participant2_id)); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'job_applications_cover_text_check' AND conrelid = 'public.job_applications'::regclass) THEN ALTER TABLE public.job_applications ADD CONSTRAINT job_applications_cover_text_check CHECK ((length(cover_text) <= 1000)); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'job_applications_unique' AND conrelid = 'public.job_applications'::regclass) THEN ALTER TABLE public.job_applications ADD CONSTRAINT job_applications_unique UNIQUE (job_id, user_id); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'jobs_company_check' AND conrelid = 'public.jobs'::regclass) THEN ALTER TABLE public.jobs ADD CONSTRAINT jobs_company_check CHECK (((length(TRIM(BOTH FROM company)) >= 2) AND (length(TRIM(BOTH FROM company)) <= 100))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'jobs_description_check' AND conrelid = 'public.jobs'::regclass) THEN ALTER TABLE public.jobs ADD CONSTRAINT jobs_description_check CHECK ((length(description) <= 1000)); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'jobs_title_check' AND conrelid = 'public.jobs'::regclass) THEN ALTER TABLE public.jobs ADD CONSTRAINT jobs_title_check CHECK (((length(TRIM(BOTH FROM title)) >= 2) AND (length(TRIM(BOTH FROM title)) <= 100))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_body_check' AND conrelid = 'public.messages'::regclass) THEN ALTER TABLE public.messages ADD CONSTRAINT messages_body_check CHECK (((length(TRIM(BOTH FROM body)) > 0) AND (length(body) <= 2000))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'notifications_body_check' AND conrelid = 'public.notifications'::regclass) THEN ALTER TABLE public.notifications ADD CONSTRAINT notifications_body_check CHECK (((length(body) >= 1) AND (length(body) <= 500))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'notifications_title_check' AND conrelid = 'public.notifications'::regclass) THEN ALTER TABLE public.notifications ADD CONSTRAINT notifications_title_check CHECK (((length(TRIM(BOTH FROM title)) >= 1) AND (length(TRIM(BOTH FROM title)) <= 100))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'likes_no_self' AND conrelid = 'public.profile_likes'::regclass) THEN ALTER TABLE public.profile_likes ADD CONSTRAINT likes_no_self CHECK ((liker_id <> liked_id)); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_age_check' AND conrelid = 'public.profiles'::regclass) THEN ALTER TABLE public.profiles ADD CONSTRAINT profiles_age_check CHECK (((age >= 18) AND (age <= 99))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_bio_check' AND conrelid = 'public.profiles'::regclass) THEN ALTER TABLE public.profiles ADD CONSTRAINT profiles_bio_check CHECK ((length(bio) <= 500)); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_email_key' AND conrelid = 'public.profiles'::regclass) THEN ALTER TABLE public.profiles ADD CONSTRAINT profiles_email_key UNIQUE (email); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_name_check' AND conrelid = 'public.profiles'::regclass) THEN ALTER TABLE public.profiles ADD CONSTRAINT profiles_name_check CHECK (((length(TRIM(BOTH FROM name)) >= 2) AND (length(TRIM(BOTH FROM name)) <= 60))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_profile_complete_check' AND conrelid = 'public.profiles'::regclass) THEN ALTER TABLE public.profiles ADD CONSTRAINT profiles_profile_complete_check CHECK (((profile_complete >= 0) AND (profile_complete <= 100))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_release_year_check' AND conrelid = 'public.profiles'::regclass) THEN ALTER TABLE public.profiles ADD CONSTRAINT profiles_release_year_check CHECK (((release_year >= 1970) AND (release_year <= (EXTRACT(year FROM (now() + '10 years'::interval)))::integer))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_state_check' AND conrelid = 'public.profiles'::regclass) THEN ALTER TABLE public.profiles ADD CONSTRAINT profiles_state_check CHECK ((state = ANY (ARRAY['AL'::text, 'AK'::text, 'AZ'::text, 'AR'::text, 'CA'::text, 'CO'::text, 'CT'::text, 'DE'::text, 'FL'::text, 'GA'::text, 'HI'::text, 'ID'::text, 'IL'::text, 'IN'::text, 'IA'::text, 'KS'::text, 'KY'::text, 'LA'::text, 'ME'::text, 'MD'::text, 'MA'::text, 'MI'::text, 'MN'::text, 'MS'::text, 'MO'::text, 'MT'::text, 'NE'::text, 'NV'::text, 'NH'::text, 'NJ'::text, 'NM'::text, 'NY'::text, 'NC'::text, 'ND'::text, 'OH'::text, 'OK'::text, 'OR'::text, 'PA'::text, 'RI'::text, 'SC'::text, 'SD'::text, 'TN'::text, 'TX'::text, 'UT'::text, 'VT'::text, 'VA'::text, 'WA'::text, 'WV'::text, 'WI'::text, 'WY'::text, 'DC'::text, 'Other'::text]))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'push_tokens_platform_check' AND conrelid = 'public.push_tokens'::regclass) THEN ALTER TABLE public.push_tokens ADD CONSTRAINT push_tokens_platform_check CHECK ((platform = ANY (ARRAY['ios'::text, 'android'::text, 'web'::text]))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'push_tokens_token_key' AND conrelid = 'public.push_tokens'::regclass) THEN ALTER TABLE public.push_tokens ADD CONSTRAINT push_tokens_token_key UNIQUE (token); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reports_details_check' AND conrelid = 'public.reports'::regclass) THEN ALTER TABLE public.reports ADD CONSTRAINT reports_details_check CHECK ((length(details) <= 1000)); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reports_has_target' AND conrelid = 'public.reports'::regclass) THEN ALTER TABLE public.reports ADD CONSTRAINT reports_has_target CHECK (((reported_user IS NOT NULL) OR (reported_post IS NOT NULL) OR (reported_msg IS NOT NULL))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reports_reason_check' AND conrelid = 'public.reports'::regclass) THEN ALTER TABLE public.reports ADD CONSTRAINT reports_reason_check CHECK (((length(TRIM(BOTH FROM reason)) >= 5) AND (length(TRIM(BOTH FROM reason)) <= 500))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'resources_category_check' AND conrelid = 'public.resources'::regclass) THEN ALTER TABLE public.resources ADD CONSTRAINT resources_category_check CHECK ((category = ANY (ARRAY['parole'::text, 'mental'::text, 'housing'::text, 'education'::text, 'employment'::text, 'legal'::text]))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'resources_description_check' AND conrelid = 'public.resources'::regclass) THEN ALTER TABLE public.resources ADD CONSTRAINT resources_description_check CHECK ((length(description) <= 500)); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'resources_name_check' AND conrelid = 'public.resources'::regclass) THEN ALTER TABLE public.resources ADD CONSTRAINT resources_name_check CHECK (((length(TRIM(BOTH FROM name)) >= 3) AND (length(TRIM(BOTH FROM name)) <= 200))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'security_events_severity_check' AND conrelid = 'public.security_events'::regclass) THEN ALTER TABLE public.security_events ADD CONSTRAINT security_events_severity_check CHECK ((severity = ANY (ARRAY['info'::text, 'warn'::text, 'critical'::text]))); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sentence_calculations_sentence_years_check' AND conrelid = 'public.sentence_calculations'::regclass) THEN ALTER TABLE public.sentence_calculations ADD CONSTRAINT sentence_calculations_sentence_years_check CHECK ((sentence_years > (0)::numeric)); END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admin_audit_log_admin_id_fkey' AND conrelid = 'public.admin_audit_log'::regclass) THEN ALTER TABLE public.admin_audit_log ADD CONSTRAINT admin_audit_log_admin_id_fkey FOREIGN KEY (admin_id) REFERENCES public.profiles(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_comments_author_id_fkey' AND conrelid = 'public.blog_comments'::regclass) THEN ALTER TABLE public.blog_comments ADD CONSTRAINT blog_comments_author_id_fkey FOREIGN KEY (author_id) REFERENCES public.profiles(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_comments_post_id_fkey' AND conrelid = 'public.blog_comments'::regclass) THEN ALTER TABLE public.blog_comments ADD CONSTRAINT blog_comments_post_id_fkey FOREIGN KEY (post_id) REFERENCES public.blog_posts(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_likes_post_id_fkey' AND conrelid = 'public.blog_likes'::regclass) THEN ALTER TABLE public.blog_likes ADD CONSTRAINT blog_likes_post_id_fkey FOREIGN KEY (post_id) REFERENCES public.blog_posts(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_likes_user_id_fkey' AND conrelid = 'public.blog_likes'::regclass) THEN ALTER TABLE public.blog_likes ADD CONSTRAINT blog_likes_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'blog_posts_author_id_fkey' AND conrelid = 'public.blog_posts'::regclass) THEN ALTER TABLE public.blog_posts ADD CONSTRAINT blog_posts_author_id_fkey FOREIGN KEY (author_id) REFERENCES public.profiles(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'connections_recipient_id_fkey' AND conrelid = 'public.connections'::regclass) THEN ALTER TABLE public.connections ADD CONSTRAINT connections_recipient_id_fkey FOREIGN KEY (recipient_id) REFERENCES public.profiles(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'connections_requester_id_fkey' AND conrelid = 'public.connections'::regclass) THEN ALTER TABLE public.connections ADD CONSTRAINT connections_requester_id_fkey FOREIGN KEY (requester_id) REFERENCES public.profiles(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'conversations_participant1_id_fkey' AND conrelid = 'public.conversations'::regclass) THEN ALTER TABLE public.conversations ADD CONSTRAINT conversations_participant1_id_fkey FOREIGN KEY (participant1_id) REFERENCES public.profiles(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'conversations_participant2_id_fkey' AND conrelid = 'public.conversations'::regclass) THEN ALTER TABLE public.conversations ADD CONSTRAINT conversations_participant2_id_fkey FOREIGN KEY (participant2_id) REFERENCES public.profiles(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'job_applications_job_id_fkey' AND conrelid = 'public.job_applications'::regclass) THEN ALTER TABLE public.job_applications ADD CONSTRAINT job_applications_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.jobs(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'job_applications_user_id_fkey' AND conrelid = 'public.job_applications'::regclass) THEN ALTER TABLE public.job_applications ADD CONSTRAINT job_applications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'jobs_posted_by_fkey' AND conrelid = 'public.jobs'::regclass) THEN ALTER TABLE public.jobs ADD CONSTRAINT jobs_posted_by_fkey FOREIGN KEY (posted_by) REFERENCES public.profiles(id) ON DELETE SET NULL; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_conversation_id_fkey' AND conrelid = 'public.messages'::regclass) THEN ALTER TABLE public.messages ADD CONSTRAINT messages_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.conversations(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_sender_id_fkey' AND conrelid = 'public.messages'::regclass) THEN ALTER TABLE public.messages ADD CONSTRAINT messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES public.profiles(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'notifications_user_id_fkey' AND conrelid = 'public.notifications'::regclass) THEN ALTER TABLE public.notifications ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profile_likes_liked_id_fkey' AND conrelid = 'public.profile_likes'::regclass) THEN ALTER TABLE public.profile_likes ADD CONSTRAINT profile_likes_liked_id_fkey FOREIGN KEY (liked_id) REFERENCES public.profiles(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profile_likes_liker_id_fkey' AND conrelid = 'public.profile_likes'::regclass) THEN ALTER TABLE public.profile_likes ADD CONSTRAINT profile_likes_liker_id_fkey FOREIGN KEY (liker_id) REFERENCES public.profiles(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'push_tokens_user_id_fkey' AND conrelid = 'public.push_tokens'::regclass) THEN ALTER TABLE public.push_tokens ADD CONSTRAINT push_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reports_reported_msg_fkey' AND conrelid = 'public.reports'::regclass) THEN ALTER TABLE public.reports ADD CONSTRAINT reports_reported_msg_fkey FOREIGN KEY (reported_msg) REFERENCES public.messages(id) ON DELETE SET NULL; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reports_reported_post_fkey' AND conrelid = 'public.reports'::regclass) THEN ALTER TABLE public.reports ADD CONSTRAINT reports_reported_post_fkey FOREIGN KEY (reported_post) REFERENCES public.blog_posts(id) ON DELETE SET NULL; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reports_reported_user_fkey' AND conrelid = 'public.reports'::regclass) THEN ALTER TABLE public.reports ADD CONSTRAINT reports_reported_user_fkey FOREIGN KEY (reported_user) REFERENCES public.profiles(id) ON DELETE SET NULL; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reports_reporter_id_fkey' AND conrelid = 'public.reports'::regclass) THEN ALTER TABLE public.reports ADD CONSTRAINT reports_reporter_id_fkey FOREIGN KEY (reporter_id) REFERENCES public.profiles(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reports_reviewed_by_fkey' AND conrelid = 'public.reports'::regclass) THEN ALTER TABLE public.reports ADD CONSTRAINT reports_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES public.profiles(id) ON DELETE SET NULL; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'saved_jobs_job_id_fkey' AND conrelid = 'public.saved_jobs'::regclass) THEN ALTER TABLE public.saved_jobs ADD CONSTRAINT saved_jobs_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.jobs(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'saved_jobs_user_id_fkey' AND conrelid = 'public.saved_jobs'::regclass) THEN ALTER TABLE public.saved_jobs ADD CONSTRAINT saved_jobs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'security_events_user_id_fkey' AND conrelid = 'public.security_events'::regclass) THEN ALTER TABLE public.security_events ADD CONSTRAINT security_events_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE SET NULL; END IF; END $c$;
DO $c$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sentence_calculations_user_id_fkey' AND conrelid = 'public.sentence_calculations'::regclass) THEN ALTER TABLE public.sentence_calculations ADD CONSTRAINT sentence_calculations_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE SET NULL; END IF; END $c$;
-- profiles.id is the Neon Auth user id. Linked only where neon_auth exists.
DO $c$ BEGIN
  IF to_regclass('neon_auth."user"') IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_id_fkey' AND conrelid = 'public.profiles'::regclass) THEN
    ALTER TABLE public.profiles ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES neon_auth."user"(id) ON DELETE CASCADE;
  END IF;
END $c$;

-- ── Indexes ─────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_admin_audit_admin ON public.admin_audit_log USING btree (admin_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_target ON public.admin_audit_log USING btree (target_id, target_type);
CREATE INDEX IF NOT EXISTS idx_comments_post ON public.blog_comments USING btree (post_id, created_at) WHERE (is_flagged = false);
CREATE INDEX IF NOT EXISTS idx_blog_likes_post ON public.blog_likes USING btree (post_id);
CREATE INDEX IF NOT EXISTS idx_blog_category ON public.blog_posts USING btree (category) WHERE (is_published = true);
CREATE INDEX IF NOT EXISTS idx_blog_featured ON public.blog_posts USING btree (published_at DESC) WHERE ((is_featured = true) AND (is_published = true));
CREATE INDEX IF NOT EXISTS idx_blog_published ON public.blog_posts USING btree (published_at DESC) WHERE (is_published = true);
CREATE INDEX IF NOT EXISTS idx_blog_search ON public.blog_posts USING gin (to_tsvector('english'::regconfig, ((title || ' '::text) || COALESCE(excerpt, ''::text))));
CREATE UNIQUE INDEX IF NOT EXISTS connections_unique ON public.connections USING btree (LEAST((requester_id)::text, (recipient_id)::text), GREATEST((requester_id)::text, (recipient_id)::text));
CREATE INDEX IF NOT EXISTS idx_connections_recipient ON public.connections USING btree (recipient_id);
CREATE INDEX IF NOT EXISTS idx_connections_requester ON public.connections USING btree (requester_id);
CREATE INDEX IF NOT EXISTS idx_connections_status ON public.connections USING btree (status);
CREATE UNIQUE INDEX IF NOT EXISTS conversations_unique ON public.conversations USING btree (LEAST((participant1_id)::text, (participant2_id)::text), GREATEST((participant1_id)::text, (participant2_id)::text));
CREATE INDEX IF NOT EXISTS idx_conversations_p1 ON public.conversations USING btree (participant1_id);
CREATE INDEX IF NOT EXISTS idx_conversations_p2 ON public.conversations USING btree (participant2_id);
CREATE INDEX IF NOT EXISTS idx_conversations_updated ON public.conversations USING btree (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_job_applications_job ON public.job_applications USING btree (job_id);
CREATE INDEX IF NOT EXISTS idx_job_applications_status ON public.job_applications USING btree (status);
CREATE INDEX IF NOT EXISTS idx_job_applications_user ON public.job_applications USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_jobs_active ON public.jobs USING btree (posted_at DESC) WHERE (is_active = true);
CREATE INDEX IF NOT EXISTS idx_jobs_btb ON public.jobs USING btree (ban_the_box) WHERE (is_active = true);
CREATE INDEX IF NOT EXISTS idx_jobs_search ON public.jobs USING gin (to_tsvector('english'::regconfig, ((((title || ' '::text) || company) || ' '::text) || COALESCE(description, ''::text))));
CREATE INDEX IF NOT EXISTS idx_jobs_state ON public.jobs USING btree (state) WHERE (is_active = true);
CREATE INDEX IF NOT EXISTS idx_jobs_type ON public.jobs USING btree (job_type) WHERE (is_active = true);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON public.messages USING btree (conversation_id, created_at) WHERE (is_deleted = false);
CREATE INDEX IF NOT EXISTS idx_messages_sender ON public.messages USING btree (sender_id);
CREATE INDEX IF NOT EXISTS idx_messages_unread ON public.messages USING btree (conversation_id) WHERE ((is_read = false) AND (is_deleted = false));
CREATE INDEX IF NOT EXISTS idx_notif_user_all ON public.notifications USING btree (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notif_user_unread ON public.notifications USING btree (user_id, created_at DESC) WHERE (is_read = false);
CREATE INDEX IF NOT EXISTS idx_profile_likes_liked ON public.profile_likes USING btree (liked_id);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles USING btree (email);
CREATE INDEX IF NOT EXISTS idx_profiles_last_seen ON public.profiles USING btree (last_seen DESC) WHERE (is_banned = false);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles USING btree (role) WHERE (is_banned = false);
CREATE INDEX IF NOT EXISTS idx_profiles_search ON public.profiles USING gin (to_tsvector('english'::regconfig, ((name || ' '::text) || COALESCE(bio, ''::text))));
CREATE INDEX IF NOT EXISTS idx_profiles_state ON public.profiles USING btree (state) WHERE (is_banned = false);
CREATE INDEX IF NOT EXISTS idx_push_tokens_user ON public.push_tokens USING btree (user_id) WHERE (is_active = true);
CREATE INDEX IF NOT EXISTS idx_rate_limit_lookup ON public.rate_limit_log USING btree (identifier, action, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_reporter ON public.reports USING btree (reporter_id);
CREATE INDEX IF NOT EXISTS idx_reports_status ON public.reports USING btree (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_resources_category ON public.resources USING btree (category, sort_order) WHERE (is_active = true);
CREATE INDEX IF NOT EXISTS idx_resources_state ON public.resources USING btree (state) WHERE (is_active = true);
CREATE INDEX IF NOT EXISTS idx_resources_urgent ON public.resources USING btree (category) WHERE ((is_urgent = true) AND (is_active = true));
CREATE INDEX IF NOT EXISTS idx_saved_jobs_user ON public.saved_jobs USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_security_critical ON public.security_events USING btree (created_at DESC) WHERE (severity = 'critical'::text);
CREATE INDEX IF NOT EXISTS idx_security_type ON public.security_events USING btree (event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_user ON public.security_events USING btree (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_calc_user ON public.sentence_calculations USING btree (user_id, created_at DESC);

-- ── Functions ───────────────────────────────────────────────────
-- (fn_notify_message / fn_notify_notification come from 002.)
CREATE OR REPLACE FUNCTION public.fn_auto_lock_account()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
AS $function$
BEGIN
  IF NEW.login_attempts >= 5 AND OLD.login_attempts < 5 THEN
    NEW.locked_until := NOW() + INTERVAL '15 minutes';
    INSERT INTO security_events (user_id, event_type, severity, details)
    VALUES (NEW.id, 'ACCOUNT_LOCKED', 'critical',
      jsonb_build_object('login_attempts', NEW.login_attempts));
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_ban_user(p_target_id uuid, p_reason text, p_expires_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_caller_role user_role;
BEGIN
  SELECT role INTO v_caller_role FROM profiles WHERE id = auth.uid();

  IF v_caller_role NOT IN ('admin', 'super_admin') THEN
    RAISE EXCEPTION 'Permission denied.';
  END IF;
  IF p_target_id = auth.uid() THEN
    RAISE EXCEPTION 'Admins cannot ban themselves.';
  END IF;
  IF v_caller_role = 'admin' AND EXISTS (
    SELECT 1 FROM profiles WHERE id = p_target_id AND role IN ('admin', 'super_admin')
  ) THEN
    RAISE EXCEPTION 'Only super_admin can ban other admins.';
  END IF;

  UPDATE profiles
  SET
    is_banned      = TRUE,
    ban_reason     = p_reason,
    ban_expires_at = p_expires_at
  WHERE id = p_target_id;

  UPDATE push_tokens SET is_active = FALSE WHERE user_id = p_target_id;

  INSERT INTO admin_audit_log (admin_id, action, target_type, target_id, details)
  VALUES (auth.uid(), 'BAN_USER', 'profile', p_target_id,
    jsonb_build_object('reason', p_reason, 'expires_at', p_expires_at));

  INSERT INTO security_events (user_id, event_type, severity, details)
  VALUES (p_target_id, 'ACCOUNT_BANNED', 'critical',
    jsonb_build_object('reason', p_reason, 'banned_by', auth.uid()));
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_blog_publish()
 RETURNS trigger LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.is_published = TRUE AND OLD.is_published = FALSE THEN
    NEW.published_at := NOW();
  END IF;
  IF NEW.is_published = FALSE THEN
    NEW.published_at := NULL;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_blog_slug()
 RETURNS trigger LANGUAGE plpgsql
AS $function$
DECLARE v_slug TEXT;
BEGIN
  IF NEW.slug IS NULL OR NEW.slug = '' THEN
    v_slug := LOWER(REGEXP_REPLACE(TRIM(NEW.title), '[^a-zA-Z0-9\s]', '', 'g'));
    v_slug := REGEXP_REPLACE(v_slug, '\s+', '-', 'g');
    v_slug := LEFT(v_slug, 80);
    v_slug := v_slug || '-' || LEFT(uuid_generate_v4()::TEXT, 8);
    NEW.slug := v_slug;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_calculate_profile_complete()
 RETURNS trigger LANGUAGE plpgsql
AS $function$
DECLARE score INT := 0;
BEGIN
  IF NEW.name IS NOT NULL AND TRIM(NEW.name) != ''    THEN score := score + 20; END IF;
  IF NEW.age IS NOT NULL                               THEN score := score + 20; END IF;
  IF NEW.state IS NOT NULL                             THEN score := score + 20; END IF;
  IF NEW.bio IS NOT NULL AND TRIM(NEW.bio) != ''       THEN score := score + 20; END IF;
  IF array_length(NEW.interests, 1) > 0               THEN score := score + 20; END IF;
  NEW.profile_complete := score;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_change_user_role(p_target_id uuid, p_new_role user_role)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_caller_role user_role;
BEGIN
  SELECT role INTO v_caller_role FROM profiles WHERE id = auth.uid();

  IF v_caller_role != 'super_admin' THEN
    RAISE EXCEPTION 'Permission denied: only super_admin can change roles.';
  END IF;

  IF p_new_role != 'super_admin' THEN
    IF (SELECT role FROM profiles WHERE id = p_target_id) = 'super_admin' THEN
      IF (SELECT COUNT(*) FROM profiles WHERE role = 'super_admin') <= 1 THEN
        RAISE EXCEPTION 'Cannot demote the last super_admin.';
      END IF;
    END IF;
  END IF;

  UPDATE profiles SET role = p_new_role WHERE id = p_target_id;

  INSERT INTO admin_audit_log (admin_id, action, target_type, target_id, details)
  VALUES (auth.uid(), 'ROLE_CHANGE', 'profile', p_target_id,
    jsonb_build_object('new_role', p_new_role));
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_check_rate_limit(p_identifier text, p_action text, p_limit integer, p_window_sec integer)
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_count INT;
BEGIN
  SELECT COUNT(*) INTO v_count
  FROM rate_limit_log
  WHERE identifier = p_identifier
    AND action = p_action
    AND created_at > NOW() - (p_window_sec || ' seconds')::INTERVAL;

  IF v_count >= p_limit THEN
    RETURN FALSE;
  END IF;

  INSERT INTO rate_limit_log (identifier, action) VALUES (p_identifier, p_action);
  RETURN TRUE;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_handle_mutual_like()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE
  v_liker_name  TEXT;
  v_liked_name  TEXT;
BEGIN
  SELECT name INTO v_liker_name FROM profiles WHERE id = NEW.liker_id;
  SELECT name INTO v_liked_name FROM profiles WHERE id = NEW.liked_id;

  IF EXISTS (
    SELECT 1 FROM profile_likes
    WHERE liker_id = NEW.liked_id AND liked_id = NEW.liker_id
  ) THEN
    INSERT INTO connections (requester_id, recipient_id, status)
    VALUES (NEW.liker_id, NEW.liked_id, 'accepted')
    ON CONFLICT DO NOTHING;

    INSERT INTO notifications (user_id, type, title, body, data)
    VALUES
      (NEW.liker_id, 'match', 'It''s a Match! 🎉',
       'You and ' || v_liked_name || ' liked each other!',
       jsonb_build_object('matched_user_id', NEW.liked_id)),
      (NEW.liked_id, 'match', 'It''s a Match! 🎉',
       'You and ' || v_liker_name || ' liked each other!',
       jsonb_build_object('matched_user_id', NEW.liker_id));
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_handle_new_user()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
AS $function$
BEGIN
  INSERT INTO profiles (id, email, name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(
      NULLIF(NEW.name, ''),
      SPLIT_PART(NEW.email, '@', 1)
    )
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_increment_job_applications()
 RETURNS trigger LANGUAGE plpgsql
AS $function$
BEGIN
  UPDATE jobs SET applications_count = applications_count + 1 WHERE id = NEW.job_id;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_moderate_content(p_text text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE
  v_clean TEXT := TRIM(p_text);
BEGIN
  IF LENGTH(v_clean) = 0 THEN
    RETURN jsonb_build_object('ok', FALSE, 'reason', 'Content cannot be empty.');
  END IF;
  IF LENGTH(v_clean) > 2000 THEN
    RETURN jsonb_build_object('ok', FALSE, 'reason', 'Content exceeds 2000 characters.');
  END IF;
  IF v_clean ~* '(union\s+select|drop\s+table|insert\s+into\s+\w|delete\s+from\s+\w|exec\s*\(|<script[\s>]|javascript:)' THEN
    INSERT INTO security_events (event_type, severity, details)
    VALUES ('INJECTION_ATTEMPT', 'critical',
      jsonb_build_object('preview', LEFT(v_clean, 100)));
    RETURN jsonb_build_object('ok', FALSE, 'reason', 'Invalid content detected.');
  END IF;
  RETURN jsonb_build_object('ok', TRUE, 'clean', v_clean);
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_prevent_escalation()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
AS $function$
BEGIN
  IF OLD.role IS DISTINCT FROM NEW.role THEN
    IF NOT EXISTS (
      SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'super_admin'
    ) THEN
      RAISE EXCEPTION 'Permission denied: role changes require super_admin.';
    END IF;
  END IF;
  IF OLD.is_banned = TRUE AND NEW.is_banned = FALSE THEN
    IF NOT EXISTS (
      SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'super_admin')
    ) AND auth.uid() = NEW.id THEN
      RAISE EXCEPTION 'Permission denied: cannot unban your own account.';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_update_comments_count()
 RETURNS trigger LANGUAGE plpgsql
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE blog_posts SET comments_count = comments_count + 1 WHERE id = NEW.post_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE blog_posts SET comments_count = GREATEST(comments_count - 1, 0) WHERE id = OLD.post_id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_update_conversation_on_message()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE
  v_recipient_id  UUID;
  v_sender_name   TEXT;
BEGIN
  SELECT
    CASE
      WHEN participant1_id = NEW.sender_id THEN participant2_id
      ELSE participant1_id
    END INTO v_recipient_id
  FROM conversations WHERE id = NEW.conversation_id;

  SELECT name INTO v_sender_name FROM profiles WHERE id = NEW.sender_id;

  UPDATE conversations
  SET
    last_message    = LEFT(NEW.body, 100),
    last_message_at = NEW.created_at,
    updated_at      = NEW.created_at,
    unread_count_p1 = CASE
      WHEN participant1_id = v_recipient_id THEN unread_count_p1 + 1
      ELSE unread_count_p1
    END,
    unread_count_p2 = CASE
      WHEN participant2_id = v_recipient_id THEN unread_count_p2 + 1
      ELSE unread_count_p2
    END
  WHERE id = NEW.conversation_id;

  INSERT INTO notifications (user_id, type, title, body, data)
  VALUES (
    v_recipient_id,
    'message',
    'New Message from ' || v_sender_name,
    LEFT(NEW.body, 80),
    jsonb_build_object(
      'conversation_id', NEW.conversation_id,
      'sender_id',       NEW.sender_id,
      'sender_name',     v_sender_name
    )
  );

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.fn_update_likes_count()
 RETURNS trigger LANGUAGE plpgsql
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE blog_posts SET likes_count = likes_count + 1 WHERE id = NEW.post_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE blog_posts SET likes_count = GREATEST(likes_count - 1, 0) WHERE id = OLD.post_id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$function$;

-- ── Triggers ────────────────────────────────────────────────────
-- (trg_notify_message / trg_notify_notification come from 002.)
DROP TRIGGER IF EXISTS trg_auto_lock ON public.profiles;
CREATE TRIGGER trg_auto_lock BEFORE UPDATE OF login_attempts ON public.profiles FOR EACH ROW EXECUTE FUNCTION fn_auto_lock_account();
DROP TRIGGER IF EXISTS trg_prevent_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_escalation BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION fn_prevent_escalation();
DROP TRIGGER IF EXISTS trg_profile_complete ON public.profiles;
CREATE TRIGGER trg_profile_complete BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION fn_calculate_profile_complete();
DROP TRIGGER IF EXISTS trg_blog_publish ON public.blog_posts;
CREATE TRIGGER trg_blog_publish BEFORE UPDATE ON public.blog_posts FOR EACH ROW EXECUTE FUNCTION fn_blog_publish();
DROP TRIGGER IF EXISTS trg_blog_slug ON public.blog_posts;
CREATE TRIGGER trg_blog_slug BEFORE INSERT ON public.blog_posts FOR EACH ROW EXECUTE FUNCTION fn_blog_slug();
DROP TRIGGER IF EXISTS trg_comments_count ON public.blog_comments;
CREATE TRIGGER trg_comments_count AFTER INSERT OR DELETE ON public.blog_comments FOR EACH ROW EXECUTE FUNCTION fn_update_comments_count();
DROP TRIGGER IF EXISTS trg_likes_count ON public.blog_likes;
CREATE TRIGGER trg_likes_count AFTER INSERT OR DELETE ON public.blog_likes FOR EACH ROW EXECUTE FUNCTION fn_update_likes_count();
DROP TRIGGER IF EXISTS trg_job_application_count ON public.job_applications;
CREATE TRIGGER trg_job_application_count AFTER INSERT ON public.job_applications FOR EACH ROW EXECUTE FUNCTION fn_increment_job_applications();
DROP TRIGGER IF EXISTS trg_message_insert ON public.messages;
CREATE TRIGGER trg_message_insert AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION fn_update_conversation_on_message();
DROP TRIGGER IF EXISTS trg_mutual_like ON public.profile_likes;
CREATE TRIGGER trg_mutual_like AFTER INSERT ON public.profile_likes FOR EACH ROW EXECUTE FUNCTION fn_handle_mutual_like();

-- A new Neon Auth user gets a profile row. Only where neon_auth exists.
DO $s$ BEGIN
  IF to_regclass('neon_auth."user"') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_on_auth_user_created ON neon_auth."user";
    CREATE TRIGGER trg_on_auth_user_created AFTER INSERT ON neon_auth."user"
      FOR EACH ROW EXECUTE FUNCTION public.fn_handle_new_user();
  END IF;
END $s$;

-- ── Views ───────────────────────────────────────────────────────
CREATE OR REPLACE VIEW public.v_member_stats AS
 SELECT id, name, state, offense_type, interests, is_verified, profile_complete, last_seen, created_at,
    CASE
        WHEN last_seen > (now() - '00:15:00'::interval) THEN 'Online'::text
        WHEN last_seen > (now() - '24:00:00'::interval) THEN 'Recently active'::text
        WHEN last_seen > (now() - '7 days'::interval) THEN 'Active this week'::text
        ELSE 'Active this month'::text
    END AS presence_label,
    ( SELECT count(*) AS count FROM connections c
      WHERE (c.requester_id = p.id OR c.recipient_id = p.id) AND c.status = 'accepted'::connection_status) AS connection_count,
    ( SELECT count(*) AS count FROM messages m WHERE m.sender_id = p.id) AS message_count,
    ( SELECT count(*) AS count FROM job_applications ja WHERE ja.user_id = p.id) AS job_apps
   FROM profiles p
  WHERE is_banned = false;

CREATE OR REPLACE VIEW public.v_platform_stats AS
 SELECT ( SELECT count(*) AS count FROM profiles WHERE profiles.is_banned = false) AS total_members,
    ( SELECT count(*) AS count FROM profiles WHERE profiles.created_at > (now() - '7 days'::interval)) AS new_members_7d,
    ( SELECT count(*) AS count FROM profiles WHERE profiles.last_seen > (now() - '00:15:00'::interval)) AS online_now,
    ( SELECT count(*) AS count FROM messages WHERE messages.created_at > (now() - '24:00:00'::interval)) AS messages_24h,
    ( SELECT count(*) AS count FROM jobs WHERE jobs.is_active = true) AS active_jobs,
    ( SELECT count(*) AS count FROM job_applications WHERE job_applications.created_at > (now() - '7 days'::interval)) AS applications_7d,
    ( SELECT count(*) AS count FROM reports WHERE reports.status = 'pending'::report_status) AS pending_reports,
    ( SELECT count(*) AS count FROM blog_posts WHERE blog_posts.is_published = true) AS published_posts;

CREATE OR REPLACE VIEW public.v_public_profiles AS
 SELECT id, name, avatar_initials, age, state, bio, offense_type, release_year, interests, is_verified, profile_complete,
    CASE
        WHEN last_seen > (now() - '00:15:00'::interval) THEN 'Online'::text
        WHEN last_seen > (now() - '24:00:00'::interval) THEN 'Recently active'::text
        WHEN last_seen > (now() - '7 days'::interval) THEN 'Active this week'::text
        ELSE 'Active this month'::text
    END AS last_seen_label,
    created_at
   FROM profiles
  WHERE is_banned = false;

-- ── Scheduled cleanup (pg_cron, where installed) ────────────────
DO $j$ BEGIN
  IF to_regnamespace('cron') IS NOT NULL THEN
    PERFORM cron.schedule('clean-old-notifications', '0 3 * * 0',
      $q$DELETE FROM notifications WHERE is_read = TRUE AND created_at < NOW() - INTERVAL '90 days'$q$);
    PERFORM cron.schedule('clean-old-security-events', '0 4 * * 0',
      $q$DELETE FROM security_events WHERE severity = 'info' AND created_at < NOW() - INTERVAL '30 days'$q$);
    PERFORM cron.schedule('clean-rate-limits', '*/30 * * * *',
      $q$DELETE FROM rate_limit_log WHERE created_at < NOW() - INTERVAL '24 hours'$q$);
    PERFORM cron.schedule('expire-jobs', '0 2 * * *',
      $q$UPDATE jobs SET is_active = FALSE WHERE expires_at < NOW() AND is_active = TRUE$q$);
    PERFORM cron.schedule('lift-temp-bans', '0 */6 * * *',
      $q$UPDATE profiles SET is_banned = FALSE, ban_reason = NULL, ban_expires_at = NULL WHERE ban_expires_at IS NOT NULL AND ban_expires_at < NOW() AND is_banned = TRUE$q$);
  END IF;
END $j$;

COMMIT;
