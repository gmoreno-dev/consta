-- What the studies say about each exercise, copied by hand from docs/exercicios-e-fontes.md.
alter table exercises
  add column movement text, -- a second exercise in the day needs another movement or the same priority
  add column priority smallint check (priority > 0), -- 1 goes in the plan first; equal ones take turns
  add column grade text check (grade in ('won', 'tied', 'grew', 'none')),
  add column why text,
  add column source text,
  add column source_url text check (source_url like 'https://doi.org/%'),
  add check ((source is null) = (grade = 'none') and (source is null) = (source_url is null));

-- As in 002, pain_areas is a draft for a professional to review.
insert into exercises (name, muscle, equipment, places, compound, min_reps, max_reps, step_kg, pain_areas) values
  ('Peck deck', 'chest', 'machine', '{gym}', false, 12, 15, 5, '{shoulder}'),
  ('Rosca inclinada', 'biceps', 'dumbbell', '{gym,home_dumbbells}', false, 12, 15, 2, '{shoulder}'),
  ('Rosca Scott', 'biceps', 'barbell', '{gym}', false, 12, 15, 2.5, '{elbow}'),
  ('Tríceps na polia acima da cabeça', 'triceps', 'cable', '{gym}', false, 12, 15, 5, '{shoulder,elbow}'),
  ('Cadeira flexora', 'hamstrings', 'machine', '{gym}', false, 12, 15, 5, '{}');

-- A gym without the machine still has dumbbells.
update exercises set places = '{gym,home_dumbbells}' where places = '{home_dumbbells}';

update exercises e set movement = v.movement, priority = v.priority, grade = v.grade, why = v.why, source = v.source, source_url = v.url
from (values
  ('Supino reto', 'press', 1, 'tied', 'O peito cresceu parecido com a barra livre e com a barra guiada.', 'Marcos-Frutos e colegas, 2025', 'https://doi.org/10.1123/ijspp.2024-0274'),
  ('Supino inclinado', 'press', 1, 'grew', 'Um estudo pequeno, com barra guiada, viu a parte de cima do peito crescer mais. A prova é fraca.', 'Chaves e colegas, 2020', 'https://doi.org/10.70252/FDNB1158'),
  ('Supino com halteres', 'press', 1, 'tied', 'Em homens já treinados, cresceu o peito igual ao crucifixo com halteres.', 'Dell''Avanzi e colegas, 2026', 'https://doi.org/10.1519/JSC.0000000000005739'),
  ('Peck deck', 'fly', 2, 'grew', 'Em iniciantes, a parte de cima e a do meio do peito cresceram parecido.', 'Pinto e colegas, 2025', 'https://doi.org/10.1519/JSC.0000000000005045'),
  ('Crucifixo com halteres', 'fly', 2, 'tied', 'Em homens já treinados, cresceu o peito igual ao supino com halteres.', 'Dell''Avanzi e colegas, 2026', 'https://doi.org/10.1519/JSC.0000000000005739'),
  ('Crucifixo na polia', 'fly', 3, 'none', 'Faz o mesmo movimento do peck deck, mas não achamos estudo que mediu o peito com ele.', null, null),

  ('Puxada na frente', 'pulldown', 1, 'none', 'Escolha prática: não achamos estudo que mediu as costas comparando puxada e remada.', null, null),
  ('Remada curvada', 'row', 1, 'none', 'Escolha prática: não achamos estudo que mediu as costas comparando puxada e remada.', null, null),
  ('Puxada neutra', 'pulldown', 1, 'none', 'Escolha prática: não achamos estudo que mediu as costas comparando puxada e remada.', null, null),
  ('Remada baixa', 'row', 1, 'none', 'Escolha prática: não achamos estudo que mediu as costas comparando puxada e remada.', null, null),
  ('Remada unilateral', 'row', 2, 'none', 'Escolha prática: não achamos estudo que mediu as costas comparando puxada e remada.', null, null),
  ('Remada no banco inclinado', 'row', 2, 'none', 'Escolha prática: não achamos estudo que mediu as costas comparando puxada e remada.', null, null),

  ('Elevação lateral', 'lateral_raise', 1, 'tied', 'O lado do ombro cresceu igual com halter e na polia.', 'Larsen e colegas, 2025', 'https://doi.org/10.3389/fphys.2025.1611468'),
  ('Desenvolvimento', 'overhead_press', 2, 'none', 'Escolha prática: não achamos estudo que mediu o ombro depois de semanas com ele.', null, null),

  ('Rosca inclinada', 'incline_curl', 1, 'won', 'Cresceu um pouco mais o bíceps em si do que a rosca Scott. Somando o braço todo, empatou.', 'Kobayashi e colegas, 2026', 'https://doi.org/10.1080/02640414.2026.2741751'),
  ('Rosca Scott', 'preacher_curl', 1, 'won', 'Cresceu um pouco mais o músculo que fica embaixo do bíceps do que a rosca inclinada. Somando o braço todo, empatou.', 'Kobayashi e colegas, 2026', 'https://doi.org/10.1080/02640414.2026.2741751'),
  ('Rosca alternada', 'curl', 2, 'won', 'A rosca com halter, um braço por vez, fez o braço crescer mais do que a remada.', 'Mannarino e colegas, 2021', 'https://doi.org/10.1519/JSC.0000000000003234'),
  ('Rosca direta', 'curl', 2, 'none', 'Escolha prática: não achamos estudo que comparou ela com outra rosca medindo o músculo.', null, null),
  ('Rosca martelo', 'hammer_curl', 2, 'none', 'Escolha prática: não achamos estudo que mediu o braço com ela.', null, null),

  ('Tríceps na polia acima da cabeça', 'overhead_extension', 1, 'won', 'Cresceu o tríceps mais do que a polia com o braço ao lado do corpo.', 'Maeo e colegas, 2023', 'https://doi.org/10.1080/17461391.2022.2100279'),
  ('Tríceps na polia', 'pushdown', 2, 'grew', 'Cresceu o tríceps, mas menos do que com o braço acima da cabeça.', 'Maeo e colegas, 2023', 'https://doi.org/10.1080/17461391.2022.2100279'),
  ('Tríceps corda', 'pushdown', 2, 'none', 'Mesmo movimento do tríceps na polia, mas não achamos estudo com a corda.', null, null),
  ('Tríceps francês', 'overhead_extension', 2, 'none', 'Mesma posição de braço que venceu na polia, mas não achamos estudo com halter.', null, null),
  ('Tríceps coice', 'kickback', 2, 'none', 'Escolha prática: não achamos estudo que mediu o tríceps com ele.', null, null),

  ('Agachamento livre', 'squat', 1, 'tied', 'Testado na barra guiada: cresceu mais a lateral da coxa, e a cadeira extensora, mais a frente.', 'Kassiano e colegas, 2026', 'https://doi.org/10.1519/JSC.0000000000005338'),
  ('Leg press', 'squat', 1, 'tied', 'Cresceu a coxa parecido com a cadeira extensora e ainda aumentou o glúteo.', 'Kinoshita e colegas, 2026', 'https://doi.org/10.1249/MSS.0000000000003957'),
  ('Cadeira extensora', 'knee_extension', 1, 'won', 'Cresceu o músculo da frente da coxa, que o leg press quase não mexeu.', 'Kinoshita e colegas, 2026', 'https://doi.org/10.1249/MSS.0000000000003957'),
  ('Afundo', 'squat', 2, 'none', 'Escolha prática: não achamos estudo que mediu a coxa com ele.', null, null),
  ('Agachamento com halter', 'squat', 2, 'none', 'Mesmo movimento do agachamento com barra, mas não achamos estudo com halter.', null, null),

  ('Cadeira flexora', 'leg_curl', 1, 'won', 'Cresceu o posterior da coxa mais do que a mesa flexora.', 'Maeo e colegas, 2021', 'https://doi.org/10.1249/MSS.0000000000002523'),
  ('Stiff', 'hinge', 1, 'grew', 'Fez crescer principalmente um dos músculos do posterior da coxa, o semimembranoso.', 'Morin e colegas, 2026', 'https://doi.org/10.1249/MSS.0000000000004142'),
  ('Mesa flexora', 'leg_curl', 2, 'grew', 'Cresceu o posterior da coxa, mas menos do que a cadeira flexora.', 'Maeo e colegas, 2021', 'https://doi.org/10.1249/MSS.0000000000002523'),
  ('Terra romeno', 'hinge', 2, 'none', 'Movimento parecido com o stiff, mas não achamos estudo que mediu o músculo com ele.', null, null),
  ('Stiff com halteres', 'hinge', 3, 'none', 'Mesmo movimento do stiff com barra, mas não achamos estudo com halteres.', null, null),
  ('Flexora com halter', 'leg_curl', 3, 'none', 'Mesmo movimento da mesa flexora, mas não achamos estudo com halter.', null, null),

  ('Panturrilha em pé', 'calf_raise', 1, 'won', 'Cresceu a panturrilha bem mais do que sentado.', 'Kinoshita e colegas, 2023', 'https://doi.org/10.3389/fphys.2023.1272106'),
  ('Panturrilha sentado', 'calf_raise', 3, 'grew', 'Cresceu o músculo de baixo da panturrilha, mas quase nada a parte que aparece.', 'Kinoshita e colegas, 2023', 'https://doi.org/10.3389/fphys.2023.1272106'),
  ('Panturrilha em pé com halter', 'calf_raise', 2, 'none', 'Mesma posição da máquina que venceu, mas não achamos estudo com halter.', null, null),
  ('Panturrilha sentado com halter', 'calf_raise', 4, 'none', 'Mesma posição da máquina de panturrilha sentado, mas não achamos estudo com halter.', null, null)
) v (name, movement, priority, grade, why, source, url)
where e.name = v.name;

-- Fails the migration if any exercise was forgotten above.
alter table exercises
  alter column movement set not null,
  alter column priority set not null,
  alter column grade set not null,
  alter column why set not null;

alter table profiles add column focus text[] not null default '{}'
  check (cardinality(focus) <= 3
         and focus <@ '{chest,back,shoulders,biceps,triceps,quads,hamstrings,calves}');

-- What the person's gym does not have.
create table missing_exercises (
  user_id bigint not null references users on delete cascade,
  exercise_id bigint not null references exercises,
  primary key (user_id, exercise_id)
);

-- Swaps the AI already recommended. The free plan allows 100 questions a day for the whole app,
-- and the question has nothing personal, so one answer serves everyone.
create table swap_advice (
  question bytea primary key, -- hash of the exact text sent
  exercise_id bigint not null references exercises,
  reason text not null
);
