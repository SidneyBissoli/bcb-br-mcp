# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

An MCP server, published to npm as `bcb-br-mcp`, exposing three public APIs of
the Brazilian Central Bank as 17 tools over STDIO and Streamable HTTP: the SGS
time series (Selic, IPCA, FX, GDP and 135 verified indicators), the **Focus**
market-expectations survey (Olinda OData) and **PTAX** exchange rates. Pure
TypeScript, ESM, four runtime dependencies: `@modelcontextprotocol/server` (MCP SDK
v2), `@sbissoli/mcp-stats` (motor de estatística do portfólio),
`@sbissoli/mcp-search` (contrato Deep Research: `search`/`fetch`, desde a 1.11.0)
e `@sbissoli/mcp-provenance` (contrato de proveniência). Este último traz **zod de
volta, como dependência transitiva** — custo aceito de propósito no D4: a regra
do portfólio é não reimplementar componente da Fase 0 localmente, e uma
proveniência local faria o campo `motor` do bloco `derivacao` mentir, que é o
mesmo argumento que decidiu a correlação na sessão 06. O zod é interno; a
superfície publicada continua sendo JSON Schema escrito à mão. No database;
the only state is module-level — the curated series catalog and the 24-hour cache
of the Open Data Portal index (metadata only).

Two consumer channels, both in production and both protected:

- **npm** (`bcb-br-mcp`, ~500 downloads/month, 1.36k uses on Smithery) — stdio.
- **Hosted** — `https://bcb.sidneybissoli.com/mcp` (custom domain) and the
  historical `https://bcb.sidneybissoli.workers.dev`.

## Commands

```bash
npm run build          # limpa dist/ e compila com tsconfig.build.json (sem testes nem evals)
npm start              # node dist/index.js (servidor MCP em stdio)
npm test               # vitest run
npm run typecheck      # tsc --noEmit (inclui os testes — o build os exclui)
npm run smoke          # smoke contra o worker hospedado
node scripts/smoke-mcp.mjs --stdio        # o mesmo smoke sobre dist/index.js local
node scripts/smoke-mcp.mjs --sonda        # só pergunta às APIs do BCB se estão servindo (sai 0/2) — para ler um deploy vermelho
node scripts/dump-surface.mjs --stdio     # dump normalizado da superfície (alimenta o manifest:lhm)
npx tsx src/evals/run.ts                  # eval de seleção com MODELO REAL — CUSTA DINHEIRO
```

O smoke corre sobre `criarSmoke` do `@sbissoli/mcp-live-source` (dev): tool que
responde `isError` inesperado dispara uma sonda direta na API que o check nomeia
(`sondas: ["sgs"]`, `["focus"]`, `["ptax"]` ou `["portal"]`); fonte fora =
`::warning title=Fonte indisponível`, saída 0 (o passo do deploy fica verde);
fonte servindo = vermelho com o texto da tool. Check que lança (asserção, HTTP,
JSON-RPC) é defeito do deploy e nunca sonda. A decisão é pelo `kind` do erro da
sonda, nunca por frase da tool. A chamada à tool acontece DENTRO do `fn` do
`verificar` (`checkUpstream` recebe a FUNÇÃO que chama a tool, e devolve o
resultado ou `undefined`): é o que deixa o pacote medir o tempo da chamada e,
desde a 0.4.0, repeti-la uma vez quando a tool falhou com a fonte de pé —
passou na 2ª = aviso "soluço da origem"; falhou de novo = vermelho. Check que
depende do resultado fica atrás de `if (resultado)`, nunca lê `undefined`.

O eval pago consome a API da Anthropic, cobrada à parte de qualquer assinatura.
**Nunca rodar sem o decisor pedir a rodada**; sem `ANTHROPIC_API_KEY` o script
imprime instruções e sai com 0. O sinal offline é `src/evals/fixtures.test.ts`,
que roda dentro do `npm test`.

O Worker (`worker/`, não publicado no npm) é uma instância do template de
hosting da Fase 0 (`mcp-br-commons/templates/cloudflare-worker`) e tem scripts
próprios, rodados de dentro de `worker/`:

```bash
cd worker && npm run dev        # wrangler dev — HTTP local em :8787
cd worker && npm run deploy     # wrangler deploy
cd worker && npm run typecheck
cd worker && npm test           # auth, rate limit, usage, status, superfície
```

O Worker **não** lista `@modelcontextprotocol/server` nas próprias deps — ele
resolve do `node_modules` do pacote pai, para haver uma única cópia do SDK.
`worker/.npmrc` fixa `legacy-peer-deps=true` porque o pacote `agents` declara
peers rígidos e o npm instalaria uma segunda cópia.

## Arquitetura

**Um registro, dois transportes.** `src/register.ts` é o ÚNICO lugar que projeta
tools/resources/prompts num `McpServer`; exporta `registerAll(server, options)` e
`createServer(version, options)`. `src/index.ts` é um wrapper fino de stdio
(`serveStdio`); `worker/src/server.ts` chama o mesmo `registerAll` por request
(`createMcpHandler`, stateless). `src/tools.ts` monta o catálogo canônico
(`TOOL_DEFINITIONS`, `RESOURCE_DEFINITIONS`, `PROMPT_DEFINITIONS`) e o
`dispatchTool`.

**Um módulo por API, primitivos num lugar só** (organização da sessão de D3, que
trouxe a segunda e a terceira API):

| Módulo | Responsabilidade |
|:--|:--|
| `src/shared.ts` | Primitivos: o ponto único de rede (`fetchBcbApi`, sobre o fetch comum `@sbissoli/mcp-upstream` desde a 1.15.0 — retry, timeout, orçamento e a contagem do `retrieval`; a política por transporte sai de `upstreamBcb`), config, versão, tipos, `structuredResult`/`erroResult`, `sealDeep`, `ErroHttpBcb` (erro com o status preservado — é o que permite casar o 406). Não importa módulo irmão — é o que impede ciclo. `tools.ts` re-exporta tudo, porque worker e testes importam desses nomes de lá desde a fundação. |
| `src/series.ts` | Engenharia de série do SGS (D1): inferência de periodicidade, fatiamento de janela, busca com chunking, contorno do teto de 20, harmonização de frequências, **alinhamento de grades** e **deflator encadeado**. Concentra os limites medidos da origem. |
| `src/stats.ts` | Adaptador do `@sbissoli/mcp-stats` (D2) — distribuição, **correlação** e as convenções de arredondamento e de derivação do servidor. |
| `src/tools.ts` | Tools do SGS + montagem do catálogo canônico + `dispatchTool`. |
| `src/catalog.ts` | Índice do Portal de Dados Abertos (CKAN) para a busca real: cache de 24 h, renovação bloqueante, só metadados. |
| `src/provenance.ts` | Adaptador do `@sbissoli/mcp-provenance` (D4) — contexto pt-BR/-03:00, registro `FONTES_BCB`, construtor por chamada e os helpers de schema `comProveniencia`/`comProvenienciaMulti`. |
| `src/olinda.ts` | Tradução do OData: montagem de URL, literais, datas, `consultarOData`. Concentra as pegadinhas da fonte. |
| `src/focus.ts` | Expectativas de Mercado (Focus) — 3 tools. |
| `src/cambio.ts` | PTAX — 2 tools, com disclaimer e qualificação de paridade. |
| `src/deep-research.ts` | `search`/`fetch` do contrato Deep Research da OpenAI (nomes fixados pelo ChatGPT — a única exceção ao prefixo `bcb_`, allowlist `DEEP_RESEARCH_TOOLS` do `@sbissoli/mcp-search` nos gates). A fábrica do pacote é apontada para um coletor; as duas entram em `TOOL_DEFINITIONS` com os schemas do contrato em JSON Schema (`contractJsonSchemas`) e o canal de proveniência como as outras; `tools.ts` injeta o catálogo curado, o handler de metadados e o bloco do catálogo (sem ciclo de import). `search` = índice do portal + curadoria (id `sgs:<código>`, `url` = dataset do portal ou consulta pública `ultimos/10`); `fetch` = `bcb_serie_metadados` renderizado em Markdown, com a proveniência dele. |

`dispatchTool` consulta `dispatchFocusTool`, `dispatchCambioTool` e o `dispatch`
do deep-research primeiro; cada um devolve `null` quando a tool não é dele.

**Fronteira consolidar × separar (decisão do decisor, arbitragem 3).** Não
espelhar os ~18 recursos OData. As expectativas de calendário e as rolantes ficam
numa tool com `horizonte` como parâmetro; a Selic fica separada porque o eixo é a
reunião do Copom; Top 5 é sinalizador (`top5: true`), não tool; os quatro
recursos de cotação da PTAX viram uma tool com `moeda` + dia ou intervalo.
`RECURSOS` em `focus.ts` é o único lugar que conhece nome de recurso OData.
**`ExpectativasMercadoInstituicoes` jamais entra** — a fonte o desativou por
risco de quebra de confidencialidade dos microdados.

**Sobreposição deliberada com o SGS.** O dólar PTAX também é série SGS (1, 3695,
3697, 3698) e as medianas do Focus também (29033–29040). As duas superfícies
convivem de propósito, com referência cruzada nas descrições; a rodada paga de
eval no fim da fase mede se confunde. Não amputar códigos publicados.

Isso é recente e o motivo importa: até a fundação da fase bcb havia DUAS
superfícies independentes — o stdio derivava schemas do zod e o worker
reimplementava o JSON-RPC à mão com sua própria cópia dos schemas. Elas tinham
divergido de verdade (contrato HTTP sem `minItems`/`maxItems`, sem `default`,
sem `additionalProperties`; resources publicados com nomes diferentes;
descrições de tool 12× menores em produção).

**Proveniência (contrato do portfólio, desde o D4; `retrieval` desde a
1.15.0).** A versão EMITIDA é a do `contractVersion` do contexto em
`src/provenance.ts` (leia `provenanceContext.contractVersion`, nunca escreva o
número em texto); o schema importado do pacote aceita as versões que a lib
conhece, e cada subida segue o rollout em dois tempos do contrato (§8 do
`contrato-proveniencia-v1.md`). Com `field_sources` no fio, o `retrieved_at` do
topo é o mais antigo entre as sub-fontes por construção (`provenienciaBcb`), e
cada sub-fonte lê o próprio instante do coletor pelo filtro dela. `revision` é
fixa por procedência (`FONTES_BCB[*].revisao`: `current` em todas).
Toda resposta de sucesso carrega `provenance` + `attribution` em
`structuredContent`, com espelho em `_meta` sob `br.com.sidneybissoli.bcb/*`.
Três coisas aqui não são iguais às dos servidores irmãos, e cada uma tem um
fato por trás (medições em `bcb/docs/07`):

- **O canal de rodapé de texto NÃO existe aqui.** No ibge e no medical o canal
  de texto é Markdown; aqui ele é o payload serializado em JSON
  (`structuredResult`), e anexar rodapé produziria um bloco de texto que não é
  JSON válido. O bloco já vai no texto, dentro do payload.
- **O array multi-bloco NÃO é por API.** Nenhuma tool mistura APIs e a licença é
  a mesma nas três (ODbL), então segregar por API não segregaria licença nenhuma.
  O array serve a duas fronteiras de PROCEDÊNCIA: servidor × BCB
  (`bcb_series_populares`, `bcb_buscar_serie`, `bcb_serie_metadados`) e BCB ×
  agência de informação (`bcb_cambio_cotacao` em moeda não-USD). A lista está em
  `TOOLS_MULTI_PROVENIENCIA`, em `tools.ts`.
- **`retrieved_at` é o instante REAL da extração**, coletado pelo `UpstreamCall`
  do `@sbissoli/mcp-upstream` (isolado por `AsyncLocalStorage`, aberto no
  `dispatchTool` com `withCall` e lido por `currentCall()`) no ponto único de
  rede (`fetchBcbApi`) e no acerto de cache do catálogo (`recordCache`). Uma
  busca servida do cache de 24 h reporta o instante do fetch ORIGINAL — que
  pode ser de ontem, e é a data com peso legal. Carimbar `new Date()` ali seria
  afirmar uma extração que não aconteceu. Regra de agregação: instante mais
  ANTIGO entre os acessos; `served_from_cache` só quando TUDO veio de cache. A
  serialização do contrato trunca no segundo.
- **`retrieval` é medição REAL, nunca inventada — e desde a 2.1.0 (contrato 2.0)
  NÃO sai na resposta**: vai só à telemetria (`dispatchToolMedido` →
  `FormaDaChamada.obtencao` → `blob11`/`double4`/`double5`; gates em
  `src/provenance.test.ts` e `worker/tests/obtencao.test.ts`). O mesmo coletor conta
  idas, tentativas e anomalias da chamada — TODA tentativa falha conta, superada
  ou final (o 406 que dispara o fatiamento também) — e a lib deriva `unstable`.
  Sai `null` onde não há o que medir: catálogo curado (dado do servidor),
  resposta servida só de cache, coletor não aberto. `null` é "não medido", não
  "foi limpo".
- **O schema do bloco é IMPORTADO do pacote** (`CONCISE_BLOCK_JSON_SCHEMA`), não
  transcrito: medido em 26/09/2026, a transcrição à mão fechada pelo `sealDeep`
  fazia o SDK recusar TODA chamada ("must NOT have additional properties") ao
  subir para um contrato com chave nova. Gate em `src/provenance.test.ts`.

O canal é acrescentado aos `outputSchema` num lugar só, na montagem de
`TOOL_DEFINITIONS` — tool nova o herda sem depender de ninguém lembrar. O gate é
`src/provenance.test.ts`, que inclui uma asserção de cobertura: tool publicada
sem caso de teste quebra a suíte.

**Schemas:** os JSON Schemas em `TOOL_DEFINITIONS` são a superfície publicada e
vão ao ar VERBATIM (via `fromJsonSchema`). Não devolva schemas derivados de zod
ao SDK — o emissor dele reescreveria o dialeto. `sealDeep` fecha
(`additionalProperties: false`) todo nó objeto num lugar só.

**Campo que pode vir nulo tem de ser `type: ["string", "null"]` no
`outputSchema`.** As tools devolvem `null` de propósito onde a fonte não publica o
campo — nulo é a informação de que ali não há dado, e a normalização nunca omite.
Um schema que anuncie só `"string"` e sirva `null` viola a spec e faz cliente que
valida (o Inspector valida) rejeitar a resposta INTEIRA. O gate é
`src/output-contract.test.ts`; a validação de saída em runtime não pega isso, por
ser permissiva de propósito.

**Validação:** entrada é validada, saída não. O validador é o
`CfWorkerJsonSchemaValidator` — nos DOIS runtimes de propósito: o provider de
ajv compila com `new Function`, que o runtime da Cloudflare proíbe (derruba todo
`/mcp` com HTTP 500). Erros de validação voltam como resultado `isError` com
texto, não como erro de protocolo.

**Regra dura do SDK v2:** toda tool que declara `outputSchema` PRECISA devolver
`structuredContent` em todo sucesso — a checagem roda antes de qualquer
validador e não dá para desligar. Todos os handlers passam por
`structuredResult()`.

**Rota legada:** `POST /` no worker é reescrito para `/mcp`. O worker antigo
servia o JSON-RPC na raiz e é isso que o README publicou por versões; sem a
reescrita, todo cliente HTTP configurado quebraria. `GET /` segue sendo a
landing page. O contador `legacy_root_post` em `/metrics` mede quem ainda usa.

## Testes

- `src/catalog.test.ts` — o índice do portal: cache de 24 h, renovação bloqueante,
  uma requisição mesmo com buscas simultâneas, degradação quando o portal cai, e
  o ranking com a curadoria na frente.
- `src/focus.test.ts` / `src/cambio.test.ts` — pinam a FRONTEIRA aprovada, não só
  o feliz caminho: recusa de `referencia` nos horizontes rolantes, Top 5 barrado
  onde a fonte não publica, filtro sempre presente na URL, contagem client-side,
  formato MM-DD-YYYY da PTAX, disclaimer literal e qualificação da paridade.
- `src/series.test.ts` — o motor do D1: inferência de periodicidade pela mediana
  dos espaçamentos, fatiamento sem sobreposição nem buraco, fusão sem duplicata na
  emenda, caminho reativo do 406, janela aplicada em série diária sem
  `dataInicial`, contorno do teto de 20 e harmonização (inclusive a recusa de
  desagregar).
- `src/tools.series.test.ts` — o que disso CHEGA ao cliente pelas tools: o
  `chunking` anunciado, o `aviso` de periodicidade misturada em `bcb_comparar`, a
  harmonização com marca de derivação.
- `src/tools.characterization.test.ts` — baseline do comportamento das 8 tools do
  SGS, valor a valor, com `global.fetch` mockado (nunca rede). **Não relaxe estas
  asserções para fazer um refactor passar.** `bcb_variacao` e `bcb_comparar` foram
  o gate da migração ao `@sbissoli/mcp-stats` (arbitragem 4): a migração produziu
  exatamente duas diferenças, as duas explicadas no cabeçalho da seção do gate, e
  `bcb_comparar` não mudou em valor nenhum. A convenção de arredondamento agora é
  única e mora em `src/stats.ts`: observação da fonte sai verbatim, número
  calculado sai com 4 casas.
- `src/tools.correlacao-deflacao.test.ts` — as duas tools da segunda metade do
  D2: a RECUSA de cruzar grades diferentes (com o erro que ensina a saída), a
  grade decidida pela periodicidade medida e não pelo rótulo do catálogo, a
  diferença entre correlacionar nível e movimento, e a comparação nominal × real.
- `src/output-contract.test.ts` — valida o `structuredContent` de TODA tool contra
  o `outputSchema` LISTADO, pelo `Client` do SDK (`@sbissoli/mcp-surface/cliente`:
  `tools/list` antes do `tools/call`, JSON no fio, controles negativos).
  Existe porque a validação de saída em runtime é permissiva de propósito
  (`register.ts`), então nada mais pega um schema desonesto — e a spec do MCP exige
  a conformidade: cliente que valida (o Inspector valida) rejeita a resposta
  inteira. Os casos cobrem os caminhos que produzem `null`, que é onde isso
  quebra. **Ao acrescentar campo em resposta, acrescente o caso aqui.**
- `src/provenance.test.ts` — o gate do canal de proveniência. Existe porque um
  bloco pode casar com o schema e ainda assim MENTIR, e o `output-contract` não
  pega isso. Cobre as 17 tools (com asserção de cobertura), o instante servido de
  cache, a ausência de contaminação entre chamadas concorrentes e as duas
  fronteiras de procedência.
- `src/deep-research.test.ts` — o que é do adapter Deep Research: forma do id,
  `url` por origem, acervo reconstruído quando o índice renova, `fetch` de id
  fora do acervo, documento renderizado de `bcb_serie_metadados`.
- `src/evals/fixtures.test.ts` — sinal offline do eval de seleção: valida as 44
  fixtures pt-BR contra o catálogo VIVO (montado de `TOOL_DEFINITIONS`). Renomear
  ou remover tool quebra aqui na hora, sem rede e sem custo.
- `src/register.test.ts` — fidelidade registro↔wire pelo cliente v2 sobre
  transporte em memória.
- `src/surface-lock.test.ts` / `worker/tests/surface-lock.test.ts` — a trava da
  superfície (próxima seção). Vermelho aqui quase sempre quer dizer "suba a
  versão e rode `npm run surface:lock`", nunca "regrave a trava".
- `worker/tests/` — auth, rate limit, agregação de uso, status, superfície.

### As quatro camadas (desde a 1.20.0, molde do portfólio)

Uma tabela, `src/test-support/tool-cases.ts` (casos com o CONTEÚDO conferido, em `node:assert`), roda em
três lugares; o laço é o do `@sbissoli/mcp-tool-tests` — lacuna se conserta lá, não aqui.

1. **Cobertura** (`src/tool-coverage.test.ts`): toda tool do `tools/list` tem caso, gravação, consulta de
   escolha (`src/evals/fixtures/queries.ts`), pergunta de resposta (`src/evals/answers.ts`) e caso amplo
   (`src/test-support/casos-amplos.ts`); tool com `limite` sem `pagina` reprova.
2. **Ao vivo** (`src/tools-live.integration.test.ts` e `src/tamanho.integration.test.ts`, só com
   `INTEGRATION_TESTS=1`, no `integration.yml` do desktop): os mesmos casos contra o BCB, e os portões de
   tamanho (pior caso e `limite` máximo abaixo de ~80 mil caracteres).
3. **Reprodução** (`src/tool-replay.test.ts`, dentro do `npm test`): os casos contra a resposta GRAVADA
   (`src/__fixtures__/tools/`, escrita só por `npm run fixtures:record`, que grava apenas se o check
   passa). Vermelho aqui = o nosso código; vermelho só no ao vivo = a fonte mudou. O `Date` fica
   congelado no `gravadoEm` de `focus-referencias-anual`: a URL dessa tool leva a data de hoje, e o aviso
   de data futura depende dela — **regrave o conjunto inteiro no mesmo dia**.
4. **Avaliações**: 4a = escolha de tool (`src/evals/run.ts`, API paga, só com pedido do dono); 4b =
   resposta (`npm run eval:answers`, `claude -p` na assinatura). Com o 403 da Cloudflare, rode a 4b contra
   o Worker local (`cd worker && npm run dev`, `-- --url http://localhost:8787/mcp`).

Grave fora da Cloudflare. Caso novo: argumentos fixos e no passado; o que só existe "hoje" se confere por
forma e relação com o `retrieved_at`, nunca por valor.

## Trava da superfície (`surface.lock.json`)

**Mudou a superfície sem subir a versão = build vermelho e deploy recusado.**
A cópia do MCP Registry só carrega a versão, então ela é a única coisa que um
cliente consegue comparar com o servidor — e só vale se toda mudança de
superfície a subir. `surface.lock.json` guarda duas seções, cada uma com a
versão em que foi travada e o sha256:

- `declarada` — `initialize` (instructions, capabilities, `serverInfo` sem a
  versão) + tools + resources + templates + prompts, capturada em memória
  (`capturarSuperficie` do `@sbissoli/mcp-surface`), conferida por
  `src/surface-lock.test.ts`;
- `semToken` — quais métodos respondem sem credencial nas três rotas MCP
  (`/`, `/mcp`, `/mcp/uso-proprio`), com `API_KEY` ausente (produção) e
  presente, medida na borda por `worker/tests/surface-lock.test.ts`.

Fluxo de quem muda a superfície: `npm version <nível> --no-git-tag-version` →
`npm run surface:lock` → commitar o lock junto. O script RECUSA travar
superfície nova sob a versão antiga; o sha também denuncia edição à mão. O
`deploy-worker.yml` roda as duas suítes antes do wrangler e, depois do deploy,
`npx mcp-surface verificar <endpoint>` prova que o NO AR é o travado, e
`npx mcp-surface replay --url <endpoint>` refaz o histórico de todas as versões
publicadas (relatório em `docs/replay-superficie-*.md`). **Desde a 1.16.2 a impressão
digital vai também no `server.json`** (`_meta` publisher-provided, forma
`mcp-surface/1`), e o MCP Registry a publica com a versão para o CLIENTE conferir:
o `surface:lock` a grava (`mcp-surface registro --tool bcb_series_populares`), o
teste da trava reprova `server.json` defasado, e o `publish.yml` termina com
`mcp-surface conferir-registro` (registro × ar, sem ler a trava). O código mora no pacote
comum `@sbissoli/mcp-surface` (mcp-br-commons), extraído deste molde; os sete
servidores usam a mesma regra. Uma atualização do SDK que
mexa nas capabilities também acende a trava — de propósito: o cliente vê outra
superfície.

## Registro da superfície

A superfície se registra só na trava (`surface.lock.json`, `npm run
surface:lock`), conferida contra o ar no deploy; o smoke tira dela o que
esperar. Toda diferença precisa ser deliberada e listada no CHANGELOG.

## Convenções

- ESM com `NodeNext`: **todo import relativo leva `.js`**, mesmo em `.ts`.
- Descrições de tool e mensagens de erro em pt-BR (chegam ao usuário final);
  código e comentários acompanham o arquivo em que você está.
- Versão só em `package.json` — `index.ts` lê via `createRequire`, o worker via
  import do JSON. `server.json` é ressincronizado pelo CI no publish.
- Commits em Conventional Commits; o corpo explica o *porquê*.

## CI

- `ci.yml` — pacote (Node 20 e 22: typecheck + testes + build + dump da
  superfície) · worker (build da raiz + typecheck + testes) · npm audit.
- `deploy-worker.yml` — deploy contínuo em push para `main` nos caminhos do
  worker: testes da raiz e do worker ANTES do wrangler (teste vermelho = sem
  deploy), conferência do endpoint contra o `surface.lock.json` e, por último,
  smoke de produção. Existe porque o deploy manual produziu
  deriva real (npm 1.3.5 × hospedado 1.3.1 por versões).
- `publish.yml` — testes → npm (com provenance) → MCP Registry (OIDC) → GitHub release.
  Sincroniza `server.json` a partir do `package.json`.

Secrets necessários: `NPM_TOKEN`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.

## Pontos que mordem

- **A API do BCB cai, e cai inteira.** Retornos 502 em massa acontecem: durante a
  fundação atingiu os endpoints do SGS por horas; na sessão de D3 atingiu os
  TRÊS hosts ao mesmo tempo (`api`, `olinda` e `dadosabertos`) por mais de 40
  minutos, enquanto `www.bcb.gov.br` seguia em 200. O corpo do erro é a página
  institucional de "requisição inválida" atrás do Azure Front Door, então 502 com
  HTML não é sinal de bloqueio de UA — é a origem fora. O servidor degrada com
  `isError`, a busca degrada para o catálogo curado, e o smoke distingue isso de
  falha nossa.
- **Desde ~29/11/2026 o firewall do BCB recusa (HTTP 403) pedidos que saem da REDE DA CLOUDFLARE.**
  Medido em 02/12/2026: a mesma URL do SGS responde 200 de outras redes (laptop, runner do GitHub) com
  qualquer User-Agent, inclusive o deste servidor, e 403 em 8 de 8 pedidos saídos de um Worker (data
  center GRU, egresso `2a06:98c0:3600::103`), com a página "A sua requisição foi rejeitada" do Azure
  Front Door e um código de erro. Erros das tools do SGS no canal hospedado: ~10% até 28/11, 44% em
  01/12, 85% em 02/12. Não é UA, não é série: é o canal. `mensagemDoBloqueio` (`shared.ts`) diz isso
  ao modelo e aponta a versão local no hospedado (`rodandoNoServidorHospedado`, pelo
  `navigator.userAgent` do workerd). O npm/stdio não é afetado. O smoke pós-deploy fica VERMELHO
  enquanto durar — de propósito: o produto hospedado está quebrado (a sonda do runner vê a fonte de pé).
  Para medir de dentro da Cloudflare sem deploy: um script mínimo em `wrangler dev --remote`.
  **Plano B no ar desde 14/12/2026:** o Worker refaz o pedido que voltou 403 pelo intermediário
  `https://bcb-relay.sidneybissoli.com` (Caddy numa VPS da Hetzner, projeto `senado` do hcloud, máquina
  `bcb-relay` SÓ para isto; rotas `/<host-do-BCB>/<caminho>`, só GET, só com `X-Relay-Key`; responde com
  `X-Relay: bcb` o que veio do BCB). `fetchComDesvio`/`configurarDesvio` em `shared.ts`; ligado por
  `RELAY_URL` (wrangler.jsonc) + segredo `RELAY_KEY`. Sem a marca `X-Relay`, devolve o 403 original.
- **O Olinda não pagina e não conta.** Sem `@odata.nextLink`, sem page size
  padrão, sem corte server-side, e `$count=true` é ignorado (contamos
  client-side). Consulta sem filtro NÃO completa — por isso as tools de Focus
  montam filtro por construção, com janela padrão em vez de janela aberta.
  `$orderby` não é usado de propósito: já recebemos tudo, ordenar do lado do
  cliente elimina uma classe de falha.
  **"Recebemos tudo" só vale até o nosso `$top`.** Até a 1.19.1 pedíamos `$top=5000` e a janela maior
  voltava cortada em silêncio, com `totalRegistros: 5000` (Focus da Selic de 2024: 8.096 coletas; a
  tool omitia janeiro a maio). Hoje o `$top` é `OLINDA_TOP_COM_SONDA` (teto + 1) e `consultarOData` com
  `teto` RECUSA a janela quando a linha a mais vem. Não volte a pedir exatamente o teto.
- **A meta Selic (432) tem datas no FUTURO.** O BCB lança a meta dia a dia até a próxima reunião do
  Copom; o `ultimos/N` e a janela que passa de hoje trazem esses pontos. Não são observações: são a meta
  vigente até lá. `avisoDeDatasFuturas` (`series.ts`, dia de Brasília) põe o `aviso` em toda resposta
  que os serve. Qualquer teste que olhe "o último valor" da 432 depende da data — por isso a reprodução
  congela o relógio.
- **Lista longa vai em páginas** (`paginar`, `shared.ts`). O máximo anunciado do `limite` ficou onde
  estava (apertá-lo é quebra na trava), e o teto efetivo da página é menor onde a resposta não caberia
  (Focus 200, PTAX 300): a resposta diz isso. `totalRegistros` é sempre da seleção inteira.
- **A PTAX recebe data em MM-DD-YYYY** nos parâmetros de função — não ISO, não
  dd/MM/yyyy. Mora em `paraDataPtax` (`olinda.ts`), num lugar só. A falha é
  SILENCIOSA: em ISO a fonte responde 200 com zero linhas, não erro. Verificado
  contra a origem.
- **O `ExpectativasMercadoTop5Selic` publica os campos em CAIXA BAIXA**
  (`indicador`, `reuniao`, `media`, `mediana`, `desvioPadrao`, `minimo`, `maximo`),
  sozinho entre os treze recursos, e é o único com `coeficienteVariacao`. Ler só as
  versões com inicial maiúscula devolve a linha inteira nula, sem erro nenhum. Por
  isso `normalizarExpectativa` lê pares de nomes.
- **`DatasReferencia` não é o índice de referências que o nome promete.** Publica
  `Indicador`, `periodo`, `DataReferencia1` e `DataReferencia2` (não existe
  `DataReferencia`), cobre 11 indicadores contra os 26 do recurso anual, não separa
  por horizonte e, para o IPCA, para em 12/2026 enquanto o mensal já carrega
  07/2028. `bcb_focus_referencias` deriva dos próprios recursos de expectativa, com
  `$select` — que o Olinda suporta e corta o payload em ~4×.
- **A fonte é irregular nos nomes dos recursos**, e não é erro de digitação:
  `ExpectativaMercadoMensais` e `ExpectativaMercadoTop5Trimestral` são singulares;
  o resto é plural. Existe Top 5 nos CINCO horizontes, não só no mensal e no anual.
- **Limite de 10 anos do SGS** vale só para séries **diárias** e o erro é **406**
  (não 400/404). A fronteira é exata ao dia e o limite é INCLUSIVO (10 anos justos
  passam), e vale sobre a janela **implícita**: sem `dataFinal` a origem assume
  hoje; sem `dataInicial`, o começo da série — e aí recusa. Tratado em
  `series.ts`, reativamente: quem afirma que a série é diária é o próprio 406.
- **Janela LEGAL também precisa ser fatiada.** Dez anos de série diária custam
  10–20 s (~4–8 ms por observação) e há corte por volta de 30 s que devolve
  **200 com HTML**. O worker tem timeout de 10 s, ou seja: uma janela que a origem
  aceita não completa no canal hospedado. Por isso a fatia é de **3 anos** (~2,6 s)
  e não de 10. Não "otimize" isso para menos requisições sem reler `bcb/docs/04`.
- **`ultimos/N` NÃO devolve em ordem cronológica.** Medido sobre as 169 séries
  curadas: **22 vêm do mais novo para o mais velho** (4513, 4503, 4505, 4536,
  4537, 5364, 5793, 1178, 4189, 4390, 4389, 4391, 4392, 25497, 27788, 27791,
  27815, 195, 7165, 7166, 7167, 29034), enquanto o caminho por janela de datas
  veio crescente em 151 de 151. A direção não se deduz do código nem da família:
  4390 vem invertida e 433 não. Isso publicava variação com **sinal trocado** na
  `bcb_variacao` (a 4513 saía −7,40% num período em que subiu 8,00%). Toda
  observação vinda do SGS passa por `ordenarPorData` em `series.ts` — não leia
  `dados[0]` como "o mais antigo" fora dali.
- **Série que JÁ É variação não se mede por `(último − primeiro) / primeiro`.**
  IPCA 433, IGP-M 189, INPC 188 e os demais índices de preço mensais publicam a
  taxa do mês; comparar janeiro com dezembro publicava **+23,81% para o IPCA de
  2024 (acumulado real: 4,83%)** e **+252,38% para o IGP-M de 2023 (o índice CAIU
  3,18%)**, achado de raspão pela rodada paga de eval em 14/08/2026 e corrigido na
  1.9.0. `metodoVariacaoDaSerie` em `tools.ts` decide por série (`nivel` ×
  `encadeamento` × `acumulado`) e a detecção é PARCIAL por construção: 10 séries
  pela `unidade` do portal, 14 pelo nome curado, 4 taxas por período (4390,
  4391, 25, 195 — `TAXAS_POR_PERIODO`), e as cabeças de índice (433, 189...) NÃO
  têm unidade — só o nome as reconhece. Código fora do catálogo é nível,
  declarado no contrato. A 13522 (acumulado em 12 meses) é recusada: nem nível
  nem encadeamento têm sentido nela. `bcb_comparar` usa a mesma decisão,
  encadeando sobre as observações ORIGINAIS, antes de qualquer harmonização.
  O RÓTULO publicado é outra coisa: `naturezaDaSerie` (campo `natureza` do bloco
  `serie`, declarado no schema desde a 1.18.0 e emitido desde o tempo 2 do
  contrato 1.3) dá `null` fora do catálogo e onde o catálogo
  não afirma o que a série mede — a conta supõe nível, o rótulo não.
- **A poupança (25, 195) publica UMA TAXA MENSAL POR DIA.** Medido em
  15/08/2026: janeiro de 2024 tem 28 observações, cada uma o rendimento do
  depósito daquele dia até o aniversário seguinte (`data` → `dataFim`, 30 dias).
  Encadear as observações cruas comporia ~28 meses por mês (2024 daria
  centenas de %); `valoresParaEncadear` amostra a primeira de cada mês
  (`TAXA_MENSAL_PUBLICADA_POR_DIA`) e a nota diz quantos meses compôs. Não
  trate essa série como "diária" no sentido do dólar. **O dia 1 é a convenção
  do próprio BCB**: a série mensal 7828 tem exatamente os valores do dia 1 da
  195 e dá 7,03% em 2024 (medido em 15/08/2026); "0,5% + TR mensal (7811)" dá
  o mesmo. Outros dias-aniversário dão de 6,95% a 7,14% no mesmo ano — um
  "7,09%" de outra fonte é outro dia, não erro. Não trocar a convenção.
- **`ultimos/N` tem teto de 20 em TODA periodicidade** (não só nas diárias — a
  mensal 433 também devolve 400), embora o schema anuncie até 1000. Acima de 20,
  `series.ts` cumpre a promessa por janela de datas.
- **Não existe endpoint de metadados por série**: `bcdata.sgs.{n}/metadados`
  responde **404 `endpoint not found!`**, em todas as variantes de rota. A
  periodicidade sai da inferência pelo espaçamento das datas, e `unidade` não sai
  de lugar nenhum. Não reintroduza a chamada.
- **Cruzar grades diferentes casa 7 datas de 12, não zero.** Uma série diária e
  uma mensal casam por data nos dias 1º que caem em dia útil — medido em 2024:
  7 de 12. Zero seria evidente; sete produz um coeficiente de aparência saudável
  sobre um punhado de pontos. Por isso `bcb_correlacao` **recusa** periodicidades
  diferentes em vez de avisar como o `bcb_comparar`, e por isso `alinharSeries`
  devolve `completas` e `parciais` contados.
- **O catálogo curado foi VERIFICADO contra a origem em 13/08/2026** e tem
  135 séries (4 FGV descontinuadas saíram em 23/08/2026), cada uma com
  `fonteNome`: `portal` (82) = nome transcrito do
  dataset do BCB; `medido` (53) = sem dataset em lugar nenhum, nome herdado e só
  periodicidade/magnitude medidas. **Não "melhore" um nome `portal` à mão** — ele
  vale por ser o que a fonte diz, e nomes editados à mão foram o que produziu
  ~metade dos erros anteriores (432 e 1178 trocadas, 20540/20541 com PF e PJ
  invertidas, 29033–29038 vendidas como Focus sendo endividamento das famílias).
  A periodicidade do catálogo é a **medida**; ainda assim, decisão de grade usa a
  medição da consulta, não o rótulo. Ao acrescentar série: confira em
  `package_search?q=codigo_sgs:N` e, sem dataset, meça `ultimos/20` e entre como
  `medido`. Invariantes em `src/catalogo-curado.test.ts`; medição em `bcb/docs/06`.
- **A origem NÃO responde 404 a código inexistente** — responde **200 com a
  página de "requisição inválida"**, e leva **~30 s** para isso (medido em
  24/09/2026 em 99999, 99999999 e 999999999). Série que existe responde em
  **0,18–0,41 s** (15 séries medidas). Tratado em `shared.ts`, distinguido do
  corte por tempo pela forma da URL: `ultimos/N` pede no máximo 20 observações
  e nunca é corte por tempo — e por isso tem orçamento próprio
  (`TIMEOUT_PEDIDO_PEQUENO_MS`, 6 s), que corta o silêncio de 30 s sem encostar
  nas janelas longas.
- **Essa mesma página sai para série que EXISTE, e isso derruba o "não
  retentável".** Medido em 24/09/2026 na **432** (meta Selic): 3 páginas HTML em
  9 chamadas numa janela de poucos minutos e, logo depois, 20 chamadas seguidas
  devolvendo JSON em ≤ 0,4 s. **A página não prova inexistência** — prova que
  AQUELA tentativa não trouxe dado. Até 24/09 o código a tratava como veredito e
  lançava `ErroSerieInexistente` sem repetir, então bastava a origem soluçar
  para o servidor afirmar que a meta Selic não existe. Agora a suspeita (página
  HTML **ou** aborto, o mesmo fato visto de dois lados) se resolve por
  **repetição**: código que não existe falha em todas as tentativas; série boa
  volta na seguinte. Gate em `src/shared.fetch.test.ts`. **Não reintroduza o
  atalho de lançar na primeira página HTML.**
- **A origem responde `200 {"erro":{}}` a um pedido bom — e só naquele pedido.**
  Medido em 22/10/2026: a série 190 (IGP-DI, viva, último ponto 09/2026)
  responde esse envelope a `dados/ultimos/1` em 5 de 5 chamadas, e dados a
  `ultimos/2`..`ultimos/5` e à janela de datas; as outras 134 curadas respondem
  bem a `ultimos/1`. Até o conserto, `call.json` aceitava o envelope como JSON
  válido e `bcb_serie_ultimos(190, 1)` dizia "Nenhum dado encontrado" — ausência
  FALSA com 200. Hoje: `upstreamBcb` tem `inspectBody` (objeto com `erro` no topo
  = `malformed_body`, a classe da página HTML: repete; persistindo,
  `ErroEnvelopeDeErroSgs`, classe `fonte`, nunca "série inexistente"), e
  `buscarUltimosSgs` contorna pedindo N+1 e devolvendo as N últimas — o
  `retrieval` da resposta conta as tentativas falhas (`unstable: true`). No
  `ultimos/N` o envelope NÃO se repete (`registrarTentativaFalha`): é
  determinístico e o contorno já é a segunda chance — repetir custava ~3 s. Gates em
  `src/shared.fetch.test.ts` e `src/series.test.ts`. Não trate objeto JSON da
  origem como dado sem olhar a chave `erro`.
  **Vale também para a janela de datas** (medido em 27/10/2026): a 12 (CDI)
  responde o envelope à janela exata 01/01/2024–31/12/2024 em toda chamada e
  dado às metades — a origem guarda o erro POR URL (parâmetro extra não fura;
  a borda diz `CONFIG_NOCACHE`) até expirar (o da 190 sumiu em ≤ 5 dias).
  `buscarJanela` parte a janela ao meio uma vez; o envelope não se repete em
  forma nenhuma de pedido. Todo pedido de DADO ao SGS passa por `buscarJanela` ou
  `buscarUltimosSgs` — não chame `fetchBcbApi` com URL do SGS direto (a única
  exceção é `sondarPeriodicidade`, que em erro devolve `null` e o chamador segue
  sem a sonda).
- **O catálogo do portal (CKAN) NÃO é oráculo de validade.** Medido em
  24/09/2026: `package_list` traz 4.261 datasets, 3.577 nomeados por código — e
  **10 de 20 códigos válidos conhecidos estão fora dele**, inclusive o **433
  (IPCA)** e o 7000. Pré-validar um código contra ele antes de ir à rede
  recusaria série boa. A ideia já foi levantada uma vez; a medição está aqui
  para não voltar.
- **O SGS não publica número-índice de preço**, só variação. O deflator é
  reconstruído encadeando as variações mensais — conferido contra a fonte:
  12 variações da 433 compostas batem com o acumulado em 12 meses da 13522 com
  erro máximo de 0,0052 pp (2018–2025). Não procure série de número-índice; não
  existe.
- **O que estoura o timeout de 10 s do worker é a PROFUNDIDADE da fila, não o
  número de requisições.** Com 1 requisição por série, duas séries diárias de 10
  anos levavam 10,7 s e cinco levavam 10,4 s. O orçamento de 10 simultâneas
  repartido entre as séries (`concorrenciaPorSerie`) derrubou o pior caso para
  ~8,8 s. **Meça sempre em janela nunca pedida**: a origem serve repetição de
  cache e uma janela já consultada mede 600 ms onde a fria mede 10 s.
- **Renomear o worker quebraria a URL**: ele se chama `bcb` desde a origem e é
  isso que define `bcb.sidneybissoli.workers.dev`.
- **Propagação da Cloudflare serve isolates mistos** por alguns segundos após o
  deploy; um smoke imediato pode pegar a versão antiga. Re-rodar resolve.
