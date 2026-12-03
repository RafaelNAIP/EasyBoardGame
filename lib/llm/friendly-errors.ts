/**
 * Mensagens mostradas ao usuário quando a geração falha. Nunca vazam detalhes do provedor.
 * Módulo sem dependências: é importado no navegador (tela do chat) e no servidor.
 */
export const FRIENDLY_ERRORS = {
  rateLimited: "Muitas perguntas em pouco tempo. Espere alguns segundos e tente de novo.",
  overloaded: "O serviço de IA está sobrecarregado agora. Tente de novo em instantes.",
  generic: "Não consegui responder agora. Tente de novo.",
  missingKey: "Para usar o chat, informe sua chave da Anthropic.",
  invalidKey: "Essa chave da Anthropic não parece válida. Confira e cole de novo.",
  keyRejected: "A Anthropic não aceitou essa chave. Confira se ela está certa e ativa.",
  forbidden: "Essa chave da Anthropic não tem permissão para este modelo.",
  modelNotFound: "Esse modelo não existe ou sua chave não tem acesso a ele. Confira o nome do modelo.",
  invalidModel: "Nome de modelo inválido. Use um modelo Claude, como claude-haiku-5-5.",
  modelNeedsOwnKey: "Para escolher outro modelo, use sua própria chave da Anthropic.",
  noCredit:"Sua conta da Anthropic está sem saldo. Adicione créditos no Console da Anthropic.",
} as const;
