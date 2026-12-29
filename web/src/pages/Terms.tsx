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
        <p className="lead">Versão de 29 de dezembro de 2026.</p>

        <h2>O que a Consta é</h2>
        <p>
          Um projeto pessoal de Gabriel Moreno, gratuito e educativo. Ela organiza treino e hábitos com regras tiradas de
          estudos e mostra a fonte de cada número. Ela não é um serviço de saúde e não substitui profissional de educação física,
          nutricionista ou médico.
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
          <li>Da conta: nome, e-mail, fuso horário e a senha embaralhada, que nem a gente consegue ler.</li>
          <li>
            Da ficha: objetivo, músculos de foco, experiência, local, exercícios que sua academia não tem, dias de treino, sexo, se
            você quiser dizer, nascimento, peso e onde dói.
          </li>
          <li>Da triagem: só se você precisa ou não da liberação de um médico. O que você respondeu em cada pergunta não fica guardado.</li>
          <li>Do dia a dia: treinos, cargas, proteína, água e sono que você anotar.</li>
        </ul>

        <h2>Pra que eles servem</h2>
        <p>
          Só pra montar sua ficha, sugerir cargas e mostrar seu progresso. Dado de saúde só é usado porque você autorizou no
          cadastro. A Consta não vende dados, não mostra anúncio e não usa rastreador.
        </p>

        <h2>O que vai pra inteligência artificial</h2>
        <p>
          Quando você pede uma sugestão de troca, a Consta manda pra Groq, uma empresa de IA dos Estados Unidos, o nome do
          exercício que falta, seu objetivo e a lista dos exercícios que podem entrar no lugar. Seu nome, e-mail, idade, peso e
          onde dói não vão junto. A Groq diz que não guarda essas perguntas, a não ser por até 30 dias pra investigar falha ou
          abuso.
        </p>

        <h2>Onde eles ficam</h2>
        <p>
          Num banco de dados da Neon, nos Estados Unidos. O site e o servidor também usam empresas de fora do Brasil, a Vercel e
          a Render, que registram acessos, como o endereço de IP, pra manter tudo no ar.
        </p>

        <h2>Cookie</h2>
        <p>
          Tem um só, o que mantém você logado por até 30 dias. O navegador também guarda uma marcação de que você já entrou, sem
          nenhum dado seu. Os dois somem quando você sai.
        </p>

        <h2>Seus direitos</h2>
        <p>
          Em <a href="/conta">Sua conta</a> você baixa tudo que a Consta sabe de você e apaga a conta na hora. Apagar também
          cancela a autorização de uso dos seus dados de saúde. O banco mantém um histórico curto pra recuperar falhas, e ele some
          sozinho.
        </p>
        <p>
          Pra corrigir algo ou tirar dúvida, escreve em{' '}
          <a href="https://github.com/gmoreno-dev/consta/issues">github.com/gmoreno-dev/consta</a>. Lá é público, então não
          conta nada da sua saúde.
        </p>
      </main>
    </div>
  )
}
