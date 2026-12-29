-- "I don't want to do it" survives a change of gym. "My gym doesn't have it" does not.
alter table missing_exercises rename to refused_exercises;
alter table refused_exercises add column reason text not null default 'missing' check (reason in ('missing', 'unwanted'));
alter table refused_exercises alter column reason drop default;

-- A whole kind at once, so nobody has to refuse seven cable exercises one by one.
alter table profiles add column missing_equipment text[] not null default '{}'
  check (missing_equipment <@ '{barbell,dumbbell,cable,machine}');

-- How the plan was before the last swap. One step back is enough for a wrong tap.
create table plan_undo (
  plan_id bigint primary key references plans on delete cascade,
  exercises jsonb not null,
  refused jsonb not null,
  missing_equipment text[] not null
);
