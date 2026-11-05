import { describe, expect, it } from "vitest";
import { INVESTIDOR_PADRAO, OFERTAS_EXEMPLO } from "@/config/ofertas-exemplo";
import {
  INVESTIDOR_POPULARES,
  OFERTAS_POPULARES,
  PREFIXO_POPULAR,
} from "@/config/ofertas-populares";
import { PREMISSAS_PADRAO } from "@/config/premissas-padrao";
import { compararOfertas } from "./comparacao";
import type { Investidor, Oferta } from "./types";
import { validarOferta } from "./validacao";

const DATA_BASE = "2026-10-30";
const [DIARIA, CDB_115, LCI, LCA, IPCA] = OFERTAS_EXEMPLO;

function comparar(ofertas: Oferta[], investidor: Partial<Investidor> = {}, pesosManuais = null) {
  return compararOfertas({
    ofertas,
    investidor: { ...INVESTIDOR_PADRAO, ...investidor },
    premissas: PREMISSAS_PADRAO,
    dataBase: DATA_BASE,
    pesosManuais,
  });
}

function flags(resultado: ReturnType<typeof comparar>, id: string) {
  const achado = resultado.resultados.find(({ oferta }) => oferta.id === id)!;
  return achado.pontuacao.redFlags.map(({ id: flag }) => flag);
}

describe("compararOfertas", () => {
  it("pesos padrão seguem a especificação", () => {
    const { pesos } = comparar(OFERTAS_EXEMPLO);
    expect(pesos.rentabilidade).toBeCloseTo(0.5);
    expect(pesos.seguranca).toBeCloseTo(0.2);
    expect(pesos.liquidez).toBeCloseTo(0.15);
    expect(pesos.aderencia).toBeCloseTo(0.1);
    expect(pesos.acessibilidade).toBeCloseTo(0.05);
  });

  it("liquidez sobe para 30% quando o investidor precisa dela", () => {
    const { pesos } = comparar(OFERTAS_EXEMPLO, { precisaLiquidez: true });
    expect(pesos.liquidez).toBeCloseTo(0.3);
    expect(Object.values(pesos).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });

  it("os pontos somam a nota sem limite", () => {
    for (const { pontuacao } of comparar(OFERTAS_EXEMPLO).resultados) {
      const soma = pontuacao.contribuicoes.reduce((total, { pontos }) => total + pontos, 0);
      expect(soma).toBeCloseTo(pontuacao.notaSemLimite);
    }
  });

  it("ranking ordena pela nota", () => {
    const { ranking, resultados } = comparar(OFERTAS_EXEMPLO);
    const notas = ranking.map(
      (id) => resultados.find(({ oferta }) => oferta.id === id)!.pontuacao.nota,
    );
    expect(notas).toEqual([...notas].sort((a, b) => b - a));
  });

  it("evolução começa no valor investido e termina no líquido", () => {
    const { evolucao, resultados } = comparar(OFERTAS_EXEMPLO);
    expect(evolucao[0].valores[DIARIA.id]).toBe(INVESTIDOR_PADRAO.valor);
    const ultimo = evolucao[evolucao.length - 1];
    expect(ultimo.mes).toBe(INVESTIDOR_PADRAO.horizonteMeses);
    for (const { oferta, simulacao } of resultados) {
      expect(ultimo.valores[oferta.id]).toBeCloseTo(simulacao.valorLiquido, 2);
    }
  });

  it("após o vencimento a evolução fica parada, sem reinvestimento", () => {
    const { evolucao, resultados } = comparar(OFERTAS_EXEMPLO);
    const liquido = resultados.find(({ oferta }) => oferta.id === LCI.id)!.simulacao.valorLiquido;
    const mes18 = evolucao.find(({ mes }) => mes === 18)!;
    expect(mes18.valores[LCI.id]).toBeCloseTo(liquido, 2);
  });

  it("limita a evolução a um número razoável de pontos", () => {
    const { evolucao } = comparar(OFERTAS_EXEMPLO, { horizonteMeses: 240 });
    expect(evolucao.length).toBeLessThanOrEqual(38);
    expect(evolucao[evolucao.length - 1].mes).toBe(240);
  });
});

describe("red flags", () => {
  it("vencimento após o horizonte sem liquidez", () => {
    const resultado = comparar(OFERTAS_EXEMPLO);
    expect(flags(resultado, IPCA.id)).toContain("vencimento_sem_liquidez");
    const ipca = resultado.resultados.find(({ oferta }) => oferta.id === IPCA.id)!;
    expect(ipca.pontuacao.nota).toBeLessThanOrEqual(49);
    expect(ipca.pontuacao.classificacao).toBe("atencao");
  });

  it("aplicação mínima maior que o valor", () => {
    expect(flags(comparar(OFERTAS_EXEMPLO, { valor: 3_000 }), LCA.id)).toContain(
      "minimo_acima_do_valor",
    );
  });

  it("valor acima do FGC só vira red flag sem rating bom", () => {
    const resultado = comparar(OFERTAS_EXEMPLO, { valor: 300_000 });
    expect(flags(resultado, CDB_115.id)).toContain("fgc_sem_rating_bom");
    expect(flags(resultado, DIARIA.id)).not.toContain("fgc_sem_rating_bom");
    const alertas = resultado.resultados[0].alertas.map(({ id }) => id);
    expect(alertas).toContain("fgc_excedido");
  });

  it("rentabilidade muito acima do mercado", () => {
    const suspeita = { ...CDB_115, id: "suspeita", taxa: 150 };
    expect(flags(comparar([DIARIA, suspeita]), "suspeita")).toContain(
      "rentabilidade_acima_do_mercado",
    );
  });
});

describe("exposição ao FGC por instituição", () => {
  const mesmaInstituicao = [
    { ...CDB_115, id: "a", instituicao: "Banco Beta" },
    { ...CDB_115, id: "b", cor: 2, instituicao: " banco beta " },
  ];

  it("soma as ofertas da mesma instituição, ignorando maiúsculas e espaços", () => {
    const { resultados } = comparar(mesmaInstituicao, { valor: 150_000 });
    expect(resultados[0].exposicaoInstituicao).toBe(300_000);
    expect(resultados[0].alertas.map(({ id }) => id)).toContain("fgc_excedido");
  });

  it("tratadas como alternativas, não somam", () => {
    const { resultados } = comparar(mesmaInstituicao, { valor: 150_000, somarExposicao: false });
    expect(resultados[0].exposicaoInstituicao).toBe(150_000);
    expect(resultados[0].alertas.map(({ id }) => id)).not.toContain("fgc_excedido");
  });
});

describe("ofertas conhecidas padrão", () => {
  const investidor = INVESTIDOR_POPULARES;

  it("são 5, com ids e cores únicos, sem problemas de cadastro", () => {
    expect(OFERTAS_POPULARES).toHaveLength(5);
    expect(new Set(OFERTAS_POPULARES.map(({ cor }) => cor)).size).toBe(5);
    for (const oferta of OFERTAS_POPULARES) {
      expect(oferta.id.startsWith(PREFIXO_POPULAR)).toBe(true);
      expect(validarOferta(oferta, DATA_BASE)).toEqual([]);
    }
  });

  it("não afirmam rating de instituições reais sem fonte confirmada", () => {
    expect(OFERTAS_POPULARES.every(({ rating }) => rating === "nao_informado")).toBe(true);
  });

  it("todas podem ser resgatadas no horizonte padrão, sem red flag", () => {
    const { resultados } = comparar(OFERTAS_POPULARES, investidor);
    for (const { simulacao, pontuacao } of resultados) {
      expect(simulacao.situacao).not.toBe("bloqueado");
      expect(simulacao.venceAntesDoHorizonte).toBe(false);
      expect(pontuacao.redFlags).toEqual([]);
    }
  });
});

describe("resumo", () => {
  it("cita o gross-up e a restrição de resgate da melhor opção líquida", () => {
    const { resumo } = comparar([DIARIA, LCI], { horizonteMeses: 12 });
    expect(resumo[0]).toMatch(/^A LCI do Banco Gama rende o equivalente a um CDB de \d+% do CDI/);
    expect(resumo[0]).toContain("só permite resgate no vencimento");
  });

  it("não força preposição em instituição sem 'Banco' no nome", () => {
    const { resumo } = comparar(OFERTAS_POPULARES, INVESTIDOR_POPULARES);
    expect(resumo[0]).toMatch(/^A LCA XP rende o equivalente a um CDB de \d+% do CDI/);
  });

  it("nunca usa linguagem de recomendação", () => {
    const texto = comparar(OFERTAS_EXEMPLO).resumo.join(" ").toLowerCase();
    expect(texto).not.toMatch(/\b(compre|invista|recomend)/);
  });
});

describe("Tesouro Direto", () => {
  const tesouro = (parcial: Partial<Oferta>): Oferta => ({
    id: "t",
    cor: 1,
    nome: "Tesouro Selic 2031",
    instituicao: "Tesouro Nacional",
    tipo: "Tesouro",
    indexador: "selic",
    taxa: 0,
    prazo: { tipo: "data", data: "2031-03-01" },
    liquidez: "diaria",
    carenciaMeses: 0,
    aplicacaoMinima: 200,
    rating: "nao_informado",
    ...parcial,
  });
  const cdb100 = { ...DIARIA, id: "cdb", taxa: 100, prazo: { tipo: "data" as const, data: "2031-03-01" } };
  const resultado = (ofertas: Oferta[], investidor: Partial<Investidor> = {}) =>
    comparar(ofertas, investidor).resultados;

  it("Selic sem acréscimo e até R$ 10 mil rende o mesmo que um CDB de 100% do CDI", () => {
    // R$ 8 mil por 12 meses: o saldo médio fica abaixo da isenção de R$ 10 mil.
    const [selic, cdb] = resultado([tesouro({}), cdb100], { valor: 8_000, horizonteMeses: 12 });
    expect(selic.simulacao.custodia).toBe(0);
    expect(selic.simulacao.valorLiquido).toBeCloseTo(cdb.simulacao.valorLiquido, 6);
  });

  it("cobra custódia só sobre o que passa da isenção no Selic, e sobre tudo nos demais", () => {
    const [selic, pre] = resultado(
      [tesouro({}), tesouro({ id: "p", indexador: "pre", taxa: 14, nome: "Tesouro Prefixado 2032" })],
      { valor: 50_000, horizonteMeses: 12 },
    );
    const anoDeCustodia = (simulacao: typeof selic.simulacao, isencao: number) =>
      ((simulacao.valorInvestido + simulacao.valorBruto) / 2 - isencao) * 0.002 * (simulacao.diasCorridos / 365);
    expect(selic.simulacao.custodia).toBeCloseTo(anoDeCustodia(selic.simulacao, 10_000), 6);
    expect(pre.simulacao.custodia).toBeCloseTo(anoDeCustodia(pre.simulacao, 0), 6);
    expect(selic.simulacao.valorLiquido).toBeCloseTo(
      selic.simulacao.valorBruto - selic.simulacao.ir - selic.simulacao.iof - selic.simulacao.custodia,
      6,
    );
  });

  it("tem segurança máxima sem FGC e não recebe alerta de FGC em valores altos", () => {
    const [selic] = resultado([tesouro({}), cdb100], { valor: 2_000_000 });
    const seguranca = selic.pontuacao.contribuicoes.find(({ id }) => id === "seguranca")!;
    expect(seguranca.valor).toBe(100);
    expect(seguranca.valorTexto).toContain("sem FGC");
    expect(selic.alertas.map(({ id }) => id)).not.toContain("fgc_excedido");
    expect(selic.pontuacao.redFlags).toEqual([]);
  });

  it("avisa da marcação a mercado quando o prefixado vence depois do horizonte", () => {
    const pre = tesouro({ id: "p", indexador: "pre", taxa: 14, nome: "Tesouro Prefixado 2032" });
    const [comResgate] = resultado([pre, cdb100], { horizonteMeses: 12 });
    expect(comResgate.alertas.map(({ id }) => id)).toContain("marcacao_a_mercado");
    const [selic] = resultado([tesouro({}), cdb100], { horizonteMeses: 12 });
    expect(selic.alertas.map(({ id }) => id)).not.toContain("marcacao_a_mercado");
  });

  it("aceita Selic sem acréscimo, mas não taxa negativa", () => {
    expect(validarOferta(tesouro({ taxa: 0 }), DATA_BASE)).toEqual([]);
    expect(validarOferta(tesouro({ taxa: -0.1 }), DATA_BASE)).toContain("A taxa precisa ser maior que zero.");
  });
});
