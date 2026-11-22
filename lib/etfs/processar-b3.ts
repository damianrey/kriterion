/** Sem alias de importação: também roda direto no Node, pelo script de atualização. */
/** No COTAHIST, cotas de fundos ficam neste código. Também inclui FI-Infra, Fiagro e FIP. */
export const BDI_FUNDOS = "14";
const MINIMO_NA_BASE = 25;

export interface PatrimonioCvm {
  patrimonio: number;
  data: string;
}

/** Patrimônio por CNPJ das classes ativas de fundos de índice, no cadastro de classes da CVM. */
export function lerPatrimonios(texto: string): Map<string, PatrimonioCvm> {
  const [cabecalho, ...linhas] = texto.split(/\r?\n/);
  const colunas = cabecalho.split(";");
  const indice = (nome: string) => colunas.indexOf(nome);
  const patrimonios = new Map<string, PatrimonioCvm>();
  for (const linha of linhas) {
    const campos = linha.split(";");
    if (!campos[indice("Tipo_Classe")]?.includes("FIIM")) continue;
    if (!campos[indice("Situacao")]?.includes("Funcionamento")) continue;
    const patrimonio = Number(campos[indice("Patrimonio_Liquido")]);
    if (patrimonio > 0) {
      patrimonios.set(campos[indice("CNPJ_Classe")], {
        patrimonio,
        data: campos[indice("Data_Patrimonio_Liquido")],
      });
    }
  }
  return patrimonios;
}

const MAIOR_QUEDA_ACEITA = 0.3;

/** Motivo para não publicar uma base nova: é melhor manter a anterior que publicar uma quebrada. */
export function problemaNaBaseEtfs(
  tickers: readonly string[],
  obrigatorios: readonly string[],
  quantidadeAnterior = 0,
) {
  const ausente = obrigatorios.find((ticker) => !tickers.includes(ticker));
  if (ausente) return `sem ${ausente}`;
  if (tickers.length < MINIMO_NA_BASE) return `só ${tickers.length} ETFs`;
  if (tickers.length < quantidadeAnterior * (1 - MAIOR_QUEDA_ACEITA)) {
    return `caiu de ${quantidadeAnterior} para ${tickers.length} ETFs`;
  }
  return null;
}
