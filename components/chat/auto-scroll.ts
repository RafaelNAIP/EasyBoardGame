/**
 * Política de auto-scroll do chat. Chamada a cada rolagem do usuário na área de mensagens:
 * `true` = a tela deve continuar descendo junto com a resposta que está chegando;
 * `false` = o usuário subiu para reler algo e a tela deve ficar parada onde está.
 *
 * Medidas do elemento (em px):
 * - scrollHeight: altura total do conteúdo
 * - scrollTop:    quanto já foi rolado a partir do topo
 * - clientHeight: altura visível da área
 * Logo, a distância até o fim é `scrollHeight - scrollTop - clientHeight` (0 = no fim).
 */

/**
 * Até quantos px do fim ainda conta como "no fim". Cerca de duas linhas: absorve as sobras
 * fracionárias e o embalo da rolagem no celular, mas um arrasto curto do polegar já solta a tela.
 * Fixo em px (e não % da altura) para o "soltar" ter a mesma sensação em qualquer tela.
 */
export const FOLLOW_THRESHOLD_PX = 64;

export function shouldFollowScroll(el: Pick<HTMLElement, "scrollTop" | "scrollHeight" | "clientHeight">): boolean {
  // Negativa no "quique" do iOS além do fim; ≤ 0 também quando o conteúdo cabe na tela.
  const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
  return distanceToBottom <= FOLLOW_THRESHOLD_PX;
}
