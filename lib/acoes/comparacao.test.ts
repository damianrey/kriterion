import { describe, expect, it } from "vitest";
import { calcularMetricas, compararAcoes } from "./comparacao";
import { grupoDoSetor } from "@/config/setores-acoes";
import { medianasPorSetor } from "./setor";
import type { FundamentosAcao } from "./types";

const DATA_BASE = "2026-10-30";

function acao(parcial: Partial<FundamentosAcao>): FundamentosAcao {
  return {
    t: "TEST3",
    nome: "Teste S.A.",
    setor: "Máquinas",
    preco: 10,
    volume: 300_000_000,
    acoes: 1_000_000_000,
    lucro12m: 1_000_000_000,
    receita12m: 10_000_000_000,
    ebit12m: 2_000_000_000,
    patrimonio: 5_000_000_000,
    dividaLiquida: 2_000_000_000,
    dividendosAno: 500_000_000,
    financeiro: false,
    dataBalanco: "2026-06-30",
    ...parcial,
  };
}

function comparar(acoes: FundamentosAcao[], extra: Partial<Parameters<typeof compararAcoes>[0]> = {}) {
  return compararAcoes({
    selecao: acoes.map(({ t }, cor) => ({ ticker: t, cor })),
    base: acoes,
    perfil: "moderado",
    precisaLiquidez: false,
    dataBase: DATA_BASE,
    ...extra,
  });
}

const flags = (a: FundamentosAcao) =>
  comparar([a]).resultados[0].pontuacao.redFlags.map(({ id }) => id);

describe("calcularMetricas", () => {
  const m = calcularMetricas(acao({}));

  it("calcula múltiplos sobre o valor de mercado", () => {
    expect(m.valorMercado).toBe(10_000_000_000);
    expect(m.pl).toBe(10);
    expect(m.pvp).toBe(2);
    expect(m.roe).toBe(20);
    expect(m.margemLiquida).toBe(10);
    expect(m.dividendYield).toBe(5);
    expect(m.dividaLiquidaEbit).toBe(1);
  });

  it("um preço mais recente recalcula os múltiplos", () => {
    expect(calcularMetricas(acao({}), 20).pl).toBe(20);
  });

  it("P/L não existe com prejuízo, nem ROE com patrimônio negativo", () => {
    expect(calcularMetricas(acao({ lucro12m: -1 })).pl).toBeNull();
    const negativo = calcularMetricas(acao({ patrimonio: -1 }));
    expect(negativo.roe).toBeNull();
    expect(negativo.pvp).toBeNull();
  });

  it("identifica caixa líquido", () => {
    const m2 = calcularMetricas(acao({ dividaLiquida: -5 }));
    expect(m2.caixaLiquido).toBe(true);
    expect(m2.dividaLiquidaEbit).toBeNull();
  });
});

describe("pontuação", () => {
  it("segue os pesos do perfil", () => {
    const pontos = (perfil: "conservador" | "arrojado") =>
      comparar([acao({})], { perfil }).resultados[0].pontuacao.contribuicoes.find(
        ({ id }) => id === "rentabilidade",
      )!.peso;
    expect(pontos("arrojado")).toBeGreaterThan(pontos("conservador"));
  });

  it("liquidez sobe para 20% quando o investidor precisa dela", () => {
    const { contribuicoes } = comparar([acao({})], { precisaLiquidez: true }).resultados[0].pontuacao;
    expect(contribuicoes.find(({ id }) => id === "liquidez")!.peso).toBeCloseTo(0.2);
  });

  it("em bancos, endividamento tem peso zero e os demais somam 100%", () => {
    const banco = acao({ financeiro: true, dividaLiquida: null, ebit12m: null });
    const { pontuacao, alertas } = comparar([banco]).resultados[0];
    const linha = pontuacao.contribuicoes.find(({ id }) => id === "endividamento")!;
    expect(linha.peso).toBe(0);
    expect(linha.pontos).toBe(0);
    expect(linha.valorTexto).toBe("Não se aplica");
    expect(pontuacao.contribuicoes.reduce((s, { peso }) => s + peso, 0)).toBeCloseTo(1);
    expect(alertas.map(({ id }) => id)).toContain("financeira");
  });

  it("caixa líquido recebe nota máxima em endividamento", () => {
    const { contribuicoes } = comparar([acao({ dividaLiquida: -1 })]).resultados[0].pontuacao;
    expect(contribuicoes.find(({ id }) => id === "endividamento")!.notaNormalizada).toBe(100);
  });

  it("prejuízo zera rentabilidade e preço", () => {
    const { contribuicoes } = comparar([acao({ lucro12m: -1 })]).resultados[0].pontuacao;
    expect(contribuicoes.find(({ id }) => id === "preco")!.notaNormalizada).toBe(0);
    expect(contribuicoes.find(({ id }) => id === "rentabilidade")!.notaNormalizada).toBe(0);
  });

  it("empresa sólida e barata alcança Destaque", () => {
    expect(comparar([acao({})]).resultados[0].pontuacao.classificacao).toBe("destaque");
  });
});

describe("faixas por setor", () => {
  const nota = (setor: string, id: string, parcial: Partial<FundamentosAcao> = {}) =>
    comparar([acao({ setor, ...parcial })]).resultados[0].pontuacao.contribuicoes.find(
      (linha) => linha.id === id,
    )!.notaNormalizada;

  it("o mesmo P/L vale mais onde o setor costuma negociar mais caro", () => {
    expect(nota("Comunicação e Informática", "preco", { preco: 20 })).toBeGreaterThan(
      nota("Construção Civil, Mat. Constr. e Decoração", "preco", { preco: 20 }),
    );
  });

  it("os dois nomes do mesmo setor na CVM caem no mesmo grupo", () => {
    expect(nota("Máqs., Equip., Veíc. e Peças", "preco")).toBe(
      nota("Máquinas, Equipamentos, Veículos e Peças", "preco"),
    );
  });

  it("setor desconhecido usa a régua geral", () => {
    const { grupo } = comparar([acao({ setor: "Sem Setor Principal" })]).resultados[0];
    expect(grupo).toMatchObject({ fatorPl: 1, fatorDivida: 1 });
  });

  it("o limite de dívida da red flag acompanha o setor", () => {
    const divida = { dividaLiquida: 14_000_000_000 };
    expect(flags(acao({ setor: "Energia Elétrica", ...divida }))).not.toContain("divida_alta");
    expect(flags(acao({ setor: "Comércio (Atacado e Varejo)", ...divida }))).toContain("divida_alta");
  });
});

describe("pesos manuais", () => {
  const manuais = { rentabilidade: 0, preco: 0, endividamento: 0, dividendos: 0, liquidez: 100 };

  it("substituem os pesos do perfil", () => {
    const { contribuicoes } = comparar([acao({})], { pesosManuais: manuais }).resultados[0].pontuacao;
    expect(contribuicoes.find(({ id }) => id === "liquidez")!.peso).toBe(1);
  });

  it("em banco, tudo no endividamento vira pesos iguais nos demais", () => {
    const banco = acao({ financeiro: true, dividaLiquida: null, ebit12m: null });
    const { contribuicoes } = comparar([banco], {
      pesosManuais: { ...manuais, liquidez: 0, endividamento: 100 },
    }).resultados[0].pontuacao;
    expect(contribuicoes.find(({ id }) => id === "endividamento")!.peso).toBe(0);
    expect(contribuicoes.reduce((soma, { peso }) => soma + peso, 0)).toBeCloseTo(1);
  });
});

describe("red flags", () => {
  it("prejuízo", () => expect(flags(acao({ lucro12m: -1 }))).toContain("prejuizo"));

  it("patrimônio negativo", () =>
    expect(flags(acao({ patrimonio: -1 }))).toContain("patrimonio_negativo"));

  it("dívida acima de 6 vezes o EBIT na régua geral", () =>
    expect(flags(acao({ setor: "Sem Setor Principal", dividaLiquida: 14_000_000_000 }))).toContain(
      "divida_alta",
    ));

  it("dívida com EBIT negativo", () =>
    expect(flags(acao({ ebit12m: -1 }))).toContain("divida_alta"));

  it("banco nunca dispara a de dívida", () =>
    expect(flags(acao({ dividaLiquida: null, ebit12m: null }))).not.toContain("divida_alta"));

  it("liquidez baixa", () => expect(flags(acao({ volume: 500_000 }))).toContain("liquidez_baixa"));

  it("balanço antigo", () =>
    expect(flags(acao({ dataBalanco: "2025-09-30" }))).toContain("balanco_antigo"));

  it("limitam a nota a 49", () => {
    const { pontuacao } = comparar([acao({ volume: 500_000 })]).resultados[0];
    expect(pontuacao.nota).toBeLessThanOrEqual(49);
    expect(pontuacao.classificacao).toBe("atencao");
  });

  it("empresa saudável não dispara nenhuma", () => expect(flags(acao({}))).toEqual([]));
});

describe("compararAcoes", () => {
  const a = acao({ t: "AAAA3", setor: "Máquinas" });
  const b = acao({ t: "BBBB4", setor: "Bancos", lucro12m: 500_000_000 });

  it("ordena pela nota", () => {
    expect(comparar([b, a]).ranking).toEqual(["AAAA3", "BBBB4"]);
  });

  it("mantém a cor escolhida para cada ação", () => {
    const { resultados } = comparar([a, b], {
      selecao: [
        { ticker: "BBBB4", cor: 3 },
        { ticker: "AAAA3", cor: 1 },
      ],
    });
    expect(resultados.map(({ cor }) => cor)).toEqual([3, 1]);
  });

  it("ignora ticker fora da base", () => {
    const { resultados } = comparar([a], {
      selecao: [
        { ticker: "AAAA3", cor: 0 },
        { ticker: "XXXX3", cor: 1 },
      ],
    });
    expect(resultados).toHaveLength(1);
  });

  it("usa preço mais recente quando informado", () => {
    const { resultados } = comparar([a], { precos: { AAAA3: 20 } });
    expect(resultados[0].metricas.pl).toBe(20);
  });

  it("alerta yield muito alto, sem limitar a nota", () => {
    const { resultados } = comparar([acao({ dividendosAno: 2_000_000_000 })]);
    expect(resultados[0].alertas.map(({ id }) => id)).toContain("yield_alto");
    expect(resultados[0].pontuacao.redFlags).toEqual([]);
  });

  it("resumo avisa quando os setores são diferentes", () => {
    expect(comparar([a, b]).resumo.join(" ")).toContain("setores diferentes");
    expect(comparar([a]).resumo.join(" ")).not.toContain("setores diferentes");
  });

  it("resumo nunca usa linguagem de recomendação", () => {
    const texto = comparar([a, b, acao({ t: "CCCC3", lucro12m: -1 })]).resumo.join(" ").toLowerCase();
    expect(texto).not.toMatch(/\b(compre|venda|invista|recomend)/);
  });

  it("sem ações válidas, não quebra", () => {
    expect(comparar([], { selecao: [] }).resumo).toEqual([]);
  });
});

describe("medianas por setor", () => {
  // P/L de 5 a 9 em Máquinas: lucro de 2 bi a 1,11 bi, valor de mercado de 10 bi.
  const maquinas = [5, 6, 7, 8, 9].map((pl, i) =>
    acao({ t: `MAQ${i}3`, nome: `Máquinas ${i}`, lucro12m: 10_000_000_000 / pl }),
  );
  const base = [
    ...maquinas,
    // Outra classe da mesma empresa, menos negociada: não conta duas vezes.
    acao({ t: "MAQ04", nome: "Máquinas 0", lucro12m: 100_000_000, volume: 1 }),
    // Prejuízo: fica fora da mediana do P/L.
    acao({ t: "PREJ3", nome: "Prejuízo", lucro12m: -1 }),
    ...["Bancos", "Bancos", "Intermediação Financeira", "Intermediação Financeira", "Intermediação Financeira"].map(
      (setor, i) => acao({ t: `BAN${i}4`, nome: `Banco ${i}`, setor, patrimonio: (i + 1) * 5_000_000_000 }),
    ),
    acao({ t: "OUT03", nome: "Outra", setor: "Diversos" }),
  ];
  const medianas = medianasPorSetor(base, grupoDoSetor);

  it("usa a mediana do setor, com cada empresa uma vez e sem prejuízos no P/L", () => {
    const setor = medianas("Máquinas");
    expect(setor.rotulo).toBe("Máquinas");
    expect(setor.empresas).toBe(6);
    expect(setor.valores.pl).toBeCloseTo(7);
  });

  it("recorre ao grupo de setores quando o setor tem poucas empresas", () => {
    const bancos = medianas("Bancos");
    expect(bancos.rotulo).toBe("Bancos e crédito");
    expect(bancos.empresas).toBe(5);
    // P/VP = 10 bi / patrimônio de 5 a 25 bi: 2; 1; 0,67; 0,5; 0,4.
    expect(bancos.valores.pvp).toBeCloseTo(0.667, 2);
  });

  it("sem grupo, compara com o mercado inteiro", () => {
    expect(medianas("Diversos").rotulo).toBe("mercado");
    expect(medianas("Diversos").empresas).toBe(12);
  });

  it("descarta ações abaixo do volume mínimo", () => {
    const soLiquidas = medianasPorSetor(
      [...maquinas.slice(0, 4), acao({ t: "ILIQ3", nome: "Ilíquida", volume: 10 })],
      grupoDoSetor,
      1_000_000,
    );
    expect(soLiquidas("Máquinas").empresas).toBe(4);
  });
});
