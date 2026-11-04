import { ImageResponse } from "next/og";

/** As mesmas barras de app/icon.svg, numa grade de 32, com o fundo ocupando a imagem toda. */
const BARRAS = [
  { x: 6, y: 17, altura: 9, cor: "#3987e5" },
  { x: 13.5, y: 12, altura: 14, cor: "#1baf7a" },
  { x: 21, y: 6, altura: 20, cor: "#eda100" },
];

/**
 * Ícone do app instalado. As barras ficam em 80% do tamanho do favicon, centralizadas: assim
 * cabem na área segura dos ícones "maskable", que o Android recorta em círculo ou gota.
 */
export function iconeApp(tamanho: number): ImageResponse {
  const escala = (tamanho / 32) * 0.8;
  const deslocamento = (tamanho - 32 * escala) / 2;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: "#1a1a19",
        }}
      >
        {BARRAS.map(({ x, y, altura, cor }) => (
          <div
            key={cor}
            style={{
              position: "absolute",
              left: deslocamento + x * escala,
              top: deslocamento + y * escala,
              width: 5 * escala,
              height: altura * escala,
              background: cor,
              borderRadius: 1.5 * escala,
            }}
          />
        ))}
      </div>
    ),
    { width: tamanho, height: tamanho },
  );
}
