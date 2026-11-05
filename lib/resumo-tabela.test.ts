import { describe, expect, it } from "vitest";
import { destaquesDoPar, resumirTabela, soDiferencas } from "./resumo-tabela";

interface Item {
  nome: string;
  taxa: number;
  tamanho: number | null;
}

const A: Item = { nome: "A", taxa: 0.1, tamanho: 50 };
const B: Item = { nome: "B", taxa: 0.2, tamanho: 80 };
const C: Item = { nome: "C", taxa: 0.3, tamanho: null };

const taxa = { valor: ({ taxa: t }: Item) => t, melhor: "menor" as const };
const tamanho = { valor: ({ tamanho: t }: Item) => t, melhor: "maior" as const };
const nome = ({ nome: n }: Item) => n;

describe("resumirTabela", () => {
  it("conta quantas linhas cada opção lidera", () => {
    expect(resumirTabela([taxa, tamanho], [A, B, C], nome)).toBe(
      "Melhor valor, nas 2 linhas comparadas: A em 1, B em 1.",
    );
  });

  it("ordena quem lidera mais linhas primeiro", () => {
    const frase = resumirTabela([taxa, tamanho, tamanho], [A, B], nome);
    expect(frase).toBe("Melhor valor, nas 3 linhas comparadas: B em 2, A em 1.");
  });

  it("ignora linha empatada ou sem valor comparável", () => {
    const igual = { ...A, nome: "D" };
    expect(resumirTabela([taxa], [A, igual], nome)).toBeNull();
    expect(resumirTabela([tamanho], [A, C], nome)).toBeNull();
    expect(resumirTabela([{}], [A, B], nome)).toBeNull();
  });

  it("respeita a diferença mínima", () => {
    expect(resumirTabela([taxa], [A, B], nome, 0.5)).toBeNull();
  });

  it("usa o singular com uma linha", () => {
    expect(resumirTabela([taxa], [A, B], nome)).toBe("Melhor valor, na 1 linha comparada: A em 1.");
  });
});

describe("soDiferencas", () => {
  const linhas = [
    { rotulo: "taxa", texto: ({ taxa: t }: Item) => String(t) },
    { rotulo: "igual", texto: () => "x" },
    { rotulo: "nota", texto: () => "50" },
  ];

  it("esconde linhas iguais em todas as opções, menos as fixas", () => {
    const visiveis = soDiferencas(linhas, [A, B], ({ rotulo }) => rotulo === "nota");
    expect(visiveis.map(({ rotulo }) => rotulo)).toEqual(["taxa", "nota"]);
  });
});

describe("destaques de um par", () => {
  const ir = { valor: (n: number | null) => n, melhor: "menor" as const };
  const nota = { valor: (n: number | null) => n, melhor: "maior" as const };

  it("marca melhor e pior pelo critério da linha", () => {
    expect(destaquesDoPar(nota, 62, 61)).toEqual(["melhor", "pior"]);
    expect(destaquesDoPar(ir, 1122.71, 0)).toEqual(["pior", "melhor"]);
  });

  it("empate, diferença mínima, valor ausente ou linha sem critério não destacam", () => {
    expect(destaquesDoPar(nota, 60, 60)).toEqual([null, null]);
    expect(destaquesDoPar(ir, 10.001, 10.004, 0.005)).toEqual([null, null]);
    expect(destaquesDoPar(nota, null, 60)).toEqual([null, null]);
    expect(destaquesDoPar({ valor: (n: number | null) => n }, 1, 2)).toEqual([null, null]);
  });
});
