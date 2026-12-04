/**
 * Camada 1 das quatro: toda tool que o servidor anuncia no `tools/list` é coberta por todas as camadas —
 * um caso com conteúdo conferido (camadas 2 e 3), a gravação da MESMA chamada (camada 3), uma consulta de
 * escolha de tool (4a), uma pergunta de resposta (4b) e um caso amplo (portões de tamanho e de teto) — e
 * nada cita tool que não existe mais. Derivada do `tools/list`: tool nova reprova aqui até ser coberta.
 *
 * As guardas são as do `@sbissoli/mcp-tool-tests`; este arquivo só diz quais tabelas.
 */

import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { limiteSemPaginador, problemasDeCobertura, problemasDeGravacao, type LimiteDaTool } from "@sbissoli/mcp-tool-tests";
import { ANSWER_QUESTIONS } from "./evals/answers.js";
import { FIXTURES } from "./evals/fixtures/queries.js";
import { CASOS_AMPLOS } from "./test-support/casos-amplos.js";
import { cliente } from "./test-support/chamar-tool.js";
import { TOOL_CASES } from "./test-support/tool-cases.js";

let tools: string[] = [];
let limites = new Map<string, LimiteDaTool>();

beforeAll(async () => {
  tools = await cliente.nomesDasTools();
  limites = await cliente.limitesDasTools();
});

afterAll(async () => {
  await cliente.fechar();
});

describe("Camada 1 — toda tool é coberta por todas as camadas", () => {
  it("casos (2+3), consultas de escolha (4a), perguntas de resposta (4b) e casos amplos cobrem toda tool", () => {
    expect(
      problemasDeCobertura(
        tools,
        [
          { onde: "src/test-support/tool-cases.ts", cobre: TOOL_CASES.map(c => c.tool), ids: TOOL_CASES.map(c => c.id) },
          { onde: "src/evals/fixtures/queries.ts", cobre: FIXTURES.flatMap(f => f.expectedTools), ids: FIXTURES.map(f => f.id) },
          {
            onde: "src/evals/answers.ts",
            cobre: ANSWER_QUESTIONS.map(q => q.tool),
            cita: ANSWER_QUESTIONS.flatMap(q => [q.tool, ...(q.alsoOk ?? [])]),
            ids: ANSWER_QUESTIONS.map(q => q.id)
          },
          { onde: "src/test-support/casos-amplos.ts", cobre: CASOS_AMPLOS.map(c => c.tool) }
        ],
        { minimoDeTools: 17 }
      )
    ).toEqual([]);
  });

  it("camada 3: todo caso tem gravação da MESMA chamada, nenhuma órfã, nenhuma em .json E .json.gz", () => {
    expect(problemasDeGravacao({ casos: TOOL_CASES, pasta: join(process.cwd(), "src", "__fixtures__", "tools") })).toEqual([]);
  });

  it("toda tool com `limite` tem `pagina` (teto sem página deixa dado inalcançável) e caso amplo", () => {
    expect([...limites.keys()].sort()).toEqual([
      "bcb_buscar_serie",
      "bcb_cambio_cotacao",
      "bcb_deflacionar",
      "bcb_focus_expectativas",
      "bcb_focus_selic",
      "bcb_serie_valores"
    ]);
    const { semPagina, excecoesMortas } = limiteSemPaginador(limites);
    expect(semPagina).toEqual([]);
    expect(excecoesMortas).toEqual([]);
    expect([...limites.keys()].filter(t => !CASOS_AMPLOS.some(c => c.tool === t))).toEqual([]);
  });
});
