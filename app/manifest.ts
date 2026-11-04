import type { MetadataRoute } from "next";

/** Torna o site instalável: no iPhone, por "Adicionar à Tela de Início" no Safari. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "kriterion: comparador de investimentos",
    short_name: "kriterion",
    description:
      "Compare renda fixa, ações, FIIs e ETFs lado a lado, com a nota explicada passo a passo.",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#0d0d0d",
    theme_color: "#0d0d0d",
    categories: ["finance", "education"],
    icons: [
      { src: "/icone-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
