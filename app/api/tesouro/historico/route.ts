import historico from "@/data/tesouro-historico.json";

export function GET() {
  return Response.json(historico);
}
