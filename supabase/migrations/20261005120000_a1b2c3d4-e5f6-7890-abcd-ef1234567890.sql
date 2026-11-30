-- Phase 1 (overhaul/trainer-saas-foundation): multi-tenant trainer -> client data model.
-- Replaces the demo-era `profiles` table (left untouched so the demo UI keeps working).
-- "Built for One. Ready for Many.": a trainer's own personal client row lives under
-- their trainer account, so the same tables serve solo use and trainer SaaS.

-- ============ TRAINERS ============
CREATE TABLE public.trainers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  business_name TEXT,
  email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.trainers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Trainers can view their own trainer row"
  ON public.trainers FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Trainers can create their own trainer row"
  ON public.trainers FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Trainers can update their own trainer row"
  ON public.trainers FOR UPDATE USING (auth.uid() = user_id);

-- ============ CLIENTS ============
CREATE TABLE public.clients (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  trainer_id UUID NOT NULL REFERENCES public.trainers(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  age INTEGER CHECK (age IS NULL OR (age >= 0 AND age <= 150)),
  gender TEXT CHECK (gender IS NULL OR gender IN ('Male', 'Female', 'Other')),
  height_in NUMERIC,
  activity_level TEXT CHECK (activity_level IS NULL OR activity_level IN ('sedentary','light','moderate','active','very_active')),
  goal TEXT CHECK (goal IS NULL OR goal IN ('lose','gain','maintain')),
  start_weight_lbs NUMERIC,
  target_weight_lbs NUMERIC,
  work_week_hours NUMERIC,              -- professional stress metric (e.g. 37.5)
  timezone TEXT NOT NULL DEFAULT 'America/New_York',
  invite_status TEXT NOT NULL DEFAULT 'active'
    CHECK (invite_status IN ('invited','active','paused','archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Trainers manage their own clients"
  ON public.clients FOR ALL
  USING (EXISTS (SELECT 1 FROM public.trainers t WHERE t.id = clients.trainer_id AND t.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.trainers t WHERE t.id = clients.trainer_id AND t.user_id = auth.uid()));

-- Helper: does the signed-in trainer own this client? (SECURITY DEFINER avoids RLS recursion)
CREATE OR REPLACE FUNCTION public.trainer_owns_client(p_client_id UUID)
RETURNS BOOLEAN
LANGUAGE sql SECURITY DEFINER STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.clients c
    JOIN public.trainers t ON t.id = c.trainer_id
    WHERE c.id = p_client_id AND t.user_id = auth.uid()
  );
$$;

-- ============ DAILY LEDGERS ============
-- The "Official Daily Ledger": weigh-in, meals (Time|Entry|Cal|Prt), workouts, TDEE, NET, Open/Closed.
CREATE TABLE public.daily_ledgers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  ledger_date DATE NOT NULL,
  weigh_in_lbs NUMERIC,
  meals JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- meal item: {"time":"12:30","entry":"chicken gyro","calories":600,"protein_g":45}
  workouts JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- workout item: {"exercise":"DB shoulder press","sets":4,"reps":"10","weight":35,"unit":"lb","duration_min":null,"calories_burned":null,"notes":null}
  est_tdee INTEGER NOT NULL DEFAULT 2800,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  coach_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (client_id, ledger_date)
);
ALTER TABLE public.daily_ledgers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Trainers manage their clients' ledgers"
  ON public.daily_ledgers FOR ALL
  USING (public.trainer_owns_client(client_id))
  WITH CHECK (public.trainer_owns_client(client_id));

-- ============ MD VAULT ============
-- Clinical guardrails per client: injuries, conditions, meds, inflammatory triggers.
-- This is the RAG context source for the AI coach's safety auditing.
CREATE TABLE public.md_vault (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  client_id UUID NOT NULL UNIQUE REFERENCES public.clients(id) ON DELETE CASCADE,
  injuries JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- injury item: {"area":"left elbow","type":"surgery","date":"2023-05-01","severity":"moderate","restrictions":["no heavy overhead pressing","no dips"],"notes":"..."}
  conditions JSONB NOT NULL DEFAULT '[]'::jsonb,
  medications JSONB NOT NULL DEFAULT '[]'::jsonb,
  inflammatory_triggers JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- e.g. ["dairy","excess sugar","alcohol"]
  notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.md_vault ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Trainers manage their clients' MD vaults"
  ON public.md_vault FOR ALL
  USING (public.trainer_owns_client(client_id))
  WITH CHECK (public.trainer_owns_client(client_id));

-- ============ CHAT THREADS & MESSAGES ============
CREATE TABLE public.chat_threads (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  title TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.chat_threads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Trainers manage their clients' chat threads"
  ON public.chat_threads FOR ALL
  USING (public.trainer_owns_client(client_id))
  WITH CHECK (public.trainer_owns_client(client_id));

CREATE TABLE public.chat_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  thread_id UUID NOT NULL REFERENCES public.chat_threads(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','assistant','system')),
  content TEXT NOT NULL,
  parsed JSONB,
  -- structured extraction from the coach: {"meals_added":[...],"workouts_added":[...],"weigh_in_lbs":191.6,"day_status":"open","flags":[...]}
  ledger_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Trainers manage their clients' chat messages"
  ON public.chat_messages FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.chat_threads th
    WHERE th.id = chat_messages.thread_id AND public.trainer_owns_client(th.client_id)
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.chat_threads th
    WHERE th.id = chat_messages.thread_id AND public.trainer_owns_client(th.client_id)
  ));

-- Updated-at triggers
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER trg_trainers_touch BEFORE UPDATE ON public.trainers
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_clients_touch BEFORE UPDATE ON public.clients
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_ledgers_touch BEFORE UPDATE ON public.daily_ledgers
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_threads_touch BEFORE UPDATE ON public.chat_threads
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
