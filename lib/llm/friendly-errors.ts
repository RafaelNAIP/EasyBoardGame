/**
 * Messages shown to the user when generation fails. They never leak provider details.
 * One set per site language (Phase L), same keys in each. Dependency-free module (it only reads
 * the plain numbers in limits.ts): imported in the browser (chat screen) and on the server; the
 * language list mirrors i18n/routing.ts (a test keeps them in sync).
 */
import { MAX_QUESTION_CHARS } from "../core/limits";

const PT_BR = {
  rateLimited: "Muitas perguntas em pouco tempo. Espere alguns segundos e tente de novo.",
  overloaded: "O serviço de IA está sobrecarregado agora. Tente de novo em instantes.",
  generic: "Não consegui responder agora. Tente de novo.",
  missingKey: "Para usar o chat, informe sua chave da Anthropic.",
  invalidKey: "Essa chave da Anthropic não parece válida. Confira e cole de novo.",
  keyRejected: "A Anthropic não aceitou essa chave. Confira se ela está certa e ativa.",
  forbidden: "Essa chave da Anthropic não tem permissão para este modelo.",
  modelNotFound: "Esse modelo não existe ou sua chave não tem acesso a ele. Confira o nome do modelo.",
  invalidModel: "Nome de modelo inválido. Use um modelo Claude, Gemini ou GPT, como claude-haiku-5-5.",
  modelNeedsOwnKey: "Para escolher outro modelo, use sua própria chave da Anthropic.",
  questionTooLong: `Sua pergunta passou de ${MAX_QUESTION_CHARS.toLocaleString("pt-BR")} caracteres. Encurte e tente de novo.`,
  tooManyQuestions: "Você fez muitas perguntas na última hora. Tente de novo mais tarde.",
  noCredit: "Sua conta da Anthropic está sem saldo. Adicione créditos no Console da Anthropic.",
  refused: "O modelo se recusou a responder essa pergunta. Tente perguntar de outro jeito.",
  invalidRequest: "Requisição inválida. Recarregue a página e tente de novo.",
  gameNotFound: "Jogo não encontrado. Volte ao catálogo e escolha outro.",
  manualUnavailable: "O manual deste jogo está indisponível agora. Tente de novo mais tarde.",
  internalError: "Erro interno. Tente de novo em instantes.",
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
  invalidModel: "Invalid model name. Use a Claude, Gemini or GPT model, such as claude-haiku-5-5.",
  modelNeedsOwnKey: "To pick another model, use your own Anthropic key.",
  questionTooLong: `Your question is over ${MAX_QUESTION_CHARS.toLocaleString("en")} characters. Shorten it and try again.`,
  tooManyQuestions: "You asked too many questions in the last hour. Try again later.",
  noCredit: "Your Anthropic account is out of credit. Add credits in the Anthropic Console.",
  refused: "The model declined to answer this question. Try asking it another way.",
  invalidRequest: "Invalid request. Reload the page and try again.",
  gameNotFound: "Game not found. Go back to the catalog and pick another one.",
  manualUnavailable: "This game's manual is unavailable right now. Try again later.",
  internalError: "Internal error. Try again in a moment.",
};

export const FRIENDLY_ERRORS_BY_LOCALE = { "pt-BR": PT_BR, en: EN } as const;

/** The default (pt-BR) set, also used where no language is known. */
export const FRIENDLY_ERRORS = PT_BR;

/** Messages that name the provider (Phase P). The sets above are Anthropic's. */
type NamedKey = "missingKey" | "invalidKey" | "keyRejected" | "forbidden" | "modelNeedsOwnKey" | "noCredit";
type Locale = keyof typeof FRIENDLY_ERRORS_BY_LOCALE;

const NAMED_BY_PROVIDER: Record<Locale, Record<"google" | "openai", Record<NamedKey, string>>> = {
  "pt-BR": {
    google: {
      missingKey: "Para usar o chat com o Gemini, informe sua chave do Google AI Studio.",
      invalidKey: "Essa chave do Google não parece válida. Confira e cole de novo.",
      keyRejected: "O Google não aceitou essa chave. Confira se ela está certa e ativa.",
      forbidden: "Essa chave do Google não tem permissão para este modelo.",
      modelNeedsOwnKey: "Para escolher outro modelo, use sua própria chave do Google.",
      noCredit: "Sua conta do Google está sem saldo. Confira o faturamento no Google AI Studio.",
    },
    openai: {
      missingKey: "Para usar o chat com a OpenAI, informe sua chave da OpenAI.",
      invalidKey: "Essa chave da OpenAI não parece válida. Confira e cole de novo.",
      keyRejected: "A OpenAI não aceitou essa chave. Confira se ela está certa e ativa.",
      forbidden: "Essa chave da OpenAI não tem permissão para este modelo.",
      modelNeedsOwnKey: "Para escolher outro modelo, use sua própria chave da OpenAI.",
      noCredit: "Sua conta da OpenAI está sem saldo. Adicione créditos no painel da OpenAI.",
    },
  },
  en: {
    google: {
      missingKey: "To use the chat with Gemini, enter your Google AI Studio key.",
      invalidKey: "This Google key doesn't look valid. Check it and paste it again.",
      keyRejected: "Google didn't accept this key. Check that it's correct and active.",
      forbidden: "This Google key doesn't have permission for this model.",
      modelNeedsOwnKey: "To pick another model, use your own Google key.",
      noCredit: "Your Google account is out of credit. Check billing in Google AI Studio.",
    },
    openai: {
      missingKey: "To use the chat with OpenAI, enter your OpenAI key.",
      invalidKey: "This OpenAI key doesn't look valid. Check it and paste it again.",
      keyRejected: "OpenAI didn't accept this key. Check that it's correct and active.",
      forbidden: "This OpenAI key doesn't have permission for this model.",
      modelNeedsOwnKey: "To pick another model, use your own OpenAI key.",
      noCredit: "Your OpenAI account is out of credit. Add credits in the OpenAI dashboard.",
    },
  },
};

/** Full set per language and provider, built once (the same object on every call). */
const SETS = Object.fromEntries(
  (Object.keys(FRIENDLY_ERRORS_BY_LOCALE) as Locale[]).map((locale) => [
    locale,
    {
      anthropic: FRIENDLY_ERRORS_BY_LOCALE[locale] as FriendlyErrorSet,
      google: { ...FRIENDLY_ERRORS_BY_LOCALE[locale], ...NAMED_BY_PROVIDER[locale].google },
      openai: { ...FRIENDLY_ERRORS_BY_LOCALE[locale], ...NAMED_BY_PROVIDER[locale].openai },
    },
  ]),
) as Record<Locale, Record<"anthropic" | "google" | "openai", FriendlyErrorSet>>;

/** Every message of every language and provider (the browser recognizes them by their text). */
export const ALL_FRIENDLY_MESSAGES: readonly string[] = Object.values(SETS).flatMap((byProvider) =>
  Object.values(byProvider).flatMap((set) => Object.values(set)),
);

/** Key of a friendly message (any language or provider), or undefined for any other text. */
export function friendlyErrorKey(message: string): FriendlyErrorKey | undefined {
  for (const byProvider of Object.values(SETS)) {
    for (const set of Object.values(byProvider)) {
      const key = (Object.keys(set) as FriendlyErrorKey[]).find((k) => set[k] === message);
      if (key) return key;
    }
  }
  return undefined;
}

/**
 * Messages in the given site language and for the given provider. Anything unknown (or not a
 * string) → pt-BR and Anthropic, the sets used before Phase P.
 */
export function friendlyErrors(locale: unknown, provider?: unknown): FriendlyErrorSet {
  const lang: Locale =
    typeof locale === "string" && Object.hasOwn(FRIENDLY_ERRORS_BY_LOCALE, locale) ? (locale as Locale) : "pt-BR";
  const byProvider = SETS[lang];
  return typeof provider === "string" && Object.hasOwn(byProvider, provider)
    ? byProvider[provider as keyof typeof byProvider]
    : byProvider.anthropic;
}
