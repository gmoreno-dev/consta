create table users (
  id bigint generated always as identity primary key,
  name text not null check (length(name) between 1 and 80),
  email text not null,
  password_hash text not null,
  timezone text not null default 'America/Sao_Paulo',
  consented_at timestamptz not null default now(), -- LGPD: health data needs explicit consent
  created_at timestamptz not null default now()
);
create unique index users_email_key on users (lower(email));

-- Only the hash is stored: a leaked database does not let anyone log in.
create table sessions (
  token_hash bytea primary key,
  user_id bigint not null references users on delete cascade,
  expires_at timestamptz not null
);
create index on sessions (user_id);

create table profiles (
  user_id bigint primary key references users on delete cascade,
  goal text not null check (goal in ('muscle', 'strength', 'health')),
  level text not null check (level in ('new', 'returning', 'trained')),
  place text not null check (place in ('gym', 'home_dumbbells')),
  -- 0 is Monday
  weekdays smallint[] not null
    check (cardinality(weekdays) between 2 and 6 and weekdays <@ '{0,1,2,3,4,5,6}'),
  sex text check (sex in ('male', 'female')), -- null: prefers not to say
  birth_date date not null,
  weight_kg numeric(4, 1) not null check (weight_kg between 30 and 300),
  pain_areas text[] not null default '{}'
    check (pain_areas <@ '{neck,shoulder,elbow,wrist,lower_back,hip,knee,ankle}'),
  -- True when a health question was answered yes, or from age 70. No plan until cleared_at is set.
  needs_clearance boolean not null,
  cleared_at timestamptz,
  updated_at timestamptz not null default now()
);

create table exercises (
  id bigint generated always as identity primary key,
  name text not null unique,
  muscle text not null check (muscle in
    ('chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'calves')),
  equipment text not null check (equipment in
    ('barbell', 'dumbbell', 'cable', 'machine')),
  places text[] not null check (places <@ '{gym,home_dumbbells}' and places <> '{}'),
  compound boolean not null, -- works more than one joint, so it takes heavier loads
  min_reps smallint not null check (min_reps > 0),
  max_reps smallint not null,
  step_kg numeric(4, 2) not null check (step_kg > 0), -- smallest load increase
  pain_areas text[] not null default '{}'
    check (pain_areas <@ '{neck,shoulder,elbow,wrist,lower_back,hip,knee,ankle}'),
  check (max_reps > min_reps)
);

create table plans (
  id bigint generated always as identity primary key,
  user_id bigint not null references users on delete cascade,
  made_by text not null check (made_by in ('ai', 'rules')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index one_active_plan on plans (user_id) where active;

create table plan_days (
  id bigint generated always as identity primary key,
  plan_id bigint not null references plans on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  kind text not null,
  unique (plan_id, weekday)
);

create table plan_exercises (
  plan_day_id bigint not null references plan_days on delete cascade,
  position smallint not null,
  exercise_id bigint not null references exercises,
  sets smallint not null check (sets between 1 and 10),
  -- Copied from the exercise: a later change there must not rewrite old plans.
  min_reps smallint not null,
  max_reps smallint not null,
  primary key (plan_day_id, position),
  unique (plan_day_id, exercise_id)
);

create table workouts (
  id bigint generated always as identity primary key,
  user_id bigint not null references users on delete cascade,
  plan_day_id bigint references plan_days on delete set null,
  local_date date not null, -- the day on the user's clock, not the server's
  finished_at timestamptz,
  unique (user_id, local_date)
);

-- The key makes a resend safe: the same set sent twice is still one row.
create table workout_sets (
  workout_id bigint not null references workouts on delete cascade,
  exercise_id bigint not null references exercises,
  set_number smallint not null check (set_number between 1 and 10),
  weight_kg numeric(5, 2) not null check (weight_kg >= 0), -- dumbbells: per hand
  reps smallint not null check (reps between 0 and 100),
  reps_left smallint check (reps_left between 0 and 10),
  primary key (workout_id, exercise_id, set_number)
);

create table daily_logs (
  user_id bigint not null references users on delete cascade,
  local_date date not null,
  protein_g integer not null default 0 check (protein_g >= 0),
  water_ml integer not null default 0 check (water_ml >= 0),
  slept_enough boolean,
  primary key (user_id, local_date)
);
