import { describe, expect, it } from "vitest";
import { codigoPix, crc16 } from "./pix";

describe("codigoPix", () => {
  it("reproduz o exemplo do manual do Banco Central", () => {
    expect(
      codigoPix({
        chave: "123e4567-e12b-12d1-a456-426655440000",
        nome: "Fulano de Tal",
        cidade: "BRASILIA",
      }),
    ).toBe(
      "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D",
    );
  });

  it("tira acentos e respeita os limites de nome e cidade", () => {
    const codigo = codigoPix({
      chave: "chave",
      nome: "José da Conceição Albuquerque Júnior",
      cidade: "São José dos Campos",
    });
    expect(codigo).toContain("5925Jose da Conceicao Albuque");
    expect(codigo).toContain("6015Sao Jose dos Ca");
    expect(crc16(codigo.slice(0, -4))).toBe(codigo.slice(-4));
  });
});
