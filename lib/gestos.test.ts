import { describe, expect, it } from "vitest";
import {
  comResistencia,
  decidirGesto,
  DESLIZE_REVELA_PX,
  estadoDoPuxao,
  moverItem,
  posicaoDeDestino,
  PUXAO_ARMA_PX,
  resultadoDoDeslize,
  velocidadeX,
} from "./gestos";

const p = (x: number, y: number, t = 0) => ({ x, y, t });

describe("decidirGesto", () => {
  it("espera um movimento mínimo antes de decidir", () => {
    expect(decidirGesto(p(0, 0), p(5, 3), false)).toBe("nenhum");
  });
  it("separa deslize lateral de rolagem vertical", () => {
    expect(decidirGesto(p(0, 0), p(-30, 5), false)).toBe("deslize");
    expect(decidirGesto(p(0, 0), p(10, 30), false)).toBe("rolagem");
    // Diagonal: na dúvida, a página rola.
    expect(decidirGesto(p(0, 0), p(20, 18), false)).toBe("rolagem");
  });
  it("com o item levantado, qualquer movimento é arraste", () => {
    expect(decidirGesto(p(0, 0), p(0, 20), true)).toBe("arraste");
    expect(decidirGesto(p(0, 0), p(-20, 0), true)).toBe("arraste");
  });
});

describe("resultadoDoDeslize", () => {
  it("volta, revela ou executa pela distância", () => {
    expect(resultadoDoDeslize(-40, 300, 0)).toBe("volta");
    expect(resultadoDoDeslize(-DESLIZE_REVELA_PX, 300, 0)).toBe("revela");
    expect(resultadoDoDeslize(-170, 300, 0)).toBe("executa");
    expect(resultadoDoDeslize(170, 300, 0)).toBe("executa");
  });
  it("um deslize rápido no mesmo sentido executa mais cedo", () => {
    expect(resultadoDoDeslize(-50, 300, -0.8)).toBe("executa");
    // Rápido, mas voltando: não executa.
    expect(resultadoDoDeslize(-50, 300, 0.8)).toBe("volta");
  });
});

describe("velocidadeX e comResistencia", () => {
  it("mede px por ms e é zero sem tempo", () => {
    expect(velocidadeX(p(0, 0, 0), p(-50, 0, 100))).toBe(-0.5);
    expect(velocidadeX(p(0, 0, 10), p(50, 0, 10))).toBe(0);
  });
  it("cede além do limite, nos dois sentidos", () => {
    expect(comResistencia(50, 100)).toBe(50);
    expect(comResistencia(200, 100)).toBe(135);
    expect(comResistencia(-200, 100)).toBe(-135);
  });
});

describe("moverItem", () => {
  it("leva o item para a nova posição", () => {
    expect(moverItem(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moverItem(["a", "b", "c", "d"], 3, 1)).toEqual(["a", "d", "b", "c"]);
  });
  it("ignora posições inválidas e devolve cópia", () => {
    const lista = ["a", "b"];
    const resultado = moverItem(lista, 0, 5);
    expect(resultado).toEqual(lista);
    expect(resultado).not.toBe(lista);
  });
});

describe("posicaoDeDestino", () => {
  const caixas = [0, 50, 100, 150].map((topo) => ({ topo, altura: 44 }));
  it("passa do meio do vizinho para trocar de lugar", () => {
    expect(posicaoDeDestino(caixas, 0, 20)).toBe(0);
    expect(posicaoDeDestino(caixas, 0, 60)).toBe(1);
    expect(posicaoDeDestino(caixas, 0, 160)).toBe(3);
    expect(posicaoDeDestino(caixas, 3, -60)).toBe(2);
    expect(posicaoDeDestino(caixas, 3, -200)).toBe(0);
  });
});

describe("estadoDoPuxao", () => {
  it("só arma depois de puxar o bastante e ignora puxão para cima", () => {
    expect(estadoDoPuxao(-10)).toEqual({ deslocamento: 0, armado: false, progresso: 0 });
    expect(estadoDoPuxao(60).armado).toBe(false);
    const forte = estadoDoPuxao(400);
    expect(forte.armado).toBe(true);
    expect(forte.progresso).toBe(1);
    expect(forte.deslocamento).toBeGreaterThan(PUXAO_ARMA_PX);
  });
});
