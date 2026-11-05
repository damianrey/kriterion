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
  const porInstituicao = new Map<string, number>();
  for (const { instituicao } of ofertas) {
    const chave = chaveInstituicao(instituicao);
    porInstituicao.set(chave, (porInstituicao.get(chave) ?? 0) + investidor.valor);
  }
  return (oferta: Oferta) =>
    investidor.somarExposicao
      ? (porInstituicao.get(chaveInstituicao(oferta.instituicao)) ?? investidor.valor)
      : investidor.valor;
}

function montarAlertas(
  { oferta, investidor, simulacao, exposicaoInstituicao }: ContextoRendaFixa,
  dataBase: string,
  premissas: Pick<Premissas, "reinvestimento">,
  regras: RegrasFiscais,
): Alerta[] {
  const alertas: Alerta[] = [];
  const limite = regras.fgc.limitePorInstituicao;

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

  return meses.map((mes) => {
    const data = adicionarMeses(dataBase, mes);
    const valores: Record<string, number> = {};
    ofertas.forEach((oferta, i) => {
      const { simulacao } = resultados[i];
      // Depois do vencimento o dinheiro fica parado: reinvestimento não é projetado.
      const passouDoVencimento = diasCorridos(simulacao.dataResgate, data) >= 0;
      valores[oferta.id] =
        mes === 0
          ? valor
          : passouDoVencimento
            ? simulacao.valorLiquido
            : valorLiquidoEm(oferta, valor, dataBase, data, premissas, regras);
    });
    return { mes, valores };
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
    const simulacao = simular(oferta, investidor, premissas, dataBase, regras);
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
