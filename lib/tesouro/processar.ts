// Sem o alias "@/": este arquivo também é importado pelo script de atualização, fora do Next.
import type { TituloTesouro } from "./types.ts";

type Classificacao = Pick<TituloTesouro, "indexador" | "fluxo">;

/**
 * Tipos à venda, pelo nome normalizado (ver chaveDoTipo). O IGP-M+ com juros semestrais fica de
 * fora: não é mais vendido.
 */
export const TIPOS_TESOURO: Readonly<Record<string, Classificacao>> = {
  "tesouro selic": { indexador: "selic", fluxo: "unico" },
  "tesouro prefixado": { indexador: "pre", fluxo: "unico" },
  "tesouro ipca+": { indexador: "ipca", fluxo: "unico" },
  "tesouro prefixado com juros semestrais": { indexador: "pre", fluxo: "semestral" },
  "tesouro ipca+ com juros semestrais": { indexador: "ipca", fluxo: "semestral" },
  "tesouro renda+": { indexador: "ipca", fluxo: "renda" },
  "tesouro educa+": { indexador: "ipca", fluxo: "educa" },
};

/**
 * Os dois arquivos escrevem alguns nomes de jeitos diferentes: "Tesouro RendA+" nas vendas e
 * "Tesouro Renda+ Aposentadoria Extra" nos preços.
 */
export function chaveDoTipo(tipo: string): string {
  return tipo.trim().toLowerCase().replace(/\s+aposentadoria extra$/, "");
}

/** Anos entre a primeira e a última parcela, para dar nome ao Renda+ e ao Educa+. */
const ANOS_DE_PAGAMENTO = { renda: 20, educa: 5 } as const;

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

/** Títulos vendidos perto da última venda publicada, como "tesouro selic|2031-03-01". */
export function titulosAVenda(csvVendas: string): { ultimaVenda: string; chaves: Set<string> } {
  const vendas = linhas(csvVendas).map(([tipo, vencimento, data]) => ({
    chave: `${chaveDoTipo(tipo)}|${dataIso(vencimento)}`,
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

const NOMES: Record<string, string> = {
  "tesouro selic": "Tesouro Selic",
  "tesouro prefixado": "Tesouro Prefixado",
  "tesouro ipca+": "Tesouro IPCA+",
  "tesouro prefixado com juros semestrais": "Tesouro Prefixado com Juros Semestrais",
  "tesouro ipca+ com juros semestrais": "Tesouro IPCA+ com Juros Semestrais",
  "tesouro renda+": "Tesouro Renda+",
  "tesouro educa+": "Tesouro Educa+",
};

/** Renda+ e Educa+ levam o ano da primeira parcela, como o Tesouro Direto os chama. */
function nomeDoTitulo(chave: string, { fluxo }: Classificacao, vencimento: string): string {
  const ano = Number(vencimento.slice(0, 4));
  const anoDoNome = fluxo === "renda" || fluxo === "educa" ? ano - ANOS_DE_PAGAMENTO[fluxo] + 1 : ano;
  return `${NOMES[chave]} ${anoDoNome}`;
}

const ORDEM_FLUXO = ["unico", "semestral", "renda", "educa"];

/** Preços e taxas de compra do dia mais recente, só dos títulos à venda. */
export function lerTitulos(
  csvPrecos: string,
  aVenda: Set<string>,
): { dataBase: string; titulos: TituloTesouro[] } {
  const registros = linhas(csvPrecos).map(([tipo, vencimento, data, taxaCompra, , puCompra]) => ({
    chave: chaveDoTipo(tipo),
    vencimento: dataIso(vencimento),
    data: dataIso(data),
    taxa: numero(taxaCompra),
    pu: numero(puCompra),
  }));
  const dataBase = registros.reduce((maior, { data }) => (data > maior ? data : maior), "");
  const titulos = registros
    .filter(
      ({ chave, vencimento, data, pu }) =>
        data === dataBase &&
        chave in TIPOS_TESOURO &&
        aVenda.has(`${chave}|${vencimento}`) &&
        vencimento > dataBase &&
        pu > 0,
    )
    .map(({ chave, vencimento, taxa, pu }) => {
      const classificacao = TIPOS_TESOURO[chave];
      const { indexador, fluxo } = classificacao;
      // Os títulos de pagamento único mantêm o id da primeira versão, como "ipca-2032-08-15".
      const prefixo =
        fluxo === "unico" ? indexador : fluxo === "semestral" ? `${indexador}-semestral` : fluxo;
      return {
        id: `${prefixo}-${vencimento}`,
        nome: nomeDoTitulo(chave, classificacao, vencimento),
        indexador,
        fluxo,
        vencimento,
        taxa,
        pu,
        minimo: Math.max(MINIMO_TESOURO, Math.ceil(pu) / 100),
      };
    })
    .sort(
      (a, b) =>
        ORDEM_FLUXO.indexOf(a.fluxo) - ORDEM_FLUXO.indexOf(b.fluxo) ||
        a.indexador.localeCompare(b.indexador) ||
        a.vencimento.localeCompare(b.vencimento),
    );
  return { dataBase, titulos };
}

/**
 * Recusa a base sem os três títulos de pagamento único: pode ser mudança de formato no arquivo
 * do Tesouro. Os demais tipos podem sair de venda sem que isso seja um erro.
 */
export function problemaNaBaseTesouro(titulos: readonly TituloTesouro[]): string | null {
  const faltando = (["selic", "pre", "ipca"] as const).filter(
    (indexador) =>
      !titulos.some((titulo) => titulo.indexador === indexador && (titulo.fluxo ?? "unico") === "unico"),
  );
  return faltando.length > 0 ? `sem títulos ${faltando.join(", ")} à venda` : null;
}
