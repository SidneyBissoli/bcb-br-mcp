/**
 * Primitivos compartilhados por todas as APIs do BCB que o servidor consome.
 *
 * Extraído de `tools.ts` na sessão de D3, quando o servidor deixou de falar com
 * uma API só (SGS) e passou a falar com três (SGS, Olinda/Expectativas e PTAX).
 * `tools.ts` re-exporta tudo daqui, de propósito: worker e testes importam
 * desses nomes desde a fundação, e o D3 não é hora de mexer em quem importa o
 * quê. A regra de dependência é uma só — `shared.ts` não importa nenhum módulo
 * irmão (só pacotes do portfólio), e é por isso que não há ciclo entre os
 * módulos de tool. A exceção é `call-shape.ts`, que é FOLHA (não importa nada):
 * o vocabulário de classe de erro mora lá, e os erros daqui nascem com ela.
 */

import { CLASSE_DO_ERRO, classifyThrown, type ErrorClass } from "./call-shape.js";

// ==================== CONFIG ====================

export const CONFIG = {
  TIMEOUT_MS: 30000,
  MAX_RETRIES: 3,
  RETRY_DELAY_MS: 1000
};

/**
 * Orçamento de tempo do PEDIDO PEQUENO (`/dados/ultimos/N`, no máximo 20
 * observações). Não é ajuste fino: é o que separa "não existe" de "demorou".
 *
 * Medido em 24/09/2026, 15 séries reais (432, 433, 11, 12, 13521, 7000, 189,
 * 188, 4390, 20539, 24363, 21619, 1178, 28763, 25239): `ultimos/1` responde
 * entre **0,18 s e 0,41 s**. Código inexistente (99999, 99999999, 999999999)
 * responde `200 text/html` com a página de requisição inválida — mas depois de
 * **~30,2 s**. São duas populações separadas por ~75×.
 *
 * Consequência que este valor conserta: os dois orçamentos do servidor (30 s no
 * stdio, 10 s no Worker) ABORTAM antes dos 30,2 s, então a defesa que lê a
 * página HTML (logo abaixo, medida em 13/08/2026) nunca chegava a rodar. Quem
 * errava um dígito esperava duas tentativas inteiras para receber "Falha após 2
 * tentativas: The operation was aborted" — mensagem que culpa a origem por um
 * erro de digitação.
 *
 * 6 s dá ~15× de folga sobre a resposta real mais lenta já medida e corta a
 * espera do código errado de ~25 s para ~6 s.
 */
export const TIMEOUT_PEDIDO_PEQUENO_MS = 6000;

/** A forma de URL que pede no máximo 20 observações. */
export function ehPedidoPequeno(url: string): boolean {
  return /\/dados\/ultimos\/\d+/.test(url);
}

// Worker uses shorter timeout (Cloudflare has its own limits)
export const WORKER_CONFIG = {
  TIMEOUT_MS: 10000,
  MAX_RETRIES: 2,
  RETRY_DELAY_MS: 1000
};

// ==================== VERSION (single source of truth) ====================
//
// This module runs under two builds that resolve package.json differently, so the
// version is injected by each entry point instead of imported here:
//   - index.ts (Node/stdio) reads it via createRequire and calls setServerVersion()
//   - the Worker reads it via a JSON import inlined by esbuild and calls it too
// A static `import "../package.json"` is avoided on purpose: it breaks tsc's rootDir.
// (Uma versão anterior deste comentário dizia que o runtime do Worker não tem
// `nodejs_compat`; é FALSO — o flag está em `worker/wrangler.jsonc` desde a
// fundação, e o D4 mediu isso no workerd. O motivo de injetar a versão é o
// rootDir, só.)
// The fallback is only used if no entry point injects a version; keep it = package.json.
let serverVersion = "1.9.2";

export function setServerVersion(version: string): void {
  serverVersion = version;
}

export function getUserAgent(): string {
  return `bcb-br-mcp/${serverVersion}`;
}

// ==================== TYPES ====================

export interface SerieValor {
  data: string;
  valor: string;
}

export interface SerieMetadados {
  codigo: number;
  nome: string;
  unidade: string;
  periodicidade: string;
  fonte: string;
  especial: boolean;
}

/**
 * Procedência do nome de uma série curada — de onde ele veio, não o quanto
 * confiamos nele.
 *
 * Existe porque a verificação de 13/08/2026 mostrou que "o catálogo diz" não é
 * afirmação de mesma força para todas as séries: 82 das 169 têm dataset no
 * Portal de Dados Abertos e podem ser transcritas do BCB, e as outras 87 não
 * têm — nem por lá, nem pela fachada SOAP legada, nem por endpoint de metadados,
 * que não existe. Para essas, o único árbitro é o próprio dado, que confirma
 * magnitude e periodicidade mas não nomeia. Anunciar as duas coisas com a mesma
 * cara foi o que deixou 21 séries trocadas passarem despercebidas por versões.
 */
export type ProcedenciaNome =
  /** Título transcrito do dataset do BCB no Portal de Dados Abertos. */
  | "portal"
  /** Sem dataset no portal; nome herdado, com magnitude e periodicidade medidas. */
  | "medido";

export interface SeriePopular {
  codigo: number;
  nome: string;
  categoria: string;
  periodicidade: string;
  /** De onde veio o `nome` — ver `ProcedenciaNome`. */
  fonteNome: ProcedenciaNome;
  /** Unidade publicada pelo portal; ausente quando não há dataset. */
  unidade?: string;
}

export interface ToolResult {
  [key: string]: unknown;
  content: Array<{ type: "text"; text: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

// ==================== TEXTOS VERBATIM DA ORIGEM ====================
//
// Moram aqui, e não em `cambio.ts`, porque desde o D4 têm DOIS consumidores: as
// tools de câmbio (que os publicam no payload) e o registro de fontes da
// proveniência (que os publica como `notices` do bloco). Duas cópias do mesmo
// texto verbatim é como uma delas envelhece sem ninguém notar.

/**
 * Disclaimer de responsabilidade do BCB sobre a PTAX, repassado VERBATIM ao
 * usuário final — é o único texto tipo-ToS que o BCB publica (`bcb/docs/01` §3).
 */
export const DISCLAIMER_PTAX =
  "O Banco Central não assume qualquer responsabilidade pela não simultaneidade ou falta das informações " +
  "prestadas, assim como por eventuais erros de paridades das moedas. Não assume, também, responsabilidade " +
  "por qualquer perda ou dano oriundo de tais interrupções, atrasos, falhas ou imperfeições, bem como pelo " +
  "uso inadequado das informações.";

/** Procedência de terceiro dentro do dado da PTAX (`bcb/docs/01` §3). */
export const QUALIFICACAO_PARIDADE =
  "As paridades das moedas contra o dólar americano NÃO são apuradas pelo Banco Central: são obtidas junto a " +
  "agências de informação (Refinitiv) e redistribuídas pelo BCB. Trate-as como dado de terceiro qualificado, " +
  "não como dado do BCB.";

// ==================== OUTPUT HELPERS ====================

/**
 * Builds a ToolResult that satisfies an MCP tool's outputSchema:
 * the same payload is exposed as machine-readable structuredContent and,
 * for backward compatibility, serialized into a TextContent block.
 */
export function structuredResult(payload: Record<string, unknown>): ToolResult {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload
  };
}

/**
 * Falha de tool: `isError` com texto em pt-BR, nunca erro de protocolo.
 *
 * `classe` é OBRIGATÓRIA e viaja numa chave-símbolo não enumerável
 * (`CLASSE_DO_ERRO`): a telemetria a lê, o fio não a vê. Obrigatória para o
 * compilador pegar o erro que nasceria sem classe — sem ela, a telemetria cairia
 * na frase, e a frase ecoa o argumento do chamador ("INVALID" casou `invalid`
 * no medical e virou `contrato`). Este é o ÚNICO lugar de produção que monta
 * `isError: true` (o teste-guarda `sem-iserror-literal.test.ts` cobra isso).
 */
export function erroResult(texto: string, classe: ErrorClass): ToolResult {
  const r: ToolResult = { content: [{ type: "text" as const, text: texto }], isError: true };
  Object.defineProperty(r, CLASSE_DO_ERRO, { value: classe, enumerable: false });
  return r;
}

/**
 * Falha de tool a partir da exceção que o handler capturou: o texto é o de
 * sempre (`prefixo: mensagem`), e a classe sai do TIPO da exceção, não da frase.
 * É o que todo `catch` de handler usa — achatar a exceção em texto antes daqui
 * foi o que jogou o timeout da origem em `outro` (ver `CLASSE_DO_ERRO`).
 */
export function erroDeExcecao(prefixo: string, error: unknown): ToolResult {
  return erroResult(`${prefixo}: ${mensagemDeErro(error)}`, classifyThrown(error));
}

export function mensagemDeErro(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// ==================== UTILITY FUNCTIONS ====================

export function normalizeString(str: string): string {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, ""); // marcas de combinação — equivalente a [̀-ͯ] sem escape literal
}

export function formatDateForApi(dateStr: string): string {
  if (dateStr.includes("-")) {
    const [year, month, day] = dateStr.split("-");
    return `${day}/${month}/${year}`;
  }
  return dateStr;
}

export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Erro HTTP da origem com o status PRESERVADO.
 *
 * Existe porque o D1 precisa casar um status específico: o SGS recusa janela
 * maior que 10 anos em série diária com **406**, e essa é a informação que
 * dispara o chunking. Antes disto o status só existia dentro do texto da
 * mensagem, e casar por substring de mensagem é frágil. As mensagens seguem
 * idênticas — só o objeto de erro ficou mais informativo.
 */
export class ErroHttpBcb extends Error {
  readonly status: number;
  /** 404 é a fonte dizendo que não existe; qualquer outro status é a fonte recusando ou falhando. */
  readonly classe: ErrorClass;

  constructor(status: number, mensagem: string) {
    super(mensagem);
    this.name = "ErroHttpBcb";
    this.status = status;
    this.classe = status === 404 ? "nao_encontrado" : "fonte";
  }
}

/**
 * Falha da origem que já sabe a própria classe — é o `UpstreamError` traduzido
 * para pt-BR sem perder o `kind`. Ver `CLASSE_DO_ERRO` em call-shape.ts.
 */
export class ErroDaOrigem extends Error {
  readonly classe: ErrorClass;

  constructor(mensagem: string, classe: ErrorClass) {
    super(mensagem);
    this.name = "ErroDaOrigem";
    this.classe = classe;
  }
}

/**
 * Série que a origem não reconhece.
 *
 * O SGS não responde 404 a código inexistente: responde **200 com a página
 * institucional de "requisição inválida"** — medido em 13/08/2026, um código
 * inventado (999999999) e os códigos 14, 13523, 21860 e 13690 produzem
 * exatamente a mesma resposta. Ter um tipo próprio é o que permite não repetir
 * a consulta: como um 4xx, isto é determinístico.
 */
/**
 * A origem respondeu `200` com um ENVELOPE DE ERRO em JSON a um pedido bom.
 *
 * Medido em 22/10/2026: a série 190 (IGP-DI, viva — último ponto 09/2026)
 * responde `{"erro":{}}` a `dados/ultimos/1` em 5 de 5 chamadas, e dados
 * normais a `ultimos/2`..`ultimos/5` e à janela de datas; as outras 134 séries
 * curadas respondem bem a `ultimos/1`. É defeito da origem NAQUELE pedido, não
 * ausência de dado: até então o envelope passava por `call.json` como JSON
 * válido, a ferramenta via "não é array" e respondia "Nenhum dado encontrado
 * para a série 190" — ausência falsa com HTTP 200. Agora o envelope é
 * `malformed_body` no ponto único de rede (`upstreamBcb`, `inspectBody`): a
 * origem repete como qualquer página de erro, e só quando persiste vira este
 * erro — classe `fonte`, porque a origem falhou, e a mensagem nomeia o
 * contorno (pedir outra quantidade ou uma janela de datas).
 */
export class ErroEnvelopeDeErroSgs extends Error {
  readonly classe: ErrorClass = "fonte";

  constructor(mensagem: string) {
    super(mensagem);
    this.name = "ErroEnvelopeDeErroSgs";
  }
}

/**
 * A origem respondeu `304 Not Modified`, sem corpo, a um pedido SEM cabeçalho
 * condicional — nenhum caminho do servidor manda `If-None-Match` nem
 * `If-Modified-Since`, então não há cópia local a que o 304 se refira.
 *
 * Medido duas vezes no teste de contrato: em 09/11/2026 (6 de 135 séries) e em
 * 16/11/2026 (4390 e 1, `ultimos/2`). Na segunda, as MESMAS duas URLs deram 304
 * nas três tentativas do run, ao longo de 5 minutos, e as outras 134 responderam
 * dado; horas depois as duas respondiam 200. É a mesma conduta do envelope de
 * erro: a origem guarda a resposta ruim POR URL até expirar. Por isso é filha de
 * `ErroEnvelopeDeErroSgs`: herda os dois contornos por OUTRA URL (N+1 em
 * `buscarUltimosSgs`, a janela partida ao meio em `buscarJanela`), e repetir a
 * mesma URL não adianta (o pacote já não repete `http_4xx`). Que a outra URL
 * escapa do 304 é inferido do envelope, não medido: a anomalia tinha expirado
 * quando o conserto foi escrito. O `retrieval` da resposta conta a tentativa.
 */
export class Erro304SemCondicionalSgs extends ErroEnvelopeDeErroSgs {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "Erro304SemCondicionalSgs";
  }
}

/**
 * O corpo é um envelope de erro do SGS: objeto JSON com a chave `erro` no topo.
 * Array (dado), objeto sem `erro` e corpo que nem JSON é (página HTML — o
 * pacote já o rejeita sozinho) não são envelope.
 */
export function ehEnvelopeDeErro(corpo: string): boolean {
  const texto = corpo.trimStart();
  if (!texto.startsWith("{")) return false;
  try {
    const json: unknown = JSON.parse(texto);
    return typeof json === "object" && json !== null && !Array.isArray(json) && "erro" in json;
  } catch {
    return false;
  }
}

export class ErroSerieInexistente extends Error {
  /**
   * `nao_encontrado`, e não pela frase: a mensagem diz "requisição inválida"
   * (a página que a origem devolve), e o regex a lia como `contrato` — classe
   * que o painel EXCLUI da taxa de erro. A queda da origem num `ultimos/N`
   * sumia da saúde junto. Após todas as tentativas, o fato medido é "a fonte
   * não trouxe essa série", que é a definição de `nao_encontrado`.
   */
  readonly classe: ErrorClass = "nao_encontrado";

  constructor(mensagem: string) {
    super(mensagem);
    this.name = "ErroSerieInexistente";
  }
}

// ==================== REDE E COLETOR DE EXTRAÇÃO ====================
//
// Desde a 1.15.0 a ida à origem é do `@sbissoli/mcp-upstream`, o fetch comum do
// portfólio: retry com backoff e `Retry-After`, timeout por tentativa, orçamento
// total por ida e a CONTAGEM que alimenta o bloco `retrieval` do contrato de
// proveniência v1.1 — quantas idas, quantas tentativas, quais anomalias. O
// pacote classifica; este módulo DECIDE. O que era daqui continua daqui:
//
//  - os números: 3 tentativas/30 s no stdio, 2/10 s no Worker, 6 s por
//    tentativa no pedido pequeno (`TIMEOUT_PEDIDO_PEQUENO_MS`), backoff 1 s,
//    2 s — sem jitter, e é o que os testes com relógio falso contam;
//  - a leitura da página HTML em 200, que tem DUAS causas (série inexistente ×
//    consulta cortada por tempo) e se resolve por REPETIÇÃO, nunca na primeira
//    (medição de 24/09/2026 na 432 — ver `traduzirErroDaOrigem`);
//  - 404 e 4xx determinísticos, sem repetição (o 406 da janela decenal tem de
//    voltar rápido, com o status, para o `series.ts` fatiar);
//  - as mensagens em pt-BR que chegam ao usuário.
//
// O que MUDOU com o pacote: 429 passou a repetir honrando `Retry-After` (antes
// caía na regra do 4xx e não repetia), e toda tentativa — superada ou final —
// fica contada e sai no bloco de proveniência.
//
// O coletor por chamada segue isolado por `AsyncLocalStorage` — os três fatos
// de `bcb/docs/07` que o exigiam não mudaram: uma chamada faz de 0 a 6
// requisições (o instante publicado é o mais ANTIGO), o cache de 24 h do
// portal responde sem tocar a origem (registra o instante ORIGINAL), e o
// isolate hospedado atende requisições concorrentes (variável de módulo
// vazaria a proveniência de um usuário na resposta de outro). Só que agora o
// coletor é o `UpstreamCall` do pacote: `dispatchTool` o abre com `withCall`, e
// `fetchBcbApi`, o cache do catálogo e `provenienciaBcb` o leem por
// `currentCall()`. Fora de um despacho — teste, chamada direta — cada ida ganha
// um coletor descartável e a proveniência degrada para o instante da chamada,
// nunca quebra.

import {
  createUpstream,
  defaultRetryOn,
  UpstreamError,
  type RetryContext,
  type Upstream,
  type UpstreamCall
} from "@sbissoli/mcp-upstream";
import { currentCall } from "@sbissoli/mcp-upstream/als";

/** Backoff do bcb: 1 s, 2 s, 4 s..., sem jitter (os testes contam o relógio). */
export const BACKOFF_BCB = { baseMs: CONFIG.RETRY_DELAY_MS, maxMs: 8000, jitterMs: 0 } as const;

/**
 * Orçamento TOTAL de uma ida: as N tentativas inteiras mais as esperas entre
 * elas. É o que o código anterior gastava no pior caso — o pacote exige um teto
 * explícito, e o teto honesto é o que já valia (93 s no stdio, 21 s no Worker).
 */
export function orcamentoTotalMs(timeoutMs: number, tentativas: number): number {
  let esperas = 0;
  for (let r = 0; r < tentativas - 1; r++) {
    esperas += Math.min(BACKOFF_BCB.baseMs * 2 ** r, BACKOFF_BCB.maxMs);
  }
  return tentativas * timeoutMs + esperas;
}

/**
 * A política de rede de UMA chamada de tool. `dispatchTool` abre uma por
 * despacho com os números do transporte (`CONFIG` × `WORKER_CONFIG`).
 * `maxRetries` é o TOTAL de tentativas (nome histórico do servidor), não os
 * retries além da primeira — a tradução para o pacote é feita aqui, uma vez.
 */
export function upstreamBcb(
  timeoutMs: number = CONFIG.TIMEOUT_MS,
  maxRetries: number = CONFIG.MAX_RETRIES
): Upstream {
  const tentativas = Math.max(1, maxRetries);
  return createUpstream({
    userAgent: getUserAgent(),
    timeoutMs,
    retries: tentativas - 1,
    budgetMs: orcamentoTotalMs(timeoutMs, tentativas),
    backoff: BACKOFF_BCB,
    honorRetryAfter: true,
    retryOn: ctx => registrarTentativaFalha(ctx, tentativas),
    // Envelope de erro em JSON com 200 (`{"erro":{}}`, medido na 190 em
    // 22/10/2026) é página de erro como a HTML: o pacote o repete e, se
    // persistir, `traduzirErroDaOrigem` o nomeia. Ver `ErroEnvelopeDeErroSgs`.
    inspectBody: (_res, body) => (ehEnvelopeDeErro(body) ? "malformed_body" : null),
    // Ligação TARDIA ao `fetch` global: os testes o dublam depois de o módulo
    // carregar, e a guarda sem rede do worker também.
    fetchImpl: fetchComDesvio
  });
}

/**
 * Desvio do 403 do firewall do BCB por um intermediário fora da Cloudflare.
 *
 * Desde 29/11/2026 (Olinda) e 02/12/2026 (SGS) o firewall do BCB (Azure Front
 * Door) recusa com 403 todo pedido que sai da rede da Cloudflare, e o Worker
 * não escolhe o IP de saída. Medido em 14/12/2026, de dentro da Cloudflare:
 * direto 403, pelo intermediário (Caddy numa VPS da Hetzner, só os três hosts
 * abaixo, só com a chave) 200 — SGS e Olinda.
 *
 * Só o Worker chama `configurarDesvio`: o stdio sai do computador do usuário e
 * nunca precisa dele. O pedido vai PRIMEIRO direto; o desvio só entra no 403.
 * Se o BCB liberar a Cloudflare, o desvio para de ser usado sozinho.
 */
export interface DesvioBcb {
  /** Base do intermediário, sem barra final (ex.: https://bcb-relay.exemplo.com). */
  readonly base: string;
  /** Chave combinada, enviada em `X-Relay-Key`. */
  readonly chave: string;
}

let desvio: DesvioBcb | undefined;

/** Liga (ou desliga, com `undefined`) o desvio. O Worker chama a cada requisição. */
export function configurarDesvio(config: DesvioBcb | undefined): void {
  if (!config?.base || !config.chave) {
    desvio = undefined;
    return;
  }
  // Sem regex: CodeQL acusa `/\/+$/` de lentidão com muitas barras.
  let base = config.base;
  while (base.endsWith("/")) base = base.slice(0, -1);
  desvio = { base, chave: config.chave };
}

/** Os únicos hosts que o intermediário aceita (o Caddyfile dele tem a mesma lista). */
export const HOSTS_DO_DESVIO: ReadonlySet<string> = new Set([
  "api.bcb.gov.br",
  "olinda.bcb.gov.br",
  "dadosabertos.bcb.gov.br"
]);

/** Cabeçalho que o intermediário põe em toda resposta que veio do BCB. */
export const MARCA_DO_DESVIO = "x-relay";

function urlDoPedido(input: string | URL | Request): URL {
  if (typeof input === "string") return new URL(input);
  if (input instanceof URL) return input;
  return new URL(input.url);
}

/**
 * `fetch` com o desvio. Se o intermediário não responder com a marca dele
 * (fora do ar, chave errada, 404 dele), devolve o 403 ORIGINAL — o erro que o
 * usuário vê continua sendo o do firewall, não um "série não encontrada" falso.
 */
export async function fetchComDesvio(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const resposta = await globalThis.fetch(input, init);
  const config = desvio;
  if (resposta.status !== 403 || config === undefined) return resposta;

  const url = urlDoPedido(input);
  if (!HOSTS_DO_DESVIO.has(url.host)) return resposta;

  // O corpo do 403 traz o código de erro do BCB (x-azure-ref) que a mensagem cita.
  const corpo403 = await resposta.text();
  const original = () => new Response(corpo403, { status: 403, statusText: resposta.statusText, headers: resposta.headers });

  const headers = new Headers(init?.headers);
  headers.set("X-Relay-Key", config.chave);
  try {
    const pelaVia = await globalThis.fetch(`${config.base}/${url.host}${url.pathname}${url.search}`, {
      ...init,
      headers
    });
    if (pelaVia.headers.get(MARCA_DO_DESVIO) === null) {
      await pelaVia.body?.cancel();
      console.error(`Desvio do 403 sem resposta do BCB (intermediário respondeu ${pelaVia.status}).`);
      return original();
    }
    return pelaVia;
  } catch (erro) {
    // Abort do orçamento da chamada não é falha do desvio: propaga.
    if (init?.signal?.aborted) throw erro;
    console.error(`Desvio do 403 falhou: ${erro instanceof Error ? erro.message : String(erro)}`);
    return original();
  }
}

/** A política de repetição é a padrão do pacote; aqui só entra o log que já existia. */
function registrarTentativaFalha(ctx: RetryContext, tentativas: number): boolean {
  // Envelope de erro NÃO se repete: medido determinístico nas duas formas de
  // pedido — `ultimos/N` (190, N=1, 22/10/2026) e janela de datas (12, ano de
  // 2024, 27/10/2026), 0,2–0,5 s cada, a origem guarda o erro por URL. A
  // segunda chance é outra URL: N+1 em `buscarUltimosSgs`, a janela partida ao
  // meio em `buscarJanela`. Repetir custava ~1–3 s por uma resposta que não muda.
  if (ctx.kind === "malformed_body" && ctx.body !== undefined && ehEnvelopeDeErro(ctx.body)) {
    return false;
  }
  const repete = defaultRetryOn(ctx);
  if (repete && ctx.attempt < tentativas) {
    console.error(`Tentativa ${ctx.attempt}/${tentativas} falhou (${ctx.kind}). Repetindo...`);
  }
  return repete;
}

const MENSAGEM_404 = "Série não encontrada ou sem dados para o período solicitado";

/**
 * Ponto ÚNICO de rede do servidor.
 *
 * Dentro de um despacho, a ida vai pelo coletor da chamada (`currentCall()`),
 * com a política do transporte; fora, por um coletor descartável com a política
 * pedida. `timeoutMs` é honrado nos dois casos, requisição a requisição —
 * é assim que o pedido pequeno recebe 6 s dentro de um despacho de 30 s.
 */
export async function fetchBcbApi(
  url: string,
  timeoutMs: number = CONFIG.TIMEOUT_MS,
  maxRetries: number = CONFIG.MAX_RETRIES
): Promise<unknown> {
  // O pedido pequeno nunca precisa de 10 s, muito menos de 30: a resposta real
  // mais lenta já medida levou 0,41 s. Encurtar o orçamento AQUI é o que faz a
  // inexistência aparecer como inexistência em vez de como falha da origem.
  const pequeno = ehPedidoPequeno(url);
  const orcamentoMs = pequeno ? Math.min(timeoutMs, TIMEOUT_PEDIDO_PEQUENO_MS) : timeoutMs;
  const call: UpstreamCall = currentCall() ?? upstreamBcb(timeoutMs, maxRetries).call();

  try {
    return await call.json(url, { headers: { Accept: "application/json" }, timeoutMs: orcamentoMs });
  } catch (erro) {
    throw traduzirErroDaOrigem(erro, pequeno, orcamentoMs);
  }
}

/**
 * Do erro do pacote (classe + contagem) ao erro do servidor (tipo + mensagem).
 *
 * A página institucional em HTML com status 200 tem DUAS causas, e mandar o
 * usuário para a errada custa caro:
 *
 * (a) série inexistente. Medido em 13/08/2026: um código certamente inválido
 *     (999999999) devolve exatamente a mesma página que os códigos 14 e 13523 —
 *     a origem não usa 404 para isso — e leva ~30 s para devolvê-la (24/09/2026).
 * (b) consulta cortada por tempo, por volta de 30 s numa janela diária larga
 *     (`bcb/docs/04`).
 *
 * `ultimos/N` nunca é caso (b): pede no máximo 20 observações. Então a forma da
 * URL separa os dois sem uma requisição a mais.
 *
 * (c) DESCOBERTO em 24/09/2026, e derruba o "determinístico" que estava escrito
 *     aqui: a origem responde essa MESMA página a uma série que EXISTE. Medido
 *     na 432 (meta Selic): 3 páginas HTML em 9 chamadas numa janela de poucos
 *     minutos e, logo depois, 20 chamadas seguidas devolvendo JSON em ≤ 0,4 s.
 *     A página não prova inexistência — prova que ESTA tentativa não trouxe
 *     dado. Tratá-la como veredito fazia o servidor dizer que a meta Selic não
 *     existe sempre que a origem soluçasse.
 *
 * Por isso a suspeita de inexistência é RESOLVIDA POR REPETIÇÃO: o pacote
 * repete `malformed_body` e `timeout` como qualquer transitório, e só quando
 * TODAS as tentativas de um pedido pequeno falham é que isto vira afirmação —
 * e ainda assim nomeia a alternativa, porque queda de rede e indisponibilidade
 * da origem terminam igual. Dizer "não existe" de um código certo seria trocar
 * erro alto por plausível.
 */
function traduzirErroDaOrigem(erro: unknown, pequeno: boolean, orcamentoMs: number): Error {
  if (!(erro instanceof UpstreamError)) {
    return erro instanceof Error ? erro : new Error(String(erro));
  }

  // 404 de verdade continua determinístico.
  if (erro.kind === "not_found") {
    return new ErroHttpBcb(404, MENSAGEM_404);
  }

  // Erro de cliente (4xx) é determinístico: repetir só gasta tempo e
  // requisição. O 406 da janela decenal é o caso que importa — quem chama
  // precisa dele de volta rápido para fatiar a janela e tentar de novo.
  // 304 a pedido não condicional: defeito da origem guardado por URL, não
  // recusa do pedido. Ver `Erro304SemCondicionalSgs`.
  if (erro.kind === "http_4xx" && erro.status === 304) {
    return new Erro304SemCondicionalSgs(
      `A API do BCB respondeu HTTP 304 (sem conteúdo) a um pedido não condicional em ` +
        `${contarTentativas(erro.attempts)} — defeito da origem neste pedido, não ausência de dado ` +
        "(medido em 09/11 e 16/11/2026: a origem guarda essa resposta por URL por alguns minutos; " +
        "outras séries respondiam normalmente). " +
        "Peça outra quantidade de observações ou um período com `bcb_serie_valores`, ou repita em instantes."
    );
  }

  if (erro.kind === "http_4xx" && erro.status === 403) {
    return new ErroHttpBcb(403, mensagemDoBloqueio(erro));
  }

  if (erro.kind === "http_4xx") {
    return new ErroHttpBcb(erro.status ?? 400, `Erro na API do BCB: ${erro.status}`);
  }

  // Envelope de erro em JSON que PERSISTIU nas tentativas: a origem respondeu,
  // e respondeu erro a este pedido — não é série inexistente (a 190 existe) nem
  // ausência de dado. Classe `fonte`; a mensagem nomeia o contorno.
  if (erro.kind === "malformed_body" && erro.body !== undefined && ehEnvelopeDeErro(erro.body)) {
    return new ErroEnvelopeDeErroSgs(
      `A API do BCB respondeu um envelope de erro (${erro.body.trim().slice(0, 80)}) com HTTP 200 a este ` +
        `pedido em ${contarTentativas(erro.attempts)} — defeito da origem neste pedido, não ausência de dado ` +
        "(medido na série 190 com `ultimos/1` em 22/10/2026 e na série 12 com a janela de 2024 em 27/10/2026: " +
        "outra quantidade ou outra janela respondem). " +
        "Peça outra quantidade de observações ou um período com `bcb_serie_valores`."
    );
  }

  // SUSPEITA de inexistência, no pedido pequeno: ou a origem devolveu a página
  // de 'requisição inválida', ou não devolveu nada dentro do orçamento curto.
  // As duas são a mesma coisa vista de dois lados — a origem leva ~30 s para
  // negar um código que não existe, e o orçamento de 6 s corta esse silêncio
  // antes de a página chegar. Código inexistente falha em todas as tentativas;
  // série boa volta na seguinte, em décimos de segundo.
  if (pequeno && (erro.kind === "timeout" || erro.kind === "malformed_body")) {
    return new ErroSerieInexistente(
      `A API do BCB não trouxe dado em ${contarTentativas(erro.attempts)} de um pedido de poucas ` +
        `observações (orçamento de ${Math.round(orcamentoMs / 1000)}s cada). Série que existe ` +
        "responde em menos de 0,5 s; é a série INEXISTENTE que fica ~30 s sem resposta antes de " +
        "devolver a página de 'requisição inválida' (a origem não usa 404). Confira o código com " +
        "`bcb_buscar_serie`. Se o código estiver certo, a origem está indisponível — repita em " +
        "instantes."
    );
  }

  // A classe sai do `kind`, não da frase de `descreverFalha`. O corpo que não é
  // JSON tem as duas leituras que a mensagem nomeia; fica em `nao_encontrado`,
  // como a frase já o classificava.
  return new ErroDaOrigem(
    `Falha após ${contarTentativas(erro.attempts)}: ${descreverFalha(erro, orcamentoMs)}`,
    erro.kind === "malformed_body" ? "nao_encontrado" : "fonte"
  );
}

/** No Worker da Cloudflare o runtime se identifica assim; no Node, `navigator.userAgent` é "Node.js/<versão>". */
export function rodandoNoServidorHospedado(): boolean {
  return (globalThis as { navigator?: { userAgent?: string } }).navigator?.userAgent === "Cloudflare-Workers";
}

/**
 * 403 da API do BCB = o firewall dele (Azure Front Door) recusou o pedido pela REDE de onde ele saiu.
 * Medido em 02/12/2026: a mesma URL responde 200 daqui e de um runner do GitHub, com qualquer
 * User-Agent (inclusive o deste servidor), e 403 em 8 de 8 pedidos saídos da Cloudflare (data center
 * de São Paulo, egresso `2a06:98c0:3600::103`), com a página "A sua requisição foi rejeitada" e um
 * código de erro. Na telemetria do canal hospedado, os erros das tools do SGS subiram de ~10% (até
 * 28/11) para 44% em 01/12 e 85% em 02/12. Não é a série nem o pedido: é o canal. A mensagem diz
 * isso e o que fazer — no hospedado, a versão local consulta direto do computador do usuário.
 */
export function mensagemDoBloqueio(erro: { body?: string | undefined }): string {
  const codigo = /C[oó]digo de erro:\s*([A-Za-z0-9-]+)/.exec(erro.body ?? "")?.[1] ?? null;
  const ref = codigo ? ` (código de erro do BCB: ${codigo})` : "";
  if (rodandoNoServidorHospedado()) {
    return (
      `A API do BCB recusou o pedido com HTTP 403${ref}: o firewall do Banco Central está rejeitando pedidos que ` +
      "saem da rede da Cloudflare, onde este servidor hospedado roda (medido em 02/12/2026; a mesma consulta " +
      "responde normalmente de outras redes). Não é a série nem o período. Para consultar agora, use a versão " +
      "local, que pede direto do computador do usuário: `npx -y bcb-br-mcp` (configuração em " +
      "https://github.com/SidneyBissoli/bcb-br-mcp#readme)."
    );
  }
  return (
    `A API do BCB recusou o pedido com HTTP 403${ref}: o firewall do Banco Central rejeitou a rede de onde o ` +
    "pedido saiu. Não é a série nem o período; tente de outra rede ou mais tarde."
  );
}

function contarTentativas(n: number): string {
  return `${n} ${n === 1 ? "tentativa" : "tentativas"}`;
}

/** A última falha, em pt-BR, com o número que a sustenta quando há um. */
function descreverFalha(erro: UpstreamError, orcamentoMs: number): string {
  switch (erro.kind) {
    case "timeout":
      return `a origem não respondeu dentro do prazo de ${Math.round(orcamentoMs / 1000)}s`;
    case "network": {
      const causa = erro.cause instanceof Error ? ` (${erro.cause.message})` : "";
      return `falha de rede ao alcançar a origem${causa}`;
    }
    case "rate_limited": {
      const espera = erro.retryAfterMs !== undefined ? `, Retry-After de ${Math.ceil(erro.retryAfterMs / 1000)}s` : "";
      return `a origem limitou a taxa de requisições (HTTP 429${espera})`;
    }
    case "http_5xx":
      return `Erro na API do BCB: ${erro.status}`;
    case "malformed_body":
      return (
        "Resposta da API do BCB não é JSON — ou a série não existe, ou a origem cortou a " +
        "consulta por tempo (janelas longas em séries diárias fazem isso). " +
        "Confira o código da série e, se ele estiver certo, reduza o período solicitado."
      );
    default:
      return erro.message;
  }
}

export function calculateVariation(valorInicial: number, valorFinal: number): number {
  if (valorInicial === 0) return 0;
  return ((valorFinal - valorInicial) / Math.abs(valorInicial)) * 100;
}

// ==================== PAGINAÇÃO ====================

/**
 * Uma página de uma lista já inteira na memória. Existe desde a 1.20.0 (sonda das quatro camadas,
 * 04/12/2026): as tools com `limite` cortavam a lista e diziam "aumente 'limite' ou estreite a janela",
 * e o máximo anunciado não cabia no que o cliente recebe (~80 mil caracteres): o Focus da Selic de um ano
 * com `limite: 500` dava 155 mil, o EUR de um ano com 1000 boletins ~225 mil, e `bcb_serie_valores` de
 * uma série diária de 10 anos — sem limite nenhum — 159 mil. Com página, todo item da seleção é
 * alcançável com o `limite` que cabe, e o total vem sempre ao lado.
 */
export interface Pagina<T> {
  itens: T[];
  pagina: number;
  totalPaginas: number;
  temMais: boolean;
}

export function paginar<T>(todos: readonly T[], limite: number, pagina = 1): Pagina<T> {
  const tamanho = Math.max(1, Math.floor(limite));
  const p = Math.max(1, Math.floor(pagina));
  const inicio = (p - 1) * tamanho;
  return {
    itens: todos.slice(inicio, inicio + tamanho),
    pagina: p,
    totalPaginas: Math.max(1, Math.ceil(todos.length / tamanho)),
    temMais: inicio + tamanho < todos.length
  };
}

/**
 * A frase que acompanha uma página cortada ou além do fim; `undefined` quando a página tem tudo.
 * `rotulo` é o plural do item ("coletas", "boletins", "observações", "séries").
 */
export function observacaoDaPagina<T>(pag: Pagina<T>, total: number, rotulo: string): string | undefined {
  if (total > 0 && pag.itens.length === 0) {
    return `A página ${pag.pagina} passa do fim: a seleção tem ${total} ${rotulo} em ${pag.totalPaginas} página(s).`;
  }
  if (pag.temMais) {
    return (
      `Exibindo ${pag.itens.length} de ${total} ${rotulo} (página ${pag.pagina} de ${pag.totalPaginas}); ` +
      `peça \`pagina: ${pag.pagina + 1}\` para continuar.`
    );
  }
  return undefined;
}

/**
 * Tamanho de página efetivo quando o máximo ANUNCIADO de `limite` não cabe numa resposta. Os máximos
 * publicados até a 1.19.1 (500 no Focus, 1000 na PTAX) continuam aceitos — apertá-los quebraria quem
 * já os usa (a trava da superfície acusou) —, e a página sai com o que cabe, dito na descrição e na
 * resposta.
 */
export function tamanhoDaPagina(pedido: number | undefined, padrao: number, cabe: number): { tamanho: number; reduzido: boolean } {
  const p = pedido ?? padrao;
  return p > cabe ? { tamanho: cabe, reduzido: true } : { tamanho: p, reduzido: false };
}

/** A frase do pedido reduzido, para ir à frente da `observacao`. */
export function avisoDePaginaReduzida(pedido: number, cabe: number, rotulo: string): string {
  return `Páginas de até ${cabe} ${rotulo}: o \`limite\` de ${pedido} não caberia numa resposta. `;
}

/** O parâmetro `pagina` de toda tool paginada. */
export const PAGINA_INPUT = {
  type: "number" as const,
  description:
    "Página da lista, a partir de 1 (padrão 1), com o tamanho dado por `limite`. Quando `temMais` vier true, " +
    "peça a página seguinte para alcançar o resto da seleção.",
  default: 1,
  minimum: 1
};

/** Os campos de paginação que toda tool paginada devolve. */
export const PAGINA_OUTPUT = {
  pagina: { type: "number" as const, description: "Página devolvida (a partir de 1)" },
  totalPaginas: { type: "number" as const, description: "Quantas páginas a seleção tem com este `limite`" },
  temMais: { type: "boolean" as const, description: "true quando há itens depois desta página" }
};

// ==================== SCHEMA ====================

/**
 * Seals every object node of a JSON Schema (`additionalProperties: false`),
 * recursively. Zod sealed objects by construction, so the stdio channel always
 * advertised sealed schemas; doing it here in one place keeps that guarantee
 * after the SDK v2 migration and extends it to the HTTP channel, which never
 * had it.
 */
export function sealDeep<T>(schema: T): T {
  if (Array.isArray(schema)) return schema.map(sealDeep) as unknown as T;
  if (schema === null || typeof schema !== "object") return schema;

  const node = schema as Record<string, unknown>;
  const sealedEntries = Object.fromEntries(Object.entries(node).map(([k, v]) => [k, sealDeep(v)]));

  return (node.type === "object" && node.properties !== undefined
    ? { ...sealedEntries, additionalProperties: false }
    : sealedEntries) as unknown as T;
}

/** Definição canônica de uma tool, igual para os dois transportes. */
export interface ToolDefinition {
  name: string;
  description: string;
  annotations: {
    title: string;
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint: boolean;
    openWorldHint: boolean;
  };
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
}

/** Anotações padrão do portfólio: toda tool aqui é leitura de API pública. */
export function leituraRemota(title: string): ToolDefinition["annotations"] {
  return { title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
}
