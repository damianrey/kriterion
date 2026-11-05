// Sem o alias "@/": este arquivo também é importado pelo script de atualização, fora do Next.
import type { TituloTesouro } from "./types.ts";

/** Títulos sem pagamentos no meio do caminho: o valor só sai no vencimento ou no resgate. */
export const TIPOS_TESOURO: Readonly<Record<string, TituloTesouro["indexador"]>> = {
  "Tesouro Selic": "selic",
  "Tesouro Prefixado": "pre",
  "Tesouro IPCA+": "ipca",
};

/** Vendido nestes dias antes da última venda publicada: o título está à venda. */
export const DIAS_DE_VENDA_RECENTE = 14;
/** Regra do Tesouro Direto: 1% do preço do título, com mínimo de R$ 30. */
const MINIMO_TESOURO = 30;

const numero = (texto: string) => Number(texto.replace(/\./g, "").replace(",", "."));
/** DD/MM/AAAA para AAAA-MM-DD. */
export const dataIso = (texto: string) => texto.split("/").reverse().join("-");

function linhas(csv: string): string[][] {
  return csv
    .split(/\r?\n/)
    .slice(1)
    .filter((linha) => linha.trim())
    .map((linha) => linha.split(";"));
}

function diferencaDias(de: string, ate: string): number {
  return (Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000;
}

/** Títulos vendidos perto da última venda publicada, como "Tesouro Selic|2031-03-01". */
export function titulosAVenda(csvVendas: string): { ultimaVenda: string; chaves: Set<string> } {
  const vendas = linhas(csvVendas).map(([tipo, vencimento, data]) => ({
    chave: `${tipo}|${dataIso(vencimento)}`,
    data: dataIso(data),
  }));
  const ultimaVenda = vendas.reduce((maior, { data }) => (data > maior ? data : maior), "");
  const chaves = new Set(
    vendas
      .filter(({ data }) => diferencaDias(data, ultimaVenda) <= DIAS_DE_VENDA_RECENTE)
      .map(({ chave }) => chave),
  );
  return { ultimaVenda, chaves };
}

function nomeDoTitulo(tipo: string, vencimento: string): string {
  return `${tipo} ${vencimento.slice(0, 4)}`;
}

/**
 * Preços e taxas de compra do dia mais recente, só dos títulos à venda e dos tipos sem
 * pagamentos intermediários.
 */
export function lerTitulos(
  csvPrecos: string,
  aVenda: Set<string>,
): { dataBase: string; titulos: TituloTesouro[] } {
  const registros = linhas(csvPrecos).map(([tipo, vencimento, data, taxaCompra, , puCompra]) => ({
    tipo,
    vencimento: dataIso(vencimento),
    data: dataIso(data),
    taxa: numero(taxaCompra),
    pu: numero(puCompra),
  }));
  const dataBase = registros.reduce((maior, { data }) => (data > maior ? data : maior), "");
  const titulos = registros
    .filter(
      ({ tipo, vencimento, data, pu }) =>
        data === dataBase &&
        tipo in TIPOS_TESOURO &&
        aVenda.has(`${tipo}|${vencimento}`) &&
        vencimento > dataBase &&
        pu > 0,
    )
    .map(({ tipo, vencimento, taxa, pu }) => ({
      id: `${TIPOS_TESOURO[tipo]}-${vencimento}`,
      nome: nomeDoTitulo(tipo, vencimento),
      indexador: TIPOS_TESOURO[tipo],
      vencimento,
      taxa,
      pu,
      minimo: Math.max(MINIMO_TESOURO, Math.ceil(pu) / 100),
    }))
    .sort((a, b) => a.indexador.localeCompare(b.indexador) || a.vencimento.localeCompare(b.vencimento));
  return { dataBase, titulos };
}

/** Recusa a base sem os três tipos: pode ser mudança de formato no arquivo do Tesouro. */
export function problemaNaBaseTesouro(titulos: readonly TituloTesouro[]): string | null {
  const faltando = Object.values(TIPOS_TESOURO).filter(
    (indexador) => !titulos.some((titulo) => titulo.indexador === indexador),
  );
  return faltando.length > 0 ? `sem títulos ${faltando.join(", ")} à venda` : null;
}
