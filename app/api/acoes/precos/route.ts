import { connection, type NextRequest } from "next/server";
import { buscarPrecos } from "@/lib/brapi";

const RX_TICKER = /^[A-Z0-9]{4,6}$/;
const MAX_TICKERS = 5;

export async function GET(requisicao: NextRequest) {
  await connection();
  const tickers = (requisicao.nextUrl.searchParams.get("tickers") ?? "")
    .split(",")
    .filter((ticker) => RX_TICKER.test(ticker))
    .slice(0, MAX_TICKERS);
  return Response.json({ precos: await buscarPrecos(tickers) });
}
