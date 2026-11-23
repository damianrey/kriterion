import { RENDA_FIXA_BANCARIA } from "@/config/classes/renda-fixa-bancaria";
import { REGRAS_FISCAIS, type RegrasFiscais } from "@/config/regras-fiscais";
import { DESCRICAO_REINVESTIMENTO } from "@/config/rotulos";
import { pontuar, resolverPesos } from "@/lib/engine/pontuacao";
import type { Pesos } from "@/lib/engine/types";
import { formatarBRL, formatarData, formatarMeses, formatarPercentual } from "@/lib/format";
import { adicionarMeses, diasCorridos } from "./calendario";
import { calcularIndicadores } from "./indicadores";
import { gerarResumo } from "./resumo";
import { fluxoEfetivo, inicioDasParcelas } from "./fluxos";
import { lotesDosAportes, simularComAportes, valorLiquidoDosLotesEm } from "./aportes";
import { simular, valorLiquidoEm } from "./simulacao";
import { validarOferta } from "./validacao";
import type {
  Alerta,
  ContextoRendaFixa,
  IdIndicador,
  Investidor,
  Oferta,
  PontoEvolucao,
  Premissas,
  ResultadoComparacao,
  ResultadoOferta,
} from "./types";

const MAX_PONTOS_EVOLUCAO = 36;

function chaveInstituicao(nome: string): string {
  return nome.trim().toLocaleLowerCase("pt-BR");
}

/** Valor que cada oferta representa na própria instituição, para o limite do FGC. */
export function calcularExposicao(ofertas: readonly Oferta[], investidor: Investidor) {
  // Com aportes mensais, conta o total aplicado até o fim do horizonte.
  const aplicado =
    investidor.valor + (investidor.aporteMensal ?? 0) * Math.max(0, investidor.horizonteMeses - 1);
  const porInstituicao = new Map<string, number>();
  for (const { instituicao } of ofertas) {
    const chave = chaveInstituicao(instituicao);
    porInstituicao.set(chave, (porInstituicao.get(chave) ?? 0) + aplicado);
  }
  return (oferta: Oferta) =>
    investidor.somarExposicao
      ? (porInstituicao.get(chaveInstituicao(oferta.instituicao)) ?? aplicado)
      : aplicado;
}

function montarAlertas(
  { oferta, investidor, simulacao, exposicaoInstituicao }: ContextoRendaFixa,
  dataBase: string,
  premissas: Pick<Premissas, "reinvestimento">,
  regras: RegrasFiscais,
): Alerta[] {
  const alertas: Alerta[] = [];
  const limite = regras.fgc.limitePorInstituicao;

  if ((investidor.aporteMensal ?? 0) > 0 && !simulacao.aportes) {
    alertas.push({
      id: "aportes_nao_simulados",
      severidade: "info",
      mensagem: "Os aportes mensais não foram simulados neste título, que paga antes do vencimento: o resultado considera só a aplicação inicial.",
    });
  }
  if (simulacao.aportes && simulacao.aportes.emCarencia > 0) {
    const { emCarencia } = simulacao.aportes;
    alertas.push({
      id: "aportes_em_carencia",
      severidade: "aviso",
      mensagem: `Cada aporte tem a própria carência de ${formatarMeses(oferta.carenciaMeses)}: ${emCarencia} ${emCarencia === 1 ? "aporte ainda estaria travado" : "aportes ainda estariam travados"} no fim do horizonte. O valor deles é teórico.`,
    });
  }
  if (simulacao.aportes && simulacao.aportes.foraDoPrazo > 0) {
    const { foraDoPrazo } = simulacao.aportes;
    alertas.push({
      id: "aportes_apos_vencimento",
      severidade: "aviso",
      mensagem: `Vence antes do fim dos aportes: ${foraDoPrazo} ${foraDoPrazo === 1 ? "aporte mensal ficou" : "aportes mensais ficaram"} de fora da simulação.`,
    });
  }

  if (simulacao.situacao === "bloqueado") {
    alertas.push({
      id: "nao_resgatavel",
      severidade: "critico",
      mensagem: `Não é possível resgatar no seu horizonte: vence em ${formatarData(simulacao.dataVencimento)}. Os valores mostrados no horizonte são teóricos.`,
    });
  }
  if (simulacao.venceAntesDoHorizonte) {
    alertas.push({
      id: "reinvestimento",
      severidade: "aviso",
      mensagem: `Vence em ${formatarData(simulacao.dataVencimento)}, antes do seu horizonte. Haverá reinvestimento, que não está projetado nesta simulação.`,
    });
  }
  if (oferta.tipo !== "Tesouro" && exposicaoInstituicao > limite) {
    alertas.push({
      id: "fgc_excedido",
      severidade: "aviso",
      mensagem: `${formatarBRL(exposicaoInstituicao)} em ${oferta.instituicao} ultrapassam a cobertura do FGC de ${formatarBRL(limite)} por CPF e instituição.`,
    });
  }
  if (
    oferta.tipo === "Tesouro" &&
    oferta.indexador !== "selic" &&
    simulacao.situacao === "resgate_antecipado"
  ) {
    alertas.push({
      id: "marcacao_a_mercado",
      severidade: "aviso",
      mensagem: `Vence em ${formatarData(simulacao.dataVencimento)}, depois do seu horizonte. Antes do vencimento, o Tesouro recompra pelo preço de mercado, que pode ficar acima ou abaixo do calculado, inclusive com perda.`,
    });
  }
  const fluxo = fluxoEfetivo(oferta);
  if (fluxo === "semestral") {
    alertas.push({
      id: "juros_semestrais",
      severidade: "info",
      mensagem: `Paga juros a cada seis meses, com IR retido em cada pagamento. A simulação supõe que eles são ${DESCRICAO_REINVESTIMENTO[premissas.reinvestimento]}, como definido nas premissas.`,
    });
  }
  if (fluxo === "renda" || fluxo === "educa") {
    const { parcelas, vendaAntecipada } = regras.rendaMensal[fluxo];
    const inicio = inicioDasParcelas(fluxo, simulacao.dataVencimento, regras);
    alertas.push({
      id: "parcelas_mensais",
      severidade: "info",
      mensagem: `Paga ${parcelas} parcelas mensais corrigidas pelo IPCA, de ${formatarData(inicio)} a ${formatarData(simulacao.dataVencimento)}. Na simulação, os pagamentos recebidos até o resgate são ${DESCRICAO_REINVESTIMENTO[premissas.reinvestimento]}.`,
    });
    if (simulacao.situacao === "resgate_antecipado") {
      alertas.push({
        id: "venda_antecipada_renda",
        severidade: "aviso",
        mensagem: `Vender antes do vencimento tem tarifa da B3 de até ${formatarPercentual(vendaAntecipada[0].taxaAa * 100, 2)} ao ano sobre o valor resgatado, já descontada na custódia. Levado até o fim, com parcelas até o limite de isenção, não paga custódia.`,
      });
    }
  }
  if (oferta.aplicacaoMinima > investidor.valor) {
    alertas.push({
      id: "minimo_maior",
      severidade: "critico",
      mensagem: `Aplicação mínima de ${formatarBRL(oferta.aplicacaoMinima)} acima do valor a investir.`,
    });
  }
  if (investidor.precisaLiquidez && oferta.liquidez !== "diaria") {
    alertas.push({
      id: "liquidez_necessaria",
      severidade: "aviso",
      mensagem:
        oferta.liquidez === "carencia"
          ? `Você indicou precisar de liquidez, e esta oferta tem carência de ${formatarMeses(oferta.carenciaMeses)}.`
          : "Você indicou precisar de liquidez, e esta oferta só permite resgate no vencimento.",
    });
  }
  if (simulacao.diasCorridos > 0 && simulacao.diasCorridos < regras.iof.tabela.length + 1) {
    alertas.push({
      id: "iof",
      severidade: "info",
      mensagem: `Resgate com ${simulacao.diasCorridos} dias: há incidência de IOF.`,
    });
  }
  for (const problema of validarOferta(oferta, dataBase, regras)) {
    alertas.push({ id: `cadastro:${problema}`, severidade: "aviso", mensagem: problema });
  }
  return alertas;
}

/** Todas as ofertas com o mesmo total aplicado: os valores finais são comparáveis em reais. */
export function mesmoValorInvestido(resultados: readonly Pick<ResultadoOferta, "simulacao">[]): boolean {
  const valores = resultados.map(({ simulacao }) => simulacao.valorInvestido);
  return valores.every((valor) => Math.abs(valor - valores[0]) < 0.005);
}

function montarEvolucao(
  ofertas: readonly Oferta[],
  resultados: readonly ResultadoOferta[],
  investidor: Investidor,
  premissas: Premissas,
  dataBase: string,
  regras: RegrasFiscais,
): PontoEvolucao[] {
  const { horizonteMeses, valor } = investidor;
  const passo = Math.max(1, Math.ceil(horizonteMeses / MAX_PONTOS_EVOLUCAO));
  const meses: number[] = [];
  for (let mes = 0; mes < horizonteMeses; mes += passo) meses.push(mes);
  meses.push(horizonteMeses);

  // Com aportes, cada oferta tem os próprios lotes: o vencimento corta os que vêm depois dele.
  const lotes = resultados.map(({ simulacao }) =>
    simulacao.aportes
      ? lotesDosAportes(dataBase, valor, simulacao.aportes.mensal, horizonteMeses, simulacao.dataResgate).lotes
      : null,
  );
  const aporteMensal = investidor.aporteMensal ?? 0;
  // A linha de total aplicado só vale como referência comum quando todas as ofertas recebem os
  // mesmos aportes. Com vencimentos ou fluxos diferentes, ela faria parecer prejuízo.
  const referenciaComum = aporteMensal > 0 && mesmoValorInvestido(resultados);

  return meses.map((mes) => {
    const data = adicionarMeses(dataBase, mes);
    const valores: Record<string, number> = {};
    ofertas.forEach((oferta, i) => {
      const { simulacao } = resultados[i];
      const lotesDaOferta = lotes[i];
      if (lotesDaOferta) {
        const passou = diasCorridos(simulacao.dataResgate, data) >= 0;
        valores[oferta.id] =
          mes === 0
            ? valor
            : passou
              ? simulacao.valorLiquido
              : valorLiquidoDosLotesEm(oferta, lotesDaOferta, data, premissas, regras).liquido;
        return;
      }
      // Depois do vencimento o dinheiro fica parado: reinvestimento não é projetado.
      const passouDoVencimento = diasCorridos(simulacao.dataResgate, data) >= 0;
      valores[oferta.id] =
        mes === 0
          ? valor
          : passouDoVencimento
            ? simulacao.valorLiquido
            : valorLiquidoEm(oferta, valor, dataBase, data, premissas, regras);
    });
    // Linha de referência do gráfico: quanto já foi aplicado até o mês.
    return referenciaComum
      ? { mes, valores, investido: valor + aporteMensal * Math.min(mes, Math.max(0, horizonteMeses - 1)) }
      : { mes, valores };
  });
}

export interface EntradaComparacao {
  ofertas: readonly Oferta[];
  investidor: Investidor;
  premissas: Premissas;
  /** Data ISO da simulação. */
  dataBase: string;
  pesosManuais?: Partial<Pesos<IdIndicador>> | null;
  regras?: RegrasFiscais;
}

/** Simula, pontua e ordena as ofertas no mesmo horizonte. */
export function compararOfertas({
  ofertas,
  investidor,
  premissas,
  dataBase,
  pesosManuais,
  regras = REGRAS_FISCAIS,
}: EntradaComparacao): ResultadoComparacao {
  const pesos = resolverPesos(RENDA_FIXA_BANCARIA, {
    perfil: investidor.perfil,
    condicoes: investidor.precisaLiquidez ? ["precisaLiquidez"] : [],
    manuais: pesosManuais,
  });
  const exposicao = calcularExposicao(ofertas, investidor);

  const resultados = ofertas.map((oferta): ResultadoOferta => {
    const simulacao =
      simularComAportes(oferta, investidor, premissas, dataBase, regras) ??
      simular(oferta, investidor, premissas, dataBase, regras);
    const contexto: ContextoRendaFixa = {
      oferta,
      investidor,
      simulacao,
      exposicaoInstituicao: exposicao(oferta),
    };
    return {
      oferta,
      simulacao,
      exposicaoInstituicao: contexto.exposicaoInstituicao,
      pontuacao: pontuar({
        config: RENDA_FIXA_BANCARIA,
        indicadores: calcularIndicadores(contexto, dataBase, regras),
        pesos,
        contexto,
      }),
      alertas: montarAlertas(contexto, dataBase, premissas, regras),
    };
  });

  const ranking = [...resultados]
    .sort(
      (a, b) =>
        b.pontuacao.nota - a.pontuacao.nota ||
        b.simulacao.pctCdiLiquido - a.simulacao.pctCdiLiquido,
    )
    .map(({ oferta }) => oferta.id);

  return {
    pesos,
    resultados,
    ranking,
    evolucao: montarEvolucao(ofertas, resultados, investidor, premissas, dataBase, regras),
    resumo: gerarResumo(resultados, ranking),
  };
}
