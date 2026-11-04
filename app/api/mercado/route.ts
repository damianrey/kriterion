import { connection } from "next/server";
import { buscarDadosMercado } from "@/lib/bcb";

export async function GET() {
  // Fica fora do prerender do build: sem isso, uma falha do BCB viraria resposta estática.
  await connection();
  const dados = await buscarDadosMercado(new Date().getFullYear());
  const semDados = dados.cdiAtual === null && dados.selicFimDeAno.length === 0;
  return Response.json(dados, { status: semDados ? 502 : 200 });
}
