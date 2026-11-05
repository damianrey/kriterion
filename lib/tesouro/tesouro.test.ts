import { describe, expect, it } from "vitest";
import base from "@/data/tesouro.json";
import { lerTitulos, problemaNaBaseTesouro, titulosAVenda } from "./processar";

const PRECOS = [
  "Tipo Titulo;Data Vencimento;Data Base;Taxa Compra Manha;Taxa Venda Manha;PU Compra Manha;PU Venda Manha;PU Base Manha",
  "Tesouro Selic;01/03/2031;30/10/2026;0,10;0,11;20120,75;20101,76;20101,76",
  "Tesouro Selic;01/03/2031;29/10/2026;0,09;0,10;20110,00;20090,00;20090,00",
  "Tesouro Selic;01/03/2027;30/10/2026;0,02;0,03;20210,04;20199,05;20199,05",
  "Tesouro Prefixado;01/01/2029;30/10/2026;14,89;15,01;742,71;740,64;740,64",
  "Tesouro IPCA+;15/08/2032;30/10/2026;7,89;8,01;3083,90;3062,48;3062,48",
  "Tesouro IPCA+ com Juros Semestrais;15/05/2037;30/10/2026;7,76;7,88;4339,54;4301,02;4301,02",
].join("\n");

const VENDAS = [
  "Tipo Titulo;Vencimento do Titulo;Data de Liquidacao da Venda;PU;Quantidade;Valor",
  "Tesouro Selic;01/03/2031;29/10/2026;20110;1;20110",
  "Tesouro Prefixado;01/01/2029;28/10/2026;742;1;742",
  "Tesouro IPCA+;15/08/2032;20/10/2026;3080;1;3080",
  "Tesouro IPCA+ com Juros Semestrais;15/05/2037;29/10/2026;4300;1;4300",
  // Vendido há mais de duas semanas: saiu da prateleira.
  "Tesouro Selic;01/03/2027;01/09/2026;20000;1;20000",
].join("\n");

describe("Tesouro Direto", () => {
  const { ultimaVenda, chaves } = titulosAVenda(VENDAS);
  const { dataBase, titulos } = lerTitulos(PRECOS, chaves);

  it("considera à venda o que foi vendido nas duas últimas semanas", () => {
    expect(ultimaVenda).toBe("2026-10-29");
    expect(chaves.has("Tesouro Selic|2031-03-01")).toBe(true);
    expect(chaves.has("Tesouro Selic|2027-03-01")).toBe(false);
  });

  it("usa o dia mais recente e só os tipos sem pagamentos intermediários", () => {
    expect(dataBase).toBe("2026-10-30");
    expect(titulos.map(({ nome }) => nome)).toEqual([
      "Tesouro IPCA+ 2032",
      "Tesouro Prefixado 2029",
      "Tesouro Selic 2031",
    ]);
  });

  it("lê taxa, preço e mínimo de compra", () => {
    const selic = titulos.find(({ indexador }) => indexador === "selic");
    expect(selic).toMatchObject({ taxa: 0.1, pu: 20120.75, vencimento: "2031-03-01", minimo: 201.21 });
    expect(titulos.find(({ indexador }) => indexador === "pre")?.minimo).toBe(30);
  });

  it("recusa base sem algum dos três tipos", () => {
    expect(problemaNaBaseTesouro(titulos)).toBeNull();
    expect(problemaNaBaseTesouro(titulos.filter(({ indexador }) => indexador !== "ipca"))).toContain("ipca");
  });

  it("a base gerada tem os três tipos à venda", () => {
    expect(problemaNaBaseTesouro(base.titulos as typeof titulos)).toBeNull();
  });
});
