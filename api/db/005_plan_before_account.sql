-- Nothing in the app needs a name. Who comes in with Google has no password.
alter table users drop column name;
alter table users alter column password_hash drop not null;
alter table users add column google_id text unique;

-- The workouts wait in line, so the day of the week stopped mattering: only how many days.
alter table profiles add column days smallint check (days between 2 and 6);
update profiles set days = cardinality(weekdays);
alter table profiles alter column days set not null;
alter table profiles drop column weekdays;
alter table plan_days rename column weekday to position;

drop table plan_undo; -- the app keeps the step back

alter table profiles
  add column hidden text[] not null default '{}' check (hidden <@ '{protein,water,sleep}'), -- habits they do not track
  add column remind_hour smallint check (remind_hour between 0 and 23), -- null: no workout reminder
  add column remind text[] not null default '{}' check (remind <@ '{protein,water,sleep}');

create table push_subscriptions (
  endpoint text primary key,
  user_id bigint not null references users on delete cascade,
  last_sent timestamptz
);
create index on push_subscriptions (user_id);

-- Only the hash, like the sessions. Each link works once.
create table password_resets (
  user_id bigint primary key references users on delete cascade,
  token_hash bytea not null unique,
  created_at timestamptz not null default now()
);
