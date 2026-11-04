import base from "@/data/acoes-eua.json";

export function GET() {
  return Response.json(base);
}
