/**
 * Dificuldade de obtenção na telemetria (blob11/double4/double5, desde a 2.0.0).
 *
 * O caminho inteiro, como em produção: `buildServer` → `registerAll` →
 * `dispatchToolMedido` (lê `call.retrieval()` ainda dentro do `withCall`) →
 * `FormaDaChamada.obtencao` → `withAnalytics` → `writeDataPoint`. O hook roda
 * DEPOIS que o escopo do coletor fechou; se a ponte quebrar, a linha sai com
 * "", 0, 0 e estes casos acusam.
 *
 * Tempo 2 do contrato de proveniência 2.0 (desde a 2.1.0): a medição sai da
 * resposta — nem `structuredContent`, nem `content`, nem `_meta` carregam
 * `retrieval` — e fica SÓ na telemetria, com os mesmos números de antes.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport, type McpServer } from "@modelcontextprotocol/server";

import { withAnalytics, type RequestTag } from "../src/analytics.js";
import { buildServer } from "../src/server.js";

interface DataPoint {
  indexes?: string[];
  blobs?: string[];
  doubles?: number[];
}

function fakeDataset(): { points: DataPoint[]; dataset: AnalyticsEngineDataset } {
  const points: DataPoint[] = [];
  return {
    points,
    dataset: {
      writeDataPoint: (p?: unknown) => {
        points.push(p as DataPoint);
      },
    } as AnalyticsEngineDataset,
  };
}

const TAG: RequestTag = { self: false, country: "BR", asOrg: "Teste", sessao: "" };

async function connect(server: McpServer) {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "worker-test", version: "0.0.0" });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return client;
}

const OBS = [
  { data: "01/01/2026", valor: "0.33" },
  { data: "01/02/2026", valor: "0.70" },
  { data: "01/03/2026", valor: "0.56" },
  { data: "01/04/2026", valor: "0.43" },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("obtenção na linha da chamada de tool", () => {
  it("chamada que foi à origem grava a medição REAL: anomalia em blob11, idas e tentativas em double4/double5", async () => {
    // A 1ª tentativa de cada URL falha com 503; a repetição traz o dado.
    const vistas = new Set<string>();
    let tentativas = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input instanceof Request ? input.url : input);
        tentativas++;
        if (!vistas.has(url)) {
          vistas.add(url);
          return new Response("indisponível", { status: 503 });
        }
        return Response.json(OBS);
      }),
    );
    const { points, dataset } = fakeDataset();
    const client = await connect(buildServer(withAnalytics(() => {}, dataset, TAG)));
    const r = await client.callTool({ name: "bcb_serie_ultimos", arguments: { codigo: 433, quantidade: 3 } });
    await Promise.resolve();
    expect(r.isError).not.toBe(true);

    // (c) o fio mudou: nenhum canal da resposta carrega o `retrieval` (contrato 2.0).
    const prov = (r.structuredContent as { provenance: Record<string, unknown> }).provenance;
    expect(prov).not.toHaveProperty("retrieval");
    expect(JSON.stringify(r.structuredContent)).not.toContain("retrieval");
    expect(JSON.stringify(r.content)).not.toContain("retrieval");
    expect(JSON.stringify(r._meta ?? {})).not.toContain("retrieval");

    // (a) a linha de telemetria carrega a medição REAL: idas = URLs distintas,
    // tentativas = chamadas ao fetch, um 503 superado por ida.
    const idas = vistas.size;
    expect(tentativas).toBeGreaterThan(idas);
    expect(points).toHaveLength(1);
    const p = points[0]!;
    expect(p.blobs?.[0]).toBe("bcb_serie_ultimos");
    expect(p.blobs?.[1]).toBe("ok");
    expect(p.blobs).toHaveLength(11);
    expect(p.blobs?.[10]).toBe(`http_5xx:${idas}`);
    expect(p.doubles).toEqual([0, 0, 0, idas, tentativas]);
    expect(p.doubles?.[3]).toBeGreaterThan(0);
    await client.close();
  });

  it("chamada sem ida à origem (catálogo curado) grava \"\", 0, 0", async () => {
    const fetchSpy = vi.fn(async () => Response.json([]));
    vi.stubGlobal("fetch", fetchSpy);
    const { points, dataset } = fakeDataset();
    const client = await connect(buildServer(withAnalytics(() => {}, dataset, TAG)));
    const r = await client.callTool({ name: "bcb_series_populares", arguments: {} });
    await Promise.resolve();
    expect(r.isError).not.toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(points).toHaveLength(1);
    expect(points[0]!.blobs?.[10]).toBe("");
    expect(points[0]!.doubles).toEqual([0, 0, 0, 0, 0]);
    await client.close();
  });

  it("a falha também leva a medição: erro com idas grava double1 = 1 e as tentativas", async () => {
    // 404 não é repetível: uma ida, uma tentativa, a anomalia final registrada.
    vi.stubGlobal("fetch", vi.fn(async () => new Response("not found", { status: 404 })));
    const { points, dataset } = fakeDataset();
    const client = await connect(buildServer(withAnalytics(() => {}, dataset, TAG)));
    const r = await client.callTool({ name: "bcb_serie_valores", arguments: { codigo: 433 } });
    await Promise.resolve();
    expect(r.isError).toBe(true);
    expect(points).toHaveLength(1);
    expect(points[0]!.blobs?.[1]).toBe("error");
    expect(points[0]!.doubles?.[0]).toBe(1);
    expect(points[0]!.doubles?.[3]).toBeGreaterThan(0);
    expect(points[0]!.doubles?.[4]).toBeGreaterThanOrEqual(points[0]!.doubles![3]!);
    await client.close();
  });
});
