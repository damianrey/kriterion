"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Compass, FileDown, Link2, Moon, Share2, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { MERCADO_BR } from "@/config/classes/acoes";
import { MERCADO_EUA } from "@/config/classes/acoes-eua";
import { MERCADO_ETFS_BR, MERCADO_ETFS_EUA } from "@/config/classes/etfs";
import { ACOES_EUA_PADRAO } from "@/config/acoes-eua-padrao";
import { ACOES_PADRAO } from "@/config/acoes-padrao";
import { ETFS_EUA_PADRAO, ETFS_PADRAO } from "@/config/etfs-padrao";
import { FIIS_PADRAO } from "@/config/fiis-padrao";
import { OFERTAS_EXEMPLO, INVESTIDOR_PADRAO } from "@/config/ofertas-exemplo";
import { INVESTIDOR_POPULARES, OFERTAS_POPULARES } from "@/config/ofertas-populares";
import { PREMISSAS_PADRAO } from "@/config/premissas-padrao";
import { SIMULADOR_PADRAO } from "@/config/simulador-acoes";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  codificarEstado,
  decodificarEstado,
  exportarOfertas,
  importarOfertas,
  MAX_OFERTAS,
  MIN_OFERTAS,
  novoId,
  proximaCor,
  sanitizarEstado,
  type Aba,
  type EstadoComparador,
} from "@/lib/estado";
import { exportarPdf } from "@/lib/exportar-pdf";
import { cn } from "@/lib/utils";
import { compararOfertas } from "@/lib/fixed-income/comparacao";
import { fluxoEfetivo } from "@/lib/fixed-income/fluxos";
import { aplicarProjecao, mesclarDadosMercado } from "@/lib/fixed-income/projecao";
import type { Investidor, Oferta, Premissas } from "@/lib/fixed-income/types";
import type { TituloTesouro } from "@/lib/tesouro/types";
import { AbaAcoes } from "./aba-acoes";
import { ProvedorAvisos } from "./avisos";
import { PuxarParaAtualizar } from "./puxar-para-atualizar";
import { PainelCarteira, ProvedorCarteira } from "./carteira";
import type { ItemCarteira } from "@/lib/carteira";
import { AvisoInstalacao, AvisoSemConexao } from "./app-instalavel";
import { AbaEtfs } from "./aba-etfs";
import { AbaFiis } from "./aba-fiis";
import {
  BarraNavegacao,
  CabecalhoPainel,
  classesPainelLateral,
  fecharPainelAnimado,
  ID_PAINEL_PARAMETROS,
} from "./barra-navegacao";
import { CardsResultado } from "./cards-resultado";
import { EscolherTesouro } from "./escolher-tesouro";
import { DialogoOferta } from "./formulario-oferta";
import { GuiaInicial, type RespostasGuia } from "./guia-inicial";
import { Graficos } from "./graficos";
import { ListaOfertas } from "./lista-ofertas";
import { PainelInvestidor } from "./painel-investidor";
import { PainelPremissas, type StatusMercado } from "./painel-premissas";
import { PremissasUsadas } from "./premissas-usadas";
import { TabelaComparativa } from "./tabela-comparativa";

// v2: as ofertas padrão mudaram, e a v1 manteria os exemplos antigos salvos no navegador.
// A chave guarda o nome antigo do projeto: trocá-la apagaria o que cada pessoa já salvou.
const CHAVE_LOCAL = "comparador-investimentos:v2";
const PREFIXO_URL = "#c=";

const ESTADO_PADRAO: EstadoComparador = {
  aba: "renda-fixa",
  acoes: ACOES_PADRAO,
  acoesEua: ACOES_EUA_PADRAO,
  precosEua: {},
  investidor: INVESTIDOR_POPULARES,
  premissas: PREMISSAS_PADRAO,
  ofertas: OFERTAS_POPULARES,
  pesosManuais: null,
  pesosManuaisAcoes: null,
  pesosManuaisAcoesEua: null,
  simuladorAcoes: SIMULADOR_PADRAO,
  simuladorAcoesEua: SIMULADOR_PADRAO,
  mercadoEtfs: "br",
  etfs: ETFS_PADRAO,
  etfsEua: ETFS_EUA_PADRAO,
  pesosManuaisEtfs: null,
  simuladorEtfs: SIMULADOR_PADRAO,
  pesosManuaisEtfsEua: null,
  simuladorEtfsEua: SIMULADOR_PADRAO,
  fiis: FIIS_PADRAO,
  pesosManuaisFiis: null,
  simuladorFiis: SIMULADOR_PADRAO,
};

/** Posição de cada aba, da esquerda para a direita, para saber de que lado o conteúdo entra. */
const ORDEM_ABAS: Record<Aba, number> = {
  "renda-fixa": 0,
  acoes: 1,
  "acoes-eua": 1,
  fiis: 2,
  etfs: 3,
};

type DirecaoAba = "frente" | "tras" | null;

/** De que lado o conteúdo da nova aba entra. Ações do Brasil e dos EUA ficam na mesma posição. */
function direcaoEntre(de: Aba, para: Aba): DirecaoAba {
  const diferenca = ORDEM_ABAS[para] - ORDEM_ABAS[de];
  return diferenca > 0 ? "frente" : diferenca < 0 ? "tras" : null;
}

/**
 * O conteúdo novo entra deslizando com uma animação CSS de transform e opacity. Ela roda no
 * compositor, na taxa da tela, mesmo enquanto o React monta a aba. "backwards" não deixa
 * transform depois do fim, o que prenderia elementos fixos de dentro da aba.
 */
const ENTRADA_ABA: Record<"frente" | "tras", string> = {
  frente: "animate-[aba-entra-frente_300ms_var(--ease-ios)_backwards]",
  tras: "animate-[aba-entra-tras_300ms_var(--ease-ios)_backwards]",
};

const TITULOS_PDF: Record<Aba, string> = {
  "renda-fixa": "kriterion: CDB, LCI e LCA",
  acoes: "kriterion: ações",
  "acoes-eua": "kriterion: ações dos EUA",
  fiis: "kriterion: fundos imobiliários",
  etfs: "kriterion: ETFs da B3",
};
const TITULO_PDF_ETFS_EUA = "kriterion: ETFs dos EUA";

/**
 * Prioridade: link compartilhado, depois o que ficou salvo no navegador. Sem nenhum dos dois, é a
 * primeira visita, e o guia abre sozinho. Com o armazenamento bloqueado não dá para saber, e o
 * guia fica só no botão.
 */
function carregarEstado(): {
  estado: EstadoComparador;
  compartilhado: boolean;
  primeiraVisita: boolean;
} {
  if (window.location.hash.startsWith(PREFIXO_URL)) {
    const estado = decodificarEstado(window.location.hash.slice(PREFIXO_URL.length));
    if (estado) return { estado, compartilhado: true, primeiraVisita: false };
  }
  try {
    const salvo = window.localStorage.getItem(CHAVE_LOCAL);
    const estado = salvo ? sanitizarEstado(JSON.parse(salvo)) : null;
    if (estado) return { estado, compartilhado: false, primeiraVisita: false };
    return { estado: ESTADO_PADRAO, compartilhado: false, primeiraVisita: salvo === null };
  } catch {
    // Armazenamento bloqueado ou corrompido: segue com o padrão.
  }
  return { estado: ESTADO_PADRAO, compartilhado: false, primeiraVisita: false };
}

function hojeISO(): string {
  const agora = new Date();
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");
  return `${agora.getFullYear()}-${mes}-${dia}`;
}

function baixarArquivo(conteudo: string, nome: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = nome;
  link.click();
  URL.revokeObjectURL(url);
}

function ofertaEmBranco(ofertas: readonly Oferta[]): Oferta {
  return {
    id: novoId(),
    cor: proximaCor(ofertas),
    nome: "",
    instituicao: "",
    tipo: "CDB",
    indexador: "pos",
    taxa: 100,
    prazo: { tipo: "meses", meses: 24 },
    liquidez: "vencimento",
    carenciaMeses: 0,
    aplicacaoMinima: 1_000,
    rating: "nao_informado",
  };
}

function BotaoTema() {
  const { resolvedTheme, setTheme } = useTheme();
  const escuro = resolvedTheme === "dark";
  return (
    <Button
      variant="outline"
      size="icon-sm"
      className="alvo-toque"
      aria-label={escuro ? "Mudar para tema claro" : "Mudar para tema escuro"}
      onClick={() => setTheme(escuro ? "light" : "dark")}
    >
      {escuro ? <Sun /> : <Moon />}
    </Button>
  );
}

export function Comparador() {
  const [inicial] = useState(carregarEstado);
  const [dataBase] = useState(hojeISO);
  const [estado, setEstado] = useState(inicial.estado);
  const [statusMercado, setStatusMercado] = useState<StatusMercado>("ocioso");
  const [emEdicao, setEmEdicao] = useState<Oferta | null>(null);
  const [mensagemOfertas, setMensagemOfertas] = useState<string | null>(null);
  const [linkCopiado, setLinkCopiado] = useState(false);
  // No celular, a folha de compartilhar do sistema (WhatsApp, Mensagens) em vez de só copiar.
  const [compartilharNativo] = useState(
    () => typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches,
  );
  // Puxar para atualizar remonta a aba atual, que busca a base de novo.
  const [versaoDados, setVersaoDados] = useState(0);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [painelAberto, setPainelAberto] = useState(false);
  const [fechandoPainel, setFechandoPainel] = useState(false);
  const [direcaoAba, setDirecaoAba] = useState<DirecaoAba>(null);
  const [escolhendoTesouro, setEscolhendoTesouro] = useState(false);
  const [guiaAberto, setGuiaAberto] = useState(inicial.primeiraVisita);
  const areaResultado = useRef<HTMLDivElement>(null);

  const { aba, investidor, premissas, ofertas, pesosManuais, mercadoEtfs } = estado;
  const etfsDosEua = mercadoEtfs === "eua";

  const premissasEfetivas = useMemo(
    () => aplicarProjecao(premissas, dataBase, investidor.horizonteMeses),
    [premissas, dataBase, investidor.horizonteMeses],
  );

  const comparacao = useMemo(
    () =>
      ofertas.length >= MIN_OFERTAS
        ? compararOfertas({
            ofertas,
            investidor,
            premissas: premissasEfetivas,
            dataBase,
            pesosManuais,
          })
        : null,
    [ofertas, investidor, premissasEfetivas, dataBase, pesosManuais],
  );

  const atualizarMercado = useCallback(async () => {
    setStatusMercado("carregando");
    try {
      const resposta = await fetch("/api/mercado");
      if (!resposta.ok) throw new Error(String(resposta.status));
      const dados = await resposta.json();
      setEstado((atual) => ({
        ...atual,
        premissas: mesclarDadosMercado(atual.premissas, dados, hojeISO()),
      }));
      setStatusMercado(dados.falhas.length > 0 ? "parcial" : "ok");
    } catch {
      setStatusMercado("falha");
    }
  }, []);

  useEffect(() => {
    // Link compartilhado mantém as premissas de quem compartilhou, para reproduzir o resultado.
    if (inicial.compartilhado) return;
    const tarefa = setTimeout(atualizarMercado, 0);
    return () => clearTimeout(tarefa);
  }, [inicial.compartilhado, atualizarMercado]);

  useEffect(() => {
    const tarefa = setTimeout(() => {
      window.history.replaceState(null, "", `${PREFIXO_URL}${codificarEstado(estado)}`);
      try {
        window.localStorage.setItem(CHAVE_LOCAL, JSON.stringify(estado));
      } catch {
        // Sem armazenamento local, a URL continua guardando o estado.
      }
    }, 300);
    return () => clearTimeout(tarefa);
  }, [estado]);

  /** Abrir é imediato; fechar espera a folha descer no celular. */
  const alterarPainel = useCallback((aberto: boolean) => {
    if (aberto) {
      setPainelAberto(true);
      return;
    }
    setFechandoPainel(true);
    fecharPainelAnimado(() => {
      setFechandoPainel(false);
      setPainelAberto(false);
    });
  }, []);

  useEffect(() => {
    if (!painelAberto) return;
    document.getElementById(ID_PAINEL_PARAMETROS)?.focus();
    const fecharComEsc = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") alterarPainel(false);
    };
    const rolagem = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", fecharComEsc);
    return () => {
      document.body.style.overflow = rolagem;
      window.removeEventListener("keydown", fecharComEsc);
    };
  }, [painelAberto, alterarPainel]);

  const trocarAba = (destino: Aba) => {
    setDirecaoAba(direcaoEntre(aba, destino));
    setEstado((atual) => ({ ...atual, aba: destino }));
  };

  /** A barra do celular chama isto dentro de startTransition: a pílula anda antes da aba montar. */
  const irParaAba = (destino: Aba) => {
    trocarAba(destino);
    setPainelAberto(false);
    window.scrollTo({ top: 0 });
  };

  /** Leva o ativo da carteira para a aba dele, na comparação, se ainda couber. */
  const abrirDaCarteira = ({ classe, ticker }: ItemCarteira) => {
    const campo = ({ acoes: "acoes", "acoes-eua": "acoesEua", fiis: "fiis", etfs: "etfs", "etfs-eua": "etfsEua" } as const)[classe];
    setEstado((atual) => {
      const selecao = atual[campo];
      const incluir = !selecao.some((item) => item.ticker === ticker) && selecao.length < MAX_OFERTAS;
      return {
        ...atual,
        ...(classe === "etfs" || classe === "etfs-eua" ? { mercadoEtfs: classe === "etfs" ? "br" : "eua" } : {}),
        [campo]: incluir ? [...selecao, { ticker, cor: proximaCor(selecao) }] : selecao,
      };
    });
    irParaAba(classe === "etfs-eua" ? "etfs" : classe);
  };

  const concluirGuia = ({ aba: destino, perfil, precisaLiquidez }: RespostasGuia) => {
    setDirecaoAba(null);
    setEstado((atual) => ({
      ...atual,
      aba: destino,
      investidor: { ...atual.investidor, perfil, precisaLiquidez },
    }));
    setGuiaAberto(false);
    window.scrollTo({ top: 0 });
  };

  const alterarInvestidor = (parcial: Partial<Investidor>) =>
    setEstado((atual) => ({ ...atual, investidor: { ...atual.investidor, ...parcial } }));

  const alterarPremissas = (parcial: Partial<Premissas>) =>
    setEstado((atual) => ({ ...atual, premissas: { ...atual.premissas, ...parcial } }));

  const salvarOferta = (oferta: Oferta) => {
    setEstado((atual) => {
      const existe = atual.ofertas.some(({ id }) => id === oferta.id);
      return {
        ...atual,
        ofertas: existe
          ? atual.ofertas.map((item) => (item.id === oferta.id ? oferta : item))
          : [...atual.ofertas, oferta],
      };
    });
    setEmEdicao(null);
  };

  /** O título entra com a taxa de compra do dia da base, como qualquer outra oferta editável. */
  const adicionarTesouro = (titulo: TituloTesouro) => {
    setEstado((atual) =>
      atual.ofertas.length >= MAX_OFERTAS
        ? atual
        : {
            ...atual,
            ofertas: [
              ...atual.ofertas,
              {
                id: novoId(),
                cor: proximaCor(atual.ofertas),
                nome: titulo.nome,
                instituicao: "Tesouro Nacional",
                tipo: "Tesouro",
                indexador: titulo.indexador,
                taxa: titulo.taxa,
                prazo: { tipo: "data", data: titulo.vencimento },
                liquidez: "diaria",
                carenciaMeses: 0,
                aplicacaoMinima: titulo.minimo,
                rating: "nao_informado",
                ...(titulo.fluxo && titulo.fluxo !== "unico" ? { fluxo: titulo.fluxo } : {}),
              },
            ],
          },
    );
    setEscolhendoTesouro(false);
  };

  const duplicarOferta = (oferta: Oferta) =>
    setEstado((atual) =>
      atual.ofertas.length >= MAX_OFERTAS
        ? atual
        : {
            ...atual,
            ofertas: [
              ...atual.ofertas,
              {
                ...oferta,
                id: novoId(),
                cor: proximaCor(atual.ofertas),
                nome: `${oferta.nome} (cópia)`,
              },
            ],
          },
    );

  const carregarModelo = (modelo: Oferta[], investidorModelo: Investidor) => {
    if (!window.confirm("Substituir as ofertas atuais e o horizonte por este modelo?")) return;
    setEstado((atual) => ({
      ...atual,
      ofertas: modelo,
      investidor: { ...atual.investidor, horizonteMeses: investidorModelo.horizonteMeses },
    }));
    setMensagemOfertas(null);
  };

  const importar = async (arquivo: File) => {
    try {
      const importadas = importarOfertas(await arquivo.text());
      setEstado((atual) => ({ ...atual, ofertas: importadas }));
      setMensagemOfertas(null);
    } catch (erro) {
      setMensagemOfertas(erro instanceof Error ? erro.message : "Não foi possível importar.");
    }
  };

  const copiarLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}${PREFIXO_URL}${codificarEstado(estado)}`;
    if (compartilharNativo) {
      try {
        await navigator.share({ title: "kriterion: comparação de investimentos", url });
        return;
      } catch (erro) {
        // Fechar a folha do sistema não é erro; outra falha cai no copiar.
        if ((erro as Error).name === "AbortError") return;
      }
    }
    await navigator.clipboard.writeText(url);
    setLinkCopiado(true);
    setTimeout(() => setLinkCopiado(false), 2000);
  };

  const gerarPdf = async () => {
    if (!areaResultado.current) return;
    setGerandoPdf(true);
    try {
      const titulo = aba === "etfs" && etfsDosEua ? TITULO_PDF_ETFS_EUA : TITULOS_PDF[aba];
      await exportarPdf(areaResultado.current, dataBase, titulo);
    } finally {
      setGerandoPdf(false);
    }
  };

  return (
    <ProvedorAvisos>
    <ProvedorCarteira>
    <main className="mx-auto grid max-w-[160rem] gap-4 p-4 max-lg:pb-[calc(var(--altura-barra)+1rem)] sm:p-6 max-lg:sm:pb-[calc(var(--altura-barra)+1.5rem)] 2xl:px-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">kriterion</h1>
          <p className="text-sm text-muted-foreground">
            Compare renda fixa, ações, FIIs e ETFs lado a lado, cada classe com seus próprios critérios.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            aria-label="Guia rápido"
            onClick={() => setGuiaAberto(true)}
          >
            <Compass /> <span className="max-sm:hidden">Guia rápido</span>
          </Button>
          <Button variant="outline" size="sm" onClick={copiarLink}>
            {compartilharNativo ? <Share2 /> : <Link2 />}{" "}
            {compartilharNativo ? "Compartilhar" : linkCopiado ? "Link copiado" : "Copiar link"}
          </Button>
          <Button variant="outline" size="sm" disabled={gerandoPdf || (aba === "renda-fixa" && !comparacao)} onClick={gerarPdf}>
            <FileDown /> {gerandoPdf ? "Gerando…" : "Exportar PDF"}
          </Button>
          <BotaoTema />
        </div>
      </header>

      <PuxarParaAtualizar
        onAtualizar={async () => {
          setVersaoDados((versao) => versao + 1);
          await atualizarMercado();
        }}
      />
      <AvisoSemConexao />
      <AvisoInstalacao />
      <PainelCarteira dataBase={dataBase} onAbrir={abrirDaCarteira} />

      {/* Ações do Brasil e dos EUA dividem uma aba, com o mercado escolhido dentro dela. */}
      <Tabs
        className="max-lg:hidden"
        value={aba === "acoes-eua" ? "acoes" : aba}
        onValueChange={(valor) => trocarAba(valor as Aba)}
      >
        <TabsList>
          <TabsTrigger value="renda-fixa">Renda fixa</TabsTrigger>
          <TabsTrigger value="acoes">Ações</TabsTrigger>
          <TabsTrigger value="fiis">FIIs</TabsTrigger>
          <TabsTrigger value="etfs">ETFs</TabsTrigger>
        </TabsList>
      </Tabs>

      {/* A chave é a posição da aba: trocar de aba remonta o bloco e dispara a entrada. Ações do
          Brasil e dos EUA têm a mesma posição e trocam sem animar. */}
      <div
        key={`${ORDEM_ABAS[aba]}-${versaoDados}`}
        className={cn("min-w-0", direcaoAba && ENTRADA_ABA[direcaoAba])}
      >
        {aba === "fiis" ? (
          <AbaFiis
            selecao={estado.fiis}
            investidor={investidor}
            dataBase={dataBase}
            pesosManuais={estado.pesosManuaisFiis}
            simulador={estado.simuladorFiis}
            painelAberto={painelAberto}
            refResultado={areaResultado}
            onSelecaoChange={(fiis) => setEstado((atual) => ({ ...atual, fiis }))}
            onInvestidorChange={alterarInvestidor}
            onPesosChange={(pesosManuaisFiis) =>
              setEstado((atual) => ({ ...atual, pesosManuaisFiis }))
            }
            onSimuladorChange={(simuladorFiis) =>
              setEstado((atual) => ({ ...atual, simuladorFiis }))
            }
            onPainelChange={alterarPainel}
          />
        ) : aba === "etfs" ? (
          <AbaEtfs
            key={mercadoEtfs}
            mercado={etfsDosEua ? MERCADO_ETFS_EUA : MERCADO_ETFS_BR}
            selecao={etfsDosEua ? estado.etfsEua : estado.etfs}
            valor={investidor.valor}
            dataBase={dataBase}
            pesosManuais={etfsDosEua ? estado.pesosManuaisEtfsEua : estado.pesosManuaisEtfs}
            simulador={etfsDosEua ? estado.simuladorEtfsEua : estado.simuladorEtfs}
            painelAberto={painelAberto}
            refResultado={areaResultado}
            onMercadoChange={(destino) =>
              setEstado((atual) => ({ ...atual, mercadoEtfs: destino }))
            }
            onSelecaoChange={(selecao) =>
              setEstado((atual) =>
                etfsDosEua ? { ...atual, etfsEua: selecao } : { ...atual, etfs: selecao },
              )
            }
            onValorChange={(valor) => alterarInvestidor({ valor })}
            onPesosChange={(pesos) =>
              setEstado((atual) =>
                etfsDosEua
                  ? { ...atual, pesosManuaisEtfsEua: pesos }
                  : { ...atual, pesosManuaisEtfs: pesos },
              )
            }
            onSimuladorChange={(simulador) =>
              setEstado((atual) =>
                etfsDosEua
                  ? { ...atual, simuladorEtfsEua: simulador }
                  : { ...atual, simuladorEtfs: simulador },
              )
            }
            onPainelChange={alterarPainel}
          />
        ) : aba === "acoes-eua" ? (
          <AbaAcoes
            key="eua"
            mercado={MERCADO_EUA}
            onMercadoChange={(destino) => irParaAba(destino === "eua" ? "acoes-eua" : "acoes")}
            selecao={estado.acoesEua}
            investidor={investidor}
            dataBase={dataBase}
            pesosManuais={estado.pesosManuaisAcoesEua}
            precosDigitados={estado.precosEua}
            simulador={estado.simuladorAcoesEua}
            painelAberto={painelAberto}
            onPainelChange={alterarPainel}
            refResultado={areaResultado}
            onSelecaoChange={(acoesEua) => setEstado((atual) => ({ ...atual, acoesEua }))}
            onInvestidorChange={alterarInvestidor}
            onPesosChange={(pesosManuaisAcoesEua) =>
              setEstado((atual) => ({ ...atual, pesosManuaisAcoesEua }))
            }
            onPrecosChange={(precosEua) => setEstado((atual) => ({ ...atual, precosEua }))}
            onSimuladorChange={(simuladorAcoesEua) =>
              setEstado((atual) => ({ ...atual, simuladorAcoesEua }))
            }
          />
        ) : aba === "acoes" ? (
          <AbaAcoes
            key="br"
            mercado={MERCADO_BR}
            onMercadoChange={(destino) => irParaAba(destino === "eua" ? "acoes-eua" : "acoes")}
            selecao={estado.acoes}
            investidor={investidor}
            dataBase={dataBase}
            pesosManuais={estado.pesosManuaisAcoes}
            simulador={estado.simuladorAcoes}
            painelAberto={painelAberto}
            onPainelChange={alterarPainel}
            refResultado={areaResultado}
            onSelecaoChange={(acoes) => setEstado((atual) => ({ ...atual, acoes }))}
            onInvestidorChange={alterarInvestidor}
            onPesosChange={(pesosManuaisAcoes) =>
              setEstado((atual) => ({ ...atual, pesosManuaisAcoes }))
            }
            onSimuladorChange={(simuladorAcoes) =>
              setEstado((atual) => ({ ...atual, simuladorAcoes }))
            }
          />
        ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] 2xl:grid-cols-[22rem_minmax(0,1fr)]">
          {/* Fixo no desktop: permite mudar parâmetros olhando os resultados. A altura evita
              que a parte de baixo fique inacessível em janelas baixas. */}
          <aside
            id={ID_PAINEL_PARAMETROS}
            tabIndex={-1}
            aria-label="Parâmetros"
            className={classesPainelLateral(painelAberto)}
          >
            <CabecalhoPainel key={String(painelAberto)} onFechar={() => alterarPainel(false)} />
            <PainelInvestidor
              investidor={investidor}
              onChange={alterarInvestidor}
              pesosEfetivos={comparacao?.pesos ?? null}
              pesosManuais={pesosManuais}
              onPesosChange={(pesos) =>
                setEstado((atual) => ({ ...atual, pesosManuais: pesos }))
              }
            />
            <PainelPremissas
              premissas={premissas}
              efetivas={premissasEfetivas}
              status={statusMercado}
              mostrarReinvestimento={ofertas.some((oferta) => fluxoEfetivo(oferta) !== "unico")}
              onChange={alterarPremissas}
              onAtualizar={atualizarMercado}
            />
          </aside>

          <div className="grid min-w-0 gap-4">
            <ListaOfertas
              ofertas={ofertas}
              dataBase={dataBase}
              mensagem={mensagemOfertas}
              onAdicionar={() => setEmEdicao(ofertaEmBranco(ofertas))}
              onAdicionarTesouro={() => setEscolhendoTesouro(true)}
              onEditar={setEmEdicao}
              onDuplicar={duplicarOferta}
              onRemover={(id) =>
                setEstado((atual) => ({
                  ...atual,
                  ofertas: atual.ofertas.filter((oferta) => oferta.id !== id),
                }))
              }
              onRestaurar={(lista) => setEstado((atual) => ({ ...atual, ofertas: lista }))}
              onExportar={() => baixarArquivo(exportarOfertas(ofertas), "ofertas.json")}
              onImportar={importar}
              onCarregarPopulares={() => carregarModelo(OFERTAS_POPULARES, INVESTIDOR_POPULARES)}
              onCarregarExemplos={() => carregarModelo(OFERTAS_EXEMPLO, INVESTIDOR_PADRAO)}
            />

            {comparacao ? (
              // Contêiner: as colunas seguem esta área, inclusive na largura fixa de captura do PDF.
              <div ref={areaResultado} className="@container grid min-w-0 gap-4">
                <section className="grid gap-3" data-pdf-bloco>
                  <Card size="sm">
                    <CardHeader>
                      <CardTitle>Resultado da comparação</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-1.5 text-sm">
                      {comparacao.resumo.map((frase) => (
                        <p key={frase}>{frase}</p>
                      ))}
                    </CardContent>
                  </Card>
                  <CardsResultado resultados={comparacao.resultados} ranking={comparacao.ranking} />
                </section>

                <Card size="sm" data-pdf-bloco>
                  <CardHeader>
                    <CardTitle>Tabela comparativa</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <TabelaComparativa resultados={comparacao.resultados} />
                  </CardContent>
                </Card>

                <Graficos resultados={comparacao.resultados} evolucao={comparacao.evolucao} />

                <PremissasUsadas
                  premissas={premissasEfetivas}
                  investidor={investidor}
                  dataBase={dataBase}
                />
              </div>
            ) : null}
          </div>
        </div>
        )}
      </div>

      {painelAberto ? (
        <button
          type="button"
          aria-label="Fechar parâmetros"
          tabIndex={-1}
          className={cn(
            "fixed inset-0 z-20 bg-black/50 transition-opacity duration-200 animate-in fade-in-0 lg:hidden",
            fechandoPainel && "opacity-0",
          )}
          onClick={() => alterarPainel(false)}
        />
      ) : null}
      <BarraNavegacao
        aba={aba}
        painelAberto={painelAberto}
        onAbaChange={irParaAba}
        onPainelChange={alterarPainel}
      />

      <GuiaInicial
        aberto={guiaAberto}
        onConcluir={concluirGuia}
        onFechar={() => setGuiaAberto(false)}
      />

      <EscolherTesouro
        aberto={escolhendoTesouro}
        onEscolher={adicionarTesouro}
        onFechar={() => setEscolhendoTesouro(false)}
      />

      <DialogoOferta
        oferta={emEdicao}
        dataBase={dataBase}
        onSalvar={salvarOferta}
        onFechar={() => setEmEdicao(null)}
      />

      {gerandoPdf ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-background text-sm">
          Gerando o PDF…
        </div>
      ) : null}
    </main>
    </ProvedorCarteira>
    </ProvedorAvisos>
  );
}
