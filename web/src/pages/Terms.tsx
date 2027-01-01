import { Logo } from '../parts/Logo'

export default function Terms() {
  return (
    <div className="terms">
      <header className="wrap">
        <a href="/" aria-label="Consta, início">
          <Logo height={34} />
        </a>
      </header>
      <main className="wrap">
        <h1>Termos e privacidade</h1>
        <p className="lead">Versão de 1º de janeiro de 2027.</p>

        <h2>O que a Consta é</h2>
        <p>
          Um projeto pessoal de Gabriel Moreno, gratuito e educativo. Ela organiza treino e hábitos com regras tiradas de estudos e mostra a fonte de
          cada número. Ela não é um serviço de saúde e não substitui profissional de educação física, nutricionista ou médico.
        </p>

        <h2>O que a gente combina</h2>
        <ul>
          <li>Você tem 18 anos ou mais.</li>
          <li>Você responde as perguntas de saúde com a verdade. Se a Consta pedir a liberação de um médico, ela é necessária.</li>
          <li>Sentiu dor no peito, tontura ou falta de ar no treino? Para e procura atendimento.</li>
          <li>Você cuida da sua senha e não usa a conta de outra pessoa.</li>
          <li>O serviço pode ficar fora do ar ou acabar. Se for acabar, você recebe aviso no site pra baixar seus dados antes.</li>
        </ul>

        <h2>Quais dados a Consta guarda</h2>
        <ul>
          <li>
            Da conta: e-mail, fuso horário e a senha embaralhada, que nem a gente consegue ler. Quem entra com o Google não tem senha aqui: ele só
            conta pra gente seu e-mail e um número que identifica sua conta.
          </li>
          <li>
            Da ficha: objetivo, músculos de foco, experiência, local, exercícios que sua academia não tem ou que você não quer, treinos por semana,
            sexo, se você quiser dizer, idade, onde dói e seu peso, com a data de cada vez que você muda ele.
          </li>
          <li>Da triagem: só se você precisa ou não da liberação de um médico. O que você respondeu em cada pergunta não fica guardado.</li>
          <li>Do dia a dia: treinos, cargas, refeições, proteína, água, sono e cardio que você anotar.</li>
          <li>
            Da comida, se você montar a sua: altura, como é o seu dia, o que você quer na balança, o que você come e o que não pode comer, e a semana
            montada. Se você marcar uma doença, gravidez ou transtorno alimentar, fica guardado só que o app não deve montar nada, sem dizer o motivo.
          </li>
          <li>Dos lembretes, se você ligar: as horas do seu dia e o endereço que o navegador cria pra entregar o aviso no seu aparelho.</li>
        </ul>
        <p>
          Antes de criar a conta, suas respostas e sua ficha ficam só no seu aparelho. Elas passam pelo servidor pra ficha ser calculada, e ele não
          guarda nada.
        </p>

        <h2>Pra que eles servem</h2>
        <p>
          Só pra montar sua ficha, sugerir cargas e refeições e mostrar seu progresso. Dado de saúde só é usado porque você autorizou. A Consta não
          vende dados, não mostra anúncio e não usa rastreador.
        </p>

        <h2>O que vai pra inteligência artificial</h2>
        <p>
          Quando você troca um exercício, a Consta manda pra Groq, uma empresa de IA dos Estados Unidos, o nome do exercício que sai, seu objetivo e a
          lista dos exercícios que podem entrar no lugar. Quando você escreve com as suas palavras o que come, vão esse texto e a lista de comidas do
          app, e a gente não guarda o texto. Seu nome, e-mail, idade, peso e onde dói não vão junto. A Groq diz que não guarda essas perguntas, a não
          ser por até 30 dias pra investigar falha ou abuso.
        </p>

        <h2>Onde eles ficam</h2>
        <p>
          Num banco de dados da Neon, nos Estados Unidos. O site e o servidor também usam empresas de fora do Brasil, a Vercel e a Render, que
          registram acessos, como o endereço de IP, pra manter tudo no ar. A Consta também conta quantos pedidos vêm de cada endereço, pra barrar
          abuso. Essa conta fica só na memória do servidor e some sozinha. O e-mail de trocar a senha sai pela Resend, e os lembretes chegam pela
          empresa do seu navegador: Google, Apple, Mozilla ou Microsoft. Pra ela o aviso vai vazio, sem o texto.
        </p>

        <h2>O que fica no seu aparelho</h2>
        <p>
          Um cookie mantém você logado por até 30 dias, e outro dura os minutos de entrar com o Google. O navegador também guarda uma cópia da sua
          ficha, do que você anotou e do que marcou na lista de compras, pra Consta abrir na hora e funcionar sem internet. Tudo some quando você sai.
        </p>

        <h2>Seus direitos</h2>
        <p>
          Em <a href="/app#ajustes">Ajustes</a> você baixa tudo que a Consta sabe de você e apaga a conta na hora. Apagar também cancela a autorização
          de uso dos seus dados de saúde. O banco mantém um histórico curto pra recuperar falhas, e ele some sozinho.
        </p>
        <p>
          Pra corrigir algo ou tirar dúvida, escreve em <a href="https://github.com/gmoreno-dev/consta/issues">github.com/gmoreno-dev/consta</a>. Lá é
          público, então não conta nada da sua saúde.
        </p>
      </main>
    </div>
  )
}
