/**
 * Mensagens mostradas ao usuário quando a geração falha. Nunca vazam detalhes do provedor.
 * Módulo sem dependências: é importado no navegador (tela do chat) e no servidor.
 */
export const FRIENDLY_ERRORS = {
  rateLimited: "Muitas perguntas em pouco tempo. Espere alguns segundos e tente de novo.",
  overloaded: "O serviço de IA está sobrecarregado agora. Tente de novo em instantes.",
  generic: "Não consegui responder agora. Tente de novo.",
} as const;
