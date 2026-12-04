/**
 * Portões de tamanho e de teto, ao vivo: o pior caso de cada tool (`src/test-support/casos-amplos.ts`) e
 * o mesmo com o `limite` MÁXIMO que a tool anuncia cabem nos ~80 mil caracteres que o cliente recebe.
 * Sem gravação: o tamanho é da fonte, que cresce. Só com `INTEGRATION_TESTS=1`.
 */

import { suiteAoVivo } from "@sbissoli/mcp-live-source/vitest";
import { suiteDeTamanho } from "@sbissoli/mcp-tool-tests/vitest";
import { CASOS_AMPLOS } from "./test-support/casos-amplos.js";
import { cliente } from "./test-support/chamar-tool.js";

await suiteDeTamanho({ casos: CASOS_AMPLOS, cliente, aoVivo: suiteAoVivo().aoVivo, nomeDoLimite: "limite" });
