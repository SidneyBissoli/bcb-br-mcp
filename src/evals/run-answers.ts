/**
 * Executor da avaliação de respostas (camada 4b; perguntas em `answers.ts`).
 *
 *   npm run eval:answers -- --url http://localhost:8787/mcp   # Worker local (cd worker && npm run dev)
 *   npm run eval:answers                                     # produção (hoje bloqueada pelo firewall do BCB)
 *   npm run eval:answers -- --only a-variacao a-fetch
 *
 * O executor é o `@sbissoli/mcp-evals/answers`: cada pergunta é uma sessão `claude -p` que vê SÓ este
 * servidor, na ASSINATURA do CLI logado (o executor tira ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN do
 * ambiente do filho). Rodada parcial (`--only`) se acrescenta ao relatório do dia
 * (`src/evals/results/answers-<data>.md`). Sai 1 quando alguma pergunta reprova.
 *
 * Não confundir com `src/evals/run.ts` (escolha de tool pela API da Anthropic, que COBRA).
 */

import { join } from "node:path";
import { passed, runAnswerEval } from "@sbissoli/mcp-evals/answers";
import { ANSWER_QUESTIONS } from "./answers.js";

const { outcomes, file } = await runAnswerEval({
  server: "bcb",
  defaultUrl: "https://bcb.sidneybissoli.com/mcp",
  questions: ANSWER_QUESTIONS,
  resultsDir: join(process.cwd(), "src", "evals", "results")
});
const falhas = outcomes.filter(o => !passed(o)).length;
console.log(`\n${outcomes.length - falhas}/${outcomes.length} passaram — ${file}`);
process.exit(falhas > 0 ? 1 : 0);
