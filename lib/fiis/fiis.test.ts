import { describe, expect, it } from "vitest";
import base from "@/data/fiis.json";
import { FIIS_PADRAO } from "@/config/fiis-padrao";
import { compararFiis, metricasDoFii } from "./comparacao";
import {
  cnpjPorIsin,
  composicaoDaCarteira,
  lerInformesFii,
  problemaNaBaseFiis,
  resumirMeses,
  tipoPelaCarteira,
  type InformeFii,
  type MesFii,
} from "./processar-cvm";
import { medianasPorSegmento } from "./setor";
import type { Fii } from "./types";

function fii(parcial: Partial<Fii>): Fii {
  return {
    t: "AAAA11",
    cnpj: "1",
    nome: "Teste",
    tipo: "tijolo",
    segmento: "Logística",
    composicao: { imoveis: 1, papel: 0, fundos: 0 },
    preco: 100,
    volume: 20_000_000,
    vpCota: 100,
    patrimonio: 5_000_000_000,
    rendimento12m: 10,
    mesesRendimento: 12,
    variacaoRendimento: 0.05,
    taxaAdm: 0.5,
    cotistas: 100_000,
    amortizou: false,
    publicoQualificado: false,
    dataInforme: "2026-09-01",
    ...parcial,
  };
}

const comparar = (lista: Fii[]) =>
  compararFiis({
    selecao: lista.map(({ t }, cor) => ({ ticker: t, cor })),
    base: lista,
    perfil: "moderado",
  });

describe("compararFiis", () => {
  const barato = fii({ t: "BARA11", preco: 85 });
  const caro = fii({ t: "CARO11", preco: 130 });

  it("calcula rendimento e P/VP pelo preço", () => {
    expect(metricasDoFii(barato)).toEqual({ dividendYield: (10 / 85) * 100, pvp: 0.85 });
  });

  it("no mesmo tipo, forma ranking", () => {
    expect(comparar([caro, barato]).ranking).toEqual(["BARA11", "CARO11"]);
  });

  it("tipos diferentes não formam ranking", () => {
    const resultado = comparar([barato, fii({ t: "PAPE11", tipo: "papel" })]);
    expect(resultado.mesmoTipo).toBe(false);
    expect(resultado.ranking).toEqual([]);
    expect(resultado.resumo.join(" ")).toContain("não formam um ranking");
  });

  it("liquidez baixa e patrimônio pequeno limitam a nota", () => {
    const [resultado] = comparar([fii({ t: "PEQU11", patrimonio: 100_000_000 }), barato]).resultados;
    expect(resultado.pontuacao.nota).toBeLessThanOrEqual(49);
    expect(resultado.alertas[0].id).toBe("patrimonio_pequeno");
  });

  it("avisos não mudam a nota", () => {
    const normal = comparar([barato, caro]).resultados[0];
    const avisado = comparar([{ ...barato, amortizou: true, publicoQualificado: true }, caro])
      .resultados[0];
    expect(avisado.pontuacao.nota).toBe(normal.pontuacao.nota);
    expect(avisado.alertas.map(({ id }) => id)).toEqual(["amortizacao", "qualificado"]);
  });

  it("o perfil muda os pesos", () => {
    const estavel = fii({ t: "ESTA11", rendimento12m: 8, variacaoRendimento: 0.02 });
    const volatil = fii({ t: "VOLA11", rendimento12m: 13, variacaoRendimento: 0.5 });
    const ordem = (perfil: "conservador" | "arrojado") =>
      compararFiis({
        selecao: [
          { ticker: "ESTA11", cor: 0 },
          { ticker: "VOLA11", cor: 1 },
        ],
        base: [estavel, volatil],
        perfil,
      }).ranking[0];
    expect(ordem("conservador")).toBe("ESTA11");
    expect(ordem("arrojado")).toBe("VOLA11");
  });

  it("não usa linguagem de recomendação", () => {
    expect(comparar([caro, barato]).resumo.join(" ").toLowerCase()).not.toMatch(
      /\b(compre|venda|invista|recomend)/,
    );
  });
});

describe("informes da CVM", () => {
  const mes = (data: string, dy: number, vpCota = 100): MesFii => ({
    data,
    vpCota,
    patrimonio: 1e9,
    dividendYield: dy,
    taxaAdm: 0.0005,
    amortizacao: 0,
    cotistas: 10,
  });

  it("classifica pela carteira, e não pelo segmento declarado", () => {
    const papel = composicaoDaCarteira({ Direitos_Bens_Imoveis: "288", CRI_CRA: "3893", FII: "718" });
    expect(tipoPelaCarteira(papel)).toBe("papel");
    expect(tipoPelaCarteira({ imoveis: 0.5, papel: 0.3, fundos: 0.2 })).toBe("hibrido");
    expect(tipoPelaCarteira({ imoveis: 0, papel: 0.1, fundos: 0.9 })).toBe("fundo-de-fundos");
  });

  it("não conta o CRI duas vezes nos dois leiautes", () => {
    const { papel, imoveis } = composicaoDaCarteira({ CRI: "50", CRI_CRA: "50", Direitos_Bens_Imoveis: "50" });
    expect(papel).toBe(0.5);
    expect(imoveis).toBe(0.5);
  });

  it("soma 12 meses de rendimento e anualiza históricos curtos", () => {
    const ano = Array.from({ length: 14 }, (_, i) => mes(`2026-${i}`, 0.01));
    expect(resumirMeses(ano)).toMatchObject({ rendimento12m: 12, mesesRendimento: 12, variacaoRendimento: 0 });
    const curto = resumirMeses([mes("a", 0.01), mes("b", 0.01), mes("c", 0.01)]);
    expect(curto?.rendimento12m).toBeCloseTo(12);
    expect(curto?.taxaAdm).toBeCloseTo(0.6);
  });

  it("mede a variação dos rendimentos", () => {
    const resumo = resumirMeses([mes("a", 0.005), mes("b", 0.015)]);
    expect(resumo?.variacaoRendimento).toBeCloseTo(0.5);
  });

  it("junta os arquivos, fica com a última versão e guarda o último ISIN preenchido", () => {
    const geral = [
      "CNPJ_Fundo_Classe;Data_Referencia;Versao;Nome_Fundo_Classe;Codigo_ISIN;Segmento_Atuacao;Publico_Alvo",
      "1;2026-08-01;1;FII A;BRAAAACTF001;Logística;INVESTIDORES EM GERAL",
      "1;2026-09-01;1;FII A;;Logística;INVESTIDORES EM GERAL",
    ].join("\n");
    const complemento = [
      "CNPJ_Fundo_Classe;Data_Referencia;Versao;Valor_Patrimonial_Cotas;Percentual_Dividend_Yield_Mes",
      "1;2026-09-01;1;100;0.01",
      "1;2026-09-01;2;100;0.02",
    ].join("\n");
    const ativoPassivo = "CNPJ_Fundo_Classe;Data_Referencia;Versao;CRI_CRA\n1;2026-09-01;1;10";
    const informe = lerInformesFii([{ geral, complemento, ativoPassivo }]).get("1")!;
    expect(informe.isin).toBe("BRAAAACTF001");
    expect(informe.meses).toHaveLength(1);
    expect(informe.meses[0].dividendYield).toBe(0.02);
    expect(informe.composicao.papel).toBe(1);
  });

  it("liga pelo ISIN exato ou pela raiz única", () => {
    const informes = [
      { cnpj: "1", isin: "BRAAAACTF001" },
      { cnpj: "2", isin: "BRBBBBCTF001" },
      { cnpj: "3", isin: "BRBBBBCTF019" },
    ] as InformeFii[];
    const achar = cnpjPorIsin(informes);
    expect(achar("BRAAAACTF001")).toBe("1");
    expect(achar("BRAAAACTF019")).toBe("1");
    expect(achar("BRBBBBCTF027")).toBeNull();
  });

  it("recusa base incompleta", () => {
    expect(problemaNaBaseFiis(["AAAA11"], ["HGLG11"])).toContain("HGLG11");
    expect(problemaNaBaseFiis(["HGLG11"], ["HGLG11"])).toContain("só 1");
  });

  it("recusa uma base que encolheu mais de 30% frente à anterior", () => {
    const base = Array.from({ length: 100 }, (_, i) => `FII${i}11`);
    expect(problemaNaBaseFiis(base, [], 100)).toBeNull();
    expect(problemaNaBaseFiis(base.slice(0, 80), [], 100)).toBeNull();
    expect(problemaNaBaseFiis(base.slice(0, 60), [], 100)).toContain("caiu de 100 para 60");
  });
});

describe("base gerada", () => {
  it("tem os FIIs padrão, todos do mesmo tipo", () => {
    const padrao = FIIS_PADRAO.map(({ ticker }) => base.fiis.find(({ t }) => t === ticker));
    expect(padrao.every(Boolean)).toBe(true);
    expect(new Set(padrao.map((item) => item?.tipo)).size).toBe(1);
  });

  it("todo FII tem preço, patrimônio e rendimento", () => {
    expect(base.fiis.length).toBeGreaterThanOrEqual(40);
    for (const { preco, vpCota, patrimonio, rendimento12m } of base.fiis) {
      expect(preco).toBeGreaterThan(0);
      expect(vpCota).toBeGreaterThan(0);
      expect(patrimonio).toBeGreaterThan(0);
      expect(rendimento12m).toBeGreaterThan(0);
    }
  });
});

describe("medianas por segmento", () => {
  // DY de 8% a 12% em Logística: rendimento de 8 a 12 sobre preço 100.
  const logistica = [8, 9, 10, 11, 12].map((rendimento12m, i) =>
    fii({ t: `LOG${i}11`, cnpj: `log-${i}`, rendimento12m }),
  );
  const base = [
    ...logistica,
    // Outra cota do mesmo fundo, menos negociada: não conta duas vezes.
    fii({ t: "LOG012", cnpj: "log-0", rendimento12m: 50, volume: 1 }),
    // Cota sem preço de verdade: P/VP fora da faixa, fica fora da mediana.
    fii({ t: "ERRO11", cnpj: "erro", segmento: "Logística", preco: 1 }),
    ...[0.8, 0.9, 1, 1.1].map((pvp, i) =>
      fii({ t: `PAP${i}11`, cnpj: `pap-${i}`, tipo: "papel", segmento: "Títulos e Val. Mob.", preco: 100 * pvp }),
    ),
    fii({ t: "PAP911", cnpj: "pap-9", tipo: "papel", segmento: "", preco: 120 }),
  ];
  const medianas = medianasPorSegmento(base);

  it("usa a mediana do segmento, com cada fundo uma vez e sem valores absurdos", () => {
    const seg = medianas({ segmento: "Logística", tipo: "tijolo" });
    expect(seg.rotulo).toBe("Logística");
    expect(seg.fundos).toBe(6);
    expect(seg.valores.pvp).toBe(1);
    expect(seg.valores.dividendYield).toBe(10);
  });

  it("recorre ao tipo pela carteira quando o segmento tem poucos fundos ou falta", () => {
    const papel = medianas({ segmento: "Títulos e Val. Mob.", tipo: "papel" });
    expect(papel.rotulo).toBe("FIIs de papel");
    expect(papel.fundos).toBe(5);
    expect(papel.valores.pvp).toBe(1);
    expect(medianas({ segmento: "", tipo: "papel" }).rotulo).toBe("FIIs de papel");
  });
});
