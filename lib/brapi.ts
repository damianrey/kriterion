import { cacheLife } from "next/cache";

const BRAPI = "https://brapi.dev/api/quote";

/** Tickers que a brapi libera sem token. */
const TICKERS_SEM_TOKEN = new Set(["PETR4", "VALE3", "ITUB4", "MGLU3"]);

/** O token fica só no servidor, em BRAPI_TOKEN, e nunca chega ao navegador. */
async function precoBrapi(ticker: string): Promise<number> {
  "use cache";
  cacheLife("minutes");
  const token = process.env.BRAPI_TOKEN;
  const resposta = await fetch(`${BRAPI}/${ticker}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal: AbortSignal.timeout(8_000),
  });
  if (!resposta.ok) throw new Error(`brapi respondeu ${resposta.status}`);
  const dados = (await resposta.json()) as { results?: { regularMarketPrice?: number }[] };
  const preco = dados.results?.[0]?.regularMarketPrice;
  if (typeof preco !== "number" || preco <= 0) throw new Error("brapi sem preço");
  return preco;
}

/** Preços recentes. Quem falhar fica de fora e segue com o fechamento da B3. */
export async function buscarPrecos(tickers: readonly string[]): Promise<Record<string, number>> {
  const permitidos = process.env.BRAPI_TOKEN
    ? tickers
    : tickers.filter((ticker) => TICKERS_SEM_TOKEN.has(ticker));
  const resultados = await Promise.allSettled(permitidos.map(precoBrapi));
  return Object.fromEntries(
    resultados.flatMap((resultado, i) =>
      resultado.status === "fulfilled" ? [[permitidos[i], resultado.value]] : [],
    ),
  );
}
