import type { GrupoSetor } from "./setores-acoes";

interface GrupoEua extends GrupoSetor {
  /** Faixas de código SIC, a classificação setorial da SEC. */
  sic: ReadonlyArray<readonly [number, number]>;
}

/**
 * Fatores sobre a régua americana, calculados como os do Brasil: mediana do grupo ÷ mediana
 * do mercado (P/L 22,4 e dívida 2,8 × EBIT em 31/10/2026), a uma casa e limitados de 0,6 a 1,5.
 * A ordem importa: o primeiro grupo vence.
 */
export const GRUPOS_SETOR_EUA: readonly GrupoEua[] = [
  { id: "bancos", rotulo: "Bancos e crédito", fatorPl: 0.6, fatorDivida: 1, sic: [[6000, 6199]] },
  { id: "seguros", rotulo: "Seguros e serviços financeiros", fatorPl: 0.8, fatorDivida: 1.2, sic: [[6200, 6499], [6700, 6799]] },
  { id: "utilidades", rotulo: "Energia elétrica, gás e água", fatorPl: 0.9, fatorDivida: 1.5, sic: [[4900, 4999]] },
  { id: "tecnologia", rotulo: "Tecnologia e telecom", fatorPl: 1.5, fatorDivida: 0.6, sic: [[3570, 3579], [3660, 3679], [4800, 4899], [7370, 7379]] },
  { id: "saude", rotulo: "Saúde", fatorPl: 1.2, fatorDivida: 1.1, sic: [[2830, 2836], [3840, 3851], [8000, 8099]] },
  { id: "commodities", rotulo: "Energia, química e materiais", fatorPl: 0.9, fatorDivida: 0.7, sic: [[100, 1499], [2600, 2699], [2800, 2829], [2840, 2999], [3300, 3399]] },
  { id: "construcao", rotulo: "Construção", fatorPl: 1.3, fatorDivida: 1.3, sic: [[1500, 1799]] },
  { id: "consumo", rotulo: "Consumo e varejo", fatorPl: 1, fatorDivida: 0.9, sic: [[2000, 2399], [2500, 2599], [3100, 3199], [5000, 5999], [7000, 7099], [7800, 7999]] },
  { id: "industria", rotulo: "Indústria e transporte", fatorPl: 1.1, fatorDivida: 0.8, sic: [[2400, 2499], [3000, 3099], [3200, 3299], [3400, 3569], [3580, 3659], [3680, 3839], [3860, 3999], [4000, 4799]] },
];

const GRUPO_GERAL: GrupoSetor = { id: "geral", rotulo: "Serviços e outros", fatorPl: 1.2, fatorDivida: 1.1 };

export function rotuloDoSic(sic: number): string {
  const grupo = GRUPOS_SETOR_EUA.find(({ sic: faixas }) =>
    faixas.some(([inicio, fim]) => sic >= inicio && sic <= fim),
  );
  return (grupo ?? GRUPO_GERAL).rotulo;
}

/** A base guarda o rótulo do grupo: o nome original da SEC vem em inglês. */
export function grupoDoSetorEua(setor: string): GrupoSetor {
  return GRUPOS_SETOR_EUA.find(({ rotulo }) => rotulo === setor) ?? GRUPO_GERAL;
}
