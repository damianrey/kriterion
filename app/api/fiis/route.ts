import base from "@/data/fiis.json";

export function GET() {
  return Response.json(base);
}
