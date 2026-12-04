/**
 * Gravador da camada 3 (`npm run fixtures:record`, ou `-- <trecho do id>` para só alguns casos): roda cada
 * caso de `src/test-support/tool-cases.ts` contra as APIs REAIS do BCB e grava as idas em
 * `src/__fixtures__/tools/<id>.json[.gz]` — só quando o check do próprio caso passa. O laço é o
 * `gravarCasos` do `@sbissoli/mcp-tool-tests`; gravação nunca se escreve à mão.
 *
 * Grave fora da Cloudflare (laptop, desktop, runner do GitHub): o firewall do BCB recusa a rede dela.
 * Regravar `focus-referencias-anual` move o instante em que a reprodução congela o relógio
 * (`src/tool-replay.test.ts`): regrave o conjunto inteiro no mesmo dia.
 */

import { join } from "node:path";
import { gravarCasos } from "@sbissoli/mcp-tool-tests";
import { cliente } from "../src/test-support/chamar-tool.js";
import { TOOL_CASES } from "../src/test-support/tool-cases.js";

const r = await gravarCasos({
  casos: TOOL_CASES,
  cliente,
  pasta: join(process.cwd(), "src", "__fixtures__", "tools"),
  filtros: process.argv.slice(2)
});
// O servidor stdio segura o laço de eventos: a saída é explícita.
process.exit(r.falhos.length > 0 ? 1 : 0);
