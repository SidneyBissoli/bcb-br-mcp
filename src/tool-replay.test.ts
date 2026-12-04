/**
 * Camada 3 das quatro: todo caso de `src/test-support/tool-cases.ts` roda dentro do `npm test`, sem rede,
 * contra a resposta GRAVADA da própria fonte (`src/__fixtures__/tools/<id>.json[.gz]`, escrita só por
 * `npm run fixtures:record`). Vermelho aqui = o NOSSO código mudou o que a tool responde aos mesmos bytes
 * do BCB; a camada ao vivo roda os mesmos checks contra as APIs reais.
 *
 * O laço é o `suiteDeReproducao` do `@sbissoli/mcp-tool-tests/vitest`: casa método + URL + corpo, falha
 * em pedido sem gravação, exige que toda ida gravada seja consumida, e aplica os portões (resposta abaixo
 * do que o cliente recebe; lista cortada por `limite` com o total da seleção).
 *
 * O RELÓGIO fica congelado no instante da gravação das referências do Focus: a tool pergunta pelos
 * últimos 15 dias, e a URL dela leva a data de hoje — reproduzida noutro dia, seria um pedido sem
 * gravação. Congelar o `Date` (só ele; os timers seguem reais) faz a mesma URL sair, e deixa o aviso de
 * data futura da meta Selic no veredito que ele teve ao gravar.
 */

import { join } from "node:path";
import { vi } from "vitest";
import { lerGravacao } from "@sbissoli/mcp-tool-tests";
import { suiteDeReproducao } from "@sbissoli/mcp-tool-tests/vitest";
import { cliente } from "./test-support/chamar-tool.js";
import { TOOL_CASES } from "./test-support/tool-cases.js";

const PASTA = join(process.cwd(), "src", "__fixtures__", "tools");

suiteDeReproducao({
  casos: TOOL_CASES,
  cliente,
  pasta: PASTA,
  campoDoTotal: {
    bcb_serie_valores: "totalRegistros",
    bcb_deflacionar: "totalRegistros",
    bcb_buscar_serie: "totalEncontradas",
    bcb_focus_expectativas: "totalRegistros",
    bcb_focus_selic: "totalRegistros",
    bcb_cambio_cotacao: "totalRegistros"
  },
  antes: () => {
    const instante = lerGravacao(join(PASTA, "focus-referencias-anual"))?.gravadoEm;
    if (instante) {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date(instante));
    }
  },
  depois: () => {
    vi.useRealTimers();
  }
});
