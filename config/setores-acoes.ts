export interface GrupoSetor {
  id: string;
  rotulo: string;
  /** Multiplica as faixas de P/L da régua geral. */
  fatorPl: number;
  /** Multiplica as faixas de dívida líquida ÷ EBIT da régua geral. */
  fatorDivida: number;
  setores?: RegExp;
}

/**
 * Fatores calibrados em 31/10/2026: mediana do grupo ÷ mediana do mercado (P/L 8,7 e
 * dívida 2,95 × EBIT), em ações com mais de R$ 1 milhão por pregão, arredondados a uma
 * casa e limitados de 0,6 a 1,5. São fixos de propósito: recalculados todo dia, fariam
 * a nota mudar sem nada mudar na empresa. A CVM usa dois nomes para alguns setores.
 */
export const GRUPOS_SETOR: readonly GrupoSetor[] = [
  { id: "bancos", rotulo: "Bancos e crédito", fatorPl: 0.8, fatorDivida: 1, setores: /banco|intermedia|cr[eé]dito/i },
  { id: "seguros", rotulo: "Seguros e serviços financeiros", fatorPl: 1.2, fatorDivida: 1, setores: /segurad|bolsas/i },
  { id: "utilidades", rotulo: "Energia e saneamento", fatorPl: 1.3, fatorDivida: 1.2, setores: /energia|saneamento/i },
  { id: "commodities", rotulo: "Commodities", fatorPl: 1.3, fatorDivida: 1, setores: /petr[oó]leo|extra[cç][aã]o|metalurgia|papel|petroqu[ií]m|agricultura/i },
  { id: "construcao", rotulo: "Construção", fatorPl: 0.6, fatorDivida: 0.8, setores: /const/i },
  { id: "consumo", rotulo: "Consumo e educação", fatorPl: 1, fatorDivida: 0.8, setores: /com[eé]rcio|t[eê]xtil|aliment|bebidas|brinquedos|hospedagem|educa/i },
  { id: "industria", rotulo: "Indústria e transporte", fatorPl: 1.3, fatorDivida: 1.3, setores: /m[aá]q|transporte|embalag/i },
  { id: "tecnologia-saude", rotulo: "Tecnologia, telecom e saúde", fatorPl: 1.5, fatorDivida: 0.8, setores: /comunica|telecom|m[eé]dicos|farmac/i },
];

const GRUPO_GERAL: GrupoSetor = { id: "geral", rotulo: "Régua geral", fatorPl: 1, fatorDivida: 1 };

export function grupoDoSetor(setor: string): GrupoSetor {
  return GRUPOS_SETOR.find(({ setores }) => setores?.test(setor)) ?? GRUPO_GERAL;
}
