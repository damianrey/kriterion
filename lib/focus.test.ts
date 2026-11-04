import { describe, expect, it } from "vitest";
import { extrairCurvaFocus, urlFocus } from "./focus";

describe("urlFocus", () => {
  const url = urlFocus("Selic", 2026);

  it("usa $ literal e %20: a API Olinda recusa + e %24", () => {
    expect(url).toContain("?$filter=");
    expect(url).toContain("&$top=40");
    expect(url).toContain("Data%20desc");
    expect(url).not.toContain("+");
    expect(url).not.toContain("%24");
  });

  it("consulta quatro anos a partir do ano informado", () => {
    const filtro = decodeURIComponent(url);
    expect(filtro).toContain("Indicador eq 'Selic'");
    expect(filtro).toContain("DataReferencia eq '2026'");
    expect(filtro).toContain("DataReferencia eq '2029'");
  });
});

describe("extrairCurvaFocus", () => {
  it("fica com o boletim mais recente de cada ano e ordena por ano", () => {
    const { curva, data } = extrairCurvaFocus([
      { Data: "2026-10-16", DataReferencia: "2027", Mediana: 12 },
      { Data: "2026-10-23", DataReferencia: "2027", Mediana: 11.75 },
      { Data: "2026-10-23", DataReferencia: "2026", Mediana: 13.25 },
    ]);
    expect(curva).toEqual([
      { ano: 2026, valor: 13.25 },
      { ano: 2027, valor: 11.75 },
    ]);
    expect(data).toBe("2026-10-23");
  });

  it("lista vazia não tem data", () => {
    expect(extrairCurvaFocus([])).toEqual({ curva: [], data: null });
  });
});
