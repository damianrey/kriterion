import base from "@/data/etfs-eua.json";

export function GET() {
  return Response.json(base);
}
