const LARGURA_CAPTURA = 1040;
const MARGEM = 12;
const AVISO =
  "Ferramenta educacional. Não constitui recomendação de investimento. Simulações baseadas em premissas que podem não se confirmar.";

function esperar(ms: number) {
  return new Promise((resolver) => setTimeout(resolver, ms));
}

/**
 * Captura cada `[data-pdf-bloco]` separadamente e os distribui em páginas A4,
 * para que nenhum gráfico ou tabela seja cortado na virada de página. A captura
 * usa sempre o tema claro e largura de desktop, com a tela coberta por quem chama.
 */
export async function exportarPdf(raiz: HTMLElement, data: string, titulo: string): Promise<void> {
  const [{ jsPDF }, { toJpeg }] = await Promise.all([import("jspdf"), import("html-to-image")]);
  const html = document.documentElement;
  const temaEscuro = html.classList.contains("dark");
  const larguraOriginal = raiz.style.width;

  html.classList.remove("dark");
  raiz.classList.add("exportando-pdf");
  raiz.style.width = `${LARGURA_CAPTURA}px`;
  await esperar(500);

  try {
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const larguraPagina = pdf.internal.pageSize.getWidth();
    const alturaPagina = pdf.internal.pageSize.getHeight();
    const larguraUtil = larguraPagina - MARGEM * 2;
    const limiteInferior = alturaPagina - MARGEM - 6;

    pdf.setFontSize(14);
    pdf.text(titulo, MARGEM, MARGEM + 4);
    let y = MARGEM + 10;

    for (const bloco of raiz.querySelectorAll<HTMLElement>("[data-pdf-bloco]")) {
      const largura = bloco.offsetWidth;
      const altura = bloco.offsetHeight;
      // JPEG: em PNG o jsPDF não comprime e o arquivo passa de 20 MB.
      const imagem = await toJpeg(bloco, {
        pixelRatio: 2,
        quality: 0.92,
        backgroundColor: "#ffffff",
        filter: (no) => !(no instanceof HTMLElement && no.dataset.pdfOcultar !== undefined),
      });
      const escalaLargura = larguraUtil / largura;
      const escalaAltura = (limiteInferior - MARGEM) / altura;
      const escala = Math.min(escalaLargura, escalaAltura);
      const w = largura * escala;
      const h = altura * escala;
      if (y + h > limiteInferior) {
        pdf.addPage();
        y = MARGEM;
      }
      pdf.addImage(imagem, "JPEG", MARGEM, y, w, h);
      y += h + 4;
    }

    const paginas = pdf.getNumberOfPages();
    pdf.setFontSize(7.5);
    pdf.setTextColor(95);
    for (let pagina = 1; pagina <= paginas; pagina++) {
      pdf.setPage(pagina);
      pdf.text(AVISO, larguraPagina / 2, alturaPagina - 7, { align: "center" });
    }
    pdf.save(`kriterion-${data}.pdf`);
  } finally {
    raiz.style.width = larguraOriginal;
    raiz.classList.remove("exportando-pdf");
    if (temaEscuro) html.classList.add("dark");
  }
}
