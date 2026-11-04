import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { Apoio } from "@/components/apoio";
import { RegistroServiceWorker } from "@/components/app-instalavel";
import { MedidorRodape } from "@/components/medidor-rodape";
import { ID_RODAPE } from "@/lib/rodape";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const DESCRICAO =
  "Compare CDB, LCI, LCA, ações do Brasil e dos EUA, fundos imobiliários e ETFs lado a lado, com a nota explicada passo a passo.";

/**
 * Endereço público, usado no link da imagem de prévia. SITE_URL vale para domínio próprio; sem
 * ele, a Vercel informa o endereço de produção no build.
 */
function enderecoDoSite(): URL {
  const definido = process.env.SITE_URL;
  if (definido) return new URL(definido);
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return new URL(vercel ? `https://${vercel}` : "http://localhost:3000");
}

export const metadata: Metadata = {
  metadataBase: enderecoDoSite(),
  title: "kriterion: comparador de investimentos",
  description: DESCRICAO,
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "kriterion",
    title: "kriterion: comparador de investimentos",
    description: DESCRICAO,
  },
  twitter: { card: "summary_large_image" },
  // Aberto pela tela de início do iPhone, roda em tela cheia, sem a barra do Safari.
  appleWebApp: { capable: true, title: "kriterion", statusBarStyle: "default" },
};

/** Deixa a barra inferior ir até a borda, e o CSS desconta a área do gesto do iPhone. */
export const viewport: Viewport = {
  viewportFit: "cover",
  // Cor da barra de status e da janela do app instalado, igual ao fundo de cada tema.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f9f9f7" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0d0d" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <div className="flex-1">{children}</div>
          {/* No celular fica fixo, como a barra de abas: assim os dois não se separam quando o
              iOS estica a página ao chegar no fim. A faixa do gesto de início usa só o necessário. */}
          <footer
            id={ID_RODAPE}
            className="bottom-0 z-40 border-t bg-card/95 px-4 py-2 text-center text-xs text-muted-foreground backdrop-blur max-lg:fixed max-lg:inset-x-0 max-lg:px-3 max-lg:pt-1.5 max-lg:pb-[max(0.375rem,calc(env(safe-area-inset-bottom)-0.75rem))] max-lg:text-[11px] max-lg:leading-snug lg:sticky"
          >
            Ferramenta educacional. Não constitui recomendação de investimento.
            {/* Os cenários do simulador já repetem este aviso; nas telas estreitas, sai do rodapé. */}
            <span className="max-sm:hidden">
              {" "}
              Simulações baseadas em premissas que podem não se confirmar.
            </span>
            <Apoio />
          </footer>
          <MedidorRodape />
          <RegistroServiceWorker />
        </ThemeProvider>
      </body>
    </html>
  );
}
