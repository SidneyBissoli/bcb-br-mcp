/**
 * O desvio do 403 do firewall do BCB pelo intermediário (plano B, 14/12/2026).
 *
 * O que este arquivo prende:
 *   - sem configuração, nada muda (o stdio nunca liga o desvio);
 *   - o desvio só entra no 403, e só para os três hosts do BCB;
 *   - quando o intermediário não traz a marca (fora do ar, chave errada, 404
 *     dele), o usuário recebe o 403 ORIGINAL — nunca um "série não encontrada"
 *     inventado pelo 404 do intermediário.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { ErroHttpBcb, configurarDesvio, fetchBcbApi, fetchComDesvio, MARCA_DO_DESVIO } from "./shared.js";

const SGS = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/1?formato=json";
const BASE = "https://relay.teste";
const CORPO_403 = "<html>A sua requisição foi rejeitada. Código de erro: 20261214T000000Z-abc</html>";

function r403(): Response {
  return new Response(CORPO_403, { status: 403, headers: { "Content-Type": "text/html" } });
}

function rJson(dado: unknown, marca = true): Response {
  return new Response(JSON.stringify(dado), {
    status: 200,
    headers: { "Content-Type": "application/json", ...(marca ? { [MARCA_DO_DESVIO]: "bcb" } : {}) }
  });
}

/** Dubla o fetch global com uma resposta por chamada, na ordem. */
function dublar(...respostas: Array<Response | Error>) {
  const fila = [...respostas];
  const espiao = vi.fn(async (_input: string | URL | Request, _init?: RequestInit) => {
    const proxima = fila.shift();
    if (proxima === undefined) throw new Error("chamada a mais");
    if (proxima instanceof Error) throw proxima;
    return proxima;
  });
  vi.stubGlobal("fetch", espiao);
  return espiao;
}

afterEach(() => {
  configurarDesvio(undefined);
  vi.unstubAllGlobals();
});

describe("fetchComDesvio", () => {
  it("sem desvio configurado, o 403 passa como está (uma chamada só)", async () => {
    const f = dublar(r403());
    const r = await fetchComDesvio(SGS);
    expect(r.status).toBe(403);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("com desvio, resposta direta boa não desvia", async () => {
    configurarDesvio({ base: BASE, chave: "k" });
    const f = dublar(rJson([{ data: "01/12/2026", valor: "1" }], false));
    const r = await fetchComDesvio(SGS);
    expect(r.status).toBe(200);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("403 vai ao intermediário com host+caminho+consulta e a chave", async () => {
    configurarDesvio({ base: `${BASE}/`, chave: "segredo" });
    const f = dublar(r403(), rJson([{ data: "01/12/2026", valor: "15" }]));
    const r = await fetchComDesvio(SGS, { headers: { Accept: "application/json" } });
    expect(r.status).toBe(200);
    expect(f).toHaveBeenCalledTimes(2);
    const [url, init] = f.mock.calls[1]!;
    expect(url).toBe(`${BASE}/api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/1?formato=json`);
    const h = new Headers(init?.headers);
    expect(h.get("X-Relay-Key")).toBe("segredo");
    expect(h.get("Accept")).toBe("application/json");
  });

  it("intermediário sem a marca (404 dele) devolve o 403 original, com o corpo", async () => {
    configurarDesvio({ base: BASE, chave: "errada" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    dublar(r403(), new Response("", { status: 404 }));
    const r = await fetchComDesvio(SGS);
    expect(r.status).toBe(403);
    expect(await r.text()).toBe(CORPO_403);
  });

  it("intermediário fora do ar devolve o 403 original", async () => {
    configurarDesvio({ base: BASE, chave: "k" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    dublar(r403(), new TypeError("fetch failed"));
    const r = await fetchComDesvio(SGS);
    expect(r.status).toBe(403);
    expect(await r.text()).toBe(CORPO_403);
  });

  it("host fora da lista não desvia", async () => {
    configurarDesvio({ base: BASE, chave: "k" });
    const f = dublar(r403());
    const r = await fetchComDesvio("https://www.bcb.gov.br/qualquer");
    expect(r.status).toBe(403);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("configuração incompleta desliga o desvio", async () => {
    configurarDesvio({ base: BASE, chave: "" });
    const f = dublar(r403());
    expect((await fetchComDesvio(SGS)).status).toBe(403);
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe("fetchBcbApi com o desvio", () => {
  it("o dado chega pelo intermediário quando o direto é 403", async () => {
    configurarDesvio({ base: BASE, chave: "k" });
    dublar(r403(), rJson([{ data: "27/01/2027", valor: "13.75" }]));
    await expect(fetchBcbApi(SGS, 5000, 1)).resolves.toEqual([{ data: "27/01/2027", valor: "13.75" }]);
  });

  it("com o intermediário recusando, o erro continua sendo o do firewall", async () => {
    configurarDesvio({ base: BASE, chave: "k" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    dublar(r403(), new Response("", { status: 404 }));
    const erro = await fetchBcbApi(SGS, 5000, 1).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroHttpBcb);
    expect((erro as ErroHttpBcb).status).toBe(403);
    expect((erro as Error).message).toContain("firewall");
  });
});
