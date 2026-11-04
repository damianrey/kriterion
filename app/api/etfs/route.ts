import base from "@/data/etfs.json";

export function GET() {
  return Response.json(base);
}
