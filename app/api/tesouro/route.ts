import base from "@/data/tesouro.json";

export function GET() {
  return Response.json(base);
}
