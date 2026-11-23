import { describe, expect, it } from "vitest";
import { mediana, percentil } from "./estatistica";

describe("mediana", () => {
  it("usa o valor do meio ou a média dos dois do meio", () => {
    expect(mediana([3, 1, 2])).toBe(2);
    expect(mediana([4, 1, 3, 2])).toBe(2.5);
  });
  it("ignora valores não finitos e devolve null sem dados", () => {
    expect(mediana([NaN, 5, Infinity])).toBe(5);
    expect(mediana([])).toBeNull();
  });
});

describe("percentil", () => {
  const serie = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  it("conta a fração dos pontos abaixo", () => {
    expect(percentil(10.5, serie)).toBe(1);
    expect(percentil(0, serie)).toBe(0);
    expect(percentil(5.5, serie)).toBe(0.5);
  });
  it("conta empates pela metade", () => {
    expect(percentil(1, serie)).toBe(0.05);
    expect(percentil(7, [7, 7, 7])).toBe(0.5);
  });
  it("devolve null com a série vazia", () => {
    expect(percentil(1, [])).toBeNull();
  });
});
