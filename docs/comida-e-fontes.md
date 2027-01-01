# Comida: de onde sai cada regra

Como o app monta a comida com a pessoa, o que os estudos dizem e o que é escolha nossa. O código está em `api/app/engine/food.py` e a tabela de comidas em `api/app/engine/foods.py`.

Busquei no PubMed em dezembro de 2026 e, quando a linha diz "não li inteiro", li só o resumo. **Rascunho** é número nosso, sem estudo por trás.

## Antes de abrir pro público

O guia de fiscalização do Conselho Federal de Nutrição, de novembro de 2026, diz que criar aplicativo não é exclusivo de nutricionista. Só que prescrever dieta sem ser nutricionista, ou só a partir de um formulário na internet, é irregular ([guia, páginas 46 a 49](https://cfn.org.br/wp-content/uploads/2026/11/GUIA-PARA-FISCALIZACAO-Clinicas-de-Emagracimento-e-Aplicativos-de-Nutricao_compressed.pdf)). A base é a [Lei 8.234/1991](https://www.planalto.gov.br/ccivil_03/leis/1989_1994/l8234.htm).

O app se apresenta como calculadora com ideias de refeição, e avisa que não é dieta passada por nutricionista. Isso serve pra uso próprio e portfólio. **Pra abrir pro público, precisa de um nutricionista responsável revisando tudo daqui, e de um advogado olhando esse ponto.** Não é parecer jurídico, é o que o guia diz.

## As perguntas

São oito, quase todas de um toque: altura, como é o dia, o que quer na balança, saúde, o que não pode comer, o que come de boa, quantas vezes por dia e se enjoa fácil. Cada uma muda sozinha depois.

## Quanto comer

**No app:** a conta usa sexo, idade, altura, peso e movimento, com as equações das National Academies de 2023. Depois soma ou tira pelo objetivo:

| Objetivo | Meta | Ritmo esperado por semana |
|---|---|---|
| Subir no ritmo certo | 10% acima | 0,25 a 0,5% do peso |
| Subir mais rápido | 20% acima | 0,5 a 0,75% (rascunho) |
| Ficar no mesmo peso | o que gasta | até 0,2% pra qualquer lado (rascunho) |
| Baixar devagar | 15% abaixo, no máximo 500 kcal (os 15% são rascunho) | 0,3 a 0,7% a menos (rascunho) |

**O que sustenta:**

- As equações saem do relatório [Dietary Reference Intakes for Energy](https://doi.org/10.17226/26818). O erro padrão é de 342 kcal nos homens e 241 nas mulheres. Ou seja, a conta é um ponto de partida.
- Em 40 brasileiros, a conta anterior dessa mesma família deu de 13 a 14% a mais do que eles gastavam ([Bossan 2024](https://doi.org/10.1002/ajhb.24027), não li inteiro).
- Pra ganhar músculo, a recomendação é de 10 a 20% acima do gasto, subindo de 0,25 a 0,5% do peso por semana, menos ainda pra quem já treina há anos ([Iraki 2019](https://doi.org/10.3390/sports7070154), não li inteiro). O tamanho ideal nunca foi provado ([Slater 2019](https://doi.org/10.3389/fnut.2019.00131), não li inteiro).
- Comer muito acima rende principalmente gordura: em 21 pessoas treinadas, das quais 17 terminaram, subir de peso mais rápido aumentou principalmente a gordura, e talvez um pouco o bíceps ([Helms 2023](https://doi.org/10.1186/s40798-023-00651-y), não li inteiro). Por isso o "mais rápido" avisa na hora da escolha.
- Pra perder, um déficit de umas 500 kcal por dia já impediu o ganho de músculo em quem treinava, e os autores pedem pra não passar disso ([Murphy 2022](https://doi.org/10.1111/sms.14075), não li inteiro).

## Metabolismo e "ectomorfo"

**No app:** ninguém escolhe tipo de corpo. Depois de três pesagens em pelo menos 14 dias, o app compara o ritmo com o alvo e oferece 150 kcal a mais ou a menos. Aceitar é um toque, e dá pra desfazer. As três pesagens, os 14 dias e as 150 kcal são rascunho.

**O que sustenta:** ectomorfo é uma descrição do formato do corpo, e não achei estudo que mostre como montar comida a partir dele. O que a pessoa sente é real: comendo 1.000 kcal a mais por dia durante 8 semanas, 16 voluntários guardaram gordura em quantidades até 10 vezes diferentes, e a diferença veio do quanto cada um passou a se mexer sem perceber ([Levine 1999](https://doi.org/10.1126/science.283.5399.212), não li inteiro). Isso nenhuma pergunta mostra, só a balança.

## De quantas em quantas horas

**No app:** de 3 a 6 vezes por dia, o que couber. O total é o mesmo.

**O que sustenta:** juntando 16 testes, comer mais ou menos vezes não mudou o peso, com certeza muito baixa ([Blazey 2023](https://doi.org/10.1186/s12966-023-01532-z), não li inteiro). Uma análise mais antiga tinha achado vantagem em comer mais vezes, mas ela sumia ao tirar um estudo só ([Schoenfeld 2015](https://doi.org/10.1093/nutrit/nuu017), não li inteiro). E 100 g de proteína de uma vez renderam mais, e por mais tempo, do que 25 g ([Trommelen 2023](https://doi.org/10.1016/j.xcrm.2023.101324), não li inteiro). Comer de 3 em 3 horas ajuda quem precisa de muita comida e não cabe em três pratos. Não é regra do corpo.

A divisão do dia entre as refeições é rascunho.

## Quem é enjoado com comida

**No app:** a pessoa marca o que come de boa, e só isso aparece. Também dá pra escrever do seu jeito, e a IA marca na lista. Em cada refeição dá pra trocar, mudar a porção, dizer "adoro" ou "nunca mais quero". Quem enjoa ganha sete dias diferentes e uma semana nova toda segunda. Quem prefere repetir ganha dois dias que se revezam.

**O que sustenta:** com mais variedade as pessoas comem mais, um efeito de pequeno a médio em 30 estudos ([Embling 2021](https://doi.org/10.1093/ajcn/nqaa352), não li inteiro). Isso ajuda quem quer subir de peso. Como repetir as refeições sem enjoar (não repetir o almoço de ontem, a carne do almoço no jantar) é rascunho.

**Pra quem fica cheio rápido:** as mesmas calorias em bebida enchem menos do que em comida, num teste com 120 pessoas ([Mourao 2007](https://doi.org/10.1038/sj.ijo.0803667), não li inteiro). A opção diminui almoço e jantar em 15% (rascunho), passa isso pros lanches e põe mais vitamina.

## O que não pode comer

**No app:** lactose, leite, glúten, ovo, peixe, camarão, amendoim, castanhas, soja, carne ou tudo que é animal. O que foi marcado nunca entra, e os testes conferem isso em todas as combinações. A lista parte dos alergênicos que a Anvisa obriga a declarar (RDC 727/2022).

**O limite:** a tabela é de comida comum, não de marca. Pão e macarrão de pacote podem levar leite, ovo, soja ou traço de castanha, e o app manda ler o rótulo.

**Sem nada de origem animal:** com 1,6 g de proteína por quilo, 38 homens ganharam músculo parecido comendo só vegetal ou de tudo ([Hevia-Larraín 2021](https://doi.org/10.1007/s40279-021-01434-9), não li inteiro). Quem é vegano precisa de uma fonte certa de vitamina B12, e o app avisa ([Melina 2016](https://doi.org/10.1016/j.jand.2016.09.025), não li inteiro).

## Quando o app não monta nada

Diabetes, doença nos rins, no fígado ou no coração, cirurgia bariátrica, transtorno alimentar agora ou antes, gravidez, amamentação ou dieta já passada por profissional. Nesses casos somem as metas, o cardápio e até a proteína do dia, e o app indica o nutricionista. O servidor só guarda que é um caso desses, nunca qual.

Pesquisas de um momento só acharam ligação entre contar caloria em app e sintomas de transtorno alimentar. Quando testaram, um mês de app não piorou nada em 200 universitárias de baixo risco ([Hahn 2021](https://doi.org/10.1016/j.jand.2021.06.311), não li inteiro), e em outras 68 a preocupação com o corpo não cresceu em 8 semanas ([Berry 2024](https://doi.org/10.1002/eat.24192), não li inteiro). O que não se sabe é o efeito em quem já tem risco. Por isso dá pra esconder as calorias, e ninguém precisa digitar o que comeu. Com índice de massa corporal abaixo de 22 (rascunho) o app não ajuda a baixar o peso.

## A tabela de comidas

São 62 comidas comuns no Brasil. Calorias, proteína, carboidrato e gordura vêm da TACO, da Unicamp, 4ª edição. Conferi em duas cópias independentes, que batem entre si, não no PDF original. As exceções:

- **Leite e whey:** o que costuma vir no rótulo.
- **Macarrão cozido:** a TACO só tem cru, então dividi por 2,5, o peso que ele ganha de água.
- **Tapioca:** parte do polvilho, ajustado pela água da goma.

O tamanho de cada porção (concha, colher de servir, filé) é rascunho. A base é comida de verdade, como manda o [Guia Alimentar pra População Brasileira](https://bvsms.saude.gov.br/bvs/publicacoes/guia_alimentar_populacao_brasileira_2ed.pdf).

## Como a semana é montada

1. Junta as comidas liberadas em refeições que existem de verdade: arroz com feijão e uma carne, pão com ovo, vitamina.
2. Acerta as porções, em números inteiros de colher, fatia ou unidade, até chegar perto das calorias e da proteína daquela hora.
3. Monta sete dias sem repetir demais.

Não tem IA nessa conta. Em testes com milhares de dias, a semana fica em média em 97% das calorias da meta, e uns 5% dos dias passam 10% pra cima ou pra baixo. Quando a lista da pessoa é curta demais pra chegar na meta, o app avisa e mostra quanto falta.

## A lista de compras

Soma o que falta da semana, ou a semana que vem inteira. O prato está em peso cozido e o mercado vende cru, então a lista converte pela própria TACO, que tem os dois:

- **Grãos e cuscuz:** o que não é água continua ali depois de cozinhar. Cada 100 g de arroz cozido pedem uns 36 g de arroz cru, e cada 100 g de feijão com caldo, uns 23 g de feijão cru.
- **Carnes e peixes:** quem continua é a proteína. Cada 100 g de frango grelhado pedem uns 150 g de frango cru.
- **Verduras, frutas e o resto:** mesmo peso. Casca, osso e sobra ficam por conta da pessoa, e o app avisa.

Tudo arredonda pra cima, de 50 em 50 gramas.
