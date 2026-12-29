-- Three steps each, for who never saw the exercise: where to stand, how to move and what to watch.
alter table exercises add column how text[];

update exercises e set how = v.how
from (values
  ('Supino reto', array[
    'Deita no banco com os olhos embaixo da barra, os pés firmes no chão e as mãos um pouco mais abertas que os ombros.',
    'Desce a barra devagar até encostar de leve no meio do peito e empurra até esticar os braços.',
    'Usa as travas de segurança do suporte, ou pede pra alguém ficar por perto.']),
  ('Supino inclinado', array[
    'Deixa o encosto do banco levemente inclinado, senta e apoia os halteres nas coxas antes de deitar.',
    'Desce os halteres ao lado da parte de cima do peito e empurra pra cima.',
    'Mantém as costas e a cabeça no banco e desce sempre devagar.']),
  ('Supino com halteres', array[
    'Deita no banco com um halter em cada mão, ao lado do peito, e os pés no chão.',
    'Empurra os dois pra cima até quase esticar os braços e volta devagar.',
    'Pra terminar, traz os halteres pras coxas e senta. Não solta com o braço aberto.']),
  ('Crucifixo na polia', array[
    'Fica em pé entre as duas polias, com um puxador em cada mão e um pé um pouco à frente.',
    'Com os braços quase esticados, junta as mãos na frente do peito, como num abraço.',
    'Volta devagar até sentir o peito esticar, sem deixar o peso puxar você.']),
  ('Puxada na frente', array[
    'Senta com as coxas presas no apoio e segura a barra um pouco mais aberto que os ombros.',
    'Puxa a barra até perto da parte de cima do peito, levando os cotovelos pra baixo.',
    'Volta devagar até esticar os braços, sem balançar o corpo pra trás.']),
  ('Remada curvada', array[
    'Em pé, segura a barra, dobra um pouco os joelhos e inclina o corpo pra frente com as costas retas.',
    'Puxa a barra até a barriga, levando os cotovelos pra trás, e desce devagar.',
    'Se as costas começarem a arredondar, o peso tá alto demais.']),
  ('Puxada neutra', array[
    'Senta com as coxas presas no apoio e segura o puxador com as palmas viradas uma pra outra.',
    'Puxa até perto da parte de cima do peito, levando os cotovelos pra baixo.',
    'Volta devagar até esticar os braços, sem balançar o corpo.']),
  ('Remada baixa', array[
    'Senta com os pés no apoio, os joelhos um pouco dobrados e as costas retas.',
    'Puxa o puxador até a barriga e aproxima as costas uma da outra, como se fosse segurar algo entre elas.',
    'Volta devagar até esticar os braços, sem jogar o corpo pra frente e pra trás.']),
  ('Desenvolvimento', array[
    'Senta com as costas no encosto e um halter em cada mão, na altura das orelhas.',
    'Empurra os dois pra cima até quase esticar os braços e desce devagar.',
    'Mantém a barriga firme, pra não arquear a parte de baixo das costas.']),
  ('Elevação lateral', array[
    'Em pé, com um halter em cada mão ao lado do corpo e os cotovelos um pouco dobrados.',
    'Sobe os braços pros lados até a altura dos ombros e desce devagar.',
    'Se precisar balançar o corpo pra subir, o peso tá alto demais.']),
  ('Rosca direta', array[
    'Em pé, segura a barra com as palmas pra frente e os cotovelos colados no corpo.',
    'Dobra os braços até a barra chegar perto do peito e desce devagar até esticar.',
    'Só o antebraço se mexe: cotovelos parados e nada de jogar o corpo.']),
  ('Rosca alternada', array[
    'Em pé, com um halter em cada mão e os braços esticados ao lado do corpo.',
    'Dobra um braço por vez, virando a palma pra cima enquanto sobe, e desce devagar.',
    'Conta uma repetição quando os dois braços fizerem.']),
  ('Rosca martelo', array[
    'Em pé, com um halter em cada mão e as palmas viradas pro corpo, como quem segura um martelo.',
    'Dobra os braços sem girar as mãos e desce devagar até esticar.',
    'Mantém os cotovelos parados ao lado do corpo.']),
  ('Tríceps na polia', array[
    'Em pé, de frente pra polia alta, segura a barra com os cotovelos colados no corpo.',
    'Empurra pra baixo até esticar os braços e volta devagar até uns 90 graus.',
    'Só o antebraço se mexe: não deixa o cotovelo ir pra frente.']),
  ('Tríceps corda', array[
    'Em pé, de frente pra polia alta, segura uma ponta da corda em cada mão.',
    'Empurra pra baixo e, no fim, abre as pontas da corda pros lados. Volta devagar.',
    'Cotovelos colados no corpo o tempo todo.']),
  ('Tríceps francês', array[
    'Sentado, segura um halter com as duas mãos e estica os braços acima da cabeça.',
    'Dobra os cotovelos e desce o halter atrás da cabeça, devagar. Depois estica de novo.',
    'Confere se o halter tá bem preso na mão e mantém os cotovelos apontados pra cima.']),
  ('Agachamento livre', array[
    'Apoia a barra na parte de cima das costas, nunca no pescoço, com os pés na largura dos ombros.',
    'Desce como se fosse sentar numa cadeira, até onde conseguir com as costas retas, e sobe empurrando o chão.',
    'Deixa as travas de segurança na altura certa e o joelho na direção da ponta do pé.']),
  ('Leg press', array[
    'Senta com as costas e o quadril bem encostados e os pés no meio da plataforma, na largura dos ombros.',
    'Desce devagar até os joelhos dobrarem uns 90 graus e empurra de volta.',
    'Não trava o joelho no fim nem deixa o quadril descolar do banco.']),
  ('Afundo', array[
    'Em pé, com um halter em cada mão, dá um passo grande pra frente.',
    'Desce reto até o joelho de trás chegar perto do chão e sobe empurrando com a perna da frente.',
    'Faz todas de um lado e depois troca. A série conta quando as duas pernas fizerem.']),
  ('Cadeira extensora', array[
    'Senta com as costas no encosto, os joelhos na ponta do banco e o rolo em cima dos tornozelos.',
    'Estica as pernas até o fim, segura um instante e desce devagar.',
    'Segura nos apoios pra não levantar do banco.']),
  ('Stiff', array[
    'Em pé, segura a barra na frente das coxas, com os joelhos quase esticados.',
    'Joga o quadril pra trás e desce a barra rente às pernas até sentir esticar atrás da coxa. Sobe levando o quadril pra frente.',
    'Costas retas do começo ao fim. Não precisa encostar no chão.']),
  ('Terra romeno', array[
    'Em pé, segura a barra na frente das coxas, com os joelhos um pouco dobrados.',
    'Joga o quadril pra trás e desce a barra rente às pernas até o meio da canela. Sobe levando o quadril pra frente.',
    'Se as costas arredondarem, para antes: ali já foi o seu limite.']),
  ('Mesa flexora', array[
    'Deita de barriga pra baixo, com os joelhos logo depois da ponta do banco e o rolo acima do calcanhar.',
    'Dobra as pernas trazendo o rolo na direção do bumbum e desce devagar.',
    'Mantém o quadril encostado no banco.']),
  ('Panturrilha em pé', array[
    'Põe os ombros embaixo do apoio e a ponta dos pés no degrau, com os calcanhares pra fora.',
    'Desce os calcanhares até esticar bem a panturrilha e sobe o máximo que der.',
    'Joelhos quase esticados e sem quicar embaixo.']),
  ('Panturrilha sentado', array[
    'Senta com o apoio em cima das coxas e a ponta dos pés no degrau.',
    'Desce os calcanhares até esticar bem e sobe o máximo que der.',
    'Faz devagar, sem quicar embaixo.']),
  ('Crucifixo com halteres', array[
    'Deita no banco com um halter em cada mão, os braços pra cima e os cotovelos um pouco dobrados.',
    'Abre os braços devagar até sentir o peito esticar e fecha, como num abraço.',
    'Usa menos peso que no supino e não desce além da altura do ombro.']),
  ('Remada unilateral', array[
    'Apoia uma mão e um joelho no banco, com as costas retas, e segura o halter com a outra mão.',
    'Puxa o halter até o lado da barriga, levando o cotovelo pra trás, e desce devagar.',
    'Faz todas de um lado e depois troca. A série conta quando os dois lados fizerem.']),
  ('Remada no banco inclinado', array[
    'Deita de barriga no banco inclinado, com um halter em cada mão e os braços pendurados.',
    'Puxa os dois halteres levando os cotovelos pra trás e desce devagar.',
    'O peito fica no banco o tempo todo.']),
  ('Tríceps coice', array[
    'Apoia uma mão no banco, inclina o corpo com as costas retas e deixa o outro cotovelo colado do lado do corpo.',
    'Estica o braço pra trás até o fim, segura um instante e volta devagar.',
    'Só o antebraço se mexe. Faz todas de um lado e depois troca.']),
  ('Agachamento com halter', array[
    'Segura um halter em pé, com as duas mãos, encostado no peito. Pés na largura dos ombros.',
    'Desce como se fosse sentar numa cadeira, com as costas retas, e sobe empurrando o chão.',
    'Calcanhar no chão e joelho na direção da ponta do pé.']),
  ('Stiff com halteres', array[
    'Em pé, com um halter em cada mão na frente das coxas e os joelhos quase esticados.',
    'Joga o quadril pra trás e desce os halteres rente às pernas até sentir esticar atrás da coxa. Sobe levando o quadril pra frente.',
    'Costas retas do começo ao fim.']),
  ('Flexora com halter', array[
    'Deita de barriga pra baixo no banco e prende um halter leve entre os pés.',
    'Dobra os joelhos trazendo o halter na direção do bumbum e desce devagar.',
    'Começa bem leve e pede pra alguém colocar e tirar o halter.']),
  ('Panturrilha em pé com halter', array[
    'Em pé, com a ponta de um pé num degrau, um halter na mão do mesmo lado e a outra mão apoiada na parede.',
    'Desce o calcanhar até esticar bem e sobe o máximo que der.',
    'Faz todas de um lado e depois troca.']),
  ('Panturrilha sentado com halter', array[
    'Senta com a ponta dos pés num degrau e apoia os halteres em cima das coxas, perto do joelho.',
    'Desce os calcanhares até esticar bem e sobe o máximo que der.',
    'Segura os halteres com as mãos pra eles não escorregarem.']),
  ('Peck deck', array[
    'Senta com as costas no encosto e segura os apoios na altura do peito.',
    'Junta os braços na frente do peito e volta devagar até sentir esticar.',
    'Não deixa os braços irem muito pra trás dos ombros.']),
  ('Rosca inclinada', array[
    'Senta no banco inclinado, com as costas encostadas, um halter em cada mão e os braços pendurados.',
    'Dobra os braços sem tirar os cotovelos do lugar e desce devagar até esticar.',
    'Usa menos peso que na rosca em pé: aqui o bíceps começa esticado.']),
  ('Rosca Scott', array[
    'Senta e apoia a parte de trás dos braços no banco Scott, com as palmas pra cima.',
    'Dobra os braços trazendo a barra na direção dos ombros e desce devagar.',
    'Desce até quase esticar os braços, sem soltar o peso de uma vez.']),
  ('Tríceps na polia acima da cabeça', array[
    'De costas pra polia, segura a corda acima da cabeça, com os cotovelos dobrados e um pé à frente.',
    'Estica os braços pra frente e pra cima e volta devagar.',
    'Cotovelos parados e barriga firme, pra não arquear as costas.']),
  ('Cadeira flexora', array[
    'Senta com as costas no encosto, trava o apoio em cima das coxas e põe o rolo atrás dos tornozelos.',
    'Dobra as pernas puxando o rolo pra baixo do banco e volta devagar.',
    'Volta até quase esticar as pernas, sem pressa, e deixa as costas no encosto.'])
) v(name, how)
where v.name = e.name;

alter table exercises alter column how set not null, add check (cardinality(how) = 3);
