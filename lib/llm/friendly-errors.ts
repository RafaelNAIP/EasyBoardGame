/**
 * Messages shown to the user when generation fails. They never leak provider details.
 * One set per site language (Phase L), same keys in each. Dependency-free module: imported
 * in the browser (chat screen) and on the server; the language list mirrors i18n/routing.ts
 * (a test keeps them in sync).
 */
const PT_BR = {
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
  questionTooLong: "Sua pergunta passou de 2.000 caracteres. Encurte e tente de novo.",
  noCredit: "Sua conta da Anthropic está sem saldo. Adicione créditos no Console da Anthropic.",
} as const;

export type FriendlyErrorKey = keyof typeof PT_BR;
export type FriendlyErrorSet = Readonly<Record<FriendlyErrorKey, string>>;

const EN: FriendlyErrorSet = {
  rateLimited: "Too many questions in a short time. Wait a few seconds and try again.",
  overloaded: "The AI service is overloaded right now. Try again in a moment.",
  generic: "I couldn't answer right now. Try again.",
  missingKey: "To use the chat, enter your Anthropic key.",
  invalidKey: "This Anthropic key doesn't look valid. Check it and paste it again.",
  keyRejected: "Anthropic didn't accept this key. Check that it's correct and active.",
  forbidden: "This Anthropic key doesn't have permission for this model.",
  modelNotFound: "This model doesn't exist or your key can't use it. Check the model name.",
  invalidModel: "Invalid model name. Use a Claude model, such as claude-haiku-5-5.",
  modelNeedsOwnKey: "To pick another model, use your own Anthropic key.",
  questionTooLong: "Your question is over 2,000 characters. Shorten it and try again.",
  noCredit: "Your Anthropic account is out of credit. Add credits in the Anthropic Console.",
};

export const FRIENDLY_ERRORS_BY_LOCALE = { "pt-BR": PT_BR, en: EN } as const;

/** The default (pt-BR) set, also used where no language is known. */
export const FRIENDLY_ERRORS = PT_BR;

/** Messages in the given site language; anything unknown (or not a string) → pt-BR. */
export function friendlyErrors(locale: unknown): FriendlyErrorSet {
  return typeof locale === "string" && Object.hasOwn(FRIENDLY_ERRORS_BY_LOCALE, locale)
    ? FRIENDLY_ERRORS_BY_LOCALE[locale as keyof typeof FRIENDLY_ERRORS_BY_LOCALE]
    : FRIENDLY_ERRORS;
}
