/**
 * Os casos amplos dos portões de tamanho e de teto (`src/tamanho.integration.test.ts`); a guarda de
 * cobertura (`src/tool-coverage.test.ts`) exige um para cada tool que anuncia `limite`, e aqui há um
 * para todas. `antes` = caracteres medidos na sonda de 04/12/2026, antes da paginação da 1.20.0.
 */

import type { CasoAmplo } from "@sbissoli/mcp-tool-tests";

const DEZ_ANOS = { dataInicial: "01/01/2015", dataFinal: "31/12/2024" };

/** O pior caso plausível de cada tool. */
export const CASOS_AMPLOS: CasoAmplo[] = [
  // Série diária de dez anos (2.508 observações do dólar).
  { tool: "bcb_serie_valores", args: { codigo: 1, ...DEZ_ANOS }, antes: 159_018 },
  { tool: "bcb_deflacionar", args: { codigo: 1, ...DEZ_ANOS }, antes: 303_683 },
  { tool: "bcb_serie_ultimos", args: { codigo: 1, quantidade: 1000 }, antes: 64_027 },
  { tool: "bcb_serie_metadados", args: { codigo: 433 } },
  // Sem categoria: o catálogo curado inteiro (135 séries).
  { tool: "bcb_series_populares", args: {}, antes: 34_807 },
  // Termo largo: ~930 séries casam.
  { tool: "bcb_buscar_serie", args: { termo: "taxa" }, antes: 26_463 },
  { tool: "bcb_indicadores_atuais", args: {} },
  { tool: "bcb_variacao", args: { codigo: 1, ...DEZ_ANOS } },
  { tool: "bcb_comparar", args: { codigos: [1, 11, 12, 432, 1178], ...DEZ_ANOS }, antes: 6_450 },
  { tool: "bcb_correlacao", args: { codigos: [1, 11, 12, 21619, 1178], ...DEZ_ANOS }, antes: 9_211 },
  // Inflação rolante num trimestre: suavizada e não suavizada, nas duas bases de cálculo (~240 coletas).
  {
    tool: "bcb_focus_expectativas",
    args: { indicador: "IPCA", horizonte: "inflacao_12m", dataInicial: "2024-01-01", dataFinal: "2024-03-31" }
  },
  // A janela padrão de 30 dias com todas as reuniões (~400 coletas); com `limite: 500` eram 155 mil.
  { tool: "bcb_focus_selic", args: {}, antes: 155_707 },
  { tool: "bcb_focus_referencias", args: {}, antes: 13_323 },
  // O euro de um ano: 1.258 boletins (abertura, intermediários e fechamento).
  { tool: "bcb_cambio_cotacao", args: { moeda: "EUR", dataInicial: "2024-01-01", dataFinal: "2024-12-31" }, antes: 112_658 },
  { tool: "bcb_cambio_moedas", args: {} },
  { tool: "search", args: { query: "taxa" } },
  { tool: "fetch", args: { id: "sgs:1" } }
];
