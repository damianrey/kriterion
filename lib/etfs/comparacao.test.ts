import { describe, expect, it } from "vitest";
import base from "@/data/etfs.json";
import baseEua from "@/data/etfs-eua.json";
import { MERCADO_ETFS_EUA } from "@/config/classes/etfs";
import { ETFS_B3 } from "@/config/etfs-b3";
import { ETFS_EUA } from "@/config/etfs-eua";
import { ETFS_EUA_PADRAO } from "@/config/etfs-padrao";
import { compararEtfs } from "./comparacao";
import { lerCotahist } from "../acoes/processar-cvm";
import { lerPatrimonios, problemaNaBaseEtfs } from "./processar-b3";
import {
  chaveDoCik,
  lerFatosDeTrust,
  lerFundosSec,
  lerPatrimoniosNport,
  lerTaxasDeProspectos,
} from "./processar-sec";
import type { Etf } from "./types";

function etf(parcial: Partial<Etf>): Etf {
  return {
    t: "AAAA11",
    cnpj: "1",
    nome: "Teste",
    categoria: "ibovespa",
    taxa: 0.1,
    fonteTaxa: "gestora",
    urlTaxa: "https://exemplo.test",
    preco: 100,
    volume: 50_000_000,
    patrimonio: 2_000_000_000,
    dataPatrimonio: "2026-10-26",
    ...parcial,
  };
}

const comparar = (lista: Etf[]) =>
  compararEtfs({ selecao: lista.map(({ t }, cor) => ({ ticker: t, cor })), base: lista });

describe("compararEtfs", () => {
  const barato = etf({ t: "BARA11", taxa: 0.05 });
  const caro = etf({ t: "CARO11", taxa: 1.5 });

  it("na mesma categoria, a taxa menor vem primeiro", () => {
    expect(comparar([caro, barato]).ranking).toEqual(["BARA11", "CARO11"]);
  });

  it("com a mesma nota, o resumo informa o empate", () => {
    const resumo = comparar([barato, etf({ t: "BARB11", taxa: 0.05 })]).resumo.join(" ");
    expect(resumo).toContain("BARA11 e BARB11 empatam");
  });

  it("categorias diferentes não formam ranking", () => {
    const resultado = comparar([barato, etf({ t: "CRIP11", categoria: "cripto" })]);
    expect(resultado.mesmaCategoria).toBe(false);
    expect(resultado.ranking).toEqual([]);
    expect(resultado.resumo.join(" ")).toContain("não formam um ranking");
    expect(resultado.resumo.join(" ")).not.toContain("maior nota");
  });

  it("liquidez baixa e patrimônio pequeno limitam a nota", () => {
    const fraco = etf({ t: "FRAC11", taxa: 0.05, volume: 500_000 });
    const { pontuacao } = comparar([fraco, barato]).resultados[0];
    expect(pontuacao.nota).toBeLessThanOrEqual(49);
    const pequeno = etf({ t: "PEQU11", patrimonio: 50_000_000 });
    expect(comparar([pequeno, barato]).resultados[0].alertas[0].id).toBe("patrimonio_pequeno");
  });

  it("pesos manuais mudam a nota", () => {
    const manuais = compararEtfs({
      selecao: [{ ticker: "CARO11", cor: 0 }],
      base: [caro],
      pesosManuais: { custo: 100, liquidez: 0, patrimonio: 0 },
    });
    expect(manuais.resultados[0].pontuacao.nota).toBe(0);
  });

  it("não usa linguagem de recomendação", () => {
    expect(comparar([caro, barato]).resumo.join(" ").toLowerCase()).not.toMatch(
      /\b(compre|venda|invista|recomend)/,
    );
  });

  it("sem ETFs válidos, não quebra", () => {
    expect(compararEtfs({ selecao: [], base: [] }).resumo).toEqual([]);
  });
});

describe("ETFs dos EUA", () => {
  const eua = (parcial: Partial<Etf>) =>
    etf({ categoria: "eua-sp500", volume: 0, fonteTaxa: "sec", ...parcial });
  const compararEua = (lista: Etf[]) =>
    compararEtfs({
      selecao: lista.map(({ t }, cor) => ({ ticker: t, cor })),
      base: lista,
      mercado: MERCADO_ETFS_EUA,
    });

  it("volume zero não penaliza: a liquidez fica fora da nota", () => {
    const [resultado] = compararEua([eua({ t: "AAA", taxa: 0.02, patrimonio: 2e11 })]).resultados;
    expect(resultado.pontuacao.nota).toBe(100);
    expect(resultado.alertas).toEqual([]);
    expect(resultado.pontuacao.contribuicoes.map(({ id }) => id)).toEqual(["custo", "patrimonio"]);
  });

  it("na mesma categoria, a taxa menor vem primeiro e o patrimônio sai em dólar", () => {
    const resultado = compararEua([
      eua({ t: "CARO", taxa: 0.4 }),
      eua({ t: "BARA", taxa: 0.03 }),
    ]);
    expect(resultado.ranking).toEqual(["BARA", "CARO"]);
    const patrimonio = resultado.resultados[0].pontuacao.contribuicoes.find(
      ({ id }) => id === "patrimonio",
    );
    expect(patrimonio?.valorTexto).toContain("US$");
  });

  it("patrimônio pequeno limita a nota", () => {
    const [resultado] = compararEua([eua({ t: "PEQ", taxa: 0.03, patrimonio: 5e7 })]).resultados;
    expect(resultado.pontuacao.nota).toBeLessThanOrEqual(49);
  });
});

describe("arquivos da SEC", () => {
  const sub = "adsh\tcik\tfiled\nA\t1\t20260101\nB\t1\t20260601\nC\t2\t20260301";
  const num = [
    "adsh\ttag\tseries\tclass\totherdims\tvalue",
    "A\tExpensesOverAssets\tS1\t\tClass=C1;\t0.0010",
    "B\tExpensesOverAssets\tS1\t\tClass=C1;\t0.0012",
    "B\tNetExpensesOverAssets\tS1\t\tClass=C1;\t0.0003",
    "C\tExpensesOverAssets\tS2\t\t\t0.0945",
    "C\tOtherExpensesOverAssets\tS3\t\t\t0.0001",
  ].join("\n");

  it("fica com a entrega mais recente e prefere a taxa com desconto", () => {
    const taxas = lerTaxasDeProspectos(num, sub);
    expect(taxas.get("C1")).toEqual({ taxa: 0.03, data: "2026-06-01", adsh: "B", liquida: true });
  });

  it("linha sem classe vale para a série, e outras contas são ignoradas", () => {
    const taxas = lerTaxasDeProspectos(num.replace("0.0945", "0.0005"), sub);
    expect(taxas.get("S2")?.taxa).toBe(0.05);
    expect(taxas.has("S3")).toBe(false);
  });

  it("descarta taxa impossível", () => {
    expect(lerTaxasDeProspectos(num, sub).has("S2")).toBe(false);
  });

  it("acha o patrimônio mais novo por data, não por ordem do texto", () => {
    const patrimonios = lerPatrimoniosNport({
      submissoes: "ACCESSION_NUMBER\tREPORT_DATE\nA\t30-SEP-2025\nB\t31-MAY-2026\nC\t30-JUN-2026",
      fundos: "ACCESSION_NUMBER\tSERIES_ID\tNET_ASSETS\nB\tS1\t200\nA\tS1\t100\nC\tN/A\t300",
      registrantes: "ACCESSION_NUMBER\tCIK\nC\t0000884394",
    });
    expect(patrimonios.get("S1")).toEqual({ patrimonio: 200, data: "2026-05-31" });
    expect(patrimonios.get(chaveDoCik(884394))).toEqual({ patrimonio: 300, data: "2026-06-30" });
  });

  it("marca série que reúne o ETF e outras classes", () => {
    const { classesPorSerie, fundos } = lerFundosSec([
      [1, "S1", "C1", "VFIAX"],
      [1, "S1", "C2", "VOO"],
      [2, "S2", "C3", "IVV"],
    ]);
    expect(classesPorSerie.get(fundos.get("VOO")!.serie)).toBe(2);
    expect(classesPorSerie.get(fundos.get("IVV")!.serie)).toBe(1);
  });

  it("em balanços, usa o dado mais recente entre as contas", () => {
    const fatos = lerFatosDeTrust({
      "us-gaap": {
        Assets: { units: { USD: [{ end: "2014-12-31", val: 1, form: "10-K" }] } },
        AssetsFairValueDisclosure: { units: { USD: [{ end: "2026-06-30", val: 5e10, form: "10-Q" }] } },
        ManagementAndServiceFeesBaseRate: {
          units: { pure: [{ end: "2026-06-30", val: 0.0025, form: "10-Q", accn: "X" }] },
        },
      },
    });
    expect(fatos).toMatchObject({ taxa: 0.25, patrimonio: 5e10, dataPatrimonio: "2026-06-30" });
  });

  it("sem taxa no balanço, o fundo fica de fora", () => {
    expect(lerFatosDeTrust({ "us-gaap": {} })).toBeNull();
  });
});

describe("arquivos da B3 e da CVM", () => {
  const registro = (bdi: string, mercado: string, ticker: string) =>
    `01${"20261030"}${bdi}${ticker.padEnd(12)}${mercado}`.padEnd(108, " ") +
    "0000000016540".padEnd(62, " ") +
    "000000213450000000";

  it("lê só cotas de fundos no mercado à vista", () => {
    const cotacoes = lerCotahist(
      [registro("14", "010", "BOVA11"), registro("02", "010", "PETR4"), registro("14", "020", "XXXX11")].join("\n"),
      "14",
    );
    expect([...cotacoes.keys()]).toEqual(["BOVA11"]);
    expect(cotacoes.get("BOVA11")?.preco).toBe(165.4);
  });

  it("lê o patrimônio só de fundos de índice ativos", () => {
    const texto = [
      "CNPJ_Classe;Tipo_Classe;Situacao;Patrimonio_Liquido;Data_Patrimonio_Liquido",
      "1;Classes de Cotas de Fundos FIIM;Em Funcionamento Normal;100.50;2026-10-26",
      "2;Classes de Cotas de Fundos FIIM;Cancelado;90;2026-10-26",
      "3;FIF;Em Funcionamento Normal;80;2026-10-26",
    ].join("\n");
    const patrimonios = lerPatrimonios(texto);
    expect([...patrimonios.keys()]).toEqual(["1"]);
    expect(patrimonios.get("1")).toEqual({ patrimonio: 100.5, data: "2026-10-26" });
  });

  it("recusa base incompleta", () => {
    expect(problemaNaBaseEtfs(["AAAA11"], ["BOVA11"])).toContain("BOVA11");
    expect(problemaNaBaseEtfs(["BOVA11"], ["BOVA11"])).toContain("só 1");
    const base = Array.from({ length: 100 }, (_, i) => `ETF${i}11`);
    expect(problemaNaBaseEtfs(base, [], 100)).toBeNull();
    expect(problemaNaBaseEtfs(base.slice(0, 60), [], 100)).toContain("caiu de 100 para 60");
  });
});

describe("tabela e base gerada", () => {
  it("tem tickers e CNPJs únicos e taxa com fonte", () => {
    expect(new Set(ETFS_B3.map(({ t }) => t)).size).toBe(ETFS_B3.length);
    expect(new Set(ETFS_B3.map(({ cnpj }) => cnpj)).size).toBe(ETFS_B3.length);
    for (const { taxa, urlTaxa } of ETFS_B3) {
      expect(taxa).toBeGreaterThan(0);
      expect(urlTaxa).toMatch(/^https:\/\//);
    }
  });

  it("a lista dos EUA não repete códigos, e a base tem preço, taxa e patrimônio de todos", () => {
    expect(new Set(ETFS_EUA.map(({ t }) => t)).size).toBe(ETFS_EUA.length);
    expect(baseEua.etfs.length).toBeGreaterThanOrEqual(25);
    for (const { taxa, preco, patrimonio, urlTaxa } of baseEua.etfs) {
      expect(preco).toBeGreaterThan(0);
      expect(taxa).toBeGreaterThan(0);
      expect(patrimonio).toBeGreaterThan(0);
      expect(urlTaxa).toMatch(/^https:\/\/www\.sec\.gov\//);
    }
    for (const { ticker } of ETFS_EUA_PADRAO) {
      expect(baseEua.etfs.some(({ t }) => t === ticker)).toBe(true);
    }
  });

  it("todo ETF da base tem preço, volume e patrimônio", () => {
    expect(base.etfs.length).toBeGreaterThanOrEqual(25);
    for (const { preco, volume, patrimonio } of base.etfs) {
      expect(preco).toBeGreaterThan(0);
      expect(volume).toBeGreaterThan(0);
      expect(patrimonio).toBeGreaterThan(0);
    }
  });
});
