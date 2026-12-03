import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { CopyButton } from "@/components/ui/copy-button";
import { REPO_URL } from "@/lib/ui/site";
import { TutorialStep } from "./tutorial-step";

export interface TutorialViewProps {
  /** Prompt text (on the page, it comes from docs/PROMPT-CLEAN-MD.md). */
  prompt: string;
}

function Code({ children }: { children: ReactNode }) {
  return <code className="rounded bg-background px-1.5 py-0.5 font-mono text-[0.85em]">{children}</code>;
}

/** /tutorial screen: the step-by-step guide to adding a game to EasyBoardGame. */
export function TutorialView({ prompt }: TutorialViewProps) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 pt-8 pb-[max(2rem,env(safe-area-inset-bottom))] md:px-6 md:pt-12">
      <div className="mb-8 space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Adicionar um jogo</h1>
        <p className="text-muted-foreground">
          Qualquer pessoa pode preparar um jogo para o EasyBoardGame. Você transforma o manual num
          texto que o chat consegue ler, testa se as respostas saem certas e manda para revisão.
        </p>
      </div>

      <ol aria-label="Passo a passo" className="space-y-4">
        <TutorialStep
          number={1}
          title="Escolha o jogo e confira a licença"
          check="o manual tem licença livre ou você tem a autorização por escrito da editora."
        >
          <p>
            O manual inteiro fica público no projeto. Por isso só entram manuais com licença livre
            (por exemplo, Creative Commons) ou com autorização por escrito da editora.
          </p>
          <p>
            Manual de editora sem licença não entra, mesmo que o PDF seja grátis no site dela.
          </p>
        </TutorialStep>

        <TutorialStep
          number={2}
          title="Gere o clean.md com IA"
          check="você aprovou o glossário de ícones e recebeu o clean.md, o meta.json e o gabarito.json."
        >
          <p>
            Abra uma conversa nova com o Claude, cole o prompt abaixo e anexe o manual (PDF ou fotos
            das páginas). Ele trabalha em etapas e para para perguntar sobre cada ícone: só você vê
            os componentes na mesa, e essa é a parte mais importante.
          </p>
          <section aria-label="Prompt para o Claude" className="space-y-2">
            <CopyButton text={prompt} label="Copiar prompt" />
            <pre className="max-h-80 overflow-auto rounded-lg border border-border/60 bg-background p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
              {prompt}
            </pre>
          </section>
        </TutorialStep>

        <TutorialStep
          number={3}
          title="Confira o meta.json"
          check={
            <>
              o <Code>id</Code> do <Code>meta.json</Code> é igual ao nome da pasta.
            </>
          }
        >
          <p>
            Crie a pasta <Code>manuais/&lt;id&gt;/</Code> no projeto e salve nela o{" "}
            <Code>meta.json</Code>, o <Code>clean.md</Code> e o <Code>gabarito.json</Code>. Confira
            no <Code>meta.json</Code> o nome, a edição do manual e o número de jogadores. O{" "}
            <Code>id</Code> usa só letras
            minúsculas, números e hífen, e vira o endereço do jogo no site.
          </p>
        </TutorialStep>

        <TutorialStep
          number={4}
          title="Salve as perguntas de teste"
          check="pelo menos 1/3 das perguntas tem resposta fora do manual."
        >
          <p>
            O <Code>gabarito.json</Code> traz perguntas sobre o jogo para
            testar o chat: algumas com resposta no manual e outras sem, em que o certo é dizer que
            não encontrou. O site ainda acrescenta perguntas padrão para todo jogo (jogadores,
            vitória, preparação e cada ícone).
          </p>
        </TutorialStep>

        <TutorialStep
          number={5}
          title="Valide e revise"
          check="o validador não aponta erro e a revisão mostra o jogo como APROVADO."
        >
          <p>
            <Code>npm run validar &lt;id&gt;</Code> confere o formato sem gastar nada: glossário,
            ícones, páginas. Corrija o que ele apontar; se precisar, cole os erros na conversa com o
            Claude.
          </p>
          <p>
            Com o <Code>npm run dev</Code> rodando, <Code>npm run revisar &lt;id&gt;</Code> faz as
            perguntas de teste ao chat, com a sua chave da Anthropic. Antes de gastar, ele mostra o
            custo estimado e pede confirmação. No Haiku custa poucos centavos de dólar.
          </p>
        </TutorialStep>

        <TutorialStep
          number={6}
          title="Envie para o EasyBoardGame"
          check="o Pull Request está aberto com o relatório da revisão."
        >
          <p>
            Abra um Pull Request no{" "}
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-accent underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
            >
              repositório do EasyBoardGame no GitHub
              <ExternalLink aria-hidden className="size-3.5" />
            </a>{" "}
            com a pasta do jogo e a licença do manual. Cole na descrição o relatório que a revisão
            gravou em <Code>evals/results/revisao-&lt;id&gt;-…md</Code>. Um mantenedor confere e
            publica.
          </p>
        </TutorialStep>
      </ol>
    </main>
  );
}
