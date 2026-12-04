/**
 * Os casos de cada tool, com o CONTEÚDO conferido: a tabela única por trás de três das quatro camadas de
 * teste (plano do portfólio de 29/11/2026, aqui desde 04/12/2026; até então os testes por tool rodavam
 * sobre respostas do BCB escritas à mão e o smoke do deploy só via a tool responder):
 *
 *  - camada 1, guarda de cobertura (`src/tool-coverage.test.ts`): toda tool do `tools/list` tem caso
 *    aqui, gravação, consulta de escolha (4a) e pergunta de resposta (4b);
 *  - camada 2, ao vivo (`src/tools-live.integration.test.ts`): cada caso contra as APIs reais do BCB —
 *    vermelho lá e verde na reprodução = a FONTE mudou;
 *  - camada 3, reprodução (`src/tool-replay.test.ts`): cada caso dentro do `npm test`, contra a resposta
 *    GRAVADA da fonte (`src/__fixtures__/tools/<id>.json[.gz]`, escrita só por
 *    `scripts/record-tool-fixtures.ts`) — vermelho lá = o NOSSO código.
 *
 * O `check` afirma o que um leitor usaria (o valor, a data, o código, o aviso), nunca só "não deu
 * isError". Os argumentos são fixos e no passado; o que a tool só sabe responder sobre "hoje" (últimos
 * valores, indicadores atuais, referências do Focus) é conferido por FORMA e por RELAÇÃO com o instante
 * da extração, nunca por valor. O SGS revisa séries como PIB e IBC-Br; as daqui (IPCA, INPC, câmbio,
 * meta Selic, Focus, PTAX) não se revisam, e por isso os valores são exatos.
 *
 * Vários checks guardam os achados da sonda de 04/12/2026 (1.20.0): a meta Selic lançada até a próxima
 * reunião do Copom servida como "último valor" sem aviso; listas sem página, com o máximo anunciado acima
 * do que o cliente recebe; e a moeda inexistente respondida como "fim de semana ou feriado". O corte em
 * silêncio do Focus acima de 5.000 coletas é recusa (isError), e por isso vive em `src/focus.test.ts`.
 *
 * Os checks usam `node:assert/strict` (não o `expect` do vitest) para o gravador importar a tabela fora
 * do vitest.
 */

import assert from "node:assert/strict";
import { algum, todos, type CasoDeTool, type Json } from "@sbissoli/mcp-tool-tests";

/** De onde a tool lê: SGS, Focus (Olinda), PTAX (Olinda), o portal de dados abertos (CKAN) ou o catálogo do servidor. */
export type Fonte = "sgs" | "focus" | "ptax" | "portal" | "local";

export type ToolCase = CasoDeTool<Fonte>;

/** O primeiro bloco de proveniência (as tools multi-procedência publicam um array). */
function prov(s: Json): Json {
  return Array.isArray(s.provenance) ? s.provenance[0] : s.provenance;
}

/** yyyymmdd de `dd/MM/yyyy`. */
function numDDMM(d: string): number {
  const [dd, mm, aaaa] = d.split("/");
  return Number(`${aaaa}${mm}${dd}`);
}

/**
 * O aviso de data futura aparece se, e só se, alguma data passa do dia da extração (Brasília, que é o
 * fuso do `retrieved_at`). Vale nos dois tempos: na gravação a meta Selic está adiantada; meses depois,
 * a mesma gravação reproduzida com o relógio congelado no instante dela dá o mesmo veredito.
 */
function avisoSeFuturo(datas: string[], aviso: unknown, retrievedAt: string): void {
  const hoje = Number(retrievedAt.slice(0, 10).replaceAll("-", ""));
  const futuras = datas.filter(d => numDDMM(d) > hoje);
  if (futuras.length > 0) {
    assert.match(String(aviso), /data posterior a hoje/, `datas futuras ${futuras.join(", ")} sem aviso`);
    assert.match(String(aviso), /próxima reunião/);
  } else {
    assert.equal(aviso, undefined, "aviso de data futura sem data futura");
  }
}

/** Datas `dd/MM/yyyy` em ordem crescente. */
function cronologica(datas: string[]): void {
  const n = datas.map(numDDMM);
  assert.deepEqual(n, [...n].sort((a, b) => a - b), "datas fora de ordem cronológica");
}

export const TOOL_CASES: ToolCase[] = [
  // ── SGS: valores ────────────────────────────────────────────────────────
  {
    id: "valores-ipca-2024",
    tool: "bcb_serie_valores",
    args: { codigo: 433, dataInicial: "01/01/2024", dataFinal: "31/12/2024" },
    fontes: ["sgs"],
    protege: "IPCA mensal de 2024: os 12 meses publicados, em ordem, numa página só",
    check: s => {
      assert.equal(s.serie.nome, "IPCA - Variação mensal");
      assert.equal(s.serie.natureza, "variacao_no_periodo");
      assert.equal(s.totalRegistros, 12);
      assert.deepEqual(
        s.dados.map((d: Json) => d.valor),
        [0.42, 0.83, 0.16, 0.38, 0.46, 0.21, 0.38, -0.02, 0.44, 0.56, 0.39, 0.52]
      );
      assert.equal(s.dados[0].data, "01/01/2024");
      assert.deepEqual([s.pagina, s.totalPaginas, s.temMais], [1, 1, false]);
      assert.equal(s.observacao, undefined);
      assert.equal(prov(s).license, "ODbL-1.0");
    }
  },
  {
    id: "valores-dolar-10a-pagina-2",
    tool: "bcb_serie_valores",
    args: { codigo: 1, dataInicial: "01/01/2015", dataFinal: "31/12/2024", pagina: 2 },
    fontes: ["sgs"],
    protege: "dez anos do dólar diário vêm em páginas de 1.000 com o total (eram 159 mil caracteres, 1.20.0)",
    check: s => {
      assert.equal(s.totalRegistros, 2508);
      assert.equal(s.periodoInicial, "02/01/2015");
      assert.equal(s.periodoFinal, "31/12/2024");
      assert.deepEqual([s.pagina, s.totalPaginas, s.temMais], [2, 3, true]);
      assert.equal(s.dados.length, 1000);
      cronologica(s.dados.map((d: Json) => d.data));
      assert.match(s.observacao, /Exibindo 1000 de 2508 observações \(página 2 de 3\); peça `pagina: 3`/);
      assert.ok(s.chunking.janelas >= 2, "dez anos de série diária são fatiados");
    }
  },
  {
    id: "valores-selic-meta-anual",
    tool: "bcb_serie_valores",
    args: { codigo: 432, dataInicial: "01/01/2020", dataFinal: "31/12/2024", frequencia: "anual" },
    fontes: ["sgs"],
    protege: "meta Selic harmonizada para anual pelo último valor de cada ano, marcada como derivada",
    check: s => {
      assert.deepEqual(s.dados.map((d: Json) => d.valor), [2, 9.25, 13.75, 11.75, 12.25]);
      assert.deepEqual(s.dados.map((d: Json) => d.data), ["01/01/2020", "01/01/2021", "01/01/2022", "01/01/2023", "01/01/2024"]);
      assert.equal(s.harmonizacao.agregacao, "ultimo");
      assert.equal(s.harmonizacao.derived, true);
      assert.equal(prov(s).derived, true);
    }
  },
  // ── SGS: últimos ────────────────────────────────────────────────────────
  {
    id: "ultimos-selic-meta",
    tool: "bcb_serie_ultimos",
    args: { codigo: 432, quantidade: 5 },
    fontes: ["sgs"],
    protege: "a meta Selic adiantada até a próxima reunião do Copom vem AVISADA, não como observação (1.20.0)",
    check: s => {
      assert.equal(s.totalRegistros, 5);
      cronologica(s.dados.map((d: Json) => d.data));
      todos(s.dados, (d: Json) => d.valor > 0 && d.valor < 30, "meta entre 0% e 30% a.a.");
      avisoSeFuturo(s.dados.map((d: Json) => d.data), s.aviso, prov(s).retrieved_at);
      // A proveniência cita o pedido que trouxe estes bytes, não a série inteira (1.20.0).
      assert.equal(prov(s).source_url, "https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/5?formato=json");
    }
  },
  // ── SGS: metadados ──────────────────────────────────────────────────────
  {
    id: "metadados-ipca",
    tool: "bcb_serie_metadados",
    args: { codigo: 433 },
    fontes: ["sgs", "local"],
    protege: "nome e categoria do catálogo curado, periodicidade e último valor do SGS, com as duas procedências",
    check: s => {
      assert.equal(s.nome, "IPCA - Variação mensal");
      assert.equal(s.categoria, "Inflação");
      assert.equal(s.periodicidade, "Mensal");
      assert.match(s.ultimoValor.data, /^01\/\d{2}\/20\d{2}$/);
      assert.ok(numDDMM(s.ultimoValor.data) >= 20261001, `último IPCA ${s.ultimoValor.data}`);
      assert.equal(s.provenance.length, 2);
      assert.match(s.provenance[1].source, /catálogo curado/);
      assert.equal(s.provenance[0].source_url, "https://api.bcb.gov.br/dados/serie/bcdata.sgs.433/dados/ultimos/20?formato=json");
      avisoSeFuturo([s.ultimoValor.data], s.aviso, s.provenance[0].retrieved_at);
    }
  },
  // ── Catálogo curado ─────────────────────────────────────────────────────
  {
    id: "populares-cambio",
    tool: "bcb_series_populares",
    args: { categoria: "Câmbio" },
    fontes: ["local"],
    protege: "a categoria Câmbio do catálogo curado, com o dólar diário (1) e a PTAX mensal (3698)",
    check: s => {
      assert.equal(s.categorias, 1);
      assert.equal(s.totalSeries, 13);
      todos(s.series, (x: Json) => x.categoria === "Câmbio", "todas de câmbio");
      algum(s.series, (x: Json) => x.codigo === 1 && x.nome === "Taxa de câmbio - Livre - Dólar americano (venda) - diário", "a série 1");
      algum(s.series, (x: Json) => x.codigo === 3698 && x.periodicidade === "Mensal", "a 3698 mensal");
    }
  },
  // ── Busca (curadoria + portal) ──────────────────────────────────────────
  {
    id: "buscar-selic",
    tool: "bcb_buscar_serie",
    args: { termo: "selic" },
    fontes: ["portal", "local"],
    protege: "as séries de Selic do catálogo curado vêm na frente das do portal, com o total",
    check: s => {
      assert.equal(s.totalEncontradas, 7);
      assert.deepEqual(s.series.slice(0, 5).map((x: Json) => x.codigo), [11, 432, 1178, 4189, 4390]);
      todos(s.series.slice(0, 5), (x: Json) => x.origem === "curado", "curadas primeiro");
      algum(s.series, (x: Json) => x.codigo === 10634 && x.origem === "indice", "a LFT (10634) do portal");
      assert.deepEqual([s.pagina, s.totalPaginas, s.temMais], [1, 1, false]);
      assert.ok(s.catalogo.seriesIndexadas > 3000, `índice ${s.catalogo.seriesIndexadas}`);
    }
  },
  {
    id: "buscar-taxa-pagina-2",
    tool: "bcb_buscar_serie",
    args: { termo: "taxa", limite: 100, pagina: 2 },
    fontes: ["portal", "local"],
    protege: "busca larga pagina: a 2ª página traz as séries 101–200 e o total (1.20.0)",
    check: s => {
      assert.ok(s.totalEncontradas > 800, `total ${s.totalEncontradas}`);
      assert.equal(s.pagina, 2);
      assert.equal(s.series.length, 100);
      assert.equal(s.temMais, true);
      assert.equal(s.totalPaginas, Math.ceil(s.totalEncontradas / 100));
      assert.match(s.observacao, /página 2 de \d+\); peça `pagina: 3`/);
    }
  },
  // ── Indicadores atuais ──────────────────────────────────────────────────
  {
    id: "indicadores-atuais",
    tool: "bcb_indicadores_atuais",
    args: {},
    fontes: ["sgs"],
    protege: "os cinco indicadores com valor e data — e a meta Selic adiantada, avisada (1.20.0)",
    check: s => {
      assert.deepEqual(s.indicadores.map((i: Json) => i.codigo), [432, 433, 13522, 1, 24364]);
      todos(s.indicadores, (i: Json) => typeof i.valor === "number" && /^\d{2}\/\d{2}\/\d{4}$/.test(i.data), "valor e data em todos");
      const selic = s.indicadores[0];
      avisoSeFuturo([selic.data], selic.aviso, prov(s).retrieved_at);
      todos(s.indicadores.slice(1), (i: Json) => i.aviso === undefined, "só a meta Selic é lançada à frente");
    }
  },
  // ── Análise ─────────────────────────────────────────────────────────────
  {
    id: "variacao-ipca-2024",
    tool: "bcb_variacao",
    args: { codigo: 433, dataInicial: "01/01/2024", dataFinal: "31/12/2024" },
    fontes: ["sgs"],
    protege: "IPCA de 2024 acumulado por encadeamento = 4,83% (a subtração das pontas dava +23,81%)",
    check: s => {
      assert.equal(s.analise.metodo, "encadeamento");
      assert.equal(s.analise.variacaoPercentual, 4.8313);
      assert.equal(s.analise.diferencaAbsoluta, null);
      assert.equal(s.periodo.totalPeriodos, 12);
      assert.equal(s.estatisticas.minimo, -0.02);
    }
  },
  {
    id: "comparar-ipca-inpc-2024",
    tool: "bcb_comparar",
    args: { codigos: [433, 188], dataInicial: "01/01/2024", dataFinal: "31/12/2024" },
    fontes: ["sgs"],
    protege: "IPCA (4,83%) à frente do INPC (4,77%) em 2024, ambos encadeados",
    check: s => {
      assert.deepEqual(s.ranking.map((r: Json) => [r.codigo, r.variacaoPercentual, r.metodo]), [
        [433, 4.8313, "encadeamento"],
        [188, 4.7679, "encadeamento"]
      ]);
      assert.equal(s.seriesComErro, 0);
    }
  },
  {
    id: "correlacao-ipca-inpc",
    tool: "bcb_correlacao",
    args: { codigos: [433, 188], dataInicial: "01/01/2020", dataFinal: "31/12/2024" },
    fontes: ["sgs"],
    protege: "IPCA × INPC mensais 2020–2024: 60 meses casados, Pearson 0,9798, sem descarte",
    check: s => {
      assert.equal(s.alinhamento.completas, 60);
      assert.equal(s.pares.length, 1);
      assert.equal(s.pares[0].coeficiente, 0.9798);
      assert.equal(s.pares[0].n, 60);
      assert.equal(s.pares[0].descartados, 0);
      assert.match(s.pares[0].interpretacao, /forte/);
    }
  },
  {
    id: "deflacionar-sm-pagina-2",
    tool: "bcb_deflacionar",
    args: { codigo: 1619, dataInicial: "01/01/2015", dataFinal: "31/12/2024", mesBase: "2024-12", limite: 60, pagina: 2 },
    fontes: ["sgs"],
    protege: "salário mínimo em reais de 12/2024: a variação real é a do período inteiro, a página a pedida",
    check: s => {
      assert.equal(s.totalRegistros, 120);
      assert.deepEqual([s.pagina, s.totalPaginas, s.temMais], [2, 2, false]);
      assert.equal(s.dados.length, 60);
      assert.equal(s.dados[0].data, "01/01/2020");
      assert.deepEqual(s.dados[59], { data: "01/12/2024", valorNominal: 1412, valorReal: 1412, fator: 1 });
      assert.equal(s.base.mes, "12/2024");
      assert.equal(s.variacao.nominal, 79.1878);
      assert.equal(s.variacao.real, 3.7249);
      assert.equal(s.variacao.dataInicial, "01/01/2015");
      assert.equal(s.deflator.indice, "IPCA");
    }
  },
  // ── Focus ───────────────────────────────────────────────────────────────
  {
    id: "focus-ipca-2025",
    tool: "bcb_focus_expectativas",
    args: { indicador: "IPCA", horizonte: "anual", referencia: "2025", dataInicial: "2024-12-02", dataFinal: "2024-12-06" },
    fontes: ["focus"],
    protege: "a mediana do IPCA 2025 no Focus de 06/12/2024 (4,59, base de cálculo 0), da coleta mais recente",
    check: s => {
      assert.equal(s.totalRegistros, 10);
      assert.deepEqual([s.pagina, s.totalPaginas, s.temMais], [1, 1, false]);
      const primeira = s.expectativas[0];
      assert.equal(primeira.coletadoEm, "2024-12-06");
      algum(
        s.expectativas,
        (e: Json) => e.coletadoEm === "2024-12-06" && e.baseCalculo === 0 && e.mediana === 4.5918 && e.respondentes === 150,
        "mediana 4,5918 em 06/12 (base 0)"
      );
      todos(s.expectativas, (e: Json) => e.referencia === "2025" && e.indicador === "IPCA", "IPCA 2025");
      assert.match(s.urlConsulta, /\$top=5001/);
    }
  },
  {
    id: "focus-selic-1tri-pagina-2",
    tool: "bcb_focus_selic",
    args: { dataInicial: "2024-01-01", dataFinal: "2024-03-31", limite: 500, pagina: 2 },
    fontes: ["focus"],
    protege: "o `limite` acima do que cabe vira página de 200, dito na resposta; a 2ª página e o total (1.20.0)",
    check: s => {
      assert.equal(s.totalRegistros, 1952);
      assert.deepEqual([s.pagina, s.totalPaginas, s.temMais], [2, 10, true]);
      assert.equal(s.expectativas.length, 200);
      assert.match(s.observacao, /^Páginas de até 200 coletas: o `limite` de 500 não caberia/);
      assert.deepEqual(s.expectativas[0], {
        indicador: "Selic",
        indicadorDetalhe: null,
        coletadoEm: "2024-03-20",
        referencia: "R3/2024",
        media: 10.2482,
        mediana: 10.25,
        desvioPadrao: 0.0214,
        minimo: 10,
        maximo: 10.25,
        respondentes: 136,
        baseCalculo: 0
      });
    }
  },
  {
    id: "focus-referencias-anual",
    tool: "bcb_focus_referencias",
    args: { escopo: "anual" },
    fontes: ["focus"],
    protege: "os nomes exatos do horizonte anual e as referências a partir do ano corrente",
    check: s => {
      for (const n of ["IPCA", "Selic", "PIB Total", "Câmbio", "IGP-M"]) assert.ok(s.indicadores.includes(n), n);
      const ano = Number(s.janela.dataFinal.slice(0, 4));
      assert.equal(s.referencias[0], String(ano));
      assert.ok(s.referencias.length >= 4, `referências ${s.referencias}`);
      assert.equal(s.escopos.length, 1);
      assert.equal(s.escopos[0].tool, "bcb_focus_expectativas");
      assert.equal(s.falhas, undefined);
    }
  },
  // ── PTAX ────────────────────────────────────────────────────────────────
  {
    id: "cambio-usd-2024-12-02",
    tool: "bcb_cambio_cotacao",
    args: { moeda: "USD", data: "2024-12-02" },
    fontes: ["ptax"],
    protege: "a PTAX do dólar de 02/12/2024 (compra 6,0628, venda 6,0634), com o disclaimer do BCB",
    check: s => {
      assert.equal(s.totalRegistros, 1);
      assert.equal(s.cotacoes[0].cotacaoCompra, 6.0628);
      assert.equal(s.cotacoes[0].cotacaoVenda, 6.0634);
      assert.match(s.cotacoes[0].dataHora, /^2024-12-02 /);
      assert.match(s.disclaimer, /não assume qualquer responsabilidade/);
      assert.equal(s.qualificacaoParidade, undefined);
    }
  },
  {
    id: "cambio-eur-2024-pagina-5",
    tool: "bcb_cambio_cotacao",
    args: { moeda: "EUR", dataInicial: "2024-01-01", dataFinal: "2024-12-31", limite: 500, pagina: 5 },
    fontes: ["ptax"],
    protege: "o euro de um ano em páginas de 300 boletins: a última página e o total (eram ~225 mil caracteres, 1.20.0)",
    check: s => {
      assert.equal(s.totalRegistros, 1258);
      assert.deepEqual([s.pagina, s.totalPaginas, s.temMais], [5, 5, false]);
      assert.equal(s.cotacoes.length, 58);
      assert.match(s.observacao, /^Páginas de até 300 boletins/);
      assert.match(s.qualificacaoParidade, /NÃO são apuradas pelo Banco Central/);
      todos(s.cotacoes, (c: Json) => c.paridadeVenda > 1 && c.cotacaoVenda > 5, "paridade e cotação do euro");
    }
  },
  {
    id: "moedas-euro",
    tool: "bcb_cambio_moedas",
    args: { termo: "euro" },
    fontes: ["ptax"],
    protege: "o termo leva ao símbolo que a cotação aceita (EUR)",
    check: s => {
      assert.deepEqual(s.moedas, [{ simbolo: "EUR", nome: "Euro", tipo: "B" }]);
      assert.match(s.observacao, /bcb_cambio_cotacao/);
    }
  },
  // ── Deep Research ───────────────────────────────────────────────────────
  {
    id: "search-selic",
    tool: "search",
    args: { query: "selic" },
    fontes: ["portal", "local"],
    protege: "o contrato Deep Research devolve ids sgs:<código> e o título oficial da meta Selic",
    check: s => {
      algum(
        s.results,
        (r: Json) => r.id === "sgs:432" && r.title === "Taxa de juros - Meta Selic definida pelo Copom",
        "sgs:432"
      );
      todos(s.results, (r: Json) => /^sgs:\d+$/.test(r.id) && /^https:\/\//.test(r.url), "id sgs:… e URL");
    }
  },
  {
    id: "fetch-meta-selic",
    tool: "fetch",
    args: { id: "sgs:432" },
    fontes: ["sgs", "portal", "local"],
    protege: "o documento da 432 traz código, unidade e último valor — com o aviso quando a data é futura",
    check: s => {
      assert.equal(s.id, "sgs:432");
      assert.equal(s.title, "Taxa de juros - Meta Selic definida pelo Copom");
      assert.match(s.text, /Código no SGS .*: 432/);
      assert.match(s.text, /Unidade: Percentual ao ano/);
      const data = s.metadata.ultimoValor.data as string;
      const temAviso = /- Atenção: .*data posterior a hoje/.test(s.text);
      const hoje = Number(String(prov(s).retrieved_at).slice(0, 10).replaceAll("-", ""));
      assert.equal(temAviso, numDDMM(data) > hoje, `último valor ${data}, aviso ${temAviso}`);
    }
  }
];
