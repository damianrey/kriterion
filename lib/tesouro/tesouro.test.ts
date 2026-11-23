import { describe, expect, it } from "vitest";
import base from "@/data/tesouro.json";
import { lerHistorico, lerTitulos, posicaoDaTaxa, problemaNaBaseTesouro, titulosAVenda } from "./processar";

const PRECOS = [
  "Tipo Titulo;Data Vencimento;Data Base;Taxa Compra Manha;Taxa Venda Manha;PU Compra Manha;PU Venda Manha;PU Base Manha",
  "Tesouro Selic;01/03/2031;30/10/2026;0,10;0,11;20120,75;20101,76;20101,76",
  "Tesouro Selic;01/03/2031;29/10/2026;0,09;0,10;20110,00;20090,00;20090,00",
  "Tesouro Selic;01/03/2027;30/10/2026;0,02;0,03;20210,04;20199,05;20199,05",
  "Tesouro Prefixado;01/01/2029;30/10/2026;14,89;15,01;742,71;740,64;740,64",
  "Tesouro IPCA+;15/08/2032;30/10/2026;7,89;8,01;3083,90;3062,48;3062,48",
  "Tesouro IPCA+ com Juros Semestrais;15/05/2037;30/10/2026;7,76;7,88;4339,54;4301,02;4301,02",
  "Tesouro Prefixado com Juros Semestrais;01/01/2037;30/10/2026;15,23;15,35;780,70;775,57;775,57",
  "Tesouro Renda+ Aposentadoria Extra;15/12/2049;30/10/2026;7,57;7,69;2003,42;1978,47;1978,47",
  "Tesouro Educa+;15/12/2031;30/10/2026;7,69;7,81;3947,84;3934,70;3934,70",
  // Em fase de pagamento: não é mais vendido.
  "Tesouro Educa+;15/12/2030;30/10/2026;7,62;7,74;3432,49;3423,09;3423,09",
  "Tesouro IGPM+ com Juros Semestrais;01/01/2031;30/10/2026;7,80;7,92;8006,65;7962,29;7962,29",
].join("\n");

const VENDAS = [
  "Tipo Titulo;Vencimento do Titulo;Data de Liquidacao da Venda;PU;Quantidade;Valor",
  "Tesouro Selic;01/03/2031;29/10/2026;20110;1;20110",
  "Tesouro Prefixado;01/01/2029;28/10/2026;742;1;742",
  "Tesouro IPCA+;15/08/2032;20/10/2026;3080;1;3080",
  "Tesouro IPCA+ com Juros Semestrais;15/05/2037;29/10/2026;4300;1;4300",
  "Tesouro Prefixado com Juros Semestrais;01/01/2037;29/10/2026;780;1;780",
  // Nas vendas, o Renda+ tem outro nome.
  "Tesouro RendA+;15/12/2049;29/10/2026;2000;1;2000",
  "Tesouro Educa+;15/12/2031;29/10/2026;3940;1;3940",
  "Tesouro IGPM+ com Juros Semestrais;01/01/2031;29/10/2026;8000;1;8000",
  // Vendido há mais de duas semanas: saiu da prateleira.
  "Tesouro Selic;01/03/2027;01/09/2026;20000;1;20000",
].join("\n");

describe("Tesouro Direto", () => {
  const { ultimaVenda, chaves } = titulosAVenda(VENDAS);
  const { dataBase, titulos } = lerTitulos(PRECOS, chaves);

  it("considera à venda o que foi vendido nas duas últimas semanas", () => {
    expect(ultimaVenda).toBe("2026-10-29");
    expect(chaves.has("tesouro selic|2031-03-01")).toBe(true);
    expect(chaves.has("tesouro selic|2027-03-01")).toBe(false);
  });

  it("usa o dia mais recente e os tipos à venda, sem o IGP-M+", () => {
    expect(dataBase).toBe("2026-10-30");
    expect(titulos.map(({ nome }) => nome)).toEqual([
      "Tesouro IPCA+ 2032",
      "Tesouro Prefixado 2029",
      "Tesouro Selic 2031",
      "Tesouro IPCA+ com Juros Semestrais 2037",
      "Tesouro Prefixado com Juros Semestrais 2037",
      "Tesouro Renda+ 2030",
      "Tesouro Educa+ 2027",
    ]);
  });

  it("classifica juros semestrais, Renda+ e Educa+", () => {
    expect(titulos.find(({ fluxo }) => fluxo === "renda")).toMatchObject({
      id: "renda-2049-12-15",
      indexador: "ipca",
      vencimento: "2049-12-15",
      taxa: 7.57,
    });
    expect(titulos.find(({ fluxo, indexador }) => fluxo === "semestral" && indexador === "ipca")?.id).toBe("ipca-semestral-2037-05-15");
    expect(titulos.find(({ id }) => id === "ipca-2032-08-15")?.fluxo).toBe("unico");
  });

  it("lê taxa, preço e mínimo de compra", () => {
    const selic = titulos.find(({ indexador }) => indexador === "selic");
    expect(selic).toMatchObject({ taxa: 0.1, pu: 20120.75, vencimento: "2031-03-01", minimo: 201.21 });
    expect(titulos.find(({ indexador }) => indexador === "pre")?.minimo).toBe(30);
  });

  it("recusa base sem algum dos três tipos de pagamento único", () => {
    expect(problemaNaBaseTesouro(titulos)).toBeNull();
    expect(problemaNaBaseTesouro(titulos.filter(({ id }) => id !== "ipca-2032-08-15"))).toContain("ipca");
  });

  it("a base gerada tem os três tipos à venda", () => {
    expect(problemaNaBaseTesouro(base.titulos as typeof titulos)).toBeNull();
  });
});

describe("Histórico de taxas do Tesouro", () => {
  const CABECALHO = PRECOS.split("\n")[0];
  const csv = [
    CABECALHO,
    // Quarta, quinta e sexta da mesma semana: fica a de sexta.
    "Tesouro IPCA+;15/08/2032;04/11/2026;7,70;7,80;1;1;1",
    "Tesouro IPCA+;15/08/2032;05/11/2026;7,75;7,85;1;1;1",
    "Tesouro IPCA+;15/08/2032;06/11/2026;7,80;7,90;1;1;1",
    // Segunda da semana seguinte.
    "Tesouro IPCA+;15/08/2032;09/11/2026;7,90;8,00;1;1;1",
    // Antes do corte.
    "Tesouro IPCA+;15/08/2032;30/12/2020;4,00;4,10;1;1;1",
    // Fora dos ids pedidos e tipo desconhecido.
    "Tesouro Selic;01/03/2027;06/11/2026;0,02;0,03;1;1;1",
    "Tesouro IGPM+ com Juros Semestrais;01/01/2031;06/11/2026;7,80;7,92;1;1;1",
    "Tesouro Renda+ Aposentadoria Extra;15/12/2049;06/11/2026;7,57;7,69;1;1;1",
  ].join("\n");
  const series = lerHistorico(csv, new Set(["ipca-2032-08-15", "renda-2049-12-15"]), "2021-01-01");

  it("guarda a última taxa de cada semana, em ordem de data", () => {
    expect(series["ipca-2032-08-15"]).toEqual([
      ["2026-11-06", 7.8],
      ["2026-11-09", 7.9],
    ]);
  });

  it("ignora datas antes do corte, títulos fora da venda e tipos desconhecidos", () => {
    expect(Object.keys(series)).toEqual(["ipca-2032-08-15", "renda-2049-12-15"]);
    expect(series["renda-2049-12-15"]).toEqual([["2026-11-06", 7.57]]);
  });

  it("posiciona a taxa de hoje na série e pede ao menos um ano de dados", () => {
    const serie = Array.from({ length: 100 }, (_, i) => [`2025-01-${i}`, 5 + i / 100] as [string, number]);
    const posicao = posicaoDaTaxa(6, serie)!;
    expect(posicao.percentil).toBe(1);
    expect(posicao.minimo).toBe(5);
    expect(posicao.maximo).toBeCloseTo(5.99);
    expect(posicao.desde).toBe("2025-01-0");
    expect(posicaoDaTaxa(4, serie)!.percentil).toBe(0);
    expect(posicaoDaTaxa(6, serie.slice(0, 51))).toBeNull();
    expect(posicaoDaTaxa(6, undefined)).toBeNull();
  });
});
