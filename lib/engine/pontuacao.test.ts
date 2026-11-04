import { describe, expect, it } from "vitest";
import { classificar, normalizar, normalizarPesos, pontuar, resolverPesos } from "./pontuacao";
import type { ConfiguracaoClasse, Indicador } from "./types";

type Id = "a" | "b" | "c";
interface Ctx {
  alerta: boolean;
}

const CONFIG: ConfiguracaoClasse<Ctx, Id> = {
  id: "teste",
  rotulo: "Teste",
  indicadores: [
    { id: "a", rotulo: "A", descricao: "", normalizacao: { tipo: "linear", min: 90, max: 120 } },
    { id: "b", rotulo: "B", descricao: "", normalizacao: { tipo: "direta" } },
    { id: "c", rotulo: "C", descricao: "", normalizacao: { tipo: "direta" } },
  ],
  pesosPorPerfil: {
    conservador: { a: 20, b: 60, c: 20 },
    moderado: { a: 50, b: 30, c: 20 },
    arrojado: { a: 70, b: 20, c: 10 },
  },
  ajustesDePeso: [{ condicao: "liquidez", indicador: "c", peso: 40 }],
  redFlags: [
    { id: "x", ativa: ({ alerta }) => alerta, mensagem: () => "alerta" },
  ],
  notaMaximaComRedFlag: 49,
  faixas: [
    { classificacao: "destaque", notaMinima: 75 },
    { classificacao: "neutro", notaMinima: 50 },
    { classificacao: "atencao", notaMinima: 0 },
  ],
};

const indicadores = (a: number, b: number, c: number): Indicador<Id>[] => [
  { id: "a", valor: a, valorTexto: "" },
  { id: "b", valor: b, valorTexto: "" },
  { id: "c", valor: c, valorTexto: "" },
];

describe("normalizar", () => {
  it("escala linear com faixa absoluta e limites em 0 e 100", () => {
    const regra = { tipo: "linear", min: 90, max: 120 } as const;
    expect(normalizar(90, regra)).toBe(0);
    expect(normalizar(105, regra)).toBe(50);
    expect(normalizar(120, regra)).toBe(100);
    expect(normalizar(80, regra)).toBe(0);
    expect(normalizar(150, regra)).toBe(100);
  });

  it("aceita escala invertida", () => {
    expect(normalizar(0.25, { tipo: "linear", min: 1, max: 0 })).toBe(75);
  });

  it("interpola entre pontos e usa as pontas fora da faixa", () => {
    const regra = { tipo: "pontos", pontos: [[1, 80], [3, 60], [6, 30]] } as const;
    expect(normalizar(0, regra)).toBe(80);
    expect(normalizar(2, regra)).toBe(70);
    expect(normalizar(4.5, regra)).toBe(45);
    expect(normalizar(12, regra)).toBe(30);
  });

  it("modo direto só limita a escala", () => {
    expect(normalizar(42, { tipo: "direta" })).toBe(42);
    expect(normalizar(140, { tipo: "direta" })).toBe(100);
  });
});

describe("pesos", () => {
  it("normaliza para somar 1", () => {
    const pesos = normalizarPesos({ a: 2, b: 6, c: 2 });
    expect(pesos).toEqual({ a: 0.2, b: 0.6, c: 0.2 });
  });

  it("soma zero vira pesos iguais", () => {
    const pesos = normalizarPesos({ a: 0, b: 0 });
    expect(pesos.a).toBeCloseTo(0.5);
  });

  it("usa os pesos do perfil", () => {
    expect(resolverPesos(CONFIG, { perfil: "arrojado" }).a).toBeCloseTo(0.7);
  });

  it("ajuste condicional fixa o peso e mantém a proporção dos demais", () => {
    const pesos = resolverPesos(CONFIG, { perfil: "moderado", condicoes: ["liquidez"] });
    expect(pesos.c).toBeCloseTo(0.4);
    expect(pesos.a / pesos.b).toBeCloseTo(50 / 30);
    expect(pesos.a + pesos.b + pesos.c).toBeCloseTo(1);
  });

  it("pesos manuais têm prioridade e são normalizados", () => {
    const pesos = resolverPesos(CONFIG, {
      perfil: "moderado",
      condicoes: ["liquidez"],
      manuais: { a: 1, b: 1, c: 2 },
    });
    expect(pesos).toEqual({ a: 0.25, b: 0.25, c: 0.5 });
  });
});

describe("classificar", () => {
  it.each([
    [100, "destaque"],
    [75, "destaque"],
    [74, "neutro"],
    [50, "neutro"],
    [49, "atencao"],
    [0, "atencao"],
  ] as const)("nota %i é %s", (nota, esperado) => {
    expect(classificar(nota, CONFIG)).toBe(esperado);
  });
});

describe("pontuar", () => {
  const pesos = resolverPesos(CONFIG, { perfil: "moderado" });

  it("soma a contribuição de cada indicador", () => {
    const resultado = pontuar({
      config: CONFIG,
      indicadores: indicadores(120, 50, 0),
      pesos,
      contexto: { alerta: false },
    });
    expect(resultado.contribuicoes.map(({ pontos }) => pontos)).toEqual([50, 15, 0]);
    expect(resultado.nota).toBe(65);
    expect(resultado.classificacao).toBe("neutro");
    expect(resultado.limitadaPorRedFlag).toBe(false);
  });

  it("red flag limita a nota a 49", () => {
    const resultado = pontuar({
      config: CONFIG,
      indicadores: indicadores(120, 100, 100),
      pesos,
      contexto: { alerta: true },
    });
    expect(resultado.notaSemLimite).toBe(100);
    expect(resultado.nota).toBe(49);
    expect(resultado.classificacao).toBe("atencao");
    expect(resultado.limitadaPorRedFlag).toBe(true);
    expect(resultado.redFlags).toEqual([{ id: "x", mensagem: "alerta" }]);
  });

  it("red flag não eleva nota menor que o limite", () => {
    const resultado = pontuar({
      config: CONFIG,
      indicadores: indicadores(90, 10, 10),
      pesos,
      contexto: { alerta: true },
    });
    expect(resultado.nota).toBe(5);
    expect(resultado.limitadaPorRedFlag).toBe(false);
  });

  it("exige todos os indicadores", () => {
    expect(() =>
      pontuar({
        config: CONFIG,
        indicadores: indicadores(100, 1, 1).slice(0, 2),
        pesos,
        contexto: { alerta: false },
      }),
    ).toThrow("Indicador ausente: c");
  });
});
