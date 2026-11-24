# Kriterion

Comparador de investimentos.

Aplicação web em português que compara de 2 a 5 opções lado a lado, com uma nota de 0 a 100 explicada indicador por indicador e uma classificação: **Destaque**, **Neutro** ou **Atenção**.

- **Renda fixa (CDB, LCI, LCA e Tesouro Direto):** mostra a rentabilidade **líquida** de cada oferta. Os títulos do Tesouro à venda entram com a taxa do dia. Veja [Tesouro Direto](#tesouro-direto).
- **Ações do Brasil e dos EUA:** usa balanços e preços reais, sem projetar retorno. Veja [Metodologia de ações](#metodologia-de-ações).
- **FIIs:** usa os informes mensais da CVM e as cotações da B3. Veja [Metodologia de FIIs](#metodologia-de-fiis).
- **ETFs da B3 e dos EUA:** compara custo, tamanho e liquidez. Veja [Metodologia de ETFs da B3](#metodologia-de-etfs-da-b3).
- **Minha carteira:** a estrela ao lado de cada ação, FII ou ETF guarda o ativo neste aparelho. Ao abrir o app, um card mostra o que mudou desde a última visita: mudança de faixa, nota que variou 10 pontos ou mais, alerta importante novo ou resolvido, dividend yield que caiu 20% ou mais, e ativo que saiu da base. A nota da carteira usa o perfil moderado, sem pesos ajustados, para que a mudança venha dos dados. A carteira não vai no link compartilhado.

As classes não entram no mesmo ranking: uma nota de ação e uma de CDB medem coisas diferentes.

> Ferramenta educacional. Não constitui recomendação de investimento. Simulações baseadas em premissas que podem não se confirmar.

## Como executar

Requer Node.js 22.6 ou superior (os scripts de dados usam `--experimental-strip-types`).

```bash
npm install
```

```bash
npm run dev
```

Abra <http://localhost:3000>. Outros comandos:

| Comando | O que faz |
| --- | --- |
| `npm test` | Roda os testes unitários (Vitest) |
| `npm run test:watch` | Roda os testes em modo contínuo |
| `npm run lint` | Verifica o código com ESLint |
| `npm run build` e `npm start` | Gera e serve a versão de produção |
| `npm run dados:acoes` | Atualiza `data/acoes.json` com CVM e B3 (cerca de 10 segundos) |
| `npm run dados:acoes-eua` | Atualiza `data/acoes-eua.json` com SEC e Banco Central (cerca de 10 minutos) |
| `npm run dados:etfs` | Atualiza `data/etfs.json` com B3, CVM e a tabela de taxas |
| `npm run dados:fiis` | Atualiza `data/fiis.json` com B3 e informes mensais da CVM |
| `npm run dados:tesouro` | Atualiza `data/tesouro.json` com taxas e vendas do Tesouro Direto (Tesouro Transparente) e `data/tesouro-historico.json` com a taxa semanal dos últimos 5 anos |
| `npm run dados:etfs-eua` | Atualiza `data/etfs-eua.json` com SEC e Banco Central (baixa cerca de 900 MB) |

**Preços de ações mais recentes (opcional):** copie `.env.example` para `.env.local` e cole um token gratuito da [brapi](https://brapi.dev). O token fica só no servidor. Sem ele, PETR4, VALE3, ITUB4 e MGLU3 usam a brapi, e as demais ações usam o último fechamento da B3.

## Estrutura de pastas

```text
app/
  api/mercado/route.ts        Busca CDI, Selic, IPCA e Focus no Banco Central
  api/*/route.ts              Entregam as bases de data/ (ações, FIIs, ETFs)
  layout.tsx, page.tsx        Casca da página, metadados e aviso legal fixo
  opengraph-image.tsx         Imagem de prévia ao compartilhar o link
  error.tsx, not-found.tsx    Páginas de erro em português
components/                   Interface (abas, tabelas, cards, gráficos, guia inicial)
  ui/                         Componentes shadcn/ui
config/
  classes/                    Indicadores, pesos, red flags e faixas de cada classe
  regras-fiscais.ts           IR, IOF, carências, FGC e capitalização
  premissas-padrao.ts         Valores de reserva se o Banco Central falhar
  etfs-b3.ts, etfs-eua.ts     ETFs escolhidos à mão e as taxas conferidas
  *-padrao.ts                 Seleções carregadas na primeira visita
data/                         Bases geradas pelos scripts e pelos workflows
lib/
  engine/                     Motor de pontuação genérico, sem saber de cada classe
  fixed-income/               Cálculos financeiros, indicadores, alertas e resumo
  acoes/, fiis/, etfs/        Leitura das fontes, métricas e comparação
  bcb.ts, focus.ts            Integração com as APIs do Banco Central
  brapi.ts                    Preços recentes de ações (opcional)
  estado.ts                   URL, armazenamento local, importação e validação
  exportar-pdf.ts             Geração do PDF
scripts/                      Atualização das bases (npm run dados:*)
.github/workflows/            Verificação a cada push e atualização das bases
```

A lógica de cálculo fica em funções puras, sem dependência de interface. Para incluir outra classe de ativo (Tesouro Direto e outras), crie um arquivo em `config/classes/` com indicadores, pesos e regras, e calcule os indicadores da nova classe. O motor em `lib/engine` não muda.

Os tipos principais são `Oferta`, `Premissas` e `Investidor` (`lib/fixed-income/types.ts`), e `Indicador` e `ResultadoPontuacao` (`lib/engine/types.ts`).

## App instalável (PWA)

O site pode ser instalado como app, sem loja de aplicativos. No iPhone, abra no Safari, toque em Compartilhar e depois em **Adicionar à Tela de Início**. No Android e no computador, o Chrome e o Edge mostram a opção de instalar, e o próprio site oferece um botão.

**Gestos no celular**, como nos apps do iPhone e do Android:

| Gesto | Onde | O que faz |
| --- | --- | --- |
| Deslizar para a esquerda | Ativos escolhidos, ofertas e lista da carteira | Até o fim, remove; um pouco, deixa o botão **Remover** à mostra |
| Deslizar para a direita | Ativos escolhidos | Põe ou tira da carteira |
| Segurar | Ativos e ofertas | Abre o menu: detalhes da nota, carteira, editar, duplicar, remover |
| Segurar e arrastar | Ativos, ofertas e carteira, em lista de uma coluna | Muda a ordem |
| Puxar para baixo no topo | Qualquer aba | Atualiza dados de mercado e a base da aba |

Toda remoção mostra um aviso com **Desfazer** por 5 segundos, que devolve o item ao mesmo lugar e com a mesma cor. No computador, o botão direito abre o mesmo menu, e os botões continuam valendo para mouse, teclado e leitores de tela. No celular, **Compartilhar** abre a folha do sistema. No Android, os gestos vibram de leve; o Safari do iPhone não permite vibrar pela web.

- `app/manifest.ts`, `app/apple-icon.tsx` e `app/icone-*.png/`: nome, cores e ícones do app.
- `public/sw.js`: service worker. Guarda a página, os arquivos e as últimas bases consultadas, para o app abrir sem internet com os dados mais recentes que o aparelho viu. Só é registrado em produção. Para descartar os caches antigos, mude `VERSAO` no arquivo.
- `components/app-instalavel.tsx`: registro do service worker, aviso de falta de conexão e aviso de instalação, que some quando a pessoa o fecha ou instala o app.

## Publicação no GitHub e na Vercel

1. **Repositório:** suba o projeto para o GitHub. Os arquivos `.env*` (menos `.env.example`), `.next` e `node_modules` já ficam de fora pelo `.gitignore`. Antes de deixar o repositório público, veja [Fontes e licenças dos dados](#fontes-e-licenças-dos-dados).
2. **Vercel:** importe o repositório. O framework é detectado sozinho, sem configuração extra. Variáveis de ambiente, todas opcionais:
   - `BRAPI_TOKEN`: token gratuito da brapi para preços de ações mais recentes. Fica só no servidor.
   - `SITE_URL`: endereço público, se usar domínio próprio. Sem ele, a imagem de prévia usa o endereço de produção da Vercel.
   - `NEXT_PUBLIC_PIX_CHAVE`, `NEXT_PUBLIC_PIX_NOME` e `NEXT_PUBLIC_PIX_CIDADE`: com os três, o rodapé mostra "Apoie o projeto", com QR code e Pix copia e cola. Sem eles, o link não aparece. Como os valores vão para o navegador, use uma chave aleatória.
3. **Segredo no GitHub:** em Settings → Secrets and variables → Actions, crie `SEC_USER_AGENT` no formato `Nome contato@exemplo.com`. A SEC pede um contato nas consultas automáticas, e os workflows dos EUA param com erro sem ele.
4. **Primeira execução:** em Actions, rode cada workflow de atualização com **Run workflow** e confira se ele publica um commit em `data/` e se a Vercel faz um deploy novo.

| Workflow | Quando roda | O que faz |
| --- | --- | --- |
| `verificar.yml` | A cada push na `main` e em pull requests | Tipos, lint, testes e build |
| `atualizar-acoes.yml` | De terça a sábado, 6h17 | Ações, ETFs e FIIs da B3 |
| `atualizar-tesouro.yml` | A cada 4 horas | Tesouro Direto (o site às vezes recusa o GitHub; basta uma janela livre por dia) |
| `atualizar-acoes-eua.yml` | Terças e sextas, 7h47 | Ações dos EUA |
| `atualizar-etfs-eua.yml` | Quartas, 8h17 | ETFs dos EUA |

Se uma fonte falhar ou a base vier incompleta, aquela base não é publicada e o site segue com a anterior; as demais bases do mesmo workflow ainda são publicadas. A Vercel Hobby permite apenas uso não comercial.

## Fontes e licenças dos dados

| Fonte | Uso | Condições |
| --- | --- | --- |
| Banco Central (SGS e Focus) | CDI, Selic, IPCA, projeções e PTAX | Dados abertos |
| Tesouro Transparente | Taxas, preços e vendas do Tesouro Direto | Licença ODbL, como a CVM |
| CVM (dados abertos) | Balanços de empresas, cadastro de fundos e informes de FIIs | Licença ODbL: exige citar a fonte, e bases derivadas publicadas devem seguir a mesma licença |
| B3 (arquivo de cotações históricas) | Preços e volume de ações, FIIs e ETFs | Termos de uso da B3 ainda não conferidos para redistribuição |
| SEC (EDGAR e conjuntos de dados) | Balanços, preços, taxas e patrimônio dos EUA | Domínio público, com limite de 10 consultas por segundo e contato obrigatório |
| brapi | Preços recentes de algumas ações (opcional) | Plano gratuito, com os termos da brapi |
| Sites das gestoras | Taxas dos ETFs da B3, conferidas à mão | Consulta pública |

Os arquivos de `data/` são bases derivadas dessas fontes. Em um repositório público, eles passam a ser redistribuídos.

## Licença

O código está sob a [licença MIT](LICENSE). Ela vale para o código, e não para os dados de `data/`, que seguem as condições de cada fonte listadas acima.

## Metodologia de cálculo

Todas as ofertas são comparadas no horizonte do investidor. A data de resgate considerada segue esta regra:

| Situação | Data usada | Efeito |
| --- | --- | --- |
| Vence até o horizonte | Vencimento | Avisa sobre reinvestimento, que não é projetado |
| Vence depois, com liquidez diária | Fim do horizonte | Resgate normal |
| Vence depois, com carência cumprida até o horizonte | Fim do horizonte | Resgate normal |
| Vence depois, sem como resgatar | Fim do horizonte | Valores teóricos, alerta e red flag |

**Aportes mensais:** com um aporte mensal no painel, cada aporte vira um lote aplicado no mesmo dia do mês e resgatado na mesma data dos demais. Cada lote paga IR e IOF pelo próprio prazo, então os aportes recentes caem em alíquota maior; a tabela mostra o IR médio. A rentabilidade anual sai da taxa interna de retorno dos fluxos (base 252), e as comparações com o CDI usam um CDB com os mesmos aportes, tributado lote a lote. No Tesouro Selic, a isenção de custódia até R$ 10 mil vale uma vez para a posição toda, não por aporte. Em ofertas com carência resgatadas antes do vencimento, cada aporte cumpre a própria carência; os que ainda estariam travados no fim do horizonte geram aviso. Quando as ofertas recebem totais diferentes, o gráfico de barras passa a mostrar o ganho líquido e a linha de total aplicado sai da evolução, porque comparar valores finais favoreceria quem recebeu mais dinheiro; a nota não muda, pois usa % do CDI. Simplificações: todos os aportes rendem a taxa da oferta de hoje e, em CDB com prazo em meses, vencem na mesma data da aplicação inicial; aportes depois do vencimento ficam de fora, com aviso; títulos do Tesouro com juros semestrais, Renda+ e Educa+ seguem só com a aplicação inicial, também com aviso.

A especificação pede alerta quando a liquidez não é diária. Aqui, uma carência já cumprida dentro do horizonte **não** gera alerta, porque o resgate é possível.

**Rendimento bruto:**

- **Pós-fixado:** `(1 + %CDI × CDI_diário) ^ dias_úteis`, com `CDI_diário = (1 + CDI) ^ (1/252) − 1`.
- **Prefixado:** `(1 + taxa) ^ (dias_úteis / 252)`. Para usar dias corridos, altere `capitalizacao.prefixado`.
- **Híbrido:** `(1 + IPCA) ^ (dias_corridos / 365) × (1 + taxa) ^ (dias_úteis / 252)`.

Os dias úteis consideram fins de semana e feriados nacionais, inclusive Carnaval, Sexta-feira Santa e Corpus Christi.

**Tributos:** o IOF incide primeiro, sobre o rendimento, nos resgates com menos de 30 dias. O IR regressivo incide sobre o rendimento já sem o IOF.

**Duas medidas em % do CDI:**

- **Líquido em % do CDI:** rendimento líquido comparado ao CDI bruto. Um CDB de 100% do CDI fica abaixo de 100%, porque paga IR. É a métrica principal de comparação.
- **% do CDI líquido:** rendimento líquido comparado a um CDB de 100% do CDI após os mesmos impostos. Um CDB de 100% do CDI vale exatamente 100%. É a medida usada na nota, porque a faixa de referência de 90% a 120% foi definida sobre o CDI líquido.

**CDB equivalente (gross-up):** o rendimento líquido é dividido por `(1 − IOF) × (1 − IR)` no prazo da oferta e expresso em % do CDI. Um CDB com essa taxa empata com a oferta no valor líquido.

**Projeções:** o CDI médio parte da Selic atual, interpola mês a mês até as medianas de fim de ano do Boletim Focus e desconta a diferença atual entre Selic e CDI. O IPCA médio pondera as medianas anuais pelos meses de cada ano no horizonte. As taxas ficam constantes depois da última projeção. Ao editar um desses campos, passa a valer o número digitado.

## Metodologia de pontuação

**1. Normalização.** Cada indicador vira uma nota de 0 a 100:

| Indicador | Como a nota é obtida |
| --- | --- |
| Rentabilidade líquida | 90% do CDI líquido vale 0, e 120% vale 100, de forma linear |
| Segurança | 60% cobertura do FGC e 40% rating (AAA 100 … C 5; não informado 40) |
| Liquidez | Diária 100; carência de 85 (1 mês) a 20 (24 meses); só no vencimento 10 |
| Aderência ao horizonte | Coincide 100; vence depois com resgate 90 ou 75; vence antes de 30 a 100, conforme a proporção do horizonte; sem resgate 0 |
| Acessibilidade | Mínimo de até 10% do valor vale 100; 50% vale 80; 100% vale 50; acima do valor, 0 |

Como a rentabilidade usa uma faixa fixa, a nota tem significado absoluto e não depende de quais ofertas estão na comparação.

**2. Pesos.**

| Indicador | Conservador | Moderado | Arrojado |
| --- | --- | --- | --- |
| Rentabilidade líquida | 40% | 50% | 60% |
| Segurança | 30% | 20% | 10% |
| Liquidez | 15% | 15% | 15% |
| Aderência ao horizonte | 10% | 10% | 10% |
| Acessibilidade | 5% | 5% | 5% |

Se o investidor precisa de liquidez, esse peso sobe para 30%, e os demais são reduzidos na mesma proporção. Os sliders do modo avançado substituem tudo isso, e os valores são reescalados para somar 100%.

**3. Red flags.** Limitam a nota a no máximo 49:

- Valor acima da cobertura do FGC em emissor sem rating bom (A ou melhor).
- Vencimento após o horizonte sem possibilidade de resgate.
- Aplicação mínima maior que o valor a investir.
- Rentabilidade acima de 130% do CDI líquido, sinal de risco do emissor.

**4. Classificação.** 75 a 100 é Destaque, 50 a 74 é Neutro e 0 a 49 é Atenção.

**5. Transparência.** Clicar na nota mostra valor, nota normalizada, peso e pontos de cada indicador.

**FGC.** Por padrão, o valor é somado entre as ofertas da mesma instituição, como pede a especificação. Isso trata a comparação como uma carteira. Como as ofertas costumam ser alternativas entre si, o painel tem a opção "Somar ofertas da mesma instituição no FGC" para desligar a soma.

## Dados de mercado

A rota `/api/mercado` consulta, com cache de algumas horas:

- **API SGS do Banco Central:** séries 4389 (CDI ao ano), 432 (meta Selic) e 13522 (IPCA em 12 meses).
- **API Olinda, Expectativas de Mercado:** medianas anuais de Selic e IPCA do Boletim Focus.

Se a busca falhar, total ou parcialmente, a tela avisa e usa os valores disponíveis, indicando a data. Um link compartilhado mantém as premissas de quem o criou, para reproduzir o mesmo resultado. O botão de atualizar busca os dados atuais.

## Ofertas carregadas por padrão

A tela abre com cinco ofertas conhecidas, em horizonte de 12 meses: Caixinha Nubank, CDB Banco do Brasil, CDB PicPay, LCI Bradesco e LCA XP. O link "Exemplos fictícios" carrega as ofertas de demonstração, que incluem prefixado e IPCA+.

As taxas ficam em `config/ofertas-populares.ts` e **não atualizam sozinhas**, pois não há API pública de taxas bancárias:

| Oferta | Taxa | Referência |
| --- | --- | --- |
| Caixinha Nubank (RDB) | 100% do CDI | Outubro/2026; aplicação mínima de R$ 1 |
| CDB PicPay | 102% do CDI, carência de 30 dias | Outubro/2026 |
| LCA XP | 95% do CDI | Agosto/2026 |
| LCI Bradesco | 90% do CDI | Agosto/2026 |
| CDB Banco do Brasil | 98,5% do CDI | Fevereiro/2026, a mais antiga |

As fontes são rankings e sites de finanças, não as próprias instituições. Promoções e taxas condicionadas a depósitos ou saldo ficaram de fora. Três dados não foram confirmados: o **rating** de todas (marcado como não informado), o **prazo** de LCI e LCA (12 meses assumidos) e a **aplicação mínima**, exceto a do Nubank. Ao atualizar as taxas, altere também `REFERENCIA_POPULARES`.

## Metodologia de ações

**Fontes, todas públicas e sem custo:**

| Dado | Fonte |
| --- | --- |
| Lucro, receita, EBIT, patrimônio, dívida, caixa | CVM, DFP (anual) e ITR (trimestral) |
| Dividendos e JCP | CVM, fluxo de caixa; se não houver a linha, valores declarados na DVA |
| Quantidade de ações, setor, tickers | CVM, ITR e FCA |
| Preço de fechamento e volume médio de 5 pregões | B3, arquivo COTAHIST diário |
| Preço mais recente (opcional) | brapi |

**Comparação com o setor:** sob P/L, P/VP, ROE, margem, dividend yield e dívida, a tabela mostra a mediana do setor da empresa, calculada na hora sobre a base inteira: cada empresa conta uma vez (a classe mais negociada), só entram as com R$ 1 milhão por pregão, e valores extremos (como P/L acima de 100) ficam fora. Setores com menos de 5 empresas usam o grupo de setores da régua; sem grupo, o mercado todo. A referência fica em destaque quando o valor se afasta mais de 30% dela. É só informação: a nota já usa faixas por setor e não muda. Nas ações dos EUA, vale o mesmo, sem o filtro de volume.

Os dados ficam em `data/acoes.json`, gerado por `scripts/atualizar-acoes.mjs`.

**Atualização automática:** com o projeto no GitHub, `.github/workflows/atualizar-acoes.yml` roda o script de terça a sábado, testa o resultado e faz commit da base nova, o que dispara um novo deploy na Vercel. Também dá para rodar pela aba Actions, em **Run workflow**, ou localmente com `npm run dados:acoes`.

- A base não é buscada ao abrir o site: são centenas de MB de arquivos, e o resultado só muda uma vez por dia.
- Se uma fonte falhar, ou a base vier sem as ações padrão, com menos de 150 ações ou com queda acima de 30%, nada é publicado e o site segue com a base anterior. O GitHub avisa por e-mail, e a aba Ações mostra um aviso quando os preços passam de 7 dias.
- Em repositório público, o GitHub suspende agendamentos após 60 dias sem atividade. Os commits diários evitam isso, mas, se a atualização parar por muito tempo, reative o workflow na aba Actions.
- O agendamento do GitHub pode atrasar em horários de pico.

**Cuidados no processamento:**

- **Lucro de 12 meses:** ano fechado + acumulado do ano − mesmo acumulado do ano anterior. Considera só o lucro da controladora.
- **Contas buscadas pelo nome:** o código muda por tipo de empresa. A conta `2.03` é o patrimônio em empresas comuns, mas em bancos é outra coisa.
- **Quantidade de ações:** a CVM informa em unidades ou milhares sem dizer qual. A escala é conferida com o lucro por ação publicado ou, se não houver, com a plausibilidade do valor de mercado.
- **Valores absurdos são descartados:** empresas com valor de mercado fora de 0,02 a 50 vezes o patrimônio ficam de fora, pois um número ausente é melhor que um errado.
- **Units e BDRs ficam de fora** (ex.: SANB11): o preço não é comparável ao lucro por ação. As ações ON e PN da mesma empresa entram normalmente.

Por isso, a base traz cerca de 240 ações, e não todas as listadas.

**Indicadores e pesos:**

| Indicador | Como a nota é obtida | Conservador | Moderado | Arrojado |
| --- | --- | --- | --- | --- |
| Rentabilidade (ROE) | 0% vale 0; 15% vale 65; 25% ou mais vale 100 | 25% | 30% | 35% |
| Preço (P/L) | Até 5 vale 100; 15 vale 60; 40 ou mais vale 0; prejuízo vale 0 | 25% | 30% | 35% |
| Endividamento (dívida líquida ÷ EBIT) | Caixa líquido vale 100; 2 vale 75; 7 ou mais vale 0 | 25% | 20% | 15% |
| Dividendos (yield) | 0% vale 0; 6% vale 85; 10% ou mais vale 100 | 15% | 10% | 5% |
| Liquidez (volume por pregão) | R$ 1 mi vale 0; R$ 50 mi vale 70; R$ 200 mi ou mais vale 100 | 10% | 10% | 10% |

A tabela mostra a régua geral. As faixas de P/L e dívida são multiplicadas pelo grupo do setor, inclusive o limite da red flag de dívida:

| Grupo | P/L | Dívida |
| --- | --- | --- |
| Tecnologia, telecom e saúde | × 1,5 | × 0,8 |
| Indústria e transporte | × 1,3 | × 1,3 |
| Energia e saneamento | × 1,3 | × 1,2 |
| Commodities | × 1,3 | × 1,0 |
| Seguros e serviços financeiros | × 1,2 | × 1,0 |
| Consumo e educação | × 1,0 | × 0,8 |
| Bancos e crédito | × 0,8 | não se aplica |
| Construção | × 0,6 | × 0,8 |
| Demais setores | × 1,0 | × 1,0 |

Os fatores estão em `config/setores-acoes.ts`. Cada um é a mediana do grupo dividida pela do mercado em 31/10/2026, entre ações com mais de R$ 1 milhão por pregão, com uma casa decimal e limite de 0,6 a 1,5. São fixos: recalculados todo dia, fariam a nota mudar sem nada mudar na empresa.

Em **bancos e seguradoras**, endividamento não se aplica, e o peso vai para os demais indicadores. Nas seguradoras, o caixa cobre reservas técnicas e pareceria caixa líquido. Corretoras, como a Qualicorp, têm dívida normal e continuam no indicador. Se o investidor precisa vender com facilidade, a liquidez sobe para 20%. O modo avançado permite ajustar os pesos à mão e substitui o perfil e esse ajuste.

**Red flags** (limitam a nota a 49): prejuízo em 12 meses, patrimônio negativo, dívida líquida acima de 6 vezes o EBIT ou com EBIT negativo, liquidez abaixo de R$ 1 milhão por pregão e balanço com mais de 270 dias. Yield acima de 15% gera aviso, sem limitar a nota, pois pode ser pagamento extraordinário.

**Limitações:**

- Os fatores por setor vêm de uma única data, e parte dos grupos tem poucas empresas. Um grupo em má fase de lucros parece mais caro, e o fator absorve isso. ROE, dividendos e liquidez usam a mesma régua em todos os setores. Compare de preferência empresas parecidas.
- Só usa dados passados: não projeta retorno nem avalia qualidade da gestão, governança ou perspectivas.
- Lucros não recorrentes entram no P/L e no ROE sem ajuste.
- Ações ON e PN compartilham lucro por ação médio, e o valor de mercado multiplica o preço da classe por todas as ações. Em empresas com classes de preços diferentes, ele é uma estimativa.
- O yield usa o último ano fechado, sobre o preço atual.
- Os valores calculados podem divergir de sites de indicadores. O P/L da VALE3 dá 24,4 aqui, conferido no balanço: lucro de 12 meses de R$ 10,37 bilhões, ou R$ 2,55 por ação. A brapi mostra 121,7 porque usa lucro de 0,52 por ação, valor compatível com dólares, não reais. Por isso, o projeto usa da brapi apenas o preço.
- Se esta ferramenta for publicada, verifique a regulamentação de analistas de valores mobiliários (Resolução CVM 20) antes de exibir notas de ações a terceiros.

## Metodologia de ações dos EUA

O seletor **EUA**, na aba **Ações**, usa só fontes gratuitas e oficiais, sem cadastro nem token:

| Dado | Fonte |
| --- | --- |
| Balanços | SEC, API companyfacts, relatórios 10-K e 10-Q |
| Setor | Código SIC informado à SEC, agrupado em português |
| Preço | SEC, arquivos de fails-to-deliver, que trazem o preço de fechamento |
| Dólar de referência | Banco Central, PTAX (série 1) |

**Preços atrasados:** a SEC publica os preços duas vezes por mês, com cerca de duas semanas de atraso, e a data aparece na tela. Em 31/10/2026, o preço mais recente era de 14/10/2026, e a GOOGL já tinha caído cerca de 20% desde então. Por isso, cada ação tem um campo para digitar o preço do dia, que recalcula a nota e fica salvo no link. O screener da Nasdaq foi descartado, apesar de gratuito e atual: os termos de uso proíbem captura automática e republicação.

**Universo:** as 800 empresas de maior free float na Nasdaq e na NYSE são baixadas, e as 500 maiores por valor de mercado entram na base. REITs, fundos e veículos de aquisição ficam de fora, assim como empresas estrangeiras que não publicam 10-K e 10-Q. A Berkshire Hathaway também fica de fora, porque a SEC não expõe a quantidade atual de ações dela. Empresas cujo valor de mercado fica fora de 0,3 a 8 vezes o último free float declarado são descartadas, o que pega preço de antes de uma cisão.

**Pontuação:** usa o motor das ações brasileiras, com faixas próprias calibradas pelas medianas americanas (P/L de 22,4 e dívida de 2,8 vezes o EBIT em 31/10/2026) e fatores por grupo de setores. Sem fonte aberta de volume, a liquidez sai da nota. As notas das abas de ações não são comparáveis entre si.

**Contas:**

- Lucro, receita e EBIT: últimos 12 meses, pela mesma conta usada nas ações brasileiras. Quem não publica lucro operacional usa lucro antes do imposto mais juros.
- Dividendos: último ano fechado. Em 12 meses corridos, a data de pagamento pode somar cinco dividendos, como na Coca-Cola.
- Quantidade de ações: capa do relatório. Em empresas com várias classes, a média ponderada do trimestre ou o total de dividendos dividido pelo dividendo por ação.
- Dívida: quando a conta não é identificada, como em GM, Ford e empresas sem dívida, o indicador aparece como "Não identificada", e o peso é redistribuído.

**Atualização automática:** `.github/workflows/atualizar-acoes-eua.yml` roda às terças e sextas. A SEC pede um contato nas consultas automáticas: crie no GitHub o segredo `SEC_USER_AGENT`, no formato `Nome contato@exemplo.com`. Para rodar localmente, defina a mesma variável.

## Simulador de cenários das ações

Nas duas abas de ações, cada card traz um mini-radar com os indicadores da nota, e o quadro **Simulador de cenários em 1 ano** ocupa a largura da área de resultados. "Como ler a nota" fica recolhido abaixo da tabela comparativa, e os pesos seguem em "Dados desta comparação", inclusive no PDF.

O simulador não prevê valorização nem recomenda alocação:

- **Cenários:** os percentuais pessimista, base e otimista são digitados por quem usa. Os valores iniciais, −20%, 0% e +20%, são apenas exemplos.
- **Divisão:** partes iguais (padrão), proporcional à nota ou percentuais próprios, reescalados para somar 100%. A opção proporcional é só a conta nota ÷ soma das notas: não considera diversificação nem a situação de quem usa.
- **Conta:** valor final = parte investida × (1 + variação do cenário) × (1 + variação do dólar) + dividendos.
- **Dividendos:** parte investida × dividend yield do último ano fechado, sem reinvestimento, e podem não se repetir. Nos EUA, também acompanham a variação do dólar.
- **Valores brutos:** sem impostos, taxas ou custos, e sem arredondar para quantidades de ações.
- **Valor:** é o "valor a investir", o mesmo da renda fixa e das duas abas de ações.

## Metodologia de FIIs

A aba **FIIs** compara fundos imobiliários negociados na B3 com pelo menos R$ 500 mil por pregão, em média dos últimos 5 pregões. Em 03/11/2026, eram 79.

**Fontes:** preço e volume vêm do arquivo de cotações da B3. Rendimentos, patrimônio, valor patrimonial da cota, taxas, cotistas e carteira vêm dos informes mensais da CVM, publicados sob a licença ODbL, que pede citação da fonte. Os informes chegam com cerca de um mês de atraso.

**Ligação entre B3 e CVM:** pelo código ISIN. Quando o número de emissão difere, vale a mesma raiz, se só um fundo a tiver. Na geração de 03/11/2026, 12 FIIs líquidos ficaram de fora por não terem ISIN ligado nos informes, entre eles BTCI11, KNUQ11, PCIP11 e PSEC11. Outros 14 saíram por dados incoerentes: rendimento zerado em todos os meses, como VGIR11 e RBRR11, ou cota negociada a menos de 30% do valor patrimonial informado.

**Rendimento:** o dividend yield do mês informado à CVM vezes o valor patrimonial da cota. Nos fundos conferidos, o resultado bateu com os rendimentos a distribuir. Somam-se os últimos 12 meses, e históricos de 6 a 11 meses são anualizados e avisados.

**Comparação com o segmento:** sob o rendimento e o P/VP, a tabela mostra a mediana dos fundos do mesmo segmento declarado, cada fundo uma vez. Segmentos com menos de 5 fundos usam o tipo pela carteira (tijolo, papel, fundo de fundos ou híbrido). Só informa; a nota não muda.

**Tipo:** calculado pela carteira, porque o segmento declarado nem sempre bate com ela (o MXRF11 se declara de logística e tem 75% em recebíveis). Com 60% ou mais em imóveis, é tijolo; em recebíveis, papel; em cotas de FIIs, fundo de fundos. Caso contrário, é híbrido. Só FIIs do mesmo tipo formam ranking.

**Nota:** rendimento em 12 meses, P/VP, estabilidade dos rendimentos, taxas, liquidez e patrimônio, com pesos por perfil. Fica limitada a 49 com liquidez abaixo de R$ 500 mil ou patrimônio abaixo de R$ 200 milhões. Rendimento acima de 16%, P/VP abaixo de 0,7, amortização e fundo para investidor qualificado geram avisos, sem mudar a nota. A nota não avalia imóveis, inquilinos, vacância nem a qualidade dos recebíveis.

**Impostos:** não simulados. A isenção dos rendimentos para pessoa física tem condições, e a tela remete à Receita Federal.

**Navegação:** com a aba de FIIs, ações do Brasil e dos EUA passaram a dividir a aba **Ações**, com seletor de mercado, como os ETFs. Assim a barra do celular continua com cinco botões.

## Metodologia de ETFs da B3

A aba **ETFs** compara 31 ETFs líquidos de renda variável. Os ETFs de renda fixa ficam de fora porque não aparecem no arquivo aberto de cotações da B3.

| Dado | Fonte |
| --- | --- |
| Preço e volume | B3, COTAHIST, média de 5 pregões |
| Patrimônio | CVM, cadastro de classes de fundos |
| Taxa, categoria e código | `config/etfs-b3.ts`, tabela mantida à mão |

**Taxas:** a CVM não publica a taxa nem o código de negociação dos ETFs em dados abertos, então a tabela precisa de revisão manual. Cada linha guarda a fonte. Em 01/11/2026, 29 dos 31 ETFs foram conferidos na gestora. IBOB11 e BITH11 seguem com o valor do site agregador ETFs Brasil e aparecem como "Não confirmada".

Três cuidados na revisão: o agregador nem sempre soma a taxa do fundo investido (no CHIP11, mostra 0,30%, enquanto a gestora informa 0,30% + 0,35%); a XP mostra só os 0,30% dos fundos que compram um ETF americano, então a tabela soma a taxa desse ETF; e o BOVX11 cobra em cascata (0% até R$ 1 bilhão e 0,10% acima disso), então 0,03% é uma média que muda com o patrimônio.

**Nota:** custo da taxa (50%), liquidez (30%) e patrimônio (20%), com limite de 49 para liquidez abaixo de R$ 1 milhão por pregão ou patrimônio abaixo de R$ 100 milhões. O perfil do investidor não altera a nota. Ela não mede retorno, risco do índice nem a diferença entre o ETF e o índice.

**Categorias:** só ETFs da mesma categoria formam ranking. Com categorias diferentes, a tela mostra os dados lado a lado, sem destacar melhor nem pior.

**Simulador:** usa os cenários digitados e mostra a taxa estimada. Ela não é descontada de novo, porque já reduz o valor da cota. Rendimentos distribuídos pelo ETF não entram na conta.

## Metodologia de ETFs dos EUA

Na aba **ETFs**, o seletor **EUA** compara 55 ETFs grandes, sem alavancagem, incluindo renda fixa, metais e criptoativos. Cada mercado guarda a própria seleção, e não existe ranking entre Brasil e EUA: a fórmula, a moeda e os impostos são diferentes.

**Lista:** escolhida à mão em `config/etfs-eua.ts`, porque a SEC não marca quais fundos são ETFs. Taxa e patrimônio vêm das bases, sem digitação, exceto as taxas de SPY e DIA.

**Fontes, todas da SEC:**

- **Taxa:** conjunto de dados de prospectos dos últimos cinco trimestres, com a entrega mais recente de cada classe. Quando existe, vale a taxa com desconto contratual. Metais e criptoativos usam a taxa do último balanço. SPY e DIA não têm esse dado estruturado: a taxa é digitada a partir do prospecto, e a do SPY inclui um desconto voluntário previsto até 01/02/2027. Quando sai um prospecto novo, `npm run dados:etfs-eua` mostra um aviso, que também aparece no resumo do GitHub Actions.
- **Patrimônio:** conjunto de dados N-PORT do último trimestre publicado, ou o último balanço. Na Vanguard, ETF e fundos tradicionais costumam ser classes da mesma série, então o valor soma todas as classes e a tabela avisa.
- **Preço:** arquivos de falhas de entrega, com semanas de atraso. Ele não entra na nota.

**Nota:** custo da taxa (70%) e patrimônio (30%), com limite de 49 para patrimônio abaixo de US$ 100 milhões. A liquidez fica de fora porque não há fonte aberta de volume por ETF. Os arquivos gratuitos da FINRA cobrem só parte dos negócios, e os da Nasdaq têm termos que proíbem esse uso. A escala de custo é mais exigente que a da B3, então uma nota dos EUA não equivale a uma nota do Brasil.

**Atualização automática:** `.github/workflows/atualizar-etfs-eua.yml` roda às quartas, com o mesmo segredo `SEC_USER_AGENT` das ações dos EUA.

## Tesouro Direto

Os títulos entram na aba Renda fixa pelo botão **Tesouro**, ao lado de "Adicionar", e são comparados com CDB, LCI e LCA no mesmo ranking.

- **Fonte:** taxas e preços de compra do conjunto "Taxas dos Títulos Ofertados pelo Tesouro Direto", e vendas do conjunto "Vendas do Tesouro Direto", ambos do [Tesouro Transparente](https://www.tesourotransparente.gov.br/ckan/dataset), sob a licença ODbL. O arquivo de taxas traz também títulos que não estão mais à venda: só entram os vendidos nas duas semanas anteriores à última venda publicada. Os arquivos não saem todo dia, e a janela mostra a data das taxas.
- **Títulos:** Tesouro Selic, Prefixado e IPCA+; Prefixado e IPCA+ com Juros Semestrais; Renda+ e Educa+. O IGP-M+ com Juros Semestrais fica de fora, porque não é mais vendido. Nos dois arquivos, o Renda+ tem nomes diferentes ("Tesouro RendA+" nas vendas e "Tesouro Renda+ Aposentadoria Extra" nos preços); a leitura normaliza os dois.
- **Pagamentos antes do vencimento:** o preço sai da própria taxa de compra. Cada pagamento recebido até o resgate, já sem IR e custódia, segue a premissa escolhida no painel de premissas: reinvestido na mesma taxa do título (padrão, a convenção de mercado), reinvestido no Tesouro Selic, ou guardado sem render. Reinvestido, paga IR e custódia sobre o próprio rendimento. O que falta pagar é vendido pela taxa de compra, com o aviso de marcação a mercado.
  - **Juros semestrais:** cupom de 10% a.a. no Prefixado (sobre o valor de face) e de 6% a.a. no IPCA+ (sobre o valor corrigido pelo IPCA), em duas parcelas por ano. O IR incide sobre o cupom inteiro, sem IOF, pela alíquota do tempo desde a compra; no fim, sobre o principal menos o preço pago. Simplificação: os juros já embutidos no preço não são abatidos do primeiro cupom.
  - **Renda+ e Educa+:** 240 e 60 parcelas mensais iguais em termos reais, no dia 15, de janeiro do ano do nome até dezembro do vencimento. Cada parcela devolve parte do capital, e só o rendimento paga IR. Custódia pela tabela própria da B3 (Ofício Circular 014/2024-VPC): zero se levado até o fim com parcelas até 6 (Renda+) ou 4 (Educa+) salários-mínimos; 0,10% a.a. sobre o excedente; na venda antecipada, de 0,50% a 0,10% a.a. sobre o valor resgatado, pelo tempo aplicado. O salário-mínimo é corrigido pelo IPCA projetado.
- **Histórico da taxa:** cada título mostra onde a taxa de hoje fica entre as taxas semanais dos últimos 5 anos (ou desde o lançamento), como "taxa maior que em 91% das semanas desde fev. de 2025", e um gráfico da série. Sai do mesmo arquivo de taxas, que traz o histórico inteiro; títulos com menos de um ano de dados ficam sem a comparação.
- **Rendimento:** o Tesouro Selic rende a Selic efetiva, que anda praticamente junto com o CDI; por isso usa o CDI projetado, mais a taxa do título. Prefixado e IPCA+ usam as mesmas contas de CDB prefixado e IPCA+. Conferido com os preços oficiais: o preço calculado dos prefixados difere em cerca de 0,05%, um dia útil de diferença na contagem.
- **Impostos e custos:** IR regressivo e IOF iguais aos do CDB. Custódia da B3 de 0,20% ao ano sobre o saldo médio do período; no Tesouro Selic, só o que passa de R$ 10 mil paga. Simplificação conservadora: a custódia não é descontada da base do IR.
- **Nota:** segurança máxima, pelo risco do Tesouro Nacional, sem FGC. Liquidez diária, porque o Tesouro recompra todo dia útil.
- **Marcação a mercado:** no Prefixado e no IPCA+ que vencem depois do horizonte, o resgate segue o preço de mercado. A simulação usa a taxa contratada, e um aviso explica que o valor real pode ser maior ou menor, inclusive com perda.
- **Aplicação mínima:** estimada em 1% do preço do título, com mínimo de R$ 30.

## Regras fiscais vigentes

Conferidas em 30/10/2026 em `config/regras-fiscais.ts`. Confirme com fontes oficiais antes de confiar nelas para uma decisão, pois podem mudar:

- **IR regressivo:** 22,5%, 20%, 17,5% e 15%, nas faixas de até 180, 360, 720 e acima de 720 dias.
- **LCI e LCA:** isentas para pessoa física. A proposta de 5% da MP 1.303/2025 perdeu a validade.
- **Prazo mínimo de LCI e LCA:** 6 meses (Resolução CMN 5.215/2025). Com correção por índice de preços: 36 meses para LCI e 12 meses para LCA.
- **Custódia do Tesouro Direto:** 0,20% ao ano, cobrada pela B3. No Tesouro Selic, isenta até R$ 10 mil por CPF, com cobrança só sobre o excedente. Conferida em 04/11/2026; as fontes divergem sobre detalhes da cobrança, e a ferramenta segue a tabela da B3.
- **FGC:** R$ 250 mil por CPF e instituição, com teto de R$ 1 milhão a cada 4 anos. O teto global não é verificado pela ferramenta. Há proposta de aumento em tramitação (PLP 135/2026), cujo andamento não foi confirmado.

## Limitações da renda fixa

- O CDI é projetado por uma média única no horizonte, sem trajetória mês a mês.
- O reinvestimento depois do vencimento não é projetado. Valores líquidos de ofertas com prazos diferentes não são diretamente comparáveis: use as linhas em % do CDI.
- Resgates antecipados consideram a curva contratada, sem marcação a mercado nem deságio.
- Feriados municipais e estaduais não são considerados.
- O limite do FGC usa o valor aplicado, sem somar os rendimentos.
- As taxas de CDB, LCI e LCA são digitadas à mão, pois não há API pública de taxas bancárias. As do Tesouro vêm do Tesouro Transparente.
