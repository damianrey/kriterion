import {
  Bitcoin,
  Building2,
  ChartNoAxesCombined,
  Coins,
  Cpu,
  Factory,
  Globe,
  HardHat,
  HeartPulse,
  Landmark,
  Layers,
  Pickaxe,
  ShieldCheck,
  ShoppingBag,
  Sprout,
  TrendingUp,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { GrupoSetor } from "@/config/setores-acoes";
import { iniciaisDoTicker } from "@/lib/format";

/** Por id de grupo, dos dois mercados. Grupo sem ícone próprio usa o prédio genérico. */
const ICONES: Record<string, LucideIcon> = {
  bancos: Landmark,
  seguros: ShieldCheck,
  utilidades: Zap,
  commodities: Pickaxe,
  construcao: HardHat,
  consumo: ShoppingBag,
  industria: Factory,
  tecnologia: Cpu,
  saude: HeartPulse,
  "tecnologia-saude": Cpu,
  ibovespa: ChartNoAxesCombined,
  "small-caps": Sprout,
  "brasil-amplo": ChartNoAxesCombined,
  "setores-dividendos": Coins,
  sp500: TrendingUp,
  "tecnologia-eua": Cpu,
  global: Globe,
  "ouro-dolar": Coins,
  cripto: Bitcoin,
  "eua-sp500": TrendingUp,
  "eua-amplo": ChartNoAxesCombined,
  "eua-crescimento": TrendingUp,
  "eua-valor-dividendos": Coins,
  "eua-menores": Sprout,
  "eua-tecnologia": Cpu,
  "eua-setores": Factory,
  "eua-mundo": Globe,
  "eua-desenvolvidos": Globe,
  "eua-emergentes": Globe,
  "eua-tesouro": Landmark,
  "eua-credito": ShieldCheck,
  "eua-agregado": Landmark,
  "eua-metais": Coins,
  "eua-cripto": Bitcoin,
  "fii-tijolo": Building2,
  "fii-papel": Landmark,
  "fii-fundo-de-fundos": Layers,
  "fii-hibrido": Coins,
};

/** Identifica a ação sem usar logos, que são marcas de terceiros. A cor segue a da série. */
export function SeloAcao({
  ticker,
  cor,
  grupo,
}: {
  ticker: string;
  cor: number;
  grupo: GrupoSetor;
}) {
  const Icone = ICONES[grupo.id] ?? Building2;
  const corSerie = `var(--serie-${cor + 1})`;
  return (
    <span
      role="img"
      aria-label={`${ticker}, setor: ${grupo.rotulo}`}
      title={grupo.rotulo}
      className="relative grid size-9 shrink-0 place-items-center rounded-lg text-xs font-semibold ring-1"
      style={{
        backgroundColor: `color-mix(in srgb, ${corSerie} 16%, transparent)`,
        // ring-1 lê esta variável: a cor da borda acompanha a série.
        ["--tw-ring-color" as string]: corSerie,
      }}
    >
      <span aria-hidden>{iniciaisDoTicker(ticker)}</span>
      <span
        aria-hidden
        className="absolute -right-1.5 -bottom-1.5 grid size-5 place-items-center rounded-full bg-card text-foreground ring-1 ring-border"
      >
        <Icone className="size-3" />
      </span>
    </span>
  );
}
