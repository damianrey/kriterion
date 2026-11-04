/**
 * Pix estático no padrão BR Code (EMV QRCPS-MPM), sem valor fixo: quem doa escolhe o valor no
 * app do banco. Referência: Manual de Padrões para Iniciação do Pix, do Banco Central.
 */

export interface DadosPix {
  chave: string;
  /** Nome do recebedor, até 25 caracteres. O banco mostra o nome cadastrado na conta. */
  nome: string;
  /** Cidade do recebedor, até 15 caracteres. */
  cidade: string;
}

function campo(id: string, valor: string): string {
  return `${id}${String(valor.length).padStart(2, "0")}${valor}`;
}

/** Sem acentos e no limite do campo: os apps de banco recusam caracteres fora do ASCII. */
function limpar(texto: string, limite: number): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .trim()
    .slice(0, limite);
}

/** CRC16-CCITT (polinômio 0x1021, início 0xFFFF), exigido no campo 63. */
export function crc16(texto: string): string {
  let crc = 0xffff;
  for (let i = 0; i < texto.length; i++) {
    crc ^= texto.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** Texto do "Pix copia e cola", que também vai no QR code. */
export function codigoPix({ chave, nome, cidade }: DadosPix): string {
  const conta = campo("00", "br.gov.bcb.pix") + campo("01", chave.trim());
  const semCrc =
    campo("00", "01") +
    campo("26", conta) +
    campo("52", "0000") +
    campo("53", "986") +
    campo("58", "BR") +
    campo("59", limpar(nome, 25)) +
    campo("60", limpar(cidade, 15)) +
    campo("62", campo("05", "***")) +
    "6304";
  return semCrc + crc16(semCrc);
}

/** Dados vindos das variáveis de ambiente. Sem chave, o botão de apoio não aparece. */
export function dadosPixConfigurados(): DadosPix | null {
  const chave = process.env.NEXT_PUBLIC_PIX_CHAVE?.trim();
  const nome = process.env.NEXT_PUBLIC_PIX_NOME?.trim();
  const cidade = process.env.NEXT_PUBLIC_PIX_CIDADE?.trim();
  return chave && nome && cidade ? { chave, nome, cidade } : null;
}
