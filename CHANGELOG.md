# Changelog

All notable changes to the BCB MCP Server will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.1.1] - 2026-12-30

### Fixed

- **O servidor hospedado volta a responder apesar do 403 do firewall do BCB contra a rede da Cloudflare.**
  Desde 29/11/2026 (Olinda) e 02/12/2026 (SGS) todo pedido que sai da Cloudflare recebe 403, e o Worker não
  escolhe o IP de saída. O ponto único de rede (`fetchComDesvio`, em `shared.ts`) passa a refazer o pedido
  que voltou 403 por um intermediário fora da Cloudflare (Caddy numa VPS própria, que só repassa aos três
  hosts do BCB e só com a chave combinada). O pedido vai sempre primeiro direto: se o BCB liberar a
  Cloudflare, o desvio deixa de ser usado sozinho. Sem a marca do intermediário (fora do ar, chave errada),
  o usuário recebe o 403 original, com a mensagem de sempre — nunca um "série não encontrada" falso. Só o
  Worker liga o desvio (`RELAY_URL` + segredo `RELAY_KEY`); o pacote npm não muda. Medido em 14/12/2026 de
  dentro da Cloudflare: direto 403, pelo intermediário 200, no SGS e na Olinda.
- **`bcb_indicadores_atuais` e `bcb_comparar` respondiam como sucesso quando NADA respondeu.** Com a origem
  recusando tudo (firewall do BCB, desde 28/11/2026), a primeira devolvia cinco erros dentro de uma resposta
  sem `isError`, e a segunda um ranking vazio. O cliente lia sucesso e a telemetria contou 0 erros em 134
  chamadas na semana de 29/11. Agora a falha de TODAS as consultas é erro da tool, com a classe da causa; falha
  parcial segue como antes, com o erro no item. É a regra que `bcb_focus_referencias` já seguia.

### Changed

- **`PRIVACY.md` completa**: passa a dizer o que a telemetria por chamada grava (tool, desfecho e classe do erro, nomes dos parâmetros, país e organização da rede, idas ao BCB), sem IP nem conteúdo de consulta. O que se grava não mudou.
- **README e LEIA-ME deixam de oferecer a instalação "Via Smithery".** A Smithery virou diretório público estático (lido em smithery.ai/future em 30/12/2026): CLI, API, contas e cadastro foram desligados, e a ficha não traz mais instruções de instalação. A URL direta passa a ser o primeiro caminho; a ficha continua no ar e o selo segue apontando para ela.
- **Sentinela dos `overrides` do npm**, pela peça comum (`@sbissoli/mcp-tool-tests` 0.6.0, `suiteDosOverrides`): o teste `overrides-sentinela.test.ts` reprova, dizendo qual remover, quando o terceiro consertou e um override ficou redundante, ou ninguém mais puxa a dependência. Todo remendo de terceiro passa a ter quem avise que pode sair (pedido do dono, 05/12/2026).

## [2.1.0] - 2026-12-04

Tempo 2 do contrato de proveniência: **liga o contrato 2.0**. A medição de obtenção (idas à origem,
tentativas, anomalias superadas — o `retrieval`) **sai da resposta e fica só na telemetria**, pela decisão
de 04/12/2026: a resposta ao usuário leva proveniência; a dificuldade de obtenção é de quem mantém o
servidor. Minor porque a chave removida já era declarada opcional no schema desde a 2.0.0 (tempo 1).

### Changed

- **`contractVersion` emitido: `"1.3"` → `"2.0"`** (`src/provenance.ts`). O bloco de proveniência deixa de
  carregar `retrieval` em `structuredContent`, no texto (que é o mesmo payload em JSON) e no `_meta`;
  as demais chaves não mudam. O servidor continua medindo cada chamada, e a mesma medição segue indo à
  linha da chamada no Analytics Engine (`blob11`/`double4`/`double5`), sem mudança.
- **Testes:** `src/provenance.test.ts` passa a provar a medição pelo `dispatchToolMedido` (o que vai à
  telemetria) e a AUSÊNCIA de `retrieval` em todo canal da resposta; `worker/tests/obtencao.test.ts` confere,
  de ponta a ponta, resposta sem `retrieval` e telemetria com as idas e tentativas contadas no próprio mock.

## [2.0.0] - 2026-12-04

**Major porque o schema do bloco de proveniência deixou de GARANTIR `retrieval`** (preparação do contrato
2.0): quem lê o `outputSchema` não pode mais contar com a chave. **O fio não muda** — toda resposta continua
trazendo o `retrieval`, byte a byte como na 1.20.0; nenhuma tool, parâmetro ou campo emitido mudou.

Tempo 1 do contrato de proveniência 2.0: o servidor sobe para as bibliotecas da 2.0 e continua emitindo o
contrato de hoje — **o fio não muda**, o `retrieval` segue no bloco de toda resposta. A dificuldade de
obtenção (idas à origem, tentativas, anomalias superadas) passa a ir também à telemetria, que é onde ela
pertence pela decisão de 04/12/2026: é informação de quem mantém o servidor, não de quem lê a resposta.

### Changed

- **Dependências do contrato 2.0:** `@sbissoli/mcp-provenance` `^0.5.0` e `@sbissoli/mcp-upstream` `^0.5.3`;
  no Worker, `@sbissoli/mcp-telemetry` `^0.2.0`. O `contractVersion` emitido NÃO muda.
- **Superfície:** o schema publicado do bloco de proveniência passa a declarar `retrieval` sem exigi-la, e a
  descrição do bloco deixa de citar o "diagnóstico de origem" (textos do pacote 0.5.0). É o que o contrato pede no tempo 1: um
  conector que guardou o schema antigo segue recebendo a chave; quando o tempo 2 ligar a 2.0, nenhum schema
  guardado a exigirá. A trava de superfície classifica a retirada do `required` como
  quebra de contrato e exige o major; foi regravada em 2.0.0.

### Added

- **Telemetria da obtenção (Worker).** A linha da chamada de tool no Analytics Engine ganha as posições fixas
  do portfólio (`colunasDeObtencao`): `blob11` = anomalias superadas (`"http_5xx:1"`), `double4` = idas
  distintas à origem, `double5` = tentativas somadas; `double2`/`double3` gravam 0. A medição é a da própria
  chamada, lida por `dispatchToolMedido` (`src/tools.ts`) ainda dentro do escopo do coletor e levada ao hook
  na `FormaDaChamada` — por fora do resultado: nada disso entra em `structuredContent`, `content` ou `_meta`.
  Chamada sem ida à origem (catálogo curado, cache) e as linhas de protocolo gravam `""`, 0, 0. Teste de ponta
  a ponta em `worker/tests/obtencao.test.ts`.

## [1.20.0] - 2026-12-04

Testes em quatro camadas, no molde do portfólio, e os defeitos que a sonda deles achou. Para quem instala pelo
npm mudam as listas longas (agora em páginas), a recusa da janela do Focus que não cabe, o aviso de data
futura e a moeda inexistente; a superfície ganhou parâmetros e campos, sem tirar nenhum (minor).

### Fixed

- **O Focus deixava de omitir coletas em silêncio.** A consulta pedia `$top=5000`, e a janela com mais linhas
  voltava cortada com `totalRegistros: 5000`: medido em 04/12/2026, o Focus da Selic de 2024 tem 8.096
  coletas, e a tool omitia de janeiro a maio sem aviso (a fonte não ordena, então nem "as mais recentes" era
  garantido). Agora pede uma linha a mais e, se ela vem, recusa a janela dizendo o que fazer (estreitar as
  datas; um trimestre costuma caber). Vale para `bcb_focus_expectativas`, `bcb_focus_selic` e, como falha
  parcial, `bcb_focus_referencias`.
- **A meta Selic lançada à frente deixa de parecer observação.** O SGS publica a 432 dia a dia até a próxima
  reunião do Copom, com datas que ainda não chegaram; `bcb_serie_ultimos`, `bcb_serie_valores`,
  `bcb_serie_metadados`, `bcb_indicadores_atuais` e o `fetch` serviam esses pontos como "o último valor".
  Agora vêm com `aviso` dizendo quantas datas passam de hoje (no fuso de Brasília) e o que elas são: a meta
  vigente até a reunião.
- **Moeda inexistente na PTAX deixa de ser "fim de semana ou feriado".** `moeda: "XYZ"` voltava vazio com a
  explicação do calendário. Agora a tool confere o símbolo contra a lista de moedas da própria PTAX e
  responde que ele não é publicado, apontando `bcb_cambio_moedas`. O dólar não paga a consulta extra.
- **A proveniência de `bcb_serie_ultimos` e `bcb_serie_metadados` cita o pedido que foi feito.** O
  `source_url` apontava a série inteira (`/dados?formato=json`), que essas tools não pedem e que, numa série
  diária, o SGS recusa com 406; o dado vinha de `/dados/ultimos/N` (ou de uma janela fechada, acima de 20).
  Agora cita a URL cujos bytes viraram a resposta. O `fetch` herda o conserto.
- **O 403 do firewall do BCB passa a dizer o que é e o que fazer.** Desde ~29/11/2026 o Banco Central recusa
  pedidos que saem da rede da Cloudflare, onde roda o servidor hospedado (medido em 02/12/2026: 403 em 8 de 8
  pedidos saídos de um Worker; 200 de outras redes, com qualquer User-Agent). A ferramenta respondia só "Erro
  na API do BCB: 403". Agora a mensagem traz o código de erro do BCB, diz que não é a série nem o período e, no
  servidor hospedado, aponta a versão local (`npx -y bcb-br-mcp`), que consulta direto do computador do usuário.

### Added

- **Páginas nas listas longas**, com `pagina` na entrada e `pagina`, `totalPaginas` e `temMais` na saída; o
  total (`totalRegistros`, `totalEncontradas`) passa a ser sempre da seleção inteira. Medido na sonda: dez
  anos do dólar diário davam 159 mil caracteres numa resposta, o euro de um ano ~225 mil, o deflacionamento
  de dez anos 304 mil — acima dos ~80 mil que o cliente recebe, ou seja, o fim da lista simplesmente não
  chegava. Tamanho de página: `bcb_serie_valores` até 1.000 observações; `bcb_deflacionar` até 500 (a
  variação real continua a do período inteiro); `bcb_buscar_serie` até 100 séries; `bcb_focus_expectativas`
  e `bcb_focus_selic` até 200 coletas; `bcb_cambio_cotacao` até 300 boletins. O máximo anunciado do
  `limite` não mudou (apertá-lo quebraria quem já o usa): acima do que cabe, a página sai com o teto e a
  resposta diz isso em `observacao`.
- **Testes em quatro camadas** (`src/test-support/tool-cases.ts`, uma tabela de 21 casos com conteúdo
  conferido, das 17 tools): guarda de cobertura derivada do `tools/list` (`src/tool-coverage.test.ts`),
  reprodução contra a resposta gravada do BCB dentro do `npm test` (`src/tool-replay.test.ts`, gravações em
  `src/__fixtures__/tools/` por `npm run fixtures:record`, ~240 KB), os mesmos casos ao vivo e os portões de
  tamanho no `integration.yml` semanal, e a avaliação de respostas (`npm run eval:answers`, uma pergunta por
  tool, na assinatura do Claude). A reprodução congela o relógio no instante da gravação, porque
  `bcb_focus_referencias` pede "os últimos 15 dias" e o aviso de data futura depende de hoje. O laço é o do
  `@sbissoli/mcp-tool-tests` 0.5.0 (mcp-br-commons).

### Changed

- **A leitura do envelope para a telemetria passa a vir do `@sbissoli/mcp-telemetry` 0.1.0**
  (mcp-br-commons): os sete servidores copiavam o mesmo `worker/src/envelope.ts`, e as cópias
  divergiam. Ganha o PRAZO da leitura medido no senado em 01/12/2026: o `subscriptions/listen` do
  protocolo 2026-07-28 deixa o stream aberto, e a leitura em `waitUntil` era cancelada pela
  Cloudflare, perdendo a linha de telemetria. `worker/src/envelope.ts` vira adaptador (a regra de
  classe daqui ligada ao pacote, mesmos nomes); os testes do envelope passam sem alteração. Só o
  Worker muda.
- `@sbissoli/mcp-evals` 0.2.2 → 0.4.0 e `@sbissoli/mcp-tool-tests` 0.5.0 (dev).

## [1.19.1] - 2026-11-16

O que muda para quem instala pelo npm é só o item abaixo. Os outros commits desde a 1.19.0
(#97–#104 e #106) são dependências de desenvolvimento e do Worker e CI, e não entram no
pacote publicado.

### Fixed

- **HTTP 304 sem pedido condicional deixa de ser "recusa do pedido".** O SGS
  respondeu `304 Not Modified`, sem corpo, a GET sem `If-None-Match` nem
  `If-Modified-Since`: em 09/11/2026 (6 de 135 séries) e em 16/11/2026 (4390 e
  1 em `ultimos/2`, as mesmas URLs nas 3 tentativas do run de contrato, por 5
  minutos; horas depois respondiam 200). É a conduta do envelope `{"erro":{}}`:
  a origem guarda a resposta ruim por URL até expirar. Até aqui o servidor
  devolvia `Erro na API do BCB: 304` sem tentar outra URL. Agora o 304 vira
  `Erro304SemCondicionalSgs`, filho de `ErroEnvelopeDeErroSgs`, e herda os dois
  contornos: `ultimos/N` pede N+1 e devolve as N últimas, e a janela de datas é
  partida ao meio, uma vez só. Persistindo, o erro é de classe `fonte` e nomeia
  o contorno. Que a outra URL escapa do 304 é inferido do envelope, não medido
  (a anomalia já tinha expirado); a tentativa falha fica no `retrieval` da
  resposta. O teste de contrato ao vivo usa o mesmo contorno. Superfície
  inalterada.
- **O teste de contrato diz o que o contorno fez.** Contorno que funcionou deixa
  o aviso `Contorno da origem usado` no run; antes, o sucesso era mudo. Um 304
  que persiste em N+1 fica vermelho, rotulado `Falha alheia à origem`, porque
  quem falhou foi a defesa do servidor. Antes, esse caso seria pulado como
  "fonte indisponível". Provado com `fetch` falso nos dois sentidos.

## [1.19.0] - 2026-10-27

Renumerada de 1.18.4 (nunca publicada) para 1.19.0: a superfície publicada mudou (descrições no `outputSchema`), e pela convenção do repositório isso é versão minor.

### Fixed

- **Toda propriedade dos `outputSchema` tem descrição.** O mcpscore 1.29.1
  acrescentou a regra `tools_output_properties_documented` (LOW, 1 ponto), e a
  produção falhava só nela: 74 propriedades sem `description` em nove tools
  (`bcb_variacao`, `bcb_comparar`, `bcb_correlacao`, `bcb_deflacionar`, as três
  do Focus e as duas de câmbio). Cada descrição foi escrita a partir do handler
  que produz o campo (formato de data de cada fonte, o que conta em
  `totalRegistros`, quando `observacao` aparece). Só descrições: nenhum campo,
  tipo ou valor mudou. A superfície declarada muda, daí a versão e a trava
  novas.

## [1.18.3] - 2026-10-27

### Fixed

- **Janela de datas que a origem responde com `200 {"erro":{}}` é partida ao
  meio, não repetida.** Medido em 27/10/2026: a série 12 (CDI) responde o
  envelope de erro à janela exata 01/01/2024–31/12/2024 em toda chamada
  (0,2–0,5 s; parâmetro extra e ordem não mudam nada), e dado às metades, a
  01/01–30/12 e a 2022–2024. A origem guarda o erro por URL até expirar (o da
  190 com `ultimos/1`, de 22/10, já tinha sumido em 27/10). Era a fatia de 2024
  de `bcb_correlacao`/`bcb_serie_valores` em 2015–2024: a tool respondia
  "apenas 1 série retornou" e o smoke derrubou os quatro deploys de 27/10. Agora
  `buscarJanela` (`series.ts`) parte a janela ao meio UMA vez quando ela volta
  com o envelope — no caminho direto e em cada fatia do chunking —, e o
  envelope deixa de ser repetido também na janela (era ~1–3 s por uma resposta
  que não muda). As tentativas falhas seguem no `retrieval` (`unstable`).
- **`bcb_indicadores_atuais` passa pelo contorno N+1.** Pedia `ultimos/1`
  direto, por fora de `buscarUltimosSgs`: um envelope guardado pela origem para
  um dos cinco indicadores (como o da 190) virava erro no painel.

- **Smoke em STDIO: timeout do transporte numa tool é sondado, não rotulado
  às cegas.** No canal hospedado quem corta é o Worker (10 s) e a tool volta
  `isError`; em STDIO não há Worker, o servidor repete por dentro e uma janela
  longa do SGS lento passa dos 30 s do smoke (medido em 22/10/2026 em
  `bcb_deflacionar` desde 2000) — o `tools/call` lançava, o roteiro parava e o
  relatório dizia `Falha alheia à origem` sem ninguém olhar a origem. Agora o
  estouro de `tools/call` vira o mesmo `isError` que o Worker produziria ("a
  tool X não respondeu em 30 s") e o `verificar` sonda a fonte nomeada: fonte
  fora = aviso, servindo = falha com o texto; o roteiro segue. Método de
  protocolo que estoura continua lançando. `@sbissoli/mcp-live-source` ^0.3.1
  (dev): 4xx com página HTML e sonda com credencial recusada contam como fonte
  fora.
- **Smoke: a linha `[OK  ]` mostra o tempo da CHAMADA.** O roteiro chamava a
  tool primeiro e entregava o resultado ao check depois, então o pacote media só
  a devolução — "(0 ms)" em todas as linhas, como se medisse a tool. Agora a
  chamada acontece DENTRO do `fn` do `verificar` (ver "a chamada à tool acontece
  dentro da verificação", em Changed) e quem mede é o pacote; o `check` puro
  (asserção sobre resultado já obtido) sai sem tempo. A solução intermediária
  deste ciclo — cronometrar cada `rpc` nos transportes e entregar `ms` ao
  `verificar` (`@sbissoli/mcp-live-source` 0.3.2) — saiu: com `ms` informado o
  pacote não repete a chamada.
- **Envelope de erro em JSON com HTTP 200 (`{"erro":{}}`) era lido como "nenhum
  dado".** Medido em 22/10/2026: a série 190 (IGP-DI, viva — último ponto
  09/2026) responde esse envelope a `dados/ultimos/1` em 5 de 5 chamadas, e
  dados normais a `ultimos/2`..`ultimos/5` e à janela de datas; as outras 134
  séries curadas respondem bem a `ultimos/1`. É defeito da origem naquele
  pedido, e `bcb_serie_ultimos(190, 1)` respondia "Nenhum dado encontrado para
  a série 190" — ausência falsa com 200. Conserto em duas camadas: (1) no ponto
  único de rede (`upstreamBcb`, `inspectBody`), objeto JSON com `erro` no topo é
  `malformed_body`, a mesma classe da página HTML de erro — a origem repete e,
  se persistir, o erro é `ErroEnvelopeDeErroSgs` (classe `fonte`, mensagem com
  o envelope e o contorno), nunca "série inexistente"; (2) em
  `buscarUltimosSgs`, esgotadas as tentativas com o envelope, pede N+1 e devolve
  as N últimas — as tentativas falhas ficam no `retrieval` da resposta
  (`unstable`), o defeito não é escondido. No pedido `ultimos/N` o envelope NÃO
  é repetido (medido determinístico, 0,2 s; o contorno N+1 já é a segunda
  chance): a chamada cai de ~3,4 s para ~0,5 s. Na janela de datas, sem
  contorno, repete como a página HTML. `tools/list` inalterado.

### Changed

- **Smoke: a chamada à tool acontece DENTRO da verificação, e o pacote repete
  uma vez antes de julgar.** `@sbissoli/mcp-live-source` ^0.4.0 (dev): quando a
  tool devolve `isError` e a sonda da fonte nomeada diz "servindo", o
  `verificar` chama o `fn` de novo — passou na 2ª = AVISO "soluço da origem"
  (`[AVISO] … passou na 2ª chamada; a 1ª disse: …`, `::warning title=Fonte
  indisponível`, saída 0) e o resultado volta ao roteiro; falhou de novo =
  FALHA "em 2 chamadas". Isso só funciona com a chamada dentro do `fn`, e aqui
  ela acontecia FORA em ~40 blocos (`call(...)` e depois `checkUpstream(label,
  r.result, …)`, com a duração num WeakMap entregue como `ms` — e com `ms`
  informado o pacote não repete, de propósito). Medido em 22/10/2026 (~21h,
  quatro rodadas seguidas do smoke em produção): o SGS oscilava — a sonda
  mínima (433 `ultimos/1`) respondia do cache em 0,2 s enquanto pedidos pesados
  (10–15 anos diários) e séries específicas (432, 1178) caíam por timeout; os
  checks saíam `Falha alheia à origem` "com a fonte no ar" e as rodadas
  seguintes passavam 107/107. Decisão do dono, entre três caminhos: repetir uma
  vez antes de julgar. `checkUpstream(label, chamada, detail, sondas)` recebe a
  FUNÇÃO que chama a tool e devolve o que o `verificar` devolve (o resultado
  quando passou, inclusive na 2ª chamada; `undefined` quando falhou); os checks
  dependentes ficam atrás de `if (resultado)` — nunca um `TypeError` por ler
  `undefined`, que viraria "roteiro completo" vermelho. As verificações com
  `esperaErro` (recusas pedagógicas) e o `initialize` (uma chamada só, antes do
  `notifications/initialized`) também chamam dentro do `fn`; o WeakMap e a
  cronometragem dos transportes saíram; o timeout de `tools/call` em STDIO
  continua virando `isError` sintético, agora repetido pelo pacote quando a
  sonda diz "de pé". Provas: mesmos 107 rótulos, argumentos e asserções contra a
  produção (107 de 107); em STDIO a repetição aconteceu ao vivo —
  `bcb_variacao` no IPCA de 2024 estourou os 30 s, a sonda disse "servindo", a
  2ª chamada respondeu em 170 ms e a rodada saiu verde com aviso (104 de 105).
  Servidor, pacote npm e `tools/list` inalterados.
- **Smoke pós-deploy: fonte fora ≠ deploy quebrado, decidido pelo pacote, não
  por frase.** `scripts/smoke-mcp.mjs` passa a correr sobre `criarSmoke` do
  `@sbissoli/mcp-live-source` (0.3.0, dev; antes ^0.2.0). Medido em 22/10/2026:
  com o SGS em 502, o deploy do #75 reprovou duas reexecuções em tools
  diferentes a cada rodada (`bcb_serie_metadados`, `bcb_variacao`,
  `bcb_serie_ultimos`, `bcb_deflacionar`), todas `isError` com textos que a
  regex local de "upstream fora" não cobria; dez minutos depois, com a origem
  em 200, a terceira passou sem mudar nada. O #76 pôs a sonda direta no SGS
  neste script; agora a sonda e a decisão são do pacote (o molde que ele
  generalizou): tool com `isError` inesperado → GET mínimo na API que o check
  NOMEIA, veredito pelo `kind` do erro (`entregaDaOrigem`) — fonte fora
  (timeout, rede, 429, 5xx, corpo que não é o esperado) = AVISO
  `::warning title=Fonte indisponível`, saída 0; fonte servindo = FALHA com o
  texto da tool, saída 1. Check que lança (asserção, HTTP, JSON-RPC) é defeito
  do deploy e nunca sonda; erro pedagógico (recusa da 13522, da `referencia`
  em horizonte rolante, do `fetch` de id desconhecido, do argumento ausente,
  do código inexistente) é `esperaErro`. A regex `UPSTREAM_DECLARADO`, a sonda
  própria e os contadores manuais saíram; a degradação da busca para o
  catálogo curado (sinal estrutural, `catalogo` sem `obtidoEm`) continua
  aviso. Quatro sondas, uma por API que o roteiro consulta, cada uma medida em
  200 com a forma esperada: `sgs` (433 `ultimos/1`, array JSON), `focus`
  (Olinda `ExpectativasMercadoAnuais?$top=1`, `value[]`), `ptax` (Olinda
  `Moedas?$top=1`, `value[]`) e `portal` (CKAN `package_list?limit=1`,
  `success` + `result[]`); `SMOKE_SONDA_<NOME>` desvia uma delas
  (`SMOKE_SONDA_URL` segue valendo para a do SGS). `--sonda` sonda as quatro e
  sai 0/2. Provas: `--sonda` 0 com as quatro servindo e 2 com o SGS desviado
  para `127.0.0.1:9`; roteiro completo contra a produção verde (mesmos checks,
  mesmos argumentos, mesmas asserções de antes). Servidor, pacote npm e
  `tools/list` inalterados.

- **Contrato semanal do catálogo SGS: fonte fora ≠ deriva.** O teste
  `src/sgs-contract.integration.test.ts` passa a rodar cada série em `aoVivo`
  do `@sbissoli/mcp-live-source/vitest` (0.2.0), com a rede pelo
  `@sbissoli/mcp-upstream` (^0.5.1, antes ^0.4.3): série cuja origem está fora
  (timeout, rede, 429, 5xx) depois de 3 idas é **pulada** e anotada como
  `Fonte indisponível` — job verde, o painel do portfólio conta as noites —, e
  só a asserção (série congelada, código errado) é deriva, vermelho rotulado
  `Deriva de formato`. Antes, um 502 do SGS era vermelho igual a deriva (item
  `mcp:fonte-indisponivel-nao-e-deriva`). Depois de 5 séries seguidas sem
  resposta e nenhuma capturada, as demais pulam sem ir à rede.
  O teste pede `ultimos/2` e toma a data MAIOR, não `ultimos/1`: medido em
  22/10/2026, a 190 (IGP-DI) responde `200 {"erro":{}}` a `ultimos/1` em 5 de 5
  chamadas e dados normais a `ultimos/2` — defeito da origem em N=1 (a série
  está viva, 09/2026). Corpo 200 que não é array é ambíguo (repete; se
  persistir, `Ambíguo`). Rodada local: 135 de 135 em 77 s. Servidor e
  `tools/list` inalterados; o mcp-upstream 0.5.x só acrescenta
  `entregaDaOrigem`.

- **Hosted worker: `https://sidneybissoli.com` is an accepted `Origin` on the
  public `/mcp` route.** The author's site registers WebMCP tools for agents
  running in the visitor's browser and calls this server by plain JSON-RPC;
  until now the handler's Origin check (DNS-rebinding defence) answered 403 to
  both the preflight and the POST. Only that one hostname, only on `/mcp`: the
  private `/mcp/uso-proprio` route keeps the handler defaults, and any other
  Origin is still refused (`worker/tests/origin.test.ts`). npm package and
  `tools/list` unchanged.

## [1.18.2] - 2026-10-15

Tempo 2 do contrato de proveniência 1.3 e do campo `natureza`: o que a 1.18.0
passou a ACEITAR no esquema passa a SAIR nas respostas, sete dias depois, como
manda o rollout em dois tempos. O `tools/list` não muda (`surface.lock.json`
idêntico).

### Changed

- **O servidor emite o contrato 1.3.** O bloco `concise` leva `revision` em toda
  resposta (`current` em todas as fontes; o SGS com a nota de que o BCB revisa
  séries como PIB e IBC-Br e não guarda a primeira divulgação), `notices` quando
  a fonte tem aviso (o disclaimer da PTAX, a qualificação da paridade não-USD, a
  nota do catálogo curado) e `derived` + `derivation_note` quando o servidor
  calculou (`bcb_variacao`, `bcb_comparar`, `bcb_correlacao`, `bcb_deflacionar`,
  harmonização de frequência). Sem aviso e sem cálculo, as duas chaves ficam
  ausentes, não vazias.
- **O bloco `serie` traz `natureza`**: `nivel`, `variacao_no_periodo`,
  `acumulado_no_ano` ou `acumulado_12_meses`, e `null` ("tipo não identificado")
  fora do catálogo curado ou onde o catálogo não diz o que a série mede — nunca o
  palpite `nivel` que a conta da `bcb_variacao` usa por dentro. Sai em
  `bcb_serie_valores`, `bcb_serie_ultimos`, `bcb_correlacao` e `bcb_deflacionar`.
  A constante `EMITIR_NATUREZA` saiu: o campo é emitido sempre.

### Maintenance

- Dependências atualizadas desde a 1.18.1: na raiz, SDK MCP 2.3.1,
  `@sbissoli/mcp-search` 0.9.1, `@sbissoli/mcp-stats` 0.3.2,
  `@sbissoli/mcp-evals` 0.2.2 e vite 8.3.4 (#70); no worker, `agents` 0.28 e
  wrangler (#71).
- O smoke de produção trata o Portal de Dados Abertos fora do ar como aviso da
  origem, não como falha do deploy (#72).
- O smoke de produção deixa de pintar o deploy de vermelho quando é o SGS que
  está fora. Medido em 22/10/2026 com a origem em 502: duas reexecuções do
  deploy do #75 reprovaram em testes diferentes a cada rodada, porque a frase do
  erro de pedido pequeno ("não trouxe dado ... ou a origem está indisponível")
  e a da deflação sem observações não casavam com a regex de upstream — e a
  classe do erro não viaja no fio. Agora todo erro que a frase não atribui à
  origem é sondado com um GET direto no SGS: origem fora = aviso com o HTTP
  medido; origem servindo = falha, e o texto do erro vai para o log (antes o
  `[FALHA]` imprimia só `undefined`). `node scripts/smoke-mcp.mjs --sonda`
  responde "o SGS está de pé?" sozinho (sai 0/2; `SMOKE_SONDA_URL` redireciona
  a sonda, foi assim que os quatro estados foram provados).

## [1.18.1] - 2026-10-13

### Fixed

- **`fetch` passa a declarar o Portal de Dados Abertos quando o documento saiu
  dele.** A `url` do documento (e, nas séries fora da curadoria, o título) vem do
  índice de datasets do portal, mas a proveniência devolvida era só a de
  `bcb_serie_metadados` (SGS + catálogo curado): o acesso ao índice entrava no
  coletor e o filtro de prefixo do SGS o descartava, então a procedência do portal
  ficava omitida. Agora o bloco do índice (o mesmo de `search` e
  `bcb_buscar_serie`) vai à frente dos blocos dos metadados, com a URL do índice na
  `attribution` e no espelho de `_meta`. Série curada sem dataset no portal não lê
  o índice e segue sem o bloco. A superfície não muda: o `outputSchema` do `fetch`
  já era multi-bloco.

## [1.18.0] - 2026-10-08

Contrato de proveniência: tempo 2 da v1.2 e tempo 1 da v1.3, no mesmo passo. O
`field_sources` passa a SAIR nas respostas que fundem sub-fontes; as chaves da 1.3
passam a ser ACEITAS pelo `outputSchema`, sem sair ainda. E o bloco `serie` declara
o campo `natureza`, também sem emitir.

### Changed

- **`@sbissoli/mcp-provenance` 0.3.0 → 0.4.0 (contrato v1.3) e
  `@sbissoli/mcp-upstream` 0.4.0 → 0.4.2.** O schema do bloco continua importado
  (`CONCISE_BLOCK_JSON_SCHEMA`), então `notices`, `derived`, `derivation_note` e
  `revision` entram no `outputSchema` das 17 tools como chaves opcionais — o servidor
  segue sem emiti-las.
- **O servidor emite o contrato 1.2** (`contractVersion: "1.2"` no contexto). Em
  `bcb_indicadores_atuais`, `bcb_comparar`, `bcb_correlacao`, `bcb_deflacionar` e
  `bcb_focus_referencias` o bloco `concise` ganha `field_sources`: uma entrada por
  série ou escopo, com a URL, a competência, o instante da extração e
  `served_from_cache` DELA. As demais respostas não mudam.
- **Cada sub-fonte lê o próprio instante do coletor** (`call.fieldSource`, pelo
  prefixo da série no SGS e pela URL exata no Focus). Até aqui toda sub-fonte copiava
  o instante do topo. O `retrieved_at` do topo passa a ser, por construção, o mínimo
  entre o bloco e as sub-fontes — da 1.2 em diante a lib recusa um topo mais novo que
  alguma sub-fonte, e isso derrubaria a tool. Sub-fonte sem acesso na chamada sai com
  instante `null`, nunca "agora".
- **`revision` informada por procedência** (vai ao bloco canônico; no fio só com a
  1.3): `current` em todas as fontes. A nota do SGS é a versão curta do que as
  `instructions` já dizem ("o BCB revisa séries como PIB e IBC-Br, e o SGS não guarda
  a primeira divulgação"); as demais fontes ficam com `note: null`.
- A descrição do array multi-bloco deixa de citar "contrato v1.1".

### Added

- **`natureza` no bloco `serie`** (`bcb_serie_valores`, `bcb_serie_ultimos`,
  `bcb_correlacao`, `bcb_deflacionar`), declarado no `outputSchema` como opcional:
  `nivel` | `variacao_no_periodo` | `acumulado_no_ano` | `acumulado_12_meses` | `null`.
  **Ainda não sai** (`EMITIR_NATUREZA = false`): liga-se num patch, depois do prazo do
  rollout. `naturezaDaSerie` deriva das listas que já existem (acumulados, séries
  encadeadas, unidade e nome do catálogo); fora do catálogo é sempre `null` ("tipo não
  identificado") — a conta da `bcb_variacao` supõe nível, o rótulo não repete o
  palpite. As razões 29037/29038 são `nivel`.
- Testes: sub-fontes com instantes diferentes (o topo é o mais antigo), filtro de
  sub-fonte mais largo que a fonte, sub-fonte sem acesso, `field_sources` no fio de
  `bcb_comparar` e `bcb_focus_referencias`, `revision` no canônico e fora do fio, o
  schema listado aceitando um bloco 1.3 completo, e `natureza` (derivação, ausência no
  fio, aceitação pelo schema nas quatro saídas).
- Superfície declarada nova: trava, `server.json` e manifesto do lhm regravados.

## [1.17.0] - 2026-10-08

O que cada número é, e em que versão. Duas lacunas apontadas por um leitor do artigo
"Building an MCP server for financial data" (Daniel Oliveira, dev.to, 08/10/2026), que
viu as mesmas armadilhas nos dados XBRL da SEC: o período e a acumulação de cada número
precisam vir com ele, e o servidor tem de dizer se o número é a versão revista ou a
originalmente divulgada.

### Fixed

- **`data_vintage` nulo nas quatro tools que calculam sobre várias séries.**
  `bcb_indicadores_atuais`, `bcb_comparar`, `bcb_correlacao` e `bcb_deflacionar` saíam
  com `data_vintage: null` no topo e em toda sub-fonte: a competência de cada série
  existia, e nenhum chamador a passava ao bloco. Agora o topo cobre da data mais antiga à
  mais nova entre as séries (na deflação, inclui a cobertura do índice de preços), e
  cada sub-fonte traz a da própria série, sempre das observações ORIGINAIS da fonte.
- **O intervalo do `data_vintage` deixa de depender da ordem da lista.** Era a primeira
  e a última observação, e só acertava porque a leitura ordenava antes; agora é o mínimo
  e o máximo pela data lida. Ordenar dd/MM/yyyy como texto ordena pelo dia.

### Changed

- `bcb_serie_valores` e `bcb_serie_ultimos` dizem o que cada número é: a data de uma
  série mensal, trimestral ou anual é o primeiro dia do período de referência; as séries
  acumuladas do catálogo (no ano: 4381, 4386; em 12 meses: 13522, 4382, 5793) dão em
  cada data o acumulado até ali e não se somam nem se subtraem; e todo valor é a versão
  vigente no `retrieved_at` — o BCB revisa séries como PIB e IBC-Br e o SGS não guarda a
  primeira divulgação. A descrição do campo `data` das observações e as `instructions`
  dizem o mesmo. Um teste confere que os códigos citados estão no catálogo com
  "acumulado" no nome e que nenhum acumulado ficou de fora (29037/29038 são razão sobre
  renda acumulada, não acumulado, e não entram).
- Superfície declarada nova (as descrições mudaram): trava e `server.json` regravados.

## [1.16.2] - 2026-10-07

A impressão digital da superfície passa a ir **na entrada do MCP Registry**, para o
cliente conferir. **Nenhuma tool, resource, prompt ou resposta muda** — o sha da
superfície declarada é o mesmo travado em 1.16.0 (`ff0973f91573`).

### Added

- `server.json` publica, sob `_meta["io.modelcontextprotocol.registry/publisher-provided"]`,
  o sha256 da superfície declarada e quem responde sem credencial no endpoint
  publicado (forma `mcp-surface/1`, SPEC.md do `@sbissoli/mcp-surface` 0.5.0). Um host
  pode recalcular na primeira conexão e recusar, ou pedir nova aprovação, se divergir.
  Ideia de dois leitores do artigo do replay (Mike Dabydeen e Valentina Koniukhova, dev.to).
- `npm run surface:lock` grava o bloco (`mcp-surface registro`); o teste da trava
  reprova `server.json` que publique outra coisa que a trava.
- `publish.yml`: depois do `mcp-publisher publish`, `mcp-surface conferir-registro` lê
  a entrada desta versão no registro e a compara com o endpoint no ar, como um cliente
  faria, sem ler a trava.
- README: como conferir por conta própria (`verify.mjs`, sem dependência).

## [1.16.1] - 2026-10-06

Só dependências: SDK do MCP 2.1.0 → 2.3.0 na raiz e `agents` 0.24.0 → 0.26.0 no
Worker. **Nenhuma resposta e nenhum esquema mudam** — o dump de superfície do
`main` é idêntico byte a byte ao `baselines/surface-stdio-1.16.0.json`.

### Security

- **GHSA-6qxp-vccf-f47h (high) em `@modelcontextprotocol/client` 2.0.0–2.1.0**
  ("OAuth client could send credentials to an authorization server chosen by the
  MCP server"): o `client` sobe a 2.3.0. Aqui ele é devDependency, importado só
  pelos testes e scripts (nenhum `src/` de runtime), e os testes não usam OAuth —
  o pacote publicado nunca o carregou.
- `source-map-js` 1.2.1 → 1.2.2 (GHSA-68fv-2mgg-jv7q), também só de
  desenvolvimento, na raiz e no Worker.

### Changed

- **`@modelcontextprotocol/server` 2.1.0 → 2.3.0** e, no Worker, **`agents`
  0.24.0 → 0.26.0**, `wrangler` 4.147.0. O `agents` ainda declara o SDK 2.0.0
  como peer exato; com `legacy-peer-deps` o Worker resolve a MESMA cópia 2.3.0 da
  raiz — conferido em runtime (o arquivo que o `agents` carrega é o que o produto
  carrega), com os dois PRs juntos, antes do merge.
- **`@sbissoli/mcp-search` 0.8.0 → 0.9.0.** A 0.9.0 torna estritos os esquemas de
  entrada de `search`/`fetch`; este servidor já os publicava com
  `additionalProperties: false`, então a superfície não muda.


Bump MINOR: a superfície publicada muda — o `outputSchema` das 17 tools passa a
declarar a chave opcional `field_sources` no bloco de proveniência (contrato
v1.2). **Nenhuma resposta muda**: este é o tempo 1 do rollout em dois tempos do
contrato, e o servidor continua EMITINDO a 1.1, byte a byte o que emitia. Ligar a
1.2 é o tempo 2. Leva junto ao npm o server card e o contrato de saída com forma de
cliente, que estavam em [Unreleased].

### Changed

- **`@sbissoli/mcp-provenance` 0.2.0 → 0.3.0 (contrato v1.2), no tempo 1.** A 0.3.0
  emite a versão 1.1 por padrão (`contractVersion` não é passado ao contexto) e
  só passa a ACEITAR a 1.2 nos schemas publicados: `field_sources` declarada e não
  exigida no bloco concise, e `served_from_cache` declarada e não exigida em cada
  item. Como o schema do bloco é importado do pacote (`CONCISE_BLOCK_JSON_SCHEMA`),
  a mudança chega às 17 tools sozinha; o que muda no `surface.lock.json` e em
  `baselines/surface-stdio-1.16.0.json` é só isso, mais as descrições do bloco e
  do `retrieved_at` (que agora citam a v1.2 e a regra do instante mais antigo). O
  motivo de separar em dois tempos: o conector também guarda o `outputSchema` e
  recusa chave desconhecida, então o schema que aceita a chave nova tem de chegar
  antes da primeira resposta que a carrega. Os `field_sources` do bcb continuam
  calculados como antes.
- **`@sbissoli/mcp-upstream` 0.2.0 → 0.4.0.** Só aditivo para o bcb: a 0.3.0
  acrescentou `retries`/`backoff`/`retryOn` por pedido e `cause` em
  `RetryContext`; a 0.4.0 acrescentou `call.fieldSource(...)` e passou a aceitar
  `@sbissoli/mcp-provenance` `^0.2.0 || ^0.3.0`, o que mantém uma cópia ÚNICA da
  proveniência na árvore (`npm ls`: a do upstream sai `deduped`). Nenhum dos
  recursos novos é usado ainda; a política de rede do servidor não muda.

### Fixed (ferramental)

- **`scripts/dump-surface.mjs --stdio` corrompia caractere acentuado na emenda
  de dois pedaços do stdout.** Decodificava cada pedaço com `chunk.toString()`,
  e um caractere UTF-8 de dois bytes partido entre pedaços virava dois U+FFFD.
  Latente até aqui: com o schema da v1.2 a linha do `tools/list` cresceu e um "ç"
  da descrição de `metodo` em `bcb_comparar` caiu na emenda, corrompendo o
  baseline novo e o `lhm.plugin.json` (gerado a partir do dump).
  `src/lhm-manifest.test.ts` pegou. Agora o stdout é decodificado como fluxo
  (`setEncoding("utf8")`). A superfície servida nunca foi afetada; os baselines
  já commitados foram conferidos e não têm U+FFFD.

### Changed (hospedado)

- **O server card (`/.well-known/mcp/server-card.json`) agora sai do gerador comum
  `@sbissoli/mcp-surface/card`** (0.3.0), no lugar do `worker/src/card.ts` copiado
  entre os servidores. Ganha `serverInfo: { name, version }` (a forma documentada pela
  Smithery; antes `name`/`version` iam soltos na raiz) e `authentication`, derivado da
  seção `semToken` do `surface.lock.json` (`required: false` — o que a borda mediu).
  `worker/tests/server-card.test.ts` prova que o card normalizado tem o mesmo sha256
  da seção `declarada` da trava.

### Testes

- **O contrato de saída tem forma de cliente** (ideia de leitor,
  https://dev.to/arhancanli/comment/3g4i4). `src/output-contract.test.ts` não valida
  mais contra `TOOL_DEFINITIONS` com um validador escolhido por nós. Agora o servidor de
  verdade (`createServer`) é interrogado pelo `Client` do SDK, que faz `tools/list` e
  `tools/call` e reprova o resultado contra o schema **listado**, como a sessão do
  usuário reprovaria. Aqui isso pesa mais que nos irmãos: a validação de saída do
  servidor é permissiva de propósito, então só o cliente pega um schema desonesto.
  Quem faz o circuito é o `@sbissoli/mcp-surface/cliente` 0.2.0, comum aos sete
  servidores.
- Entram controles negativos (resultado quebrado no fio tem de reprovar) e uma
  asserção de cobertura (toda tool publicada com ao menos um caso). Para provar que o
  portão pode falhar, anunciar `tipoBoletim` só como `string` faz o próprio `Client`
  recusar a cotação em USD.

Estes dois itens não mexem na superfície MCP: são testes, dependência de
desenvolvimento e o server card do canal hospedado.

## [1.15.2] - 2026-10-02

Bump PATCH, de documentação e empacotamento: a página do pacote no npm exibia o
README em **português** (`README.pt-BR.md`) no lugar do inglês. O npm empacota
SEMPRE todo `README*` da raiz, ignorando o campo `files` (a negação
`!README.pt-BR.md` foi testada e não funciona), e entre os dois o registro
escolheu o traduzido. Leva junto ao npm a telemetria do canal hospedado e a
trava de CI que estavam em [Unreleased]: nenhuma tool, parâmetro, campo ou
mensagem muda, e a superfície publicada é idêntica à da 1.15.0 — agora isso é
afirmado por teste, não por disciplina (`surface.lock.json`).

### Fixed (empacotamento)

- **O par em português passa a se chamar `LEIA-ME.md`**, fora do padrão
  `README*`: o tarball leva só o `README.md`. O link do README em inglês e os
  testes que leem o par (`src/contagem-nos-textos.test.ts`,
  `src/catalogo-curado.test.ts`) apontam para o nome novo.
- Teste novo `src/pacote-npm-readme.test.ts`: roda `npm pack --dry-run` e exige
  exatamente um README no pacote, o `README.md` (falha no layout antigo).

### Added

- **Impressão digital da superfície: mudou sem subir a versão = build vermelho
  e deploy recusado.** `surface.lock.json` guarda o sha256 da superfície
  declarada — `initialize` (instructions, capabilities, identidade sem a
  versão) + `tools/list` + `resources/list` + `resources/templates/list` +
  `prompts/list` — e, numa segunda seção, QUAIS MÉTODOS RESPONDEM SEM TOKEN em
  cada rota MCP, com e sem `API_KEY` (comportamento que nenhuma listagem
  mostra). Cada seção guarda a versão em que foi travada; divergiu e a versão é
  a mesma, `src/surface-lock.test.ts` e `worker/tests/surface-lock.test.ts`
  ficam vermelhos, e `npm run surface:lock` se recusa a regravar. O
  `deploy-worker.yml` passou a rodar as duas suítes ANTES do wrangler (até aqui
  só checava tipos) e termina conferindo o endpoint no ar contra a trava
  (`scripts/surface-lock.mjs --verificar`); o `publish.yml` roda os testes
  antes do npm. `scripts/replay-surface.mjs` refaz o histórico: cada versão
  publicada no npm contra a anterior e o ar contra a versão que o `/status`
  declara (`docs/replay-superficie-*.md`). Proposta de um leitor (dev.to, 3g5m4 e
  3g607).
- **A trava passou a morar no pacote comum `@sbissoli/mcp-surface`**, extraído
  deste molde para os sete servidores (`src/surface.ts`, `src/surface-lock.ts`
  e os dois scripts saíram; `npm run surface:lock` e o passo final do deploy
  usam a CLI `mcp-surface`). A normalização é a mesma byte a byte: o
  `surface.lock.json` travado antes da migração confere sem ser regravado.

### Fixed

- **Timeout da origem era gravado como erro de classe `outro`.** Medido em
  28/09/2026: 5 de 7 erros de uso do `bcb_serie_valores` em 28 dias caíam em
  `outro`, e os Workers Logs mostraram 8 de 8 com "Falha após 2 tentativas: a
  origem não respondeu dentro do prazo de 10s". O tipo da falha
  (`UpstreamError.kind`) morria na tradução para `Error` genérico e no `catch`
  de cada handler, e a telemetria só via a frase. Agora a classe nasce com o
  erro (`ErroDaOrigem`, `ErroHttpBcb`, `ErroSerieInexistente`), viaja ao lado
  do texto numa chave-símbolo que não é serializada, e o hook a lê antes da
  frase. Timeout, rede, 429, 5xx e 4xx ≠ 404 → `fonte`; 404 e série
  inexistente → `nao_encontrado` (a inexistente caía em `contrato`, que a
  saúde do painel exclui). Gate em `src/classe-do-erro.test.ts`.

## [1.15.1] - 2026-09-27

Bump PATCH: corrige o resultado de `bcb_buscar_serie` para termos com hífen. Nenhuma
tool, parâmetro ou campo muda.

### Fixed

- **`bcb_buscar_serie("IGP-M")` devolvia zero** — e "IGP" achava a 189. Medido em
  27/09/2026 pelo `--dry` do runner de sessão longa. Causa: o texto trocava `-` por
  espaço antes de casar e a consulta não, então "igp-m" ficava um padrão só, que
  não começa palavra nenhuma num texto onde o hífen separa. A correção mora no
  `@sbissoli/mcp-search` 0.7.0 (hífen é espaço nos DOIS lados; a palavra composta
  da consulta vira frase), e a normalização local do texto saiu: um só funil para
  consulta e texto. "IGP-M" → 189 (só ela, não IGP-DI/IGP-10); "IPCA-15" → 7478;
  "IPC-Fipe" → 193. Gate em `src/catalog.test.ts`.

### Changed

- `@sbissoli/mcp-search` ^0.6.0 → ^0.7.0.

## [1.15.0] - 2026-09-27

Bump MINOR: a superfície publicada muda — o bloco de proveniência de TODAS as
17 tools ganha a chave `retrieval` (contrato v1.1), e o `outputSchema` anuncia
isso. Nenhuma tool, nenhum parâmetro e nenhum campo de dado mudam. A 1.14.2
está publicada no npm, então esta entrada cobre só o que entrou depois dela.

### Added

- **Diagnóstico de origem no bloco de proveniência (`retrieval`, contrato
  v1.1).** Toda resposta de sucesso passa a dizer COMO o dado foi obtido:
  `{ requests, attempts, anomalies: [{ kind, count }], unstable }` — quantas
  idas à origem compuseram a resposta, quantas tentativas somadas, quais
  anomalias (`timeout`, `network`, `http_4xx`, `http_5xx`, `rate_limited`,
  `malformed_body`) e se a obtenção foi instável. É **medição real** do coletor
  da chamada, nunca um `{1, 1}` inventado; sai `null` onde não há o que medir
  (catálogo curado, resposta servida só do cache de 24 h do índice do portal).
  Motivação: sem o campo, um sucesso obtido na terceira tentativa depois de
  duas páginas HTML é indistinguível de um sucesso limpo, e o agente responde
  com a mesma certeza aos dois. Ideia vinda de um leitor do artigo no dev.to
  (26/09/2026). Decisão presa por teste: **toda tentativa falha conta**,
  superada ou final — inclusive o 406 que dispara o fatiamento de janela e a
  sonda `ultimos/20` que falha antes de a janela responder —, porque uma
  resposta composta por fatias porque a primeira ida foi recusada não é uma
  obtenção limpa.

### Changed

- **A ida à origem passa ao fetch comum do portfólio, `@sbissoli/mcp-upstream`
  0.2.0** (retry com backoff e `Retry-After`, timeout por tentativa, orçamento
  total por ida e a contagem acima). O pacote classifica; o servidor decide —
  e o que era do servidor continua nele, preso por `src/shared.fetch.test.ts`:
  3 tentativas/30 s no stdio e 2/10 s no Worker; **6 s por tentativa no pedido
  pequeno** (`ultimos/N`), agora como `timeoutMs` por requisição dentro do mesmo
  coletor (o pacote ganhou essa opção na 0.2.0 exatamente para isto); backoff
  1 s, 2 s; 404 e 4xx determinísticos, sem repetição (o 406 volta rápido com o
  status, para o fatiamento); e a página HTML em 200 com as DUAS causas
  separadas pela forma da URL e resolvidas por repetição (medições de 13/08 e
  24/09/2026, série 432). O coletor por chamada continua isolado por
  `AsyncLocalStorage` — agora é o `UpstreamCall` do pacote, aberto no
  `dispatchTool`.
- **O schema do bloco de proveniência é importado do `@sbissoli/mcp-provenance`
  0.2.0 (`CONCISE_BLOCK_JSON_SCHEMA`), não mais transcrito à mão.** Achado
  medido em 26/09/2026 nos sete servidores: a transcrição, fechada pelo
  `sealDeep` com `additionalProperties: false`, fazia o SDK — que valida
  `structuredContent` em runtime — recusar TODA chamada de tool ("must NOT have
  additional properties") assim que a lib passasse a emitir a chave nova. O
  gate novo em `src/provenance.test.ts` prende o `outputSchema` ao schema do
  pacote e a ordem das chaves do bloco à do contrato. Baseline da superfície:
  `baselines/surface-stdio-1.15.0.json` (diferença contra a 1.11.0: só o bloco
  `provenance` das 17 tools; resources e prompts idênticos).
- Mensagens de erro do caminho de rede: a contagem passa a ser a real
  (`Falha após N tentativas`, N o que foi feito, não o teto), o timeout diz o
  prazo em segundos em vez de *"The operation was aborted"*, e a falha de rede
  traz a causa. As frases que os clientes casam (`Série não encontrada…`,
  `Falha após`, `INEXISTENTE`, o status numérico do 5xx) não mudam.

### Fixed

- **HTTP 429 passa a repetir, honrando `Retry-After`.** Antes caía na regra do
  4xx ("determinístico, não repete") e a chamada morria na primeira resposta
  de limitação de taxa. Colateral nomeado pelo dono ao aprovar o fetch comum.

## [1.14.2] - 2026-09-26

Bump PATCH: nenhuma tool, nenhum esquema e nenhuma resposta mudam. A tag leva o
master inteiro, então esta entrada cobre tudo desde a 1.14.1 publicada — dois
PRs que entraram sem versão e dois metadados de descoberta.

### Added

- **`funding` no `package.json`** apontando para o GitHub Sponsors. O README
  pedia apoio desde a 1.9 e o npm não anunciava, porque só lê o campo do
  manifesto publicado (`npm fund`, ficha do pacote). Achado da medição da fase
  de SEO do roadmap de divulgação, em 26/09/2026.
- **Badge do mcpindex (`drift-monitored`)** nos dois READMEs. O claim no
  mcpindex.ai estava feito desde 02/09/2026 e o selo respondia vivo sem estar
  em lugar nenhum onde o diretório é descoberto.

### Fixed

- **A recusa de esquema deixa de ser invisível na telemetria do Worker (#37).**
  A reconciliação entre o hook de tools e a camada HTTP era por STATUS e
  supunha que 200 implica hook gravado; a recusa de esquema é respondida pelo
  validador antes do handler, então a chamada não era contada nem como chamada
  nem como erro. Medido em produção em 24/09/2026, os três em HTTP 200: recusa
  de esquema, ferramenta inexistente (-32602) e método inexistente (-32601).
  A reconciliação passa a ser por NOME contra o recibo do hook e o desfecho sai
  do envelope JSON-RPC casado por `id`. A parte que toca este pacote:
  `classeDoErroRpc` entra em `src/call-shape.ts`, na raiz, ao lado da guarda
  de vocabulário — o Worker importa de `dist/` para não haver segunda cópia.
  Mesmo defeito e mesmo conserto do ilo-mcp-server (PR #19).

### Changed

- **O manifesto do LobeHub (`lhm.plugin.json`) passa a ser preso à superfície
  servida (#38).** Medido em 25/09/2026: a ficha no LobeHub estava na 1.11.0
  com o npm em 1.14.1, e o manifesto commitado tinha descrições e esquemas
  anteriores ao vocabulário de 22/09. `scripts/gen-lhm-manifest.mjs`
  (`npm run manifest:lhm`) o regenera e `src/lhm-manifest.test.ts` compara o
  arquivo com `tools/list`, `resources/list` e `prompts/list` do servidor real
  e a identidade com `server.json` e `package.json` — manifesto velho reprova
  antes do release.

## [1.14.1] - 2026-09-24

Bump PATCH: nenhuma tool, nenhum esquema e nenhuma resposta de sucesso mudam —
só o tempo e a frase do caminho de erro. A tag leva o master inteiro, e a
**1.13.0 e a 1.14.0 foram numeradas no `package.json` e nunca viraram release** —
quem estiver na 1.12.1 do npm recebe as três entradas abaixo de uma vez.

### Fixed

- **Código de série errado custava ~25 s de espera e uma mensagem que culpava a
  origem — e a defesa que existia negava séries que EXISTEM.** Dois achados de
  24/09/2026 (item `mcp:ausencia-com-200` do portfólio), o segundo mais grave
  que o primeiro.

  **O que foi medido.** `/dados/ultimos/1` de 15 séries reais (432, 433, 11,
  12, 13521, 7000, 189, 188, 4390, 20539, 24363, 21619, 1178, 28763, 25239)
  responde entre **0,18 s e 0,41 s**. Código inexistente (99999, 99999999,
  999999999) responde `200 text/html` com a página de "requisição inválida" —
  mas depois de **~30,2 s**. Os dois orçamentos do servidor (30 s no stdio,
  10 s no Worker) abortam antes disso, então a defesa que LÊ essa página nunca
  chegava a rodar: quem errava um dígito esperava duas tentativas inteiras para
  receber *"Falha após 2 tentativas: The operation was aborted"*, uma frase que
  responsabiliza o Banco Central por um erro de digitação.

  **O achado que derruba a premissa anterior.** A mesma página HTML, com os
  mesmos ~30 s, sai para série que EXISTE: medido na **432 (meta Selic)**, 3
  páginas em 9 chamadas numa janela de poucos minutos e, logo depois, 20
  chamadas seguidas devolvendo JSON em ≤ 0,4 s. A página não prova
  inexistência — prova que *aquela tentativa* não trouxe dado. Desde 13/08/2026
  o código a tratava como veredito ("determinístico como um 4xx", sem repetir),
  então bastava a origem soluçar para o servidor afirmar que a meta Selic não
  existe.

  **O conserto, em duas partes.** (1) O pedido pequeno (`/dados/ultimos/N`, no
  máximo 20 observações) ganha orçamento próprio de **6 s** — ~15× a resposta
  real mais lenta já medida —, o que corta o silêncio de 30 s sem encostar nas
  consultas de janela longa, que continuam com 10 s/30 s. (2) A suspeita de
  inexistência (página HTML **ou** aborto, que são o mesmo fato visto de dois
  lados) passa a ser **resolvida por repetição**, não por veredito na primeira
  tentativa: código que não existe falha em todas; série boa volta na seguinte
  em décimos de segundo.

  **Medido depois, ao vivo, pelo orçamento do Worker:** código inexistente →
  `ErroSerieInexistente` em **13,0 s** (era ~25 s, com a mensagem errada);
  432 → **0,2 s**; 433 → 0,1 s; 7000 → 0,4 s. A mensagem final nomeia a causa
  provável com o número que a sustenta E a alternativa (origem indisponível),
  porque queda de rede termina igual — afirmar inexistência sozinha trocaria um
  erro alto por um plausível.

  **Descartado, com medição:** pré-validar o código contra o catálogo do portal
  (CKAN) antes de ir à rede, que era a hipótese registrada no item. O
  `package_list` traz 4.261 datasets, 3.577 nomeados por código — e **10 de 20
  códigos válidos conhecidos estão FORA dele**, inclusive o 433 (IPCA) e o
  7000. Validar ali recusaria série boa: um defeito pior que o consertado.

  Sem mudança de superfície: nenhuma tool, nenhum esquema, nenhuma resposta de
  sucesso muda.

## [1.14.0] - 2026-09-23

Esta versão carrega tudo o que entrou desde a 1.12.1: a 1.13.0 foi numerada no
`package.json` e nunca publicada, e a tag leva o master inteiro.

### Added
- **Classe `defeito` na telemetria, e `classifyThrown()`.** `classifyError`
  classifica pela MENSAGEM, e a frase de uma exceção de runtime não casa com
  padrão nenhum do vocabulário: um `TypeError` ia para `outro`, a classe que a
  própria definição do tipo descreve como alarme — *se esta classe crescer, é
  sinal de que falta uma classe*. O sinal honesto é o TIPO do erro (`TypeError`,
  `RangeError`, `ReferenceError`, `SyntaxError` são bug NOSSO, não condição da
  fonte); caçar por texto fossilizaria a mensagem do V8, que muda entre versões
  de Node. `classifyThrown(error)` entra só no `catch`, onde o objeto do erro
  existe. **`classifyError` fica INTACTA** — é ela que recebe mensagem,
  inclusive no contrato do `@sbissoli/mcp-search` —, então nenhum consumidor
  dela muda. Sem mudança de superfície: nenhuma tool, nenhum esquema e nenhuma
  resposta mudam. Conserto nascido no `ibge-br-mcp` 5.1.2 e portado igual aos
  cinco servidores irmãos.

### Fixed
- **A busca casava o MIOLO de uma palavra (1.13.0, não publicada).** Defeito da
  mecânica compartilhada, consertado em `@sbissoli/mcp-search` 0.6.0: a
  fronteira passa a valer no INÍCIO da palavra. A classe foi medida nos irmãos —
  na CID-10 `convulsao` caía de 41 para 6 porque 35 eram ANTIconvulsivantes; na
  CNAE `moveis` caía de 30 para 17 porque 13 eram AUTOmoveis. Aqui o catálogo
  vem do CKAN em tempo de execução e a adoção não se mede do mesmo jeito; o que
  se sabe é que a mudança só REMOVE casamento de miolo.

### Changed
- `publish.yml`: a janela de espera até o npm expor a versão sobe de 100 s para
  10 min, antes do passo do MCP Registry.
- Grupos de dependências menores e de correção (worker e devDependencies).

## [1.12.1] - 2026-09-16

### Changed
- **A mecânica do vocabulário da pergunta sobe para `@sbissoli/mcp-search` 0.5.0.**
  `src/vocabulario.ts` fica só com a tabela medida e os nomes de sempre (em
  português); frases, stopwords, singular, nota e ponta inversa vêm de
  `createVocabulary` (locale `pt-BR`, fonte "o BCB"). Cinco servidores
  carregavam a mesma receita em cópia — regra da Fase 0. Sem mudança de
  comportamento nem de superfície: os 20 testes de `src/vocabulario.test.ts`
  passam iguais.

## [1.12.0] - 2026-09-16

### Fixed
- **`bcb_buscar_serie` devolvia ZERO quando a palavra do usuário não era a
  do BCB.** A busca casa os termos, em AND e sem acento, contra o nome e a
  categoria do catálogo curado (135 séries) e o slug do dataset no Portal de
  Dados Abertos (3.579 séries por código); quem perguntava com a palavra de
  todo dia recebia zero, calado. Medido nas duas camadas em 16/09/2026
  (curado / portal): `déficit`/`superávit` **0 / 0** × resultado primário
  1 / 26 e resultado nominal 0 / 22; `calote` 0 / 0 × inadimplência 6 / 484;
  `juros básicos` 0 / 0 × Selic 5 / 7; `desemprego` 0 / 0 × desocupação
  1 / 0; `arrecadação` 0 / 0 × receita 2 / 8; `gasto` 0 / 0 × despesa 0 / 8;
  `investimento estrangeiro` 0 / 0 × investimento direto 1 / 12; `conta
  corrente` 0 / 0 × transações correntes 1 / 5. A mesma classe consertada no
  ilo (0.6.0), uis (0.3.0), ibge (5.1.0) e medical (1.12.0).

  Conserto em `src/vocabulario.ts`: stopwords do pt-BR fora do AND, plural
  sem fabricar caco, frases da tabela ("conta corrente", "juros básicos")
  viram UM termo antes da quebra em palavras, e cada termo vira um OR das
  grafias do BCB a partir de uma tabela só de par **medido** (o slug do portal
  tem o "-" trocado por espaço para a frase casar). A tradução é **dita**
  (`notasVocabulario`), `sugestao` do zero diz o vocabulário do BCB, e o
  acervo de `search` (Deep Research) recebe a palavra perguntada como keyword
  da série cujo nome traz a palavra da fonte — nas duas camadas. O que o BCB
  não publica por esses nomes fica de fora (salário mínimo, ibovespa,
  bitcoin, meta de inflação — a série da meta não está em nenhuma das
  camadas), e empréstimo não é mapeado para crédito de propósito (o portal já
  responde por ele com 45 séries; o mapeamento as afogaria em 2 mil). Rodado
  sobre as duas camadas reais pelo código construído: déficit 0 / 0 → 1 / 47,
  calote 0 / 0 → 6 / 478, juros básicos 0 / 0 → 5 / 2, investimento
  estrangeiro 0 / 0 → 1 / 11; ibovespa e salário mínimo seguem em 0 / 0.
  20 testes novos em `src/vocabulario.test.ts`, com a curadoria real e slugs
  reais do portal. **Mudança de superfície:** a descrição de
  `termo` diz a regra nova; o `outputSchema` ganha `notasVocabulario`
  (opcional). Baseline `surface-stdio-1.12.0.json` capturado.

### Added
Levado pelo `main` sem publicar desde a 1.11.0 (datas do git):
- Rota privada do dono, para o uso próprio não virar adoção na telemetria; o
  smoke de produção fala por ela (11/09/2026). Auditoria semanal do mcpscore
  (11/09). Telemetria grava os métodos de protocolo e o id de sessão e nome do
  cliente, blobs 9 e 10 (16/09). `@sbissoli/mcp-stats` 0.3.0: o vazio deixa
  de virar zero (14/09).

## [1.11.0] - 2026-09-03

`search` e `fetch`: o contrato Deep Research da OpenAI, sobre o acervo de séries
do servidor. Sem as duas o Deep Research do ChatGPT (e o Company Knowledge, e os
workflows de pesquisa da API Responses) não usa o servidor — conectar no chat e
listar no diretório nunca dependeram delas. 15 → 17 tools; nenhuma das 15
mudou um byte (conferido tool a tool contra a superfície anterior).

### Added

- **`search`** — busca no acervo de séries (o catálogo curado + o índice do
  Portal de Dados Abertos, o mesmo de `bcb_buscar_serie`, com o ranking do
  `@sbissoli/mcp-search`) e devolve `{ id, title, url }`, id `sgs:<código>`,
  até 10 resultados. A `url` é a página do dataset no portal quando a série
  tem uma; as 53 curadas sem dataset citam a consulta pública do SGS às últimas
  10 observações (`ultimos/10`) — o SGS não tem página por série, e a consulta
  sem janela responde 406 nas diárias longas (1, 11, 12 medidas em 03/09).
- **`fetch`** — `bcb_serie_metadados` renderizado como documento Markdown
  (nome, categoria, periodicidade, unidade, último valor, página), com a
  proveniência dele (SGS + catálogo curado). Id fora do acervo é erro de tool
  sem tocar a rede.
- Os nomes são fixados pela OpenAI: são a única exceção ao prefixo `bcb_`, por
  allowlist explícita (`DEEP_RESEARCH_TOOLS`) nos testes de prefixo e no
  smoke. As duas carregam o canal de proveniência multi-bloco como as três
  irmãs (`TOOLS_MULTI_PROVENIENCIA`) e o `retrieved_at` do coletor de extração
  — servidas do cache do índice, reportam o instante do fetch original.
- Desenho: a fábrica do pacote é apontada para um coletor; as definições entram
  em `TOOL_DEFINITIONS` com os schemas do contrato em JSON Schema
  (`contractJsonSchemas`, derivados uma vez no pacote — este servidor não deriva
  schema de zod no fio) e o `dispatchTool` as despacha por `case`, então
  registro, validação de entrada, telemetria e o laço do Worker cobrem as duas
  sem caso especial. `@sbissoli/mcp-search` 0.3.0 é dependência nova.
- Seção "ChatGPT (Deep Research)" nos dois READMEs; cluster `dr-` nas fixtures
  do eval (44); `src/deep-research.test.ts`.

### Changed

- `scripts/smoke-mcp.mjs` deriva a contagem de tools do baseline
  `surface-stdio-<versão>.json` mais recente em vez de pinar um literal, e
  exercita `search` → `fetch` e o id desconhecido contra o endpoint.
- O guarda de contagens nos textos (`contagem-nos-textos.test.ts`) passa a
  vigiar `worker/src/config.ts` — ponto cego que ainda dizia "15 ferramentas" na
  landing do Worker.
- Baseline `baselines/surface-stdio-1.11.0.json` (17 tools).

## [1.10.1] - 2026-08-30

Manutenção de dependências e de CI. Nada muda para quem usa o servidor: nenhuma
tool, nenhum schema e nenhuma resposta foram tocados.

### Changed

- **TypeScript 7.0.2** na raiz e no `worker/`, que tinha pino próprio e
  compilava com 5.9.3 enquanto a raiz já estava na 6.0.3 — gate auditando com
  compilador velho sem avisar.
- `agents` 0.20.1 -> 0.22.0 no `worker/`, com a invariante de cópia única do SDK
  conferida depois de `npm ci`: `worker/node_modules/@modelcontextprotocol` não
  existe, tudo resolve do pacote pai.
- `vitest`, `tsx`, `wrangler` e `@cloudflare/workers-types` na última estável.

### CI

- O `dependabot.yml` passa a vigiar o `worker/`, que tem `package.json` e
  lockfile próprios e era invisível para ele — foi por isso que as dependências
  de lá acumularam atraso.
- Actions agrupadas incluindo major, num PR por semana: action de CI é
  infraestrutura de teste e o próprio CI é o teste dela. Sem grupo, cada uma
  virava PR individual e envelhecia — o PR #8 chegou a cobrir só um workflow e
  deixou seis ocorrências em v4.
- `checkout` e `setup-node` em v7 em todos os workflows.

## [1.10.0] - 2026-08-30

Fecha os seis achados de conformidade de protocolo do roadmap técnico, medidos
pelo `mcpscore` (auditor determinístico que conecta como cliente MCP real).
Stdio de **133/148 (89,9%) para 146/148 (98,6%)**; os 2 pontos restantes são
limite do SDK, não deste repositório — ver o cabeçalho de
`.github/workflows/mcpscore.yml`.

### Added

- **`serverInfo` completo, e igual nos dois transportes**: `title`, `icons`,
  `websiteUrl` e `instructions` passam a ser anunciados no handshake. Novo
  `src/identity.ts` é a fonte única; `src/serverinfo-sync.test.ts` o prende ao
  `server.json` e ao `package.json`, e o `icon-sync.test.ts` já prendia o
  `server.json` aos bytes do PNG servido — a cadeia inteira deriva de algo
  verificável.
- **Títulos de exibição** em todas as 15 tools, 3 resources e 3 prompts. O das
  tools é promovido do `annotations.title` que cada uma já declarava, para os
  dois nunca poderem divergir.
- **Cursor de paginação inválido vira `-32602`** (`src/pagination.ts`), nos
  quatro métodos de lista e nos dois transportes. Os handlers do SDK ignoram
  `params.cursor` e devolvem a lista inteira, inclusive para um cursor que este
  servidor nunca emitiu; a spec pede a recusa. `src/pagination.test.ts` prende
  também a PREMISSA (nenhuma lista pagina) — no dia em que alguma paginar, o
  teste quebra junto.
- **`server/discover` anuncia todas as revisões atendidas** (`src/discover.ts`),
  e não só as modernas: o servidor negocia `2025-11-25` pelo handshake legado e
  o anúncio omitia justamente essa. O patch falha ALTO se o SDK mudar de forma,
  em vez de deixar de aplicar em silêncio.

### Changed

- **Um único ponto de construção do servidor.** O Worker chamava seu próprio
  `new McpServer(...)`; agora delega ao `createServer` do pacote. Era essa
  duplicação que fazia o `websiteUrl` ser anunciado só no HTTP — e apontando
  para o repositório, enquanto o `server.json` publicava a landing.
- `websiteUrl` e `homepage` do `package.json` convergem para
  `https://bcb.sidneybissoli.com`, a mesma URL do `server.json`.
- **O tamanho do catálogo curado deixa de ser escrito à mão.** As quatro
  descrições publicadas e o resource passam a derivá-lo do próprio array; o que
  não dá para derivar (os READMEs) ganhou gate em
  `src/catalogo-curado.test.ts`.
- `@types/node` 20 → 26 e TypeScript 5.9 → 6.0.3, convergindo com o
  medical-terminologies-mcp. O TS 6 deixou de incluir sozinho o que está em
  `node_modules/@types`, então o `tsconfig.json` passa a declarar
  `"types": ["node"]`.
- O job remoto do `mcpscore.yml` passa a ser disparado pelo TÉRMINO do deploy,
  não pelo push: os dois corriam em paralelo e a auditoria media o código
  anterior. Piso do stdio sobe de 89 para 98.

### Fixed

- Os READMEs diziam **57** séries de procedência `medido`; são **53** desde que
  as 4 séries FGV descontinuadas saíram, em 23/08/2026. O número tinha ficado
  para trás sem produzir erro em lugar nenhum — foi o gate novo que o pegou.
- A descrição da landing dizia "8 ferramentas" desde antes das tools de Focus e
  câmbio; são 15.

## [1.9.5] - 2026-08-29

### Changed

- O ícone passa a ser servido pelo PRÓPRIO domínio: nova rota pública
  `GET /icon.png` no Worker e `icons[0].src` do `server.json` apontando para
  `https://bcb.sidneybissoli.com/icon.png`. Antes apontava para
  `raw.githubusercontent.com`, que funciona mas põe host de terceiro no caminho
  de todo diretório que renderiza a ficha — e o schema do MCP recomenda
  explicitamente o mesmo domínio do servidor. É o arranjo que o
  senado-br-mcp-cloudflare já usava.

### Added

- `src/icon-sync.test.ts` — gate contra deriva do ícone: bytes do ativo × base64
  embutido no Worker, URL do manifesto × rota que o código serve, e `mimeType`/
  `sizes` conferidos contra o cabeçalho IHDR real do PNG.

## [1.9.4] - 2026-08-29

### Added

- `icons` no `server.json`: silhueta/efígie em PNG servida do próprio
  repositório (`assets/icon.png`). O Quality Score do mcpindex.ai dá 5 pontos
  de completeness por ícone declarado, e sem o campo o servidor parava em
  95/100 — medido em 29/08/2026. Versão publicada é imutável no MCP Registry
  (`cannot publish duplicate version`), então metadado novo só chega por
  release.

### Fixed

- Um teste do worker marcado como "sem rede" buscava o portal do BCB e
  derrubava o CI.

## [1.9.3] - 2026-08-27

### Fixed

- O smoke pós-deploy quebrou na remoção acima porque pinava a contagem do
  catálogo num literal (`=== 139`); agora ele deriva a contagem esperada do
  catálogo compilado (`dist/tools.js`) — comparar produção × fonte é a deriva
  que o smoke existe para pegar, e número fixo não mede isso. Na mesma
  varredura: o nome da fonte `CATALOGO_CURADO` na proveniência perdeu a
  contagem fossilizada (dizia "139 séries" em produção), o notice passou a
  registrar 82 `portal` + 53 `medido` e a remoção das FGV, e as menções a
  "139" em README/README.pt-BR/CLAUDE/NOTICE/PRIVACY/package.json/
  lhm.plugin.json foram atualizadas para 135.

### Removed

- Séries 7448 (IGP-M 1ª prévia), 7449 (IGP-M 2ª prévia), 17679 (IPC-3i) e
  17680 (IPC-C1) saíram do catálogo curado: a FGV parou de alimentar o SGS
  (últimos pontos entre 2025-03 e 2025-07). Detectadas pelo novo contrato de
  vitalidade. O catálogo passa de 139 para 135 séries (superfície: apenas os
  textos de descrição/resource que citavam a contagem).

### Added

- `src/sgs-contract.integration.test.ts` — contrato de vitalidade/cadência do
  catálogo curado contra a API real (idade do último ponto vs. periodicidade
  declarada; gate `INTEGRATION_TESTS`), com workflow semanal
  `.github/workflows/integration.yml`. O SGS não tem endpoint de metadados
  com nome, então a metade "nome certo" segue sendo a verificação manual
  documentada em `bcb/docs/06`.

## [1.9.2] - 2026-08-15

Text only — no schema or number changes.

### Changed
- The `derivacao.nota` of compounded savings-account series (25, 195) now
  anchors the day-1 convention to the BCB's own **monthly** savings series 7828,
  which reproduces the same figure (7.03% for 2024), and warns that the
  effective yield depends on the deposit's anniversary day (6.95%–7.14% across
  days in 2024), so differences of that order against other sources are a
  convention, not an error.

## [1.9.1] - 2026-08-15

Extends the 1.9.0 rule to the four **rate-per-period** series of the catalog,
which had been left out on purpose and are now included by decision: Selic and
CDI accumulated in the month (4390, 4391) and savings-account yield (25, 195).
On these, the level arithmetic reported the change *of the rate* — Selic 2024
came out as −4% (0.93 against 0.97) — instead of what the rate accumulated. No
schema change; the `metodo` field and the null `diferencaAbsoluta` already exist.

### Fixed
- **4390/4391 compound like the price indices**: Selic 2024 now answers +10.89%.
- **25/195 compound one observation per month.** Measured at the source: these
  series publish, *every day*, the yield of a deposit made that day until its
  next anniversary (`data` → `dataFim`, 30 days) — January 2024 alone has 28
  observations, all monthly rates. Compounding the raw observations would stack
  ~28 months per month; the tool takes the first observation of each month (a
  deposit at the start of the month, rolled over at each anniversary) and
  compounds those. Savings 2024 answers +7.03% from 336 daily observations, and
  `derivacao.nota` states the sampling and how many months were compounded.
- `bcb_comparar` follows the same rule.

### Tests
- 275 in the package (+2) and 23 in the worker; the pinned set of compounded
  series is now 28.

## [1.9.0] - 2026-08-15

**Correctness fix, found in production by the paid tool-selection eval of
2026-08-14.** `bcb_variacao` computed `(last − first) / first` on the *level* of
every series. That is right for a level series (dollar, Selic, debt) and
meaningless for a series that *is already* a period-on-period rate: for the
monthly IPCA it compared January's rate with December's and published
**+23.81% for 2024, when the accumulated inflation was 4.83%** (the BCB's own
12-month series 13522 confirms), and **+252.38% for the IGP-M in 2023, when the
index fell 3.18%** — wrong sign, absurd magnitude, no warning. `bcb_comparar`
ranked by the same arithmetic and inherited the defect.

Minor bump because the output gains a field; nothing was removed.

### Fixed
- **`bcb_variacao` on rate series now returns the compounded accumulation**
  `(Π(1 + vᵢ/100) − 1) × 100` over all observations — the same index
  reconstruction `bcb_deflacionar` already used, verified against series 13522
  with a maximum error of 0.0052 pp. IPCA 2024 now answers +4.83%; IGP-M 2023
  answers −3.86% (from the monthly rates as published).
- **`bcb_comparar` applies the same per-series rule**, compounding over the
  *original* observations before any `frequencia` harmonisation, so a ranking
  between IPCA, INPC and IGP-M is a ranking of what each accumulated.
- **Series that are already a rolling accumulation** (IPCA 12-month, 13522) are
  **refused** with guidance — neither the level change nor compounding means
  anything there; the published value *is* the answer. In `bcb_comparar` the
  refusal is isolated per series in `erros`, and the ranking of the others
  proceeds.

### Added
- **`metodo` field** — `analise.metodo` in `bcb_variacao`, and per ranking item
  in `bcb_comparar` — with values `nivel` | `encadeamento`, saying which
  arithmetic was used. `derivacao.nota` and the provenance note change
  accordingly.
- `analise.diferencaAbsoluta` is now `number | null`: **null on compounded
  series**, where the difference between two monthly rates does not apply.

### Detection is partial by construction, and the contract says so
Of the 139 curated series, only 10 carry a portal `unidade` that literally
reads "Variação percentual mensal" (IPCA cores and groups). The headline indices
that triggered the defect (433, 189, 188, 190…) have no portal dataset and are
recognised by their curated *name* ("… - Variação mensal") — 24 series in total,
pinned by test. Everything else, including the thousands of codes outside the
catalog, is treated as a level and the tool description states it, rather than
pretending the detection is complete.

### Tests
- 273 in the package (+11) and 23 in the worker. The characterisation pins for
  the level arithmetic moved from series 433/189 to level series; the
  compounding gets its own pins, including the real twelve months of IPCA 2024
  → 4.8313 and IGP-M 2023 → −3.8643.
- Eval fixtures `stat-01` and `ctrl-01` keep `bcb_variacao` as expected tool —
  their expectation was only wrong in practice while the tool published a
  meaningless number.

## [1.8.0] - 2026-08-13

Every successful response now carries **where the data came from, when it was
actually extracted, and under which licence** — the portfolio's provenance
contract v1.0. Additive: nothing was removed from the tool contract, and the 15
tools, their inputs and their existing output fields are untouched. Measurements
behind the design are in `bcb/docs/07`.

### Added
- **Provenance block on all 15 tools**, in two channels: `provenance` +
  `attribution` inside `structuredContent`, and a `_meta` mirror under
  `br.com.sidneybissoli.bcb/*` (out of band, zero model tokens). Each block names
  the source, the canonical URL that reproduces the query, the data vintage, the
  extraction instant and the licence.
- **`retrieved_at` is the real upstream extraction instant, not "now".** The
  portal index is served from a 24-hour cache, and a search answered from cache
  reports the instant the index was actually fetched — which can be a day old,
  and is the legally relevant date. Claiming "now" there would assert an
  extraction that never happened.
- **One block per provenance, never merged.** `bcb_buscar_serie` and
  `bcb_serie_metadados` separate the BCB from the server's own curated catalogue;
  `bcb_cambio_cotacao` separates BCB-compiled dollar rates from cross-currency
  parities, which come from an information agency (Refinitiv) and are only
  redistributed by the BCB. These three tools publish an array of blocks.
- **`NOTICE.md`** with the ODbL v1.0 obligations, the per-API responsible
  department, the verbatim BCB disclaimer and the third-party parity
  qualification. The Portuguese README now states the data licence too — it
  previously mentioned only the MIT licence of the code, which is a different
  thing.
- **Tool-selection eval** (`src/evals/`): 42 pt-BR fixtures across seven clusters,
  validated offline against the live catalogue inside `npm test`. Not published to
  npm.

### Fixed
- **`bcb_comparar`'s mixed-periodicity warning now decides by the MEASURED
  periodicity**, not by the curated catalogue's label — the same rule
  `bcb_correlacao` already followed. Series 11 is catalogued as monthly and the
  source publishes it every business day; deciding by the label kept the warning
  silent in exactly the case that needed it.

### Changed
- The ODbL licence facts were re-verified against the source on 2026-08-13:
  4,259 of the portal's 4,260 datasets declare `odc-odbl`. The block publishes the
  canonical HTTPS licence URL; the one the portal declares resolves, but only over
  plain HTTP.
- New runtime dependency `@sbissoli/mcp-provenance` (which brings `zod` in
  transitively). The published surface is still hand-written JSON Schema served
  verbatim.

## [1.7.0] - 2026-08-13

The curated catalog was verified against the source, series by series, for the
first time. About half of what could be checked was wrong — not typos, but series
mapped to the wrong name. Full measurement in `bcb/docs/06`.

**No part of the tool contract was removed.** The schema changes are additive
(two optional output fields), and the 15 tools, their inputs and their required
fields are untouched. What changes is data: names, periodicities, and which
series the curated catalog contains.

### Fixed
- **Wrong names, corrected from the source.** 82 of the 169 curated series have a
  dataset on the BCB Open Data Portal, and their names are now **transcribed**
  from it. Among the corrections: **432 and 1178 were swapped** (432 is the Copom
  target — flat at 14.00 between meetings; 1178 is the effective annualised Selic
  — 13.90–14.15 on the same day); **20540 and 20541 had legal entities and
  individuals inverted**; **29033–29038 were advertised as Focus expectations**
  when they are household debt and debt-service ratios; **4513 is net public
  debt**, not gross; **10841–10843 are the durability breakdown**, not consumer
  groups; **25 and 195 are savings-account yields**, not balances.
- **Periodicity is now the measured one, everywhere.** The inherited label was
  wrong in 43 of the 169 entries — series 11 is daily and was labelled monthly;
  the PTAX series 3695/3697/3698 are monthly in the SGS and were labelled daily.
- **`bcb_indicadores_atuais` reported a six-week-old dollar as current.** It read
  series 3698, the *monthly* PTAX (last point 01/07/2026), while the daily series
  already had 12/08/2026. It now reads series 1.
- **The `codigos_principais` resource repeated the same errors** — `selic_meta`
  pointed at the effective rate and `selic_acumulada` at the target, exactly
  inverted; `divida_bruta` pointed at net debt. Rebuilt.
- **A nonexistent series code no longer advises "reduce the period".** The SGS
  does not answer 404 for an unknown code: it answers **HTTP 200 with its
  "invalid request" HTML page**, which is exactly what it answers for an invented
  code. That case is now told apart from the other cause of the same symptom (a
  long daily window cut by time) and reported as *series does not exist*. It is
  also no longer retried — like a 4xx, it is deterministic.

### Added
- **`fonteNome` on every curated entry**, published by `bcb_series_populares` and
  `bcb_buscar_serie`: `portal` when the name is transcribed from the BCB dataset
  (82 series, which also carry `unidade`), `medido` when the series has no
  dataset anywhere — no portal entry, no metadata endpoint, and the legacy SOAP
  facade publishes no names either — so the name is inherited and only the
  periodicity and order of magnitude were verified. Presenting both kinds with
  the same face is what let 21 wrong names survive for versions.
- `src/catalogo-curado.test.ts` pins what the verification established, with the
  arbitrating fact next to each assertion.

### Removed
- **30 series, each with a fact from the source against it.** Four codes the SGS
  does not recognise at all (14, 13523, 21860, 13690); series dead for a decade
  returning zero (10845–10850, stopped in 2014/2015; 7165–7167, stopped in 2009;
  12466–12468, stopped in 05/2023; 7832, stopped in 08/2019); and series whose
  data contradicts the advertised name (7479 returns index levels, not a 12-month
  change; 21637–21640 and 29039–29040 are monthly with magnitudes incompatible
  with an FX quote; 22099, 24370, 28763, 28785, 4538 and 4539 likewise).
- The catalog therefore holds **139 series**, all verified.

## [1.6.1] - 2026-08-13

A correctness fix. No surface change: same 15 tools, same schemas, same fields.

### Fixed
- **`bcb_variacao` computed the change backwards on part of the SGS.** The
  `ultimos/N` endpoint does not guarantee chronological order, and measurement
  over the whole curated catalog found **22 of 169 series served newest-first**
  (among them the gross and net public debt, central government revenue and
  expenditure, M1, M4 and the money multiplier). The tool takes `data[0]` as the
  starting value, so on those series it published an inverted sign with
  `dataInicial` *later* than `dataFinal` — series 4513 came back as −7.40% over a
  window in which it rose 8.00%. The failure was silent: a well-formed response
  with a wrong number.
- Same root cause, smaller effect: `bcb_serie_ultimos` listed those series
  newest-first, and `bcb_serie_metadados` reported the *oldest* observation of
  the window as `ultimoValor`.
- Every set of observations coming from the SGS now passes through a single
  ordering step (`ordenarPorData` in `src/series.ts`). Observations whose date
  cannot be parsed keep their relative order and go last, rather than being
  dropped. The date-window path measured ascending in all 151 series checked, but
  it is normalised too — the guarantee is ours now, not the source's.

### Unchanged on purpose
- `maximo`/`minimo`/`media` never depended on order and did not move.
- The chunked path already sorted on merge, so long windows were never affected.

## [1.6.0] - 2026-08-11

Cross-series statistics and inflation adjustment — the half of D2 that the
previous session left open. Both tools were measured against the live API before
any code was written, and the measurement changed the design twice.

### Added
- **`bcb_correlacao`** — pairwise correlation of 2 to 5 series over the same
  window. `metodo` picks Pearson (linear, on the values) or Spearman (monotonic,
  on average ranks — the right one when a series sits on plateaus, like the Selic
  target between Copom meetings). `base` picks levels or period-over-period
  change; the tool says, in its own derivation note, that correlating the *levels*
  of two trending series is high by construction. Every pair reports the
  coefficient, the number of pairs actually used and how many dates were dropped.
  A coefficient that cannot be computed comes back as `null` with a reason —
  never 0, which would claim a measured absence of relationship.
- **`bcb_deflacionar`** — a nominal series restated in constant currency, by IPCA
  (default), INPC or IGP-M, with `mesBase` choosing the reference month (default:
  the last month the index published, i.e. "in today's money"). The response puts
  the nominal change next to the real one, which is the whole point: the minimum
  wage is up 938% in current reais since 2000 and 134% in purchasing power.
- **Correlation in `@sbissoli/mcp-stats` 0.2.0.** The maths went into the shared
  engine, not here, so the `motor` field this server already publishes stays
  truthful.

### Changed
- **Mixed periodicities are now REFUSED by `bcb_correlacao`**, not merely flagged
  as they are in `bcb_comparar`. Measured against the source: joining a daily
  series to a monthly one by date matches about 7 dates in 12 per year — the 1st
  of each month that falls on a business day. Not zero, which would be obvious;
  seven, which yields a healthy-looking coefficient computed over a handful of
  points. The error names `frequencia` as the way out.
- **Grid compatibility is decided by the MEASURED periodicity**, from the spacing
  of the dates the source returned, not by the curated catalogue's label. Series
  11 is catalogued as monthly and the source publishes it every business day; the
  label would have refused a perfectly valid correlation.
- **Concurrency budget for multi-series fetches**, shared across the series
  requested. What overruns the hosted transport's 10 s timeout is queue *depth*,
  not request count: at one request per series, two daily series over 10 years
  took 10.7 s and five took 10.4 s. Ten in flight, split across the series, brings
  the worst case to ~8.8 s while staying inside the ≤5 req/s parsimony the project
  adopted (each slice lasts ~2.6 s, so ten at once is ~3.8 req/s).

## [1.5.0] - 2026-08-11

The SGS limits, handled. Three of them were measured against the live API before
any code was written, and two turned out to be **defects that had always been
there**: `quantidade`/`periodos` above 20 never worked, and the per-series
metadata endpoint does not exist at all.

### Added
- **Automatic window chunking for daily series.** The BCB API caps a date window
  at 10 years for daily series (HTTP **406**) and refuses an open window
  altogether. Requests are now sliced into windows of up to 3 years, fetched with
  bounded concurrency and merged in date order, with no duplicate at the seams.
  The response reports it in `chunking`. The slice is 3 years rather than the
  allowed 10 because a 10-year daily window costs 10–20 s at the origin and can be
  cut off around 30 s — a window the API *accepts* would not complete over the
  hosted transport, whose timeout is 10 s.
- **Declared window instead of an error** when the period is left open on a daily
  series: the server applies the widest window the source itself allows and says
  what it did, and how to ask for another period, in `janelaAplicada`.
- **Frequency harmonisation** in `bcb_serie_valores` and `bcb_comparar` via
  `frequencia` (`mensal`, `trimestral`, `anual`) and `agregacao` (`ultimo`,
  `primeiro`, `media`, `soma`, `acumulada`). `acumulada` compounds geometrically,
  which is the only correct aggregation for series that already are percentage
  changes — summing twelve monthly IPCA readings does not give the year's
  inflation. Harmonised responses carry `derived: true` and a note.
- **Inferred periodicity** from the spacing of the returned observations, flagged
  by `periodicidadeInferida`. This is what replaces the metadata endpoint that
  does not exist, and it means series outside the curated catalog finally report a
  frequency instead of "Desconhecida".
- **`derivacao` block** in `bcb_variacao` and `bcb_comparar`, separating what the
  BCB publishes from what this server computes, with the rounding conventions
  spelled out.
- **`aviso` in `bcb_comparar`** when the compared series have different
  periodicities — the ranking numbers are not comparable across different grids,
  and that used to be silent.

### Fixed
- **`bcb_serie_ultimos` above 20 values.** The input schema advertised up to 1000
  while the upstream endpoint rejects any N above 20 **in every periodicity** (not
  only daily, as previously documented). Above 20, the server now discovers the
  series' periodicity and fetches by date window, delivering the N requested
  points. Same fix for `periodos` in `bcb_variacao`.
- **`bcb_serie_metadados` no longer calls a dead endpoint.**
  `bcdata.sgs.{code}/metadados` answers 404 `endpoint not found!` — as do the
  route variants — so every invocation wasted a request and always fell through to
  the fallback. The tool now spends its single request on the last values, which
  double as the periodicity probe.
- Non-JSON responses from the origin (the institutional HTML page served with
  status 200 when a heavy query is cut off) now produce an explanatory error
  instead of a raw parsing failure.
- Client errors (4xx) are no longer retried three times with backoff. They are
  deterministic, and the 406 in particular needs to come back fast so the window
  can be sliced.

### Changed
- **Statistics are now computed by `@sbissoli/mcp-stats`** (the portfolio's shared
  engine) instead of two divergent hand-rolled implementations. Output field names
  and structure are unchanged. One rounding convention now applies to both tools:
  **a value published by the BCB is returned verbatim, a value computed here is
  rounded to 4 decimals.** Practical effect: `bcb_comparar` is unchanged, and
  `bcb_variacao` stops rounding `estatisticas.maximo`/`minimo` — rounding an
  observation invented a number the source never published.
- `bcb_serie_metadados` no longer advertises `unidade` or `especial` in its output
  schema. No available source publishes them, and no client ever received them.

## [1.4.1] - 2026-08-11

Two new APIs and a real series search. The server stops being an SGS wrapper: it
now covers the **Focus** market-expectations survey and **PTAX** exchange rates
as well, and the search finally reaches beyond the curated catalog.

### Added
- **`bcb_focus_expectativas`** — Focus survey expectations for one indicator with
  the **horizon as a parameter** (monthly, quarterly, annual, rolling 12-month and
  24-month inflation), returning mean, median, standard deviation, min, max and
  number of respondents per collection date. Five OData resources behind one
  contract instead of five mirrored tools. `top5: true` switches to the Top 5
  institutions where the source publishes it (monthly and annual) and is refused,
  with an explanatory error, where it does not.
- **`bcb_focus_selic`** — Focus expectations for the Selic rate, keyed by **Copom
  meeting** (`R1/2026`). Deliberately separate: the time axis is the meeting, not
  the calendar.
- **`bcb_focus_referencias`** — which indicators and reference dates exist, plus
  the contract rules per horizon. The source matches text exactly, and a wrong
  string is the most common cause of an empty answer.
- **`bcb_cambio_cotacao`** — PTAX quote for any currency (USD by default), single
  day or date range; the four quote resources of the source behind one tool. Every
  answer carries the BCB's liability **disclaimer verbatim**, and cross-currency
  parities are qualified as data from an information agency (Refinitiv)
  redistributed by the BCB — not compiled by the Central Bank.
- **`bcb_cambio_moedas`** — currencies with quotes published by the BCB.

### Changed
- **`bcb_buscar_serie` searches for real.** It used to see only the curated
  catalog of ~150 series and answered "no series found in the internal catalog",
  which read as proof of absence. It now searches two layers: the curated catalog
  first (reviewed names, categories), then the index of the BCB Open Data Portal
  with thousands of series identified by code, each with its dataset page. New:
  lookup by series code, several terms combined with AND, a `limite` parameter,
  and `catalogo.cobertura` in **every** answer stating that the index is not the
  whole SGS. `openWorldHint` moved to `true` because the tool now reaches the
  network. The portal index is served from a 24-hour cache renewed by the first
  search after expiry (one request, ~1 s); simultaneous searches share a single
  renewal; if the portal is down, the last snapshot is served **declared as
  stale**, with its collection date, or the search falls back to the curated
  catalog and says so. The cache holds **metadata only** — codes and names, never
  observations.
- **Internal layout: one module per API, primitives in one place.** `src/shared.ts`
  now holds the dependency-free primitives (fetch with timeout/retry, config,
  version, types, `sealDeep`), `src/olinda.ts` the OData translation layer,
  `src/focus.ts` and `src/cambio.ts` the new tools, `src/catalog.ts` the portal
  index. `src/tools.ts` re-exports every moved name, so nothing that imported from
  it needs to change.

### Notes
- Surface: 8 → **13 tools**; resources and prompts unchanged (3 and 3). The only
  change to a pre-existing tool is `bcb_buscar_serie`, listed above.
- Microdata by institution is **not** exposed and will not be: the source
  deactivated that resource over confidentiality of the microdata authorship.

## [1.4.0] - not published to npm

Moved here from the README's old changelog section.

### Added
- **Three APIs under one contract, 8 tools → 13.** Focus market-expectations
  survey (`bcb_focus_expectativas`, `bcb_focus_selic`, `bcb_focus_referencias`)
  and PTAX exchange rates (`bcb_cambio_cotacao`, `bcb_cambio_moedas`), consolidated
  by parameter rather than mirroring the source's ~18 OData resources.
- **Real search.** `bcb_buscar_serie` now queries the Open Data Portal index
  (3,500+ series, 24-hour cache, metadata only) on top of the curated catalog, and
  states the index's coverage instead of claiming a series does not exist.
- Every Focus and PTAX field name verified against the live API, including the
  Top 5 Selic resource, which publishes its fields in a different case from the
  other twelve.
- ODbL obligations shipped with the exchange-rate tools: the BCB disclaimer is
  passed through verbatim, and non-USD parities are qualified as third-party
  (Refinitiv) data redistributed by the BCB.

## [1.3.5] - 2026-06-21

Fixes the MCP Registry publish that failed in 1.3.4.

### Fixed
- **`server.json` description shortened to ≤100 characters.** The MCP Registry
  enforces a 100-char limit on `description` and rejected 1.3.4 with HTTP 422.
  The registry description now reads "Brazilian Central Bank / Banco Central do
  Brasil (BCB) - SGS time series MCP: Selic, IPCA, FX, GDP" — both names, the
  acronym and the key indicators within the limit. The longer `package.json`
  description (used by npm) is unchanged, as npm has no such limit.

> Note: npm 1.3.4 published successfully; only the registry step failed, so
> this release re-aligns both channels on the same version.

## [1.3.4] - 2026-06-21

Discoverability release (metadata only; no functional changes).

### Changed
- **Renamed the display title to "Brazilian Central Bank (BCB) - MCP".** The
  bare "BCB" acronym is opaque to most users browsing MCP directories (Glama,
  Smithery, LobeHub), which derive the listing title from the README H1. The
  title now uses the full institution name plus the acronym so it is
  recognizable and matches both "Brazilian Central Bank" and "BCB" searches.
  The Portuguese README uses "Banco Central do Brasil (BCB) - MCP".
- **Front-loaded both names (EN + PT) and the BCB acronym** in the README intro
  and in the `package.json` / `server.json` descriptions, which directory
  search also indexes.
- **Added exact-phrase keywords**: `banco-central-do-brasil`,
  `brazilian-central-bank`, `sgs`.

The repository name, npm package and registry id (`bcb-br-mcp`, `bcb_*` tools)
are intentionally unchanged to preserve installs and the MCP Registry identity.

## [1.3.3] - 2026-06-21

Tool-definition quality release (no behavioral changes to the data returned).

### Changed
- **Enriched all 8 tool descriptions for agent-readability.** Each description
  now states its runtime behavior (public BCB SGS API — no auth, no published
  rate limit, automatic retry with backoff, `isError` on failure, JSON /
  `structuredContent` output, `dd/MM/yyyy` dates), the exact shape of what it
  returns, and explicit when-to-use / when-not-to-use guidance referencing
  sibling tools. This targets the Behavior, Completeness and Usage Guidelines
  axes surfaced by Glama's tool-quality scoring.
- **Descriptions consolidated into a single `TOOL_DESCRIPTIONS` map** consumed
  by both transports — stdio (`index.ts`) and HTTP/worker (`TOOL_DEFINITIONS`)
  — so they can no longer drift.
- **De-hardcoded the `User-Agent` version.** It is now derived from
  `package.json` via `setServerVersion()`, injected by each entry point
  (`index.ts` via `createRequire`, `worker.ts` via JSON import), with a fallback
  kept in sync with the package version.

## [1.3.2] - 2026-06-21

Supply-chain hardening release (no functional changes).

### Changed
- **Pinned `@modelcontextprotocol/sdk` to `^1.29.0`** (was `^1.0.0`). The
  previous wildcard range let any 1.x resolve into the tree; narrowing it gives
  reproducible installs and a tighter supply-chain surface.

### Security
- **Published with npm provenance attestation** via a new GitHub Actions
  release workflow (OIDC / SLSA). Earlier releases were published manually and
  carried no attestation; cutting releases through CI adds provenance, which
  Socket.dev and npm surface as a supply-chain trust signal.

## [1.2.0] - 2026-03-18

Moved here from the README's old changelog section.

### Added
- HTTP endpoint via Cloudflare Workers (`https://bcb.sidneybissoli.workers.dev`).
- Published on Smithery.ai.

### Changed
- Tool logic extracted to `src/tools.ts` (shared between stdio and HTTP).

## [1.1.0] - 2026-01-16

Moved here from the README's old changelog section.

### Added
- New tool `bcb_variacao` for percentage variation calculation.
- New tool `bcb_comparar` for comparing multiple series.
- 30-second timeout on requests.
- Auto-retry with exponential backoff (3 attempts).
- Normalized search (accent-insensitive).
- Additional statistics (max, min, average, range).

## [1.0.0] - 2026-01-16

Moved here from the README's old changelog section.

### Added
- Initial release: 6 basic tools and a catalog of 135 verified series.
