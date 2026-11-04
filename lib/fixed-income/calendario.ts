/**
 * Datas como strings ISO (AAAA-MM-DD) em UTC: evita deslocamentos de fuso e
 * mantém as funções puras. A data-base sempre vem de quem chama.
 */

const MS_POR_DIA = 86_400_000;

function paraUTC(iso: string): number {
  const [ano, mes, dia] = iso.slice(0, 10).split("-").map(Number);
  return Date.UTC(ano, mes - 1, dia);
}

function paraISO(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function adicionarDias(iso: string, dias: number): string {
  return paraISO(paraUTC(iso) + dias * MS_POR_DIA);
}

/** Soma meses; se o dia não existir no mês de destino, usa o último dia dele. */
export function adicionarMeses(iso: string, meses: number): string {
  const [ano, mes, dia] = iso.slice(0, 10).split("-").map(Number);
  const totalMeses = ano * 12 + (mes - 1) + meses;
  const anoDestino = Math.floor(totalMeses / 12);
  const mesDestino = totalMeses - anoDestino * 12;
  const ultimoDia = new Date(Date.UTC(anoDestino, mesDestino + 1, 0)).getUTCDate();
  return paraISO(Date.UTC(anoDestino, mesDestino, Math.min(dia, ultimoDia)));
}

export function diasCorridos(inicio: string, fim: string): number {
  return Math.round((paraUTC(fim) - paraUTC(inicio)) / MS_POR_DIA);
}

/** Domingo de Páscoa pelo algoritmo de Meeus/Jones/Butcher. */
function pascoa(ano: number): string {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return paraISO(Date.UTC(ano, mes - 1, dia));
}

const feriadosPorAno = new Map<number, Set<string>>();

/** Feriados nacionais que fecham o mercado, incluindo segunda e terça de Carnaval. */
export function feriadosNacionais(ano: number): Set<string> {
  const emCache = feriadosPorAno.get(ano);
  if (emCache) return emCache;
  const domingoDePascoa = pascoa(ano);
  const fixos = ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "12-25"];
  // Consciência Negra é feriado nacional desde 2024.
  if (ano >= 2024) fixos.push("11-20");
  const feriados = new Set([
    ...fixos.map((diaMes) => `${ano}-${diaMes}`),
    adicionarDias(domingoDePascoa, -48),
    adicionarDias(domingoDePascoa, -47),
    adicionarDias(domingoDePascoa, -2),
    adicionarDias(domingoDePascoa, 60),
  ]);
  feriadosPorAno.set(ano, feriados);
  return feriados;
}

export function ehDiaUtil(iso: string): boolean {
  const diaSemana = new Date(paraUTC(iso)).getUTCDay();
  if (diaSemana === 0 || diaSemana === 6) return false;
  return !feriadosNacionais(Number(iso.slice(0, 4))).has(iso);
}

/** Dias úteis em [inicio, fim): conta o dia da aplicação e exclui o do resgate. */
export function diasUteis(inicio: string, fim: string): number {
  let contagem = 0;
  for (let ms = paraUTC(inicio), limite = paraUTC(fim); ms < limite; ms += MS_POR_DIA) {
    if (ehDiaUtil(paraISO(ms))) contagem++;
  }
  return contagem;
}
