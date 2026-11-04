import base from "@/data/acoes.json";

export function GET() {
  return Response.json(base);
}
