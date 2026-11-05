import type { Premissas } from "@/lib/fixed-income/types";

/** Valores de reserva, usados quando as APIs do Banco Central não respondem. */
export const PREMISSAS_PADRAO: Premissas = {
  cdiAtual: 13.65,
  selicAtual: 13.75,
  cdiProjetado: 12.5,
  ipcaProjetado: 4.5,
  ipca12Meses: 4.58,
  projecaoAutomatica: true,
  reinvestimento: "taxa",
  selicFimDeAno: [
    { ano: 2026, valor: 13.25 },
    { ano: 2027, valor: 11.75 },
    { ano: 2028, valor: 10 },
  ],
  ipcaAnual: [
    { ano: 2026, valor: 5.19 },
    { ano: 2027, valor: 4.34 },
    { ano: 2028, valor: 3.75 },
  ],
  origem: "padrao",
  atualizadoEm: "2026-10-30",
  dataFocus: "2026-10-23",
};
