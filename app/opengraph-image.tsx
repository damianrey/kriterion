import { ImageResponse } from "next/og";

export const alt = "kriterion, comparador de investimentos: renda fixa, ações, FIIs e ETFs lado a lado";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** As mesmas três barras do ícone, nas cores das séries 1 a 3. */
const BARRAS = [
  { altura: 150, cor: "#2a78d6" },
  { altura: 240, cor: "#eb6834" },
  { altura: 195, cor: "#1baf7a" },
];

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          gap: 80,
          padding: "0 96px",
          background: "#111111",
          color: "#f5f5f5",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-end", gap: 20, height: 240 }}>
          {BARRAS.map(({ altura, cor }) => (
            <div
              key={cor}
              style={{ width: 56, height: altura, background: cor, borderRadius: 10 }}
            />
          ))}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24, flex: 1 }}>
          <div style={{ fontSize: 96, lineHeight: 1 }}>kriterion</div>
          <div style={{ fontSize: 34, color: "#a3a3a3", lineHeight: 1.3 }}>
            Comparador de investimentos: renda fixa, ações, FIIs e ETFs lado a lado, com a nota
            explicada passo a passo.
          </div>
          <div style={{ fontSize: 24, color: "#737373" }}>
            Ferramenta educacional. Não constitui recomendação de investimento.
          </div>
        </div>
      </div>
    ),
    size,
  );
}
