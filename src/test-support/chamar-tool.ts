/**
 * O cliente MCP de teste sobre o `createServer` REAL (o mesmo ponto de construção do stdio e do Worker),
 * pelo `@sbissoli/mcp-tool-tests/cliente`: `tools/list` antes de `tools/call`, JSON no fio. Base comum
 * das camadas ao vivo, de reprodução, do gravador e da guarda de cobertura (plano das quatro camadas,
 * aqui desde 04/12/2026).
 *
 * Antes de CADA chamada o índice do portal (`catalog.ts`, 24 h em memória) e o acervo do Deep Research
 * são esquecidos: senão o segundo caso que pede a mesma URL sai da memória, a gravação dele fica vazia e
 * a reprodução passa sem nunca ter ido à "fonte".
 */

import { criarClienteDeTeste } from "@sbissoli/mcp-tool-tests/cliente";
import { _resetCatalogo } from "../catalog.js";
import { _resetDeepResearch } from "../deep-research.js";
import { createServer } from "../register.js";

export const cliente = criarClienteDeTeste({
  criarServidor: () => createServer("0.0.0-test") as never,
  antesDeCadaChamada: () => {
    _resetCatalogo();
    _resetDeepResearch();
  },
});
