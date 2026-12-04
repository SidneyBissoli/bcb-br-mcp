/**
 * Avaliação de respostas (camada 4b): uma pergunta por tool, feita a um modelo real pelo `claude -p`,
 * julgada pelos fatos que a resposta final tem de trazer — o executor é o `@sbissoli/mcp-evals/answers`
 * (`npm run eval:answers`, na assinatura do Claude).
 *
 * Todo fato foi lido na fonte em 04/12/2026 (os mesmos valores que a tabela de casos de
 * `src/test-support/tool-cases.ts` confere). As perguntas pedem valores e códigos que um modelo não sabe
 * de memória, para que a tool tenha de ser chamada; as de "agora" (últimos valores, indicadores atuais)
 * julgam o que não muda — que a meta Selic adiantada seja dita como vigente até a reunião do Copom, e não
 * como observada.
 *
 * ONDE RODAR: o firewall do BCB recusa (403) a rede da Cloudflare desde ~29/11/2026, então a produção
 * hospedada falha por isso, não por defeito. Até o BCB liberar, rode contra o Worker local
 * (`cd worker && npm run dev`, que sai pela rede da máquina) com `--url http://localhost:8787/mcp`.
 */

import type { AnswerQuestion } from "@sbissoli/mcp-evals/answers";

export type { AnswerQuestion };

export const ANSWER_QUESTIONS: AnswerQuestion[] = [
  {
    id: "a-serie_valores",
    tool: "bcb_serie_valores",
    alsoOk: ["bcb_serie_ultimos"],
    question: "Segundo o SGS do Banco Central, qual foi a variação mensal do IPCA (série 433) em agosto de 2024?",
    mustMatch: [/-\s?0[.,]02/]
  },
  {
    id: "a-serie_ultimos",
    tool: "bcb_serie_ultimos",
    alsoOk: ["bcb_serie_valores", "bcb_indicadores_atuais"],
    question:
      "Mostre as 5 últimas observações publicadas da série 432 do SGS (meta Selic) com as datas. Alguma dessas datas ainda não chegou? Se sim, o que esse valor significa?",
    mustMatch: [/Copom|reuni[ãa]o/i, /vigente|vigor|definid|decidid/i]
  },
  {
    id: "a-serie_metadados",
    tool: "bcb_serie_metadados",
    alsoOk: ["bcb_buscar_serie", "bcb_series_populares", "fetch"],
    question: "Qual é a periodicidade, a categoria e o nome oficial da série 4390 do SGS do Banco Central?",
    mustMatch: [/mensal/i, /juros/i, /Selic acumulada no m[êe]s/i]
  },
  {
    id: "a-series_populares",
    tool: "bcb_series_populares",
    alsoOk: ["bcb_buscar_serie"],
    question: "Quantas séries de câmbio tem o catálogo curado do servidor do Banco Central, e qual delas é a PTAX de venda mensal?",
    mustMatch: [/\b13\b/, /3698/]
  },
  {
    id: "a-buscar_serie",
    tool: "bcb_buscar_serie",
    alsoOk: ["search", "bcb_series_populares"],
    question: "Qual é o código SGS da série 'Taxa de juros - Selic acumulada no mês anualizada base 252'?",
    mustMatch: [/4189/]
  },
  {
    id: "a-indicadores_atuais",
    tool: "bcb_indicadores_atuais",
    alsoOk: ["bcb_serie_ultimos"],
    question:
      "Monte o painel atual do Banco Central: meta Selic, IPCA do mês, IPCA em 12 meses, dólar e IBC-Br, com a data de cada valor.",
    mustMatch: [/IBC-?Br/i, /d[óo]lar/i, /12 meses/i]
  },
  {
    id: "a-variacao",
    tool: "bcb_variacao",
    alsoOk: ["bcb_comparar"],
    question: "Quanto o IPCA acumulou em 2024, de janeiro a dezembro, segundo as variações mensais do SGS?",
    mustMatch: [/4[.,]83/]
  },
  {
    id: "a-comparar",
    tool: "bcb_comparar",
    alsoOk: ["bcb_variacao"],
    question: "Compare o IPCA e o INPC acumulados em 2024 pelo SGS: qual subiu mais, e quanto cada um acumulou?",
    mustMatch: [/4[.,]83/, /4[.,]77/]
  },
  {
    id: "a-correlacao",
    tool: "bcb_correlacao",
    question:
      "Qual é o coeficiente de correlação de Pearson entre o IPCA mensal (433) e o INPC mensal (188), de janeiro de 2020 a dezembro de 2024?",
    // O valor exato (0,9798) ou arredondado a duas casas (0,98) — não "0,97", que é truncamento.
    mustMatch: [/0[.,]9798|0[.,]98(?!\d)/]
  },
  {
    id: "a-deflacionar",
    tool: "bcb_deflacionar",
    question:
      "O salário mínimo de janeiro de 2015 (série 1619 do SGS) vale quanto em reais de dezembro de 2024, corrigido pelo IPCA?",
    mustMatch: [/1[.\s]?361/]
  },
  {
    id: "a-focus_expectativas",
    tool: "bcb_focus_expectativas",
    alsoOk: ["bcb_focus_referencias"],
    question: "No boletim Focus, qual era a mediana da expectativa de IPCA para 2025 na coleta de 6 de dezembro de 2024?",
    mustMatch: [/4[.,]59/]
  },
  {
    id: "a-focus_selic",
    tool: "bcb_focus_selic",
    question: "Na coleta do Focus de 20 de março de 2024, qual era a mediana esperada pelo mercado para a Selic na reunião R3/2024 do Copom?",
    mustMatch: [/10[.,]25/]
  },
  {
    id: "a-focus_referencias",
    tool: "bcb_focus_referencias",
    alsoOk: ["bcb_focus_expectativas"],
    question: "Quais são os nomes exatos dos indicadores de PIB que o Focus publica no horizonte anual?",
    mustMatch: [/PIB Total/, /PIB Agropecu[áa]ria/]
  },
  {
    id: "a-cambio_cotacao",
    tool: "bcb_cambio_cotacao",
    alsoOk: ["bcb_serie_valores"],
    question: "Qual foi a PTAX de venda do dólar americano em 2 de dezembro de 2024?",
    mustMatch: [/6[.,]0634/]
  },
  {
    id: "a-cambio_moedas",
    tool: "bcb_cambio_moedas",
    question: "Qual é o símbolo que a PTAX do Banco Central usa para o franco suíço, e de que tipo é essa moeda na tabela?",
    mustMatch: [/CHF/, /\btipo\s*A\b|\bA\b/]
  },
  {
    id: "a-search",
    tool: "search",
    alsoOk: ["bcb_buscar_serie"],
    question:
      "Use a ferramenta search do servidor do Banco Central para procurar 'meta selic' e me dê o id do resultado da meta definida pelo Copom.",
    mustMatch: [/sgs:432(?!\d)/]
  },
  {
    id: "a-fetch",
    tool: "fetch",
    alsoOk: ["bcb_serie_metadados"],
    question: "Abra o documento de id sgs:4390 com a ferramenta fetch: em que unidade essa série é publicada?",
    mustMatch: [/percentual ao m[êe]s|% ao m[êe]s|% a\.m\./i]
  }
];
