-- Phase 3b (feature/invite-protocols-sharing):
-- 1) Client invite/claim: clients.auth_user_id links a roster row to the
--    client's own login. RLS: trainers keep full control of their roster;
--    an invited person can CLAIM the row whose email matches their auth
--    email; a claimed client can read/write their own client row, ledgers,
--    MD vault, chat threads and chat messages — nothing else.
-- 2) Workout protocol library: workout_protocols table (seeded with the 21
--    named protocols from the fellowship-era library, persona groupings
--    removed) + daily_ledgers.protocol for the day's selected protocol.

-- ============ CLIENTS: auth link ============
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS clients_auth_user_idx ON public.clients (auth_user_id);
CREATE INDEX IF NOT EXISTS clients_invite_email_idx
  ON public.clients (lower(email)) WHERE invite_status = 'invited';

-- Helper: does the signed-in user own this client row as the CLIENT?
CREATE OR REPLACE FUNCTION public.is_client_owner(p_client_id UUID)
RETURNS BOOLEAN
LANGUAGE sql SECURITY DEFINER STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.clients c
    WHERE c.id = p_client_id AND c.auth_user_id = auth.uid()
  );
$$;

-- An invited person can see + claim the invited row addressed to their
-- own auth email (auth_user_id still null). The WITH CHECK pins the claim
-- to their own uid, so a claim can never attach someone else's login.
CREATE POLICY "Invited clients can claim their row"
  ON public.clients FOR UPDATE
  USING (
    auth_user_id IS NULL
    AND invite_status = 'invited'
    AND email IS NOT NULL
    AND lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  )
  WITH CHECK (auth_user_id = auth.uid());

CREATE POLICY "Invited clients can view their invite"
  ON public.clients FOR SELECT
  USING (
    auth_user_id IS NULL
    AND invite_status = 'invited'
    AND email IS NOT NULL
    AND lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

-- A claimed client manages their own client row.
CREATE POLICY "Clients manage their own client row"
  ON public.clients FOR ALL
  USING (auth_user_id = auth.uid())
  WITH CHECK (auth_user_id = auth.uid());

-- ============ CHILD TABLES: client-owner access ============
CREATE POLICY "Clients manage their own ledgers"
  ON public.daily_ledgers FOR ALL
  USING (public.is_client_owner(client_id))
  WITH CHECK (public.is_client_owner(client_id));

CREATE POLICY "Clients manage their own MD vault"
  ON public.md_vault FOR ALL
  USING (public.is_client_owner(client_id))
  WITH CHECK (public.is_client_owner(client_id));

CREATE POLICY "Clients manage their own chat threads"
  ON public.chat_threads FOR ALL
  USING (public.is_client_owner(client_id))
  WITH CHECK (public.is_client_owner(client_id));

CREATE POLICY "Clients manage their own chat messages"
  ON public.chat_messages FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.chat_threads th
    WHERE th.id = chat_messages.thread_id AND public.is_client_owner(th.client_id)
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.chat_threads th
    WHERE th.id = chat_messages.thread_id AND public.is_client_owner(th.client_id)
  ));

-- ============ DAILY LEDGERS: selected protocol ============
ALTER TABLE public.daily_ledgers ADD COLUMN IF NOT EXISTS protocol TEXT;

-- ============ WORKOUT PROTOCOL LIBRARY ============
CREATE TABLE IF NOT EXISTS public.workout_protocols (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  goal_tags TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.workout_protocols ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read protocols"
  ON public.workout_protocols FOR SELECT
  TO authenticated
  USING (true);

INSERT INTO public.workout_protocols (id, name, category, description, goal_tags) VALUES
  (1,  'Larry Scott Pump',     'Gain',        'High-volume bicep/shoulder focus with preacher curls',                              ARRAY['gain']),
  (2,  'Lyle McDonald RFL',    'Lose',        'Rapid fat loss protocol with protein-sparing modified fast',                          ARRAY['lose']),
  (3,  'Vince Gironda Incline','Gain',        '45° incline press for upper chest hypertrophy',                                       ARRAY['gain']),
  (4,  'Alpo''s Audible',      'Social',      'Dynamic macro adjustments for spontaneous dining',                                    ARRAY['lose','gain','maintain']),
  (5,  'Client Dinner Mode',   'Social',      'Stealth dieting protocol for business dinners',                                       ARRAY['lose','gain','maintain']),
  (6,  'Flight Retention',     'Travel',      'Anti-bloat strategy for air travel days',                                              ARRAY['lose','gain','maintain']),
  (7,  'Fasted Productivity',  'Performance', '16:8 intermittent fasting with cognitive stacking',                                   ARRAY['lose','gain','maintain']),
  (8,  'Sodium Flush',         'Lose',        'Water manipulation via potassium/sodium cycling',                                     ARRAY['lose']),
  (9,  'Cortisol Shield',      'Recovery',    'Stress management protocol with adaptogens',                                          ARRAY['lose','gain','maintain']),
  (10, 'Metabolic Reset',      'Recovery',    '2-week refeed strategy to restore metabolic rate',                                    ARRAY['lose','gain','maintain']),
  (11, 'Chest & Triceps Split','Gain',        'Heavy compound pressing with isolation tricep finishers for upper body mass',         ARRAY['gain']),
  (12, 'Back & Biceps Split',  'Gain',        'Row-dominant pull day with barbell and dumbbell curl supersets',                        ARRAY['gain']),
  (13, 'LISS Cardio',          'Recovery',    'Low-intensity steady-state cardio for active recovery and fat oxidation',             ARRAY['lose','gain','maintain']),
  (14, 'Legs & Core',          'Gain',        'Squat-focused leg day with weighted core circuit finisher',                           ARRAY['gain']),
  (15, 'Full Body Circuit',    'Performance', 'Time-under-tension full body circuit for conditioning and endurance',                 ARRAY['lose','gain','maintain']),
  (16, 'Yoga Flow',            'Recovery',    'Dynamic vinyasa flow for flexibility, balance, and stress relief',                    ARRAY['lose','gain','maintain']),
  (17, 'HIIT Circuit',         'Lose',        'High-intensity interval training with bodyweight and light resistance',               ARRAY['lose']),
  (18, 'Barre Class',          'Tone',        'Ballet-inspired isometric holds for lean muscle definition and posture',              ARRAY['lose','maintain']),
  (19, 'Pilates Core',         'Tone',        'Mat Pilates focused on deep core stabilization and pelvic alignment',                 ARRAY['lose','maintain']),
  (20, 'Upper Body Toning',    'Tone',        'Light dumbbell circuits for shoulders, arms, and back definition',                    ARRAY['lose','maintain']),
  (21, 'Lower Body Sculpt',    'Tone',        'Glute bridges, hip thrusts, and banded squats for lower body shaping',                ARRAY['lose','maintain'])
ON CONFLICT (id) DO NOTHING;
