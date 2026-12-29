-- The weight changes, and the protein goal follows it.
create table weights (
  user_id bigint not null references users on delete cascade,
  local_date date not null,
  weight_kg numeric(4, 1) not null check (weight_kg between 30 and 300),
  primary key (user_id, local_date)
);
insert into weights select user_id, updated_at::date, weight_kg from profiles;

alter table daily_logs
  add column eaten jsonb not null default '{}', -- meal: grams of protein it added, to take back when unmarked
  add column cardio_min smallint not null default 0 check (cardio_min between 0 and 1440); -- hard minutes count twice

alter table profiles
  add column hours jsonb not null default '{"breakfast": 7, "lunch": 12, "snack": 16, "dinner": 20, "sleep": 22}',
  add column rest_seconds smallint not null default 120 check (rest_seconds between 30 and 300),
  add column sound boolean not null default true,
  add column cardio boolean, -- null: only for who chose health
  add column avoid text[] not null default '{}' check (avoid <@ '{beef,chicken,pork,fish,egg,dairy,whey}'),
  add column meals jsonb; -- null: whatever the app suggests

-- Which version of the rules made the plan, to offer a new one when they get better.
alter table plans add column rules smallint not null default 1;

-- Like swap_advice: the question has nothing personal, so one answer serves everyone.
create table meal_advice (
  question bytea primary key,
  meal smallint not null
);
