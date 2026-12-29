-- The food made with the person: their answers and the week that came out of them.
alter table profiles
  drop column avoid,
  drop column meals,
  add column food jsonb, -- null: did not go through it yet
  add column menu jsonb,
  alter column hours set default
    '{"breakfast": 7, "morning": 10, "lunch": 12, "snack": 16, "dinner": 20, "supper": 21, "sleep": 22}';
update profiles set hours = '{"morning": 10, "supper": 21}' || hours;
drop table meal_advice;
