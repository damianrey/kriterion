const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const USD = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD" });

export function formatarBRL(valor: number): string {
  return BRL.format(valor);
}

export function formatarUSD(valor: number): string {
  return USD.format(valor);
}

/** Duas primeiras letras do código, sem hífen nem número: PETR4 → PE, BF-B → BF, V → V. */
export function iniciaisDoTicker(ticker: string): string {
  return ticker.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase();
}

export function formatarNumero(valor: number, casas = 2): string {
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  }).format(valor);
}

/** Recebe o percentual já em escala 0–100 (12,5 → "12,5%"). */
export function formatarPercentual(valor: number, casas = 2): string {
  return `${formatarNumero(valor, casas)}%`;
}

/** Converte data ISO (AAAA-MM-DD) para DD/MM/AAAA. */
export function formatarData(iso: string): string {
  const [ano, mes, dia] = iso.slice(0, 10).split("-");
  return `${dia}/${mes}/${ano}`;
}

/** Converte DD/MM/AAAA para ISO; devolve null se a data não existir. */
export function interpretarData(texto: string): string | null {
  const achado = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim());
  if (!achado) return null;
  const [, dia, mes, ano] = achado;
  const data = new Date(Date.UTC(Number(ano), Number(mes) - 1, Number(dia)));
  if (data.getUTCMonth() !== Number(mes) - 1 || data.getUTCDate() !== Number(dia)) return null;
  return `${ano}-${mes}-${dia}`;
}

/** Aceita "1.234,56", "1234,56" e "1234.56". Devolve null se não for número. */
export function interpretarNumero(texto: string): number | null {
  const limpo = texto.replace(/[R$%\s]/g, "");
  if (!limpo) return null;
  const usaMilhar = limpo.includes(",") || /^\d{1,3}(\.\d{3})+$/.test(limpo);
  const normalizado = usaMilhar ? limpo.replace(/\./g, "").replace(",", ".") : limpo;
  const valor = Number(normalizado);
  return Number.isFinite(valor) ? valor : null;
}

export function formatarMeses(meses: number): string {
  return meses === 1 ? "1 mês" : `${meses} meses`;
}
