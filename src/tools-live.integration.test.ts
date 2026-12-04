/**
 * Camada 2 das quatro: toda tool, pelo servidor real, contra as APIs REAIS do BCB (SGS, Olinda e portal),
 * com o check de CONTEÚDO do seu caso (`src/test-support/tool-cases.ts`). Só com `INTEGRATION_TESTS=1`
 * (workflow `integration.yml`). Reprodução verde + aqui vermelho = a FONTE mudou (regravar depois de
 * entender); fonte fora = aviso, não vermelho (`aoVivo` do `@sbissoli/mcp-live-source`).
 *
 * Roda fora da Cloudflare (executor `desktop-br`): o firewall do BCB recusa a rede da Cloudflare desde
 * ~29/11/2026, não a do executor.
 */

import { suiteAoVivo } from "@sbissoli/mcp-live-source/vitest";
import { suiteAoVivoDosCasos } from "@sbissoli/mcp-tool-tests/vitest";
import { cliente } from "./test-support/chamar-tool.js";
import { TOOL_CASES } from "./test-support/tool-cases.js";

suiteAoVivoDosCasos({ casos: TOOL_CASES, cliente, aoVivo: suiteAoVivo().aoVivo });
