// Campos do relatório de um processo administrativo do Betha Compras Cloud —
// equivalente de campos-relatorio.js (contratos) e usado pela página
// report/processo.html e por pdf-relatorio-processo.js. Mesmo conjunto
// principal do relatório em Excel gerado pela Central
// (backend/src/routes/processos.ts).
//
// O registro recebido é o que popup.js monta em `carregarProcessoCompleto`:
// o JSON cru de `processosadministrativo` + `exercicio` + `entidadeToken` +
// `subrecursos` ({ itens, lotes, participantes, … , anexos }). Nomes de campo
// do processo confirmados no projeto irmão Delta Intelligence
// (betha/selectors.md): numeroProcesso, dataProcesso, tipoObjeto.tipoDescricao,
// objeto, valorTotalItens, quantidadeItens, situacao/situacaoDesc. O catálogo
// dos sub-recursos NÃO foi mapeado, então as tabelas escolhem as colunas
// pelos dados que vierem (ver montarTabelaGenerica) e os documentos por
// sub-recurso mostram TODOS os campos.
import {
  MENSAGEM_SEM_TEXTOS,
  MENSAGEM_SEM_DESPESAS,
  MENSAGEM_SEM_HISTORICO,
  MENSAGEM_SEM_PUBLICACOES,
  conteudoTexto,
  formatarChave,
  formatarData,
  formatarCpfCnpj,
  formatarValor,
  indexarEntidades,
  montarDadosAdicionais,
  montarTabelaHistoricoAnexos,
  tituloBlocoTexto,
  valorCampoDinamico,
} from './campos-relatorio.js'

// Valor exibido de um campo de processo/sub-recurso. Além do que
// `valorCampoDinamico` já simplifica (descricao/nome/pessoa.nome/datas…),
// objetos de unidade de medida do Betha vêm como `{ simbolo }` (ex.: "UN") e
// cairiam no JSON.stringify, assim como os objetos de valorObjetoProcesso.
// `p` é o processo dono do registro (pra resolver as referências a ele e as
// entidades só com id).
function valorProcesso(chave, valor, p) {
  // A tela mostra data e hora dos registros (ex.: parecer "26/10/2026
  // 10:46:37"); o formato padrão do relatório cortaria a hora. Lê os números
  // da própria string, sem converter fuso. Meia-noite fica só com a data.
  const dataHora = typeof valor === 'string' && valor.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)/)
  if (dataHora && !/^00:00(:00)?$/.test(dataHora[4]) && !/(Z|[+-]\d{2}:?\d{2})$/i.test(valor)) return `${dataHora[3]}/${dataHora[2]}/${dataHora[1]} ${dataHora[4]}`
  if (valor && typeof valor === 'object' && !Array.isArray(valor)) {
    if (valor.simbolo != null) return String(valor.simbolo)
    const especifico = valorObjetoProcesso(chave, valor, p)
    if (especifico != null) return especifico
  }
  return valorCampoDinamico(chave, valor, contextoProcesso(p))
}

// Rótulo de um cadastro aninhado do Betha ({ descricao } ou texto direto).
function rotuloCadastro(v) {
  if (v == null || v === '') return ''
  return typeof v === 'object' ? String(v.descricao || v.nome || v.tipoDescricao || '') : String(v)
}

// Pessoa (autoridade, membro): "NOME (CPF)" ou "NOME (Papel)". Devolve ''
// sem nenhum texto — quem chama segue pro JSON cru, pra análise manual.
// Formato visto em /contratacao (2026-10-30): membro = { responsavel: { pessoa:
// { nome, cpfCnpj } }, atribuicaoDesc }; autoridade = { pessoa: { nome, cpfCnpj } }.
function descreverPessoa(o) {
  if (!o || typeof o !== 'object') return rotuloCadastro(o)
  const responsavel = o.responsavel && typeof o.responsavel === 'object' ? o.responsavel : o
  const pessoa = responsavel.pessoa && typeof responsavel.pessoa === 'object' ? responsavel.pessoa : responsavel
  const nome = pessoa.nome || o.nome || ''
  if (!nome) return ''
  // Membro mostra o papel (Pregoeiro, Membro/Equipe de apoio); a autoridade, o CPF.
  const complemento = o.atribuicaoDesc || rotuloCadastro(o.atribuicao) || formatarCpfCnpj(pessoa.cpfCnpj || pessoa.cpf)
  return complemento ? `${nome} (${complemento})` : String(nome)
}

// Comissão julgadora como na tela: "53 - Permanente - FULANO (Pregoeiro),
// CICLANA (Membro/Equipe de apoio)". Sem membros, cai na pessoa/descrição.
function descreverPessoasOuComissao(valor) {
  if (Array.isArray(valor)) return valor.map(descreverPessoa).filter(Boolean).join(', ')
  if (!valor || typeof valor !== 'object') return ''
  // `membroComissao` = { comissaoLicitacao: { numero, tipoComissaoLicitacaoDesc, membros } }.
  const comissao = valor.comissaoLicitacao && typeof valor.comissaoLicitacao === 'object' ? valor.comissaoLicitacao : valor
  const membros = comissao.membros || comissao.integrantes || comissao.membrosComissao || comissao.pessoas
  if (Array.isArray(membros) && membros.length) {
    const cabecalho = [comissao.numero ?? comissao.codigo, comissao.tipoComissaoLicitacaoDesc || rotuloCadastro(comissao.tipo), comissao.descricao]
      .filter((v) => v != null && v !== '')
      .join(' - ')
    const lista = membros.map(descreverPessoa).filter(Boolean).join(', ')
    return cabecalho ? `${cabecalho} - ${lista}` : lista
  }
  return descreverPessoa(valor)
}

// Objetos do Compras que não têm descricao/nome e cairiam no JSON cru —
// formatos vistos nos relatórios gerados pelo usuário (processos 229/2026 e
// 623/2026, 2026-10-21). Devolve null quando o objeto não tem o dado
// esperado, pra seguir pro valorCampoDinamico (e o JSON cru, se nada servir).
function valorObjetoProcesso(chave, valor, p) {
  // `processoAdministrativo` (pareceres, textos, atos finais, histórico…) e
  // `processoAdm` (despesas): é o próprio processo, repetido com flags
  // internas — mostra o número dele.
  if (/^processoAdm/i.test(chave)) {
    if (p && valor.id != null && String(valor.id) === String(p.id)) return numeroProcesso(p)
    if (valor.numeroProcesso != null) return String(valor.numeroProcesso)
  }
  if (chave === 'parametroExercicio' && valor.exercicio != null) return String(valor.exercicio)
  // Protocolo: a tela mostra número e ano separados (10914 / 2026); saía em
  // JSON cru (processo 713/2026, 2026-12-14).
  if (chave === 'protocolo' && valor.numero != null) return valor.ano != null ? `${valor.numero}/${valor.ano}` : String(valor.numero)
  // Cadastros de entrega/pagamento/execução: a tela mostra a descrição. O local
  // de entrega pode vir sem descrição (só endereço): cai no logradouro. Sem
  // nenhum texto (cadastro não resolvido) segue o JSON cru, pra análise manual.
  if (['formaPagamento', 'prazoEntrega', 'localEntrega', 'regimeExecucao'].includes(chave)) {
    const texto = valor.descricao || valor.nome || valor.logradouro
    if (texto) return String(texto)
  }
  // `contratacao` do processo: dados da licitação/contratação direta —
  // modalidade + número sequencial (ex.: "Concorrência eletrônica 4/2026").
  if (chave === 'contratacao' && valor.numeroSequencial != null) {
    const numero = valor.anoSequencial != null ? `${valor.numeroSequencial}/${valor.anoSequencial}` : String(valor.numeroSequencial)
    const modalidade = valor.modalidade && valor.modalidade.descricao
    return modalidade ? `${modalidade} ${numero}` : numero
  }
  // Comissão julgadora e autoridade competente (tela "Forma de contratação"):
  // nome/descrição e, na comissão, os membros com o papel de cada um.
  if (/comissao|autoridade/i.test(chave)) {
    const texto = descreverPessoasOuComissao(valor)
    if (texto) return texto
  }
  // Ata ligada a outra: a cancelada que gerou esta, ou, nas ocorrências, a
  // ata de destino/origem de uma transferência (`ataRegTransferenciaDestino`,
  // `ataRegRecebTransferenciaOrigem`) e a nova ata de um cancelamento
  // (`ataRegistroPrecoNova`, completada pelo service worker). A tela mostra o
  // número dela ("88/2024").
  if (/^ata(Cancelada|Reg)/i.test(chave) && valor.numeroAta != null) {
    return valor.anoAta != null ? `${valor.numeroAta}/${valor.anoAta}` : String(valor.numeroAta)
  }
  // Ocorrência que originou esta (recebimento por transferência): tipo e
  // data/hora dela, ex.: "Transferência para outra ata (22/11/2023 14:08:59)".
  if (chave === 'ocorrenciaOrigem' && (valor.tipoOcorrenciaDesc || valor.tipoOcorrencia)) {
    const quando = valor.dhOcorrencia ? valorProcesso('dhOcorrencia', valor.dhOcorrencia, p) : ''
    const tipo = String(valor.tipoOcorrenciaDesc || valor.tipoOcorrencia)
    return quando ? `${tipo} (${quando})` : tipo
  }
  // `ataRegistroPreco` da ocorrência: a ata dona dela, só com id e flags —
  // mostra o número ("76/2025"), pelo id, nas atas do processo (2026-11-03,
  // processo 76/2025: saía o JSON cru). Sem a ata na lista, segue o JSON cru.
  if (/^ataRegistroPreco$/i.test(chave)) {
    if (valor.numeroAta != null) return valor.anoAta != null ? `${valor.numeroAta}/${valor.anoAta}` : String(valor.numeroAta)
    const atas = subrecurso(p, 'atas')
    const indice = valor.id != null ? atas.findIndex((a) => a && String(a.id) === String(valor.id)) : -1
    if (indice >= 0) return numeroAta(atas[indice], indice)
  }
  // `atoFinalBO` do histórico: o ato final que gerou a mudança de status.
  if (/^atoFinal/i.test(chave) && (valor.tipoAtoDesc || valor.tipoAto)) return String(valor.tipoAtoDesc || valor.tipoAto)
  // `statusAnterior` do histórico: o registro de histórico anterior inteiro —
  // o status anterior é o status novo daquele registro.
  if (chave === 'statusAnterior' && (valor.statusNovoDesc || valor.statusNovo)) return String(valor.statusNovoDesc || valor.statusNovo)
  return null
}

// Índice de entidades do processo inteiro (campos + sub-recursos), calculado
// uma vez por processo.
const contextos = new WeakMap()

function contextoProcesso(p) {
  if (!p || typeof p !== 'object') return {}
  if (!contextos.has(p)) contextos.set(p, { entidades: indexarEntidades(p) })
  return contextos.get(p)
}

// Colunas que não entram na tabela de itens (pedido do usuário). Comparadas
// sem acento/caixa e sem separadores, então valem para `especificacao`,
// `Especificação` etc. `diferencaDespesa…` cobre o campo
// "Diferença Despesa Entidade Participante".
const COLUNAS_ITENS_EXCLUIDAS = ['especificacao', 'amostra', 'configuracao', 'criteriodesempate', 'diferencadespesa']

function normalizarChave(chave) {
  return String(chave)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase()
}

function chaveExcluida(chave, excluir) {
  const n = normalizarChave(chave)
  return excluir.some((prefixo) => n.startsWith(prefixo))
}

// Sub-recursos que viram TABELA dentro do PDF/relatório do próprio processo.
export const SUBRECURSOS_EM_TABELA = [
  { chave: 'itens', rotulo: 'Itens', excluir: COLUNAS_ITENS_EXCLUIDAS, montar: montarTabelaItensProcesso },
  { chave: 'lotes', rotulo: 'Lotes' },
  { chave: 'participantes', rotulo: 'Participantes', montar: montarTabelaParticipantes },
  { chave: 'entidadesparticipantes', rotulo: 'Entidades participantes' },
]

// Tabela de participantes com as colunas da tela "Participantes" (formato visto
// em 2026-10-30): a genérica cortava nas 8 primeiras chaves e deixava de fora o
// "Local/Regional" (`sedeMpeDesc`, só vem para quem declarou MPE).
function montarTabelaParticipantes(participantes, p) {
  if (!Array.isArray(participantes) || !participantes.length) return { colunas: [], linhas: [], omitidas: 0 }
  const texto = (v) => (v == null ? '' : String(v))
  const simNao = (v) => (v == null ? '' : v ? 'Sim' : 'Não')
  return {
    colunas: ['Participante', 'CPF/CNPJ', 'Tipo de participação', 'Declaração MPE', 'Local/Regional', 'Situação da documentação', 'Credenciamento', 'Renunciou recurso', 'Possui proposta'],
    linhas: participantes.map((r) => [
      texto(r.nome || (r.fornecedor && r.fornecedor.pessoa && r.fornecedor.pessoa.nome)),
      formatarCpfCnpj(r.cpfCnpj || (r.fornecedor && r.fornecedor.pessoa && r.fornecedor.pessoa.cpfCnpj)),
      texto(r.tipoParticipacaoDesc || r.tipoParticipacao),
      simNao(r.declaracaoMPE),
      texto(r.sedeMpeDesc),
      texto(r.situacaoDocumentacaoDesc || r.situacaoDocumentacao),
      texto(valorProcesso('dhCredenciamento', r.dhCredenciamento, p)),
      simNao(r.renunciouRecurso),
      simNao(r.possuiProposta),
    ]),
    omitidas: 0,
  }
}

// Tabela de itens com as colunas da tela "Configurando itens" (processo
// 713/2026, 2026-12-14): número, material (código - descrição), cota, unidade,
// quantidade, valor unitário, valor total, lote e situação. A genérica cortava
// em 8 colunas e deixava de fora o código do material, a cota e a situação.
function montarTabelaItensProcesso(itens, p) {
  if (!Array.isArray(itens) || !itens.length) return { colunas: [], linhas: [], omitidas: 0 }
  const objeto = (v) => (v && typeof v === 'object' ? v : {})
  const linhas = itens.map((raw) => {
    const r = objeto(raw)
    const material = objeto(r.material)
    const especificacao = objeto(r.especificacao)
    const configuracao = objeto(r.configuracao)
    const descricao = material.descricao || especificacao.descricao || especificacao.nome || ''
    const codigo = material.codigoMaterial ?? material.codigo
    const unidade = especificacao.unidadeMedida || r.unidadeMedida
    const cota = r.tipoParticipacaoDesc || (r.tipoParticipacao === 'LIVRE' ? 'Cota livre' : r.tipoParticipacao ? textoDeEnum(r.tipoParticipacao) : '')
    const lote = objeto(r.lote)
    const situacao = material.ativo == null ? r.statusDesc || '' : material.ativo ? 'Ativo' : 'Inativo'
    return [
      r.numero != null ? String(r.numero) : '',
      [codigo, descricao].filter((v) => v != null && v !== '').join(' - '),
      cota,
      unidade ? String(valorProcesso('unidade', unidade, p)) : '',
      r.quantidade != null ? String(r.quantidade) : '',
      formatarValor(r.valorUnitario ?? configuracao.valorUnitario),
      formatarValor(r.valorTotal ?? r.total ?? configuracao.valorTotal),
      lote.descricao || (lote.numeroLote != null ? `Lote ${lote.numeroLote}` : ''),
      situacao,
    ]
  })
  return {
    colunas: ['Nº', 'Material', 'Cota', 'Unidade', 'Quantidade', 'Valor unitário (R$)', 'Valor total (R$)', 'Lote', 'Situação'],
    linhas,
    omitidas: 0,
  }
}

export function montarDadosAdicionaisProcesso(p) {
  return montarDadosAdicionais(p && p.camposAdicionais)
}

// Tela "Classificando propostas" (troféu): ranking dos participantes, um
// quadro por agrupamento (Global, cada lote ou cada item, conforme a forma de
// julgamento). `subrecursos.classificacoes` já vem enxuto do service worker
// (ver linhaClassificacao): grupo, colocação, participante, CPF/CNPJ, MPE,
// valor/percentual e situação.
export function montarDocumentoClassificacao(p) {
  const linhas = subrecurso(p, 'classificacoes')
  // Sem classificação (ex.: dispensa, ou julgamento ainda não feito): o
  // documento sai mesmo assim, só com o aviso.
  if (!linhas.length) {
    return { chave: 'classificacoes', titulo: `classificação do ${tituloProcesso(p)}`, vazio: MENSAGEM_SEM_CLASSIFICACAO, blocos: [] }
  }
  const grupos = []
  for (const l of linhas) {
    let grupo = grupos.find((g) => g.nome === l.grupo)
    if (!grupo) grupos.push((grupo = { nome: l.grupo, linhas: [] }))
    grupo.linhas.push(l)
  }
  const comPercentual = linhas.some((l) => Number(l.percentual) > 0)
  const forma = p.formaJulgamento && typeof p.formaJulgamento === 'object' ? p.formaJulgamento.descricao : ''
  return {
    chave: 'classificacoes',
    titulo: `classificação do ${tituloProcesso(p)}`,
    blocos: forma ? [{ titulo: 'forma de julgamento', campos: [{ label: 'Forma de julgamento', valor: forma }] }] : [],
    tabelas: grupos.map((g) => ({
      titulo: grupos.length > 1 || g.nome !== 'Global' ? g.nome : 'Classificação',
      tabela: {
        colunas: ['Colocação', 'Participante', 'CPF/CNPJ', 'MPE', comPercentual ? 'Percentual (%)' : 'Valor (R$)', 'Situação'],
        linhas: [...g.linhas]
          .sort((a, b) => (Number(a.colocacao) || Infinity) - (Number(b.colocacao) || Infinity))
          .map((l) => [
            l.colocacao != null ? `${l.colocacao}º` : '',
            String(l.participante || ''),
            formatarCpfCnpj(l.cpfCnpj),
            l.mpe == null ? '' : l.mpe ? 'Sim' : 'Não',
            comPercentual ? formatarValor(l.percentual) : formatarValor(l.valor),
            String(l.situacao || ''),
          ]),
      },
    })),
  }
}

// Solicitação de compra (aba "Solicitações" da tela de itens): os dados da
// lista da tela primeiro (número, entidade, organograma, assunto, quantidade
// de itens, valor) e depois TODOS os demais campos que a API devolveu.
function camposSolicitacaoCompra(raw, p) {
  const r = raw || {}
  const organograma = r.organograma && typeof r.organograma === 'object' ? r.organograma : null
  const principais = [
    { label: 'Número', valor: r.codSolicitacao != null ? (r.exercicio != null ? `${r.codSolicitacao}/${r.exercicio}` : String(r.codSolicitacao)) : '' },
    { label: 'Data', valor: formatarData(r.dtSolicitacao) },
    { label: 'Entidade', valor: valorProcesso('entidade', r.entidade, p) },
    {
      label: 'Organograma',
      valor: organograma ? [organograma.numeroFormatado || organograma.numero, organograma.descricao].filter(Boolean).join(' - ') : '',
    },
    { label: 'Assunto', valor: r.assunto || '' },
    { label: 'Objeto', valor: r.objetoSolicitacao || '' },
    { label: 'Solicitante', valor: r.nomeSolicitante || '' },
    { label: 'Justificativa', valor: r.justificativa || '' },
    { label: 'Quantidade de itens', valor: r.qtdItens ?? '' },
    { label: 'Valor total (R$)', valor: formatarValor(r.valorTotal) },
    { label: 'Situação', valor: r.statusDesc || r.status || '' },
    { label: 'Tipo de necessidade', valor: r.tipoNecessidadeDesc || (r.tipoNecessidade ? textoDeEnum(r.tipoNecessidade) : '') },
    // Tipo de preço da cotação (VALOR_MEDIO -> "Valor medio"); a cotação em si
    // só repete esse dado e o id — sairia em JSON cru.
    { label: 'Tipo de preço', valor: r.tipoPrecoDesc || (r.tipoPreco ? textoDeEnum(r.tipoPreco) : '') },
    { label: 'Valor total aprovado (R$)', valor: formatarValor(r.valorTotalAprovado) },
  ]
  const usadas = [
    'codSolicitacao', 'exercicio', 'dtSolicitacao', 'entidade', 'organograma', 'assunto', 'objetoSolicitacao', 'nomeSolicitante', 'justificativa',
    'qtdItens', 'valorTotal', 'statusDesc', 'status', 'tipoNecessidade', 'tipoNecessidadeDesc', 'tipoPreco', 'tipoPrecoDesc', 'valorTotalAprovado', 'cotacao',
  ]
  return [...principais, ...camposDe(r, p, usadas)]
}

function tituloSolicitacaoCompra(raw, index) {
  const r = raw || {}
  if (r.codSolicitacao == null) return `solicitação de compra ${index + 1}`
  return `solicitação de compra ${r.codSolicitacao}${r.exercicio != null ? `/${r.exercicio}` : ''}`
}

// Sub-recursos que viram um DOCUMENTO próprio (um PDF cada), com todos os
// campos de cada registro — mesmo princípio dos aditivos/solicitações do
// contrato. `singular` nomeia cada bloco dentro do documento. `textos` (rotina
// "Textos" do processo, pedido do usuário, 2026-10-21) sai sempre, mesmo sem
// registros (aí com o aviso `vazio`), e cada bloco leva o título do texto —
// mesmo documento "textos contrato X" das contratações.
// Listas da sessão que camposDetalheSessao mostra já resumidas (nomes, papéis,
// datas) — cruas, sairiam como JSON.
const LISTAS_DA_SESSAO = ['sessaoJulgamentoAndamento', 'sessaoJulgamentoMembro', 'sessaoJulgamentoParticipante', 'sessaoJulgamentoOutrosPresentes']

// Todo documento com `vazio` sai sempre, mesmo sem registros (aí só com o
// aviso) — pedido do usuário, 2026-12-11: todos os relatórios gerados. As
// atas de registro de preço ficam de fora: só fazem sentido em processo de
// registro de preço, e aí a pasta delas já sai com o aviso MENSAGEM_SEM_ATAS.
export const SUBRECURSOS_EM_DOCUMENTO = [
  { chave: 'solicitacoescompra', rotulo: 'solicitações de compra', singular: 'solicitação de compra', vazio: 'Sem solicitações de compra vinculadas' },
  { chave: 'pareceres', rotulo: 'pareceres', singular: 'parecer', vazio: 'Sem pareceres cadastrados' },
  {
    chave: 'sessoesjulgamento',
    rotulo: 'sessões de julgamento',
    singular: 'sessão de julgamento',
    ocultar: LISTAS_DA_SESSAO,
    vazio: 'Sem sessões de julgamento cadastradas',
  },
  { chave: 'interposicoes', rotulo: 'interposições de recurso', singular: 'interposição de recurso', vazio: 'Sem interposições de recurso cadastradas' },
  { chave: 'atassessao', rotulo: 'atas das sessões de julgamento', singular: 'ata da sessão', vazio: 'Sem atas das sessões de julgamento cadastradas' },
  { chave: 'atosfinais', rotulo: 'atos finais', singular: 'ato final', vazio: 'Sem atos finais cadastrados' },
  { chave: 'despesas', rotulo: 'despesas', singular: 'despesa', vazio: MENSAGEM_SEM_DESPESAS },
  { chave: 'historico', rotulo: 'histórico', singular: 'registro', vazio: MENSAGEM_SEM_HISTORICO },
  { chave: 'publicacoes', rotulo: 'publicações', singular: 'publicação', vazio: MENSAGEM_SEM_PUBLICACOES },
  { chave: 'impugnacoes', rotulo: 'impugnações', singular: 'impugnação', vazio: 'Sem impugnações cadastradas' },
  { chave: 'documentosexigidos', rotulo: 'documentos exigidos', singular: 'documento exigido', vazio: 'Sem documentos exigidos cadastrados' },
  { chave: 'convidados', rotulo: 'convidados', singular: 'convidado', vazio: 'Sem convidados cadastrados' },
  { chave: 'atas', rotulo: 'atas de registro de preços', singular: 'ata', ocultar: ['itensAta', 'ocorrencias', 'ocorrenciaProrrogacaoQuantitativo'] },
  { chave: 'textos', rotulo: 'textos', singular: 'texto', vazio: MENSAGEM_SEM_TEXTOS },
]

// Avisos das tabelas e documentos do processo que vêm vazios.
export const MENSAGEM_SEM_PARTICIPANTES = 'Nenhum participante cadastrado para este processo'
export const MENSAGEM_SEM_CLASSIFICACAO = 'Sem classificação de propostas registrada'
export const MENSAGEM_SEM_OCORRENCIAS_ATA = 'Nenhuma ocorrência cadastrada para esta ata'

// Aviso da tabela `rotulo` (Itens, Lotes…) sem registros.
export function mensagemSemRegistrosTabela(rotulo) {
  return `Sem registros em "${rotulo}"`
}

// Histórico do processo (tela "Histórico" do Compras) — trilha de auditoria:
// cada mudança de situação com data/hora, quem registrou, situação anterior e
// nova, ato final e observação. Cronológico (mais antigo primeiro). É um
// RESUMO: o documento mantém, logo abaixo, o bloco com TODOS os campos de cada
// registro, então nada do que a API devolveu deixa de aparecer. Os nomes dos
// campos têm mais de uma variante (o catálogo não foi totalmente mapeado).
export function montarTabelaHistoricoProcesso(registros, p = null) {
  if (!Array.isArray(registros) || !registros.length) return { colunas: [], linhas: [] }
  const dataHoraDe = (h) => (h && (h.dataHoraCriacao || h.dhCriacao || h.dhHistorico || h.dataHora || h.data)) || ''
  const ordenados = [...registros].sort((a, b) => String(dataHoraDe(a)).localeCompare(String(dataHoraDe(b))))
  const texto = (chave, valor) => (valor == null || valor === '' ? '' : String(valorProcesso(chave, valor, p)))
  const quem = (h) => {
    const u = (h && (h.usuario || h.usuarioCriacao)) || ''
    return typeof u === 'object' ? String(u.nome || u.login || u.id || '') : String(u)
  }
  return {
    colunas: ['Data/hora', 'Registrado por', 'Situação anterior', 'Nova situação', 'Ato final', 'Observação'],
    linhas: ordenados.map((h) => [
      texto('dataHoraCriacao', dataHoraDe(h)),
      quem(h),
      texto('statusAnterior', h && h.statusAnterior),
      texto('statusNovo', h && (h.statusNovoDesc || h.statusNovo || h.situacaoDesc || h.situacao)),
      texto('atoFinalBO', h && (h.atoFinalBO || h.atoFinal)),
      texto('observacao', h && (h.observacao || h.motivo || h.justificativa || h.informacao)),
    ]),
  }
}

// "Anexados por" (arquivo, quem anexou e quando) dos anexos do processo — o
// `arquivos` do processo e o dos textos, já reunidos em `subrecursos.anexos`.
export function montarTabelaAnexadosProcesso(p) {
  return montarTabelaHistoricoAnexos(subrecurso(p, 'anexos'))
}

export function numeroProcesso(p) {
  if (p.numeroProcesso == null) return p.id != null ? `id ${p.id}` : ''
  return p.exercicio ? `${p.numeroProcesso}/${p.exercicio}` : String(p.numeroProcesso)
}

// Descrição do documento — "processo 45/2026", mesmo padrão de
// tituloContrato ("contrato 12/2026"). Título dentro do PDF e base do nome do
// arquivo.
export function tituloProcesso(p) {
  const numero = numeroProcesso(p)
  return numero ? `processo ${numero}` : 'processo'
}

export function subrecurso(p, chave) {
  const lista = p && p.subrecursos && p.subrecursos[chave]
  return Array.isArray(lista) ? lista : []
}

// Chaves já mostradas nos campos principais, ou internas da extensão — não se
// repetem na lista "demais campos".
const CHAVES_PRINCIPAIS = new Set([
  'id',
  'numeroProcesso',
  'situacao',
  'situacaoDesc',
  'tipoObjeto',
  'objeto',
  'dataProcesso',
  'valorTotalItens',
  'quantidadeItens',
  'arquivos',
  'exercicio',
  'entidadeToken',
  'subrecursos',
  // Forma de contratação (modalidade, fundamento, comissão, autoridade…) sai no
  // relatório próprio (montarDocumentoFormaContratacao), não no do processo.
  'contratacao',
  'formaJulgamento',
  // "Dados adicionais": blocos próprios (montarDadosAdicionaisProcesso).
  'camposAdicionais',
])

// Listas do processo que o relatório já mostra em tabelas próprias (itens,
// lotes) ou que vêm vazias na maioria dos processos: com valor vazio saem como
// "--" logo acima da tabela de itens e dão a impressão de que não há itens.
// Preenchidas continuam aparecendo. Chaves já normalizadas (normalizarChave).
const CHAVES_OCULTAS_SE_VAZIAS = new Set(['itens', 'lotes', 'solicitacoes', 'contratacoesvinculadas', 'organogramasautorizados'])

function valorVazio(valor) {
  return valor == null || valor === '' || (Array.isArray(valor) && !valor.length)
}

// Rótulos que a tela do Compras usa (formulário "Editando processo
// administrativo") para campos cujo nome na API é diferente.
const ROTULOS_PROCESSO = {
  formaPagamento: 'Condição de pagamento',
  prazoEntrega: 'Prazo de entrega',
  localEntrega: 'Local de entrega',
  regimeExecucao: 'Regime de execução',
  formaJulgamento: 'Forma de julgamento',
  orcamentoSigiloso: 'Orçamento sigiloso',
  previsaoSubcontratacao: 'Previsão de subcontratação',
  controleSaldo: 'Controlar saldo por',
  controleSaldoDesc: 'Controlar saldo por (descrição)',
}

// Rótulos da tela "Forma de contratação" para campos do `contratacao` cujo
// nome na API é diferente.
const ROTULOS_CONTRATACAO = {
  dataInicioRecebimentoEnvelope: 'Recebimento dos envelopes — início',
  dataFinalRecebimentoEnvelope: 'Recebimento dos envelopes — fim',
  dataAberturaEnvelope: 'Abertura dos envelopes',
  dtFormaContratacao: 'Data da forma de contratação',
  percentCotaReservada: 'Percentual de cota reservada',
}

// Tipo de objeto (tela: "Compras e Serviços"): objeto com descrição ou enum em
// texto (ex.: COMPRAS_SERVICOS), que vira palavras.
function descricaoTipoObjeto(tipoObjeto) {
  if (tipoObjeto == null || tipoObjeto === '') return ''
  if (typeof tipoObjeto === 'object') {
    return String(tipoObjeto.tipoDescricao || tipoObjeto.descricao || tipoObjeto.nome || tipoObjeto.tipo || '')
  }
  return textoDeEnum(tipoObjeto)
}

// Enum em texto (`PROCESSO_HOMOLOGADO`) vira palavras ("Processo homologado").
function textoDeEnum(valor) {
  const texto = String(valor).replace(/_/g, ' ').toLowerCase()
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

export function montarCamposProcesso(p) {
  const principais = [
    { label: 'Número/Ano', valor: numeroProcesso(p) },
    { label: 'Situação', valor: p.situacaoDesc || p.situacao || '' },
    { label: 'Tipo de objeto', valor: descricaoTipoObjeto(p.tipoObjeto) },
    { label: 'Objeto', valor: p.objeto || '' },
    { label: 'Data do processo', valor: formatarData(p.dataProcesso) },
    { label: 'Valor total dos itens (R$)', valor: formatarValor(p.valorTotalItens) },
    { label: 'Quantidade de itens', valor: p.quantidadeItens ?? subrecurso(p, 'itens').length },
  ]
  // Demais campos que a API devolveu (pedido do usuário no Contratos: "todas
  // as informações") — depois dos principais, na ordem em que vierem.
  const demais = Object.entries(p)
    .filter(([chave]) => !CHAVES_PRINCIPAIS.has(chave))
    .filter(([chave, valor]) => !(CHAVES_OCULTAS_SE_VAZIAS.has(normalizarChave(chave)) && valorVazio(valor)))
    .map(([chave, valor]) => ({ label: ROTULOS_PROCESSO[chave] || formatarChave(chave), valor: valorProcesso(chave, valor, p) }))
  return [...principais, ...demais]
}

// Colunas preferidas (nesta ordem) quando o sub-recurso as tiver — o catálogo
// real não foi mapeado, então é só uma heurística pra escolher o que mostrar
// na tabela do PDF; o Excel traz todas as colunas.
const COLUNAS_PREFERIDAS = [
  'numero',
  'numeroItem',
  'item',
  'ordem',
  'sequencia',
  'descricao',
  'material',
  'especificacao',
  'nome',
  'pessoa',
  'fornecedor',
  'unidade',
  'unidadeMedida',
  'quantidade',
  'qtdItem',
  'valorUnitario',
  'valorTotal',
  'valor',
  'situacao',
  'situacaoDesc',
]

const MAX_COLUNAS_TABELA = 8

function ehChaveInterna(chave) {
  return chave === 'id' || /Id$/.test(chave) || chave === 'arquivos'
}

function ehChaveMonetaria(chave) {
  return /^(valor|vl|preco)/i.test(chave)
}

// A tela de itens mostra unidade, valor unitário e valor total, mas na API esses
// dados vêm dentro de objetos aninhados (`especificacao.unidadeMedida`,
// `configuracao.valorUnitario`) — formato visto no item do processo 246/2026
// (2026-10-29). Sobe cada um para uma chave própria (sem sobrescrever uma que
// já exista), pra virar coluna da tabela.
function completarItemDaTela(raw) {
  if (!raw || typeof raw !== 'object') return raw
  const completo = { ...raw }
  const unidade = (raw.especificacao && raw.especificacao.unidadeMedida) || raw.unidadeMedida
  if (completo.unidade == null && unidade != null) completo.unidade = unidade
  const configuracao = raw.configuracao && typeof raw.configuracao === 'object' ? raw.configuracao : {}
  if (completo.valorUnitario == null && configuracao.valorUnitario != null) completo.valorUnitario = configuracao.valorUnitario
  if (completo.valorTotal == null) {
    const total = raw.total != null ? raw.total : configuracao.valorTotal
    if (total != null) completo.valorTotal = total
  }
  return completo
}

// Tabela com até MAX_COLUNAS_TABELA colunas escolhidas pelos dados presentes
// (preferidas primeiro, depois as demais na ordem em que aparecem).
// `omitidas` diz quantas colunas ficaram de fora, pro PDF avisar que o Excel
// tem o resto. `p` é o processo dono dos registros (ver valorProcesso).
export function montarTabelaGenerica(registrosOriginais, excluir = [], p = null) {
  if (!Array.isArray(registrosOriginais) || !registrosOriginais.length) return { colunas: [], linhas: [], omitidas: 0 }
  const registros = registrosOriginais.map(completarItemDaTela)

  const presentes = []
  for (const raw of registros) {
    for (const chave of Object.keys(raw || {})) {
      if (!ehChaveInterna(chave) && !chaveExcluida(chave, excluir) && !presentes.includes(chave)) presentes.push(chave)
    }
  }

  const preferidas = COLUNAS_PREFERIDAS.filter((c) => presentes.includes(c))
  // Depois das preferidas, o que a tela de itens mostra (unidade, valores,
  // situação) vem antes dos campos técnicos, que no processo 246/2026 tomaram
  // as 8 colunas e deixaram valor unitário/total de fora.
  const daTela = presentes.filter((c) => !preferidas.includes(c) && /^(unidade|valor|vl|preco|total|situacao)/i.test(c))
  const restantes = presentes.filter((c) => !preferidas.includes(c) && !daTela.includes(c))
  // `situacaoLances` e `situacaoLancesDesc` (código e texto) viravam duas
  // colunas iguais; fica só a descrição. O Excel mantém as duas.
  const ordenadas = [...preferidas, ...daTela, ...restantes].filter((c) => !presentes.includes(`${c}Desc`))
  const escolhidas = ordenadas.slice(0, MAX_COLUNAS_TABELA)

  return {
    colunas: escolhidas.map(formatarChave),
    linhas: registros.map((raw) =>
      escolhidas.map((chave) => {
        const valor = raw ? raw[chave] : undefined
        return ehChaveMonetaria(chave) && valor != null && !Number.isNaN(Number(valor)) ? formatarValor(valor) : valorProcesso(chave, valor, p)
      }),
    ),
    omitidas: ordenadas.length - escolhidas.length,
  }
}

function camposDe(raw, p, ocultar = []) {
  return Object.entries(raw || {})
    .filter(([chave]) => !ocultar.includes(chave))
    .map(([chave, valor]) => ({ label: formatarChave(chave), valor: valorProcesso(chave, valor, p) }))
}

// Proposta de um participante (`participantes/{id}/propostas/itens`): é uma
// linha por item, com o processo, o participante e o item repetidos por dentro
// (centenas de caracteres de JSON). A tela mostra item, unidade, quantidade,
// valores, classificação ("1º") e situação ("Venceu"), então esses saem em
// campos próprios (formato visto no processo 246/2026, 2026-10-29) e os
// objetos aninhados repetidos ficam de fora; o resto segue como veio.
const CHAVES_PROPOSTA_ANINHADAS = ['classificacao', 'item', 'participante', 'processoAdministrativo', 'participanteId', 'participanteNome']

function camposProposta(proposta, p) {
  const classificacao = proposta.classificacao && typeof proposta.classificacao === 'object' ? proposta.classificacao : {}
  const item = proposta.item && typeof proposta.item === 'object' ? proposta.item : {}
  const itemParticipante = classificacao.itemParticipante && typeof classificacao.itemParticipante === 'object' ? classificacao.itemParticipante : {}
  const itemDoProcesso = item.numero != null ? item : itemParticipante.item || {}
  const material = itemDoProcesso.material || {}
  const especificacao = itemDoProcesso.especificacao || {}
  const descricaoItem = material.descricao || especificacao.nome || ''
  const unidade = especificacao.unidadeMedida || itemDoProcesso.unidadeMedida
  const situacao = classificacao.situacaoDesc || proposta.situacaoDesc || proposta.situacao || ''
  const dados = [
    { label: 'Item', valor: [itemDoProcesso.numero, descricaoItem].filter((v) => v != null && v !== '').join(' - ') },
    { label: 'Unidade', valor: unidade ? valorProcesso('unidade', unidade, p) : '' },
    { label: 'Quantidade', valor: proposta.quantidade ?? itemDoProcesso.quantidade ?? '' },
    { label: 'Valor unitário (R$)', valor: formatarValor(proposta.valorUnitarioPercentual ?? classificacao.valor) },
    { label: 'Valor total (R$)', valor: formatarValor(proposta.valorTotal) },
    { label: 'Classificação', valor: classificacao.colocacao != null ? `${classificacao.colocacao}º` : '' },
    { label: 'Situação', valor: situacao },
    { label: 'Tipo de participação', valor: itemDoProcesso.tipoParticipacao || '' },
  ]
  const usadas = new Set(['quantidade', 'valorUnitarioPercentual', 'valorTotal', 'situacao', 'situacaoDesc', ...CHAVES_PROPOSTA_ANINHADAS])
  const demais = camposDe(proposta, p, [...usadas]).filter((campo) => campo.valor !== '')
  return [...dados, ...demais]
}

function nomeParticipante(raw) {
  const r = raw || {}
  const pessoa = r.pessoa || r.fornecedor || {}
  return String(pessoa.nome || r.nome || r.razaoSocial || pessoa.razaoSocial || '')
}

// Documento só com os participantes do processo: um bloco por participante
// (todos os campos) seguido de um bloco por proposta dele — as propostas vêm
// de `subrecursos.propostas`, marcadas com `participanteId` pelo service worker
// (ver buscarPropostasParticipantes). Sem participantes, `blocos` vem vazio e o
// documento avisa.
export function montarDocumentoParticipantes(p) {
  const documentos = montarDocumentosParticipantesIndividuais(p)
  return {
    chave: 'participantes',
    titulo: `participantes do ${tituloProcesso(p)}`,
    vazio: MENSAGEM_SEM_PARTICIPANTES,
    blocos: documentos.flatMap((documento) => documento.blocos),
  }
}

// Pasta própria no zip do processo (pedido do usuário, 2026-10-29): um PDF
// por participante, agrupados em "Participantes".
export const PASTA_PARTICIPANTES = 'Participantes'

// Um documento por participante: o bloco dele (todos os campos) seguido de um
// bloco por proposta dele. Vazio sem participantes.
export function montarDocumentosParticipantesIndividuais(p) {
  const participantes = subrecurso(p, 'participantes')
  const propostas = subrecurso(p, 'propostas')
  const base = tituloProcesso(p)

  return participantes.map((raw, index) => {
    const nome = nomeParticipante(raw)
    const rotulo = nome ? `participante ${index + 1} — ${nome}` : `participante ${index + 1}`
    const blocos = [{ titulo: rotulo, campos: camposDe(raw, p) }]

    const dele = propostas.filter((proposta) => raw && proposta.participanteId === raw.id)
    if (!dele.length) {
      blocos.push({ titulo: `proposta do participante ${index + 1}`, campos: [{ label: 'Proposta', valor: 'Nenhuma proposta encontrada' }] })
    }
    dele.forEach((proposta, i) => {
      const sufixo = dele.length > 1 ? ` (${i + 1}/${dele.length})` : ''
      blocos.push({
        titulo: `proposta do participante ${index + 1}${sufixo}`,
        campos: camposProposta(proposta, p),
      })
    })

    return {
      chave: 'participante',
      titulo: `${rotulo} do ${base}`,
      blocos,
      blocosParticipante: blocos.slice(0, 1),
      propostas: montarTabelaPropostas(dele, p),
    }
  })
}

// Propostas do participante em lista (uma linha por item, como as tabelas de
// itens dos outros relatórios): colunas = campos de camposProposta, na ordem em
// que aparecem, até MAX_COLUNAS_TABELA.
function montarTabelaPropostas(propostas, p) {
  const campos = propostas.map((proposta) => camposProposta(proposta, p))
  const colunas = []
  for (const lista of campos) {
    for (const { label } of lista) if (!colunas.includes(label)) colunas.push(label)
  }
  const escolhidas = colunas.slice(0, MAX_COLUNAS_TABELA)
  return {
    colunas: escolhidas,
    linhas: campos.map((lista) =>
      escolhidas.map((label) => {
        const campo = lista.find((c) => c.label === label)
        return campo && campo.valor != null ? String(campo.valor) : ''
      }),
    ),
    omitidas: colunas.length - escolhidas.length,
  }
}

// Um documento por sub-recurso em `SUBRECURSOS_EM_DOCUMENTO` que tenha
// registros: cada registro vira um bloco com TODOS os campos que a API
// devolveu. Devolve [{ titulo, blocos: [{ titulo, campos }] }]. O primeiro é o
// dos participantes (com as propostas), quando houver.
export function montarDocumentosSubrecursos(p) {
  const base = tituloProcesso(p)
  const participantes = montarDocumentoParticipantes(p)
  const classificacao = montarDocumentoClassificacao(p)
  const demais = montarDocumentosDemais(p, base)
  const formaContratacao = montarDocumentoFormaContratacao(p)
  return [formaContratacao, participantes, classificacao, ...demais].filter(Boolean)
}

function textoSimNao(valor) {
  return typeof valor === 'boolean' ? (valor ? 'Sim' : 'Não') : valor
}

// Dados de uma pessoa da tela "Forma de contratação" (autoridade ou membro da
// comissão), formato visto em /contratacao (2026-10-30): responsavel.pessoa
// { nome, cpfCnpj }, matricula, cargo { nome }, atribuicaoDesc.
function detalhePessoaFormaContratacao(o) {
  if (!o || typeof o !== 'object') return ''
  const responsavel = o.responsavel && typeof o.responsavel === 'object' ? o.responsavel : o
  const pessoa = responsavel.pessoa && typeof responsavel.pessoa === 'object' ? responsavel.pessoa : {}
  const nome = pessoa.nome || o.nome || ''
  if (!nome) return ''
  const cpf = formatarCpfCnpj(pessoa.cpfCnpj || pessoa.cpf)
  return [
    nome,
    o.atribuicaoDesc,
    cpf && `CPF/CNPJ: ${cpf}`,
    responsavel.matricula && `Matrícula: ${responsavel.matricula}`,
    rotuloCadastro(responsavel.cargo) && `Cargo: ${rotuloCadastro(responsavel.cargo)}`,
  ]
    .filter(Boolean)
    .join(' — ')
}

// Relatório próprio da forma de contratação ("forma de contratação processo adm
// 7/2026"): os dados que a tela "Forma de contratação" mostra, na ordem da tela,
// e depois TODOS os demais campos do GET `contratacao` (inclusive os vazios),
// pra nada se perder; autoridade e comissão julgadora ganham blocos com o
// detalhe de cada pessoa e do ato de designação.
function montarDocumentoFormaContratacao(p) {
  const c = p.contratacao && typeof p.contratacao === 'object' ? p.contratacao : {}
  const numeroLicitacao =
    c.numeroSequencial != null ? (c.anoSequencial != null ? `${c.numeroSequencial}/${c.anoSequencial}` : String(c.numeroSequencial)) : ''
  const formaJulgamento = p.formaJulgamento || c.formaJulgamentoProcesso
  const comissao = c.membroComissao && typeof c.membroComissao === 'object' ? c.membroComissao : {}
  const dadosComissao = comissao.comissaoLicitacao && typeof comissao.comissaoLicitacao === 'object' ? comissao.comissaoLicitacao : {}
  const ato = dadosComissao.ato && typeof dadosComissao.ato === 'object' ? dadosComissao.ato : {}

  const mapeadas = [
    ['Modalidade', rotuloCadastro(c.modalidade)],
    ['Sigla da modalidade', c.modalidade && typeof c.modalidade === 'object' ? c.modalidade.sigla : ''],
    ['Número da licitação', numeroLicitacao],
    ['Forma de contratação (tipo)', c.formaContratacaoDesc || c.formaContratacao],
    ['Fundamento legal', c.fundamentacaoLegal ? valorProcesso('fundamentacaoLegal', c.fundamentacaoLegal, p) : ''],
    ['Registro de preço', textoSimNao(c.registroPreco)],
    ['Forma de julgamento', formaJulgamento ? valorProcesso('formaJulgamento', formaJulgamento, p) : ''],
    ['Modo de disputa', c.modoDisputa],
    ['Número da chamada pública', c.numeroChamadaPublica],
    ['Data da autorização', c.dataAutorizacaoAdesaoAtaRegPreco ? valorProcesso('dataAutorizacaoAdesaoAtaRegPreco', c.dataAutorizacaoAdesaoAtaRegPreco, p) : ''],
    ['Autoridade competente', c.responsavel ? valorProcesso('autoridadeCompetente', c.responsavel, p) : ''],
    ['Comissão julgadora', c.membroComissao ? valorProcesso('membroComissao', c.membroComissao, p) : ''],
  ]
  const tratadas = new Set([
    'id',
    'entidade',
    'processoAdministrativo',
    'modalidade',
    'formaContratacao',
    'formaContratacaoDesc',
    'numeroSequencial',
    'anoSequencial',
    'fundamentacaoLegal',
    'registroPreco',
    'formaJulgamentoProcesso',
    'modoDisputa',
    'numeroChamadaPublica',
    'dataAutorizacaoAdesaoAtaRegPreco',
    'responsavel',
    'membroComissao',
  ])
  const campos = mapeadas.map(([label, valor]) => ({ label, valor: valor == null ? '' : valor }))
  for (const [chave, valor] of Object.entries(c)) {
    if (tratadas.has(chave)) continue
    campos.push({
      label: ROTULOS_CONTRATACAO[chave] || formatarChave(chave),
      valor: valor == null ? '' : typeof valor === 'boolean' ? textoSimNao(valor) : valorProcesso(chave, valor, p),
    })
  }

  const blocos = [{ titulo: 'forma de contratação', campos }]

  const autoridade = detalhePessoaFormaContratacao(c.responsavel)
  if (autoridade) {
    const r = c.responsavel
    blocos.push({
      titulo: 'autoridade competente',
      campos: [
        { label: 'Autoridade', valor: autoridade },
        { label: 'Tipo de pessoa', valor: r.tipo || (r.pessoa && r.pessoa.tipoPessoa) || '' },
        { label: 'Responsável interno', valor: r.responsavelInterno == null ? '' : textoSimNao(r.responsavelInterno) },
        { label: 'Ativo', valor: r.ativo == null ? '' : textoSimNao(r.ativo) },
      ].filter((campo) => campo.valor !== ''),
    })
  }

  if (c.membroComissao) {
    const membros = Array.isArray(dadosComissao.membros) ? dadosComissao.membros : []
    blocos.push({
      titulo: 'comissão julgadora',
      campos: [
        { label: 'Número da comissão', valor: dadosComissao.numero ?? '' },
        { label: 'Finalidade', valor: dadosComissao.finalidade || '' },
        { label: 'Tipo da comissão', valor: dadosComissao.tipoComissaoLicitacaoDesc || dadosComissao.tipoComissaoLicitacao || '' },
        { label: 'Data de expiração', valor: dadosComissao.dataExpiracao ? formatarData(dadosComissao.dataExpiracao) : '' },
        { label: 'Data de exoneração', valor: dadosComissao.dataExoneracao ? formatarData(dadosComissao.dataExoneracao) : '' },
        { label: 'Ato — número', valor: ato.numeroAto || '' },
        { label: 'Ato — ementa', valor: ato.ementa || '' },
        { label: 'Ato — data de publicação', valor: ato.dataPublicacao ? formatarData(ato.dataPublicacao) : '' },
        { label: 'Ato — data de vigência', valor: ato.dataVigorar ? formatarData(ato.dataVigorar) : '' },
        { label: 'Membro responsável', valor: detalhePessoaFormaContratacao(comissao) },
        ...membros.map((m, i) => ({ label: `Membro ${i + 1}`, valor: detalhePessoaFormaContratacao(m) })),
      ].filter((campo) => campo.valor !== '' && campo.valor != null),
    })
  }

  return {
    chave: 'formacontratacao',
    titulo: `forma de contratação processo adm ${numeroProcesso(p)}`,
    // Nome do arquivo (sem extensão), quando difere do título.
    arquivo: `forma de contratação proc adm ${numeroProcesso(p)}`,
    blocos,
  }
}

function montarDocumentosDemais(p, base) {
  return SUBRECURSOS_EM_DOCUMENTO.map((definicao) => ({ ...definicao, registros: subrecurso(p, definicao.chave) }))
    .filter(({ registros, vazio }) => registros.length || vazio)
    .map(({ chave, registros, rotulo, singular, vazio, ocultar }) => ({
      chave,
      titulo: `${rotulo} do ${base}`,
      vazio,
      tabelaHistorico: chave === 'historico' ? montarTabelaHistoricoProcesso(registros, p) : null,
      blocos: [
        ...registros.map((raw, index) => {
          if (chave === 'textos') return { titulo: tituloBlocoTexto(raw, index), campos: camposTextoProcesso(raw, p) }
          if (chave === 'atassessao') return { titulo: `${singular} ${index + 1}`, campos: camposAtaSessao(raw, p) }
          if (chave === 'solicitacoescompra') return { titulo: tituloSolicitacaoCompra(raw, index), campos: camposSolicitacaoCompra(raw, p) }
          const campos = camposDe(raw, p, ocultar)
          if (chave === 'sessoesjulgamento') campos.push(...camposDetalheSessao(raw, p))
          return { titulo: `${singular} ${index + 1}`, campos }
        }),
        ...(chave === 'despesas' ? blocoResumoDespesas(registros, p) : []),
      ],
    }))
}

function tamanhoArquivo(bytes) {
  const n = Number(bytes)
  if (!n || Number.isNaN(n)) return ''
  return n >= 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`
}

// Ata da sessão de julgamento (`sessoesjulgamento/atasprocesso`, formato visto
// em 2026-10-30): sequencial, tipo da ata, texto (HTML do editor) e arquivos;
// a sessão vem aninhada com membros e andamento, que ficam de fora daqui (o
// documento de sessões os mostra).
function camposAtaSessao(raw, _p) {
  const sessao = raw && raw.sessaoJulgamento && typeof raw.sessaoJulgamento === 'object' ? raw.sessaoJulgamento : {}
  const tipoSessao = rotuloCadastro(sessao.tipoSessaoJulgamento)
  const arquivos = (Array.isArray(raw && raw.arquivos) ? raw.arquivos : [])
    .map((a) => [a.nome, tamanhoArquivo(a.tamanho)].filter(Boolean).join(' — '))
    .filter(Boolean)
    .join('; ')
  return [
    { label: 'Sequencial', valor: raw && raw.sequencial != null ? raw.sequencial : '' },
    { label: 'Tipo da ata', valor: rotuloCadastro(raw && raw.tipoAta) },
    { label: 'Sessão', valor: [sessao.numeroSessao, tipoSessao].filter((v) => v != null && v !== '').join(' - ') },
    { label: 'Situação da sessão', valor: sessao.situacaoAtualDesc || '' },
    { label: 'Texto da ata', valor: raw && raw.textoAta ? conteudoTexto(raw.textoAta) : '' },
    { label: 'Arquivos', valor: arquivos },
  ].filter((campo) => campo.valor !== '' && campo.valor != null)
}

// Membros, andamento, representantes e outros presentes da sessão de
// julgamento. A lista de sessões traz essas listas vazias; o service worker
// completa cada sessão com o GET dela (completarSessoesJulgamento). Sessão
// salva antes disso cai na sessão aninhada nas atas (`atassessao`), que só tem
// membros e andamento.
function listaPreenchida(...listas) {
  return listas.find((l) => Array.isArray(l) && l.length) || []
}

function camposDetalheSessao(sessao, p) {
  const ata = subrecurso(p, 'atassessao').find((a) => a && a.sessaoJulgamento && String(a.sessaoJulgamento.id) === String(sessao && sessao.id))
  const daAta = (ata && ata.sessaoJulgamento) || {}
  const s = sessao || {}
  const membros = listaPreenchida(s.sessaoJulgamentoMembro, daAta.sessaoJulgamentoMembro)
    .map((m) => descreverPessoa(m.comissaoLicitacaoMembro))
    .filter(Boolean)
    .join(', ')
  const andamento = listaPreenchida(s.sessaoJulgamentoAndamento, daAta.sessaoJulgamentoAndamento)
    .map((a) => [valorProcesso('dataHoraAndamento', a.dataHoraAndamento, p), a.situacaoAndamentoDesc || a.situacao].filter(Boolean).join(' - '))
    .filter(Boolean)
    .join('; ')
  // Aba "Representantes": participante e o representante legal dele.
  const representantes = listaPreenchida(s.sessaoJulgamentoParticipante, daAta.sessaoJulgamentoParticipante)
    .map((r) => {
      const participante = nomeParticipante(r.participante)
      const cpf = formatarCpfCnpj(r.cpfRepresentanteLegal)
      const representante = r.representanteLegal ? `representante: ${r.representanteLegal}${cpf ? ` (CPF ${cpf})` : ''}` : ''
      return [participante, representante].filter(Boolean).join(' — ')
    })
    .filter(Boolean)
    .join('; ')
  // Aba "Outros presentes": responsavel { pessoa { nome, cpfCnpj }, cargo { nome } }.
  const outrosPresentes = listaPreenchida(s.sessaoJulgamentoOutrosPresentes, daAta.sessaoJulgamentoOutrosPresentes)
    .map((o) => {
      const responsavel = (o && (o.responsavel || o)) || {}
      const pessoa = responsavel.pessoa || responsavel
      if (!pessoa.nome) return ''
      const cpf = formatarCpfCnpj(pessoa.cpfCnpj)
      const cargo = (responsavel.cargo && responsavel.cargo.nome) || (o && o.cargo && o.cargo.nome) || ''
      return `${pessoa.nome}${cpf ? ` (CPF ${cpf})` : ''}${cargo ? ` — ${cargo}` : ''}`
    })
    .filter(Boolean)
    .join('; ')
  return [
    { label: 'Membros da sessão', valor: membros },
    { label: 'Andamento da sessão', valor: andamento },
    { label: 'Representantes', valor: representantes },
    { label: 'Outros presentes', valor: outrosPresentes },
  ].filter((campo) => campo.valor)
}

// Rodapé da tela "Despesas": saldo remanescente (soma do valor estimado das
// despesas), total estimado dos itens e a diferença entre os dois.
function blocoResumoDespesas(despesas, p) {
  const soma = despesas.reduce((total, d) => total + (Number(d && d.valorEstimado) || 0), 0)
  const totalItens = Number(p && p.valorTotalItens)
  if (!despesas.length || Number.isNaN(totalItens)) return []
  return [
    {
      titulo: 'resumo das despesas',
      campos: [
        { label: 'Saldo remanescente', valor: `R$ ${formatarValor(soma)}` },
        { label: 'Total estimado dos itens', valor: `R$ ${formatarValor(totalItens)}` },
        { label: 'Diferença', valor: `R$ ${formatarValor(soma - totalItens)}` },
      ],
    },
  ]
}

// Atas de registro de preço — pasta própria no zip do processo (pedido do
// usuário, 2026-10-22): "Atas de Registro de Preço", com uma subpasta por ata
// contendo o PDF dela e a pasta com os anexos dela.
export const PASTA_ATAS_REGISTRO_PRECO = 'Atas de Registro de Preço'

export const MENSAGEM_SEM_ATAS = 'Nenhuma ata de registro de preço cadastrada para este processo'

function valorAfirmativo(valor) {
  if (valor === true) return true
  if (valor && typeof valor === 'object') return valorAfirmativo(valor.valor ?? valor.descricao ?? valor.value)
  return typeof valor === 'string' && /^(s|sim|true)$/i.test(valor.trim())
}

// O processo foi habilitado como registro de preço? O nome do campo no Compras
// não foi mapeado, então vale qualquer campo do processo (ou da `contratacao`
// dele) cujo nome contenha "registro de preço" (`registroPreco`,
// `sistemaRegistroPreco`…) ou seja `srp`, com valor afirmativo. Ter atas no
// sub-recurso `atasregistropreco` também conta — só existe ata em processo de
// registro de preço.
export function ehRegistroPreco(p) {
  if (subrecurso(p, 'atas').length) return true
  return [p, p && p.contratacao].some(
    (obj) =>
      obj &&
      typeof obj === 'object' &&
      Object.entries(obj).some(([chave, valor]) => {
        const n = normalizarChave(chave)
        return (n.includes('registropreco') || n === 'srp') && valorAfirmativo(valor)
      }),
  )
}

// Número da ata pros nomes de pasta/arquivo — o catálogo das atas não foi
// mapeado, então tenta os nomes usuais do Betha; sem nenhum, a ordem dela.
export function numeroAta(raw, index) {
  const r = raw || {}
  const numero = r.numeroAta ?? r.numero ?? r.numeroTermo ?? r.sequencial
  if (numero == null || numero === '') return String(index + 1)
  const ano = r.anoAta ?? r.ano ?? r.exercicio
  return ano != null && ano !== '' && !String(numero).includes('/') ? `${numero}/${ano}` : String(numero)
}

// Quantidade com até 3 casas, sem zeros à direita ("6.295", "1.070,5").
function formatarQuantidade(v) {
  const n = Number(v)
  if (v == null || v === '' || Number.isNaN(n)) return ''
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 3 })
}

// Itens da ata (`atasregistropreco/{id}/itens`), no formato visto em
// 2026-10-30: o número do item e a unidade ficam aninhados
// (`processoAdministrativoItemGerado.numero`, `material.unidadeCompra.simbolo`)
// e o saldo/contratado no próprio item. Colunas da tela "Itens" da ata, mais o
// contratado e o saldo — a tabela genérica deixava de fora o número e a unidade.
export function montarTabelaItensAta(itens) {
  if (!Array.isArray(itens) || !itens.length) return { colunas: [], linhas: [], omitidas: 0 }
  const numeroDe = (it) => (it && it.processoAdministrativoItemGerado && it.processoAdministrativoItemGerado.numero) ?? ''
  const ordenados = [...itens].sort((a, b) => Number(numeroDe(a)) - Number(numeroDe(b)))
  const texto = (v) => (v == null ? '' : String(v))
  return {
    colunas: ['Item', 'Material', 'Marca', 'Unidade', 'Quantidade', 'Valor unitário (R$)', 'Valor total (R$)', 'Qtd. contratada', 'Saldo (qtd.)', 'Situação'],
    linhas: ordenados.map((it) => {
      const material = it.material && typeof it.material === 'object' ? it.material : {}
      const unidade = material.unidadeCompra && typeof material.unidadeCompra === 'object' ? material.unidadeCompra.simbolo : ''
      // "63013517 - PLACA DE…", como na edição do item da ata.
      const descricao = material.descricao || (it.materialEspecificacao && it.materialEspecificacao.nome)
      return [
        texto(numeroDe(it)),
        [material.codigoMaterial, descricao].filter((v) => v != null && v !== '').join(' - '),
        texto(it.descricaoMarca),
        texto(unidade),
        formatarQuantidade(it.quantidade),
        formatarValor(it.valorUnitario),
        formatarValor(it.valorTotal),
        formatarQuantidade(it.quantidadeContratada),
        formatarQuantidade(it.valorSaldo),
        texto(it.situacaoDesc || it.situacao),
      ]
    }),
    omitidas: 0,
  }
}

// Uma linha por item x entidade participante (`entidadesParticipantes`, montado
// pelo service worker em completarAtasProcesso): a aba "Entidades" da edição
// do item da ata.
function montarTabelaEntidadesItensAta(itens) {
  const numeroDe = (it) => (it && it.processoAdministrativoItemGerado && it.processoAdministrativoItemGerado.numero) ?? ''
  const ordenados = [...(Array.isArray(itens) ? itens : [])].sort((a, b) => Number(numeroDe(a)) - Number(numeroDe(b)))
  const linhas = ordenados.flatMap((it) =>
    (Array.isArray(it && it.entidadesParticipantes) ? it.entidadesParticipantes : []).map((e) => [
      String(numeroDe(it)),
      String(e.entidade || ''),
      formatarQuantidade(e.quantidade),
      formatarQuantidade(e.quantidadeUtilizada),
      formatarQuantidade(e.quantidadeCanceladaRevogada),
      formatarQuantidade(e.quantidadeTransferida),
      formatarQuantidade(e.saldo),
    ]),
  )
  return {
    colunas: ['Item', 'Entidade', 'Quantidade', 'Qtd. utilizada', 'Qtd. cancelada/revogada', 'Qtd. transferida', 'Saldo (qtd.)'],
    linhas,
    omitidas: 0,
  }
}

// Primeiro valor da chave em qualquer nível do objeto (até 4 níveis). Os itens
// da ocorrência não têm formato confirmado (o item da ata pode vir aninhado em
// `itemAta`, `item` etc.), então procura em vez de assumir o caminho.
function acharChave(obj, chaves, prof = 0) {
  if (!obj || typeof obj !== 'object' || prof > 4) return undefined
  for (const k of chaves) if (obj[k] != null && obj[k] !== '' && typeof obj[k] !== 'object') return obj[k]
  for (const v of Object.values(obj)) {
    const r = Array.isArray(v) ? undefined : acharChave(v, chaves, prof + 1)
    if (r !== undefined) return r
  }
  return undefined
}

// Cópia da lista em ordem crescente do número devolvido por `numeroDe`; quem
// não tem número válido vai pro fim, na ordem original.
function ordenarPorNumero(lista, numeroDe) {
  const numero = (x) => {
    const v = numeroDe(x)
    const n = v == null || v === '' ? NaN : Number(v)
    return Number.isNaN(n) ? Infinity : n
  }
  return lista
    .map((x, i) => ({ x, n: numero(x), i }))
    .sort((a, b) => (a.n === b.n ? a.i - b.i : a.n < b.n ? -1 : 1))
    .map((e) => e.x)
}

// Ocorrências em ordem: pelo `sequencial` quando vier; senão pela data/hora
// (`dhOcorrencia`, "2024-07-01 11:24:49" ordena como texto), sem data no fim.
function ordenarOcorrencias(ocorrencias) {
  if (ocorrencias.some((oc) => oc && oc.sequencial != null)) return ordenarPorNumero(ocorrencias, (oc) => oc && oc.sequencial)
  const quando = (oc) => (oc && oc.dhOcorrencia ? String(oc.dhOcorrencia) : '￿')
  return ocorrencias
    .map((oc, i) => ({ oc, i }))
    .sort((a, b) => quando(a.oc).localeCompare(quando(b.oc)) || a.i - b.i)
    .map((e) => e.oc)
}

// Campos da ocorrência com os nomes da tela; chave fora da lista sai com o
// nome separado em palavras (nada fica de fora).
const ROTULOS_OCORRENCIA = {
  ataRegistroPreco: 'Ata',
  responsavel: 'Responsável',
  tipoOcorrencia: 'Tipo de ocorrência',
  tipoOcorrenciaDesc: 'Tipo de ocorrência',
  tipoCancelamento: 'Tipo de cancelamento',
  tipoCancelamentoDesc: 'Tipo de cancelamento',
  situacaoSuspensao: 'Situação da suspensão',
  situacaoSuspensaoDesc: 'Situação da suspensão',
  dhOcorrencia: 'Data/hora da ocorrência',
  justificativa: 'Justificativa',
  ataRegTransferenciaDestino: 'Ata de destino da transferência',
  ataRegRecebTransferenciaOrigem: 'Ata de origem da transferência',
  ocorrenciaOrigem: 'Ocorrência de origem',
  ataRegistroPrecoNova: 'Nova ata',
  possuiOcorrenciaRenovacaoAnterior: 'Possui ocorrência de renovação anterior',
}

// `itensOcorrencia` (tabela própria) e `camposAdicionais` (bloco próprio) ficam de fora.
const CHAVES_FORA_OCORRENCIA = ['itensOcorrencia', 'itens', 'itensAta', 'camposAdicionais']

// Código com descrição ao lado (`tipoCancelamento` + `tipoCancelamentoDesc`):
// a tela mostra só a descrição, então o código sai; sem descrição, fica.
function camposOcorrencia(oc, p) {
  const registro = oc || {}
  return Object.entries(registro)
    .filter(([chave]) => !CHAVES_FORA_OCORRENCIA.includes(chave))
    .filter(([chave]) => registro[`${chave}Desc`] == null || registro[`${chave}Desc`] === '')
    .map(([chave, valor]) => ({ label: ROTULOS_OCORRENCIA[chave] || formatarChave(chave), valor: valorProcesso(chave, valor, p) }))
}

// Quantidades/valores da raiz do item da ocorrência (o que a ocorrência mexeu
// no item). Coluna só sai quando algum item tem valor diferente de zero; chave
// fora desta lista sai com o nome separado em palavras (nada fica de fora).
const COLUNAS_QTD_OCORRENCIA = {
  quantidadeValorTransferido: 'Qtd. transferida',
  quantidadeValorRecebidoTransf: 'Qtd. recebida por transferência',
  saldoCancelarRevogar: 'Saldo a cancelar/revogar',
  quantidadeCanceladaRevogada: 'Qtd. cancelada/revogada',
  valorCanceladoRevogado: 'Valor cancelado/revogado (R$)',
  valorTotal: 'Valor total (R$)',
  quantidadeContratada: 'Qtd. contratada',
  valorContratado: 'Valor contratado (R$)',
  valorSaldo: 'Saldo (qtd.)',
  quantidadeDevolvidaSupressao: 'Qtd. devolvida (supressão)',
  quantidadeRenovadaTransferida: 'Qtd. renovada/transferida',
}

function valorUnitarioAta(v) {
  const n = Number(v)
  if (v == null || v === '' || Number.isNaN(n)) return ''
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })
}

function montarTabelaItensOcorrenciaComItemAta(itens) {
  const itemAta = (it) => (it && it.ataRegistroPrecoItem && typeof it.ataRegistroPrecoItem === 'object' ? it.ataRegistroPrecoItem : {})
  const numeroDe = (it) => {
    const gerado = itemAta(it).processoAdministrativoItemGerado
    return gerado && typeof gerado === 'object' ? gerado.numero : undefined
  }
  const ordenados = ordenarPorNumero(itens, numeroDe)
  const chaves = []
  for (const it of ordenados) {
    for (const [chave, valor] of Object.entries(it || {})) {
      if (chave === 'id' || typeof valor !== 'number' || valor === 0 || chaves.includes(chave)) continue
      chaves.push(chave)
    }
  }
  const conhecidas = Object.keys(COLUNAS_QTD_OCORRENCIA)
  chaves.sort((a, b) => (conhecidas.includes(a) ? conhecidas.indexOf(a) : 99) - (conhecidas.includes(b) ? conhecidas.indexOf(b) : 99))
  const texto = (v) => (v == null ? '' : String(v))
  const materialDe = (it) => {
    const item = itemAta(it)
    return item.material && typeof item.material === 'object' ? item.material : {}
  }
  const unidadeDe = (it) => {
    const material = materialDe(it)
    return material.unidadeCompra && typeof material.unidadeCompra === 'object' ? texto(material.unidadeCompra.simbolo) : ''
  }
  // A unidade nem sempre vem no item da ocorrência (só o id da unidade, sem o
  // símbolo): sem nenhuma, a coluna sai.
  const comUnidade = ordenados.some((it) => unidadeDe(it) !== '')
  return {
    colunas: [
      'Item',
      'Material',
      'Marca',
      ...(comUnidade ? ['Unidade'] : []),
      'Qtd. na ata',
      'Valor unitário (R$)',
      ...chaves.map((c) => COLUNAS_QTD_OCORRENCIA[c] || formatarChave(c)),
    ],
    linhas: ordenados.map((it) => {
      const item = itemAta(it)
      const material = materialDe(it)
      const descricao = material.descricao || (item.materialEspecificacao && item.materialEspecificacao.nome)
      return [
        texto(numeroDe(it)),
        [material.codigoMaterial, descricao].filter((v) => v != null && v !== '').join(' - '),
        texto(item.descricaoMarca),
        ...(comUnidade ? [unidadeDe(it)] : []),
        formatarQuantidade(item.quantidade),
        // Preço unitário pode ter 3-4 casas (0,109): duas cortariam o valor da tela.
        valorUnitarioAta(item.valorUnitario),
        ...chaves.map((c) => (/^valor/i.test(c) ? formatarValor(it[c]) : formatarQuantidade(it[c]))),
      ]
    }),
    omitidas: 0,
  }
}

// Itens vinculados a uma ocorrência da ata. Colunas iguais às da ata; cada
// valor é buscado em qualquer nível do item. Se nada for resolvido em nenhum
// item, a linha traz o JSON cru para análise manual (em vez de só traços).
export function montarTabelaItensOcorrencia(itens, ocorrencia) {
  if (!Array.isArray(itens) || !itens.length) return { colunas: [], linhas: [], omitidas: 0 }
  const texto = (v) => (v == null ? '' : String(v))
  const decimais = (v, n) => {
    const num = Number(v)
    if (v == null || v === '' || Number.isNaN(num)) return ''
    return num.toLocaleString('pt-BR', { minimumFractionDigits: n, maximumFractionDigits: n })
  }
  // Ocorrência de "alteração de preços" (`tipoOcorrencia: ALTERACAO_PRECOS`;
  // o item traz `valorUnitarioAnterior`): colunas próprias, como na tela
  // "Itens da alteração de preços da ata". Formato confirmado em 2026-11-03
  // (ocorrencias/{id}/itens): preços e `valorPercentualReajuste` na raiz do
  // item; número, descrição e saldo no `ataRegistroPrecoItem` aninhado (o
  // `valorSaldo` da raiz vem sempre 0).
  const ehPreco =
    (ocorrencia && ocorrencia.tipoOcorrencia === 'ALTERACAO_PRECOS') ||
    itens.some((it) => it && (it.valorUnitarioAnterior != null || (it.ataRegistroPrecoOcorrencia && it.ataRegistroPrecoOcorrencia.tipoOcorrencia === 'ALTERACAO_PRECOS')))
  if (ehPreco) {
    const linhasPreco = itens.map((it) => {
      const item = (it && it.ataRegistroPrecoItem) || {}
      const gerado = item.processoAdministrativoItemGerado || {}
      return [
        texto(gerado.numero),
        texto((item.material && item.material.descricao) || (item.materialEspecificacao && item.materialEspecificacao.descricao)),
        decimais(item.valorSaldo, 3),
        decimais(it.valorUnitarioAnterior, 4),
        decimais(it.valorUnitarioNovo, 4),
        decimais(it.valorPercentualReajuste, 2),
      ]
    })
    if (linhasPreco.some((l) => l.slice(2).some((c) => c !== ''))) {
      linhasPreco.sort((a, b) => Number(a[0]) - Number(b[0]))
      return {
        colunas: ['Item', 'Descrição', 'Saldo disponível', 'Valor unitário anterior (R$)', 'Valor unitário novo (R$)', 'Reajuste (%)'],
        linhas: linhasPreco,
        omitidas: 0,
      }
    }
  }
  // Demais tipos (cancelamento, transferência para outra ata, recebimento por
  // transferência…), formato confirmado ao vivo em 2026-12-15: o item da ata
  // vem aninhado em `ataRegistroPrecoItem` e as quantidades da ocorrência na
  // raiz. A busca genérica abaixo pegaria o número/saldo errados (o saldo da
  // raiz vem 0 e há `numero` de endereço no meio), por isso esse formato tem
  // colunas próprias.
  if (itens.some((it) => it && it.ataRegistroPrecoItem && typeof it.ataRegistroPrecoItem === 'object')) {
    return montarTabelaItensOcorrenciaComItemAta(itens)
  }
  const linhas = ordenarPorNumero(itens, (it) => acharChave(it, ['numeroItem', 'numero', 'item'])).map((it) => {
    const material = acharChave(it, ['descricaoMaterial', 'materialDescricao']) ?? (it && it.material && it.material.descricao)
    const linha = [
      texto(acharChave(it, ['numeroItem', 'numero', 'item'])),
      texto(material ?? acharChave(it, ['descricao', 'nome'])),
      texto(acharChave(it, ['descricaoMarca', 'marca'])),
      texto(acharChave(it, ['simbolo', 'unidade', 'unidadeCompra'])),
      formatarQuantidade(acharChave(it, ['quantidade', 'quantidadeItem', 'qtde'])),
      formatarValor(acharChave(it, ['valorUnitario'])),
      formatarValor(acharChave(it, ['valorTotal'])),
      formatarQuantidade(acharChave(it, ['quantidadeContratada'])),
      formatarQuantidade(acharChave(it, ['valorSaldo', 'saldo'])),
      texto(acharChave(it, ['situacaoDesc', 'situacao'])),
    ]
    return linha
  })
  const resolvido = linhas.some((l) => l.some((c) => c !== '' && c !== '-'))
  if (!resolvido) {
    return { colunas: ['Item (dados brutos)'], linhas: itens.map((it) => [JSON.stringify(it)]), omitidas: 0 }
  }
  return {
    colunas: ['Item', 'Material', 'Marca', 'Unidade', 'Quantidade', 'Valor unitário (R$)', 'Valor total (R$)', 'Qtd. contratada', 'Saldo (qtd.)', 'Situação'],
    linhas,
    omitidas: 0,
  }
}

// CPF/CNPJ do fornecedor da ata: a lista de atas da tela mostra "NOME (CNPJ)",
// mas o relatório só trazia o nome. O nome do campo na API não foi mapeado,
// então tenta os lugares usuais; sem nenhum, não acrescenta o campo.
function documentoFornecedor(raw) {
  const f = raw && raw.fornecedor && typeof raw.fornecedor === 'object' ? raw.fornecedor : {}
  const pessoa = f.pessoa && typeof f.pessoa === 'object' ? f.pessoa : {}
  const doc = pessoa.cpfCnpj || pessoa.cnpj || pessoa.cpf || f.cpfCnpj || f.cnpj || f.cpf || raw.cpfCnpjFornecedor || ''
  // Formato visto em `atasregistropreco` (2026-10-30): fornecedor.pessoa.cpfCnpj,
  // só dígitos ("59783143000160") — a tela mostra "59.783.143/0001-60".
  return doc ? formatarCpfCnpj(doc) : ''
}

// Campos da ata na ordem da API, com valores monetários formatados
// ("R$ 1.234,56") e o CPF/CNPJ do fornecedor logo depois dele.
// Rótulos da tela "Editando ata de registro de preço" (2026-12-14) pros campos
// da ata; os demais seguem formatarChave.
const ROTULOS_ATA = {
  numeroAta: 'Número',
  anoAta: 'Ano',
  dataAta: 'Data',
  dataAssinatura: 'Data da assinatura',
  dataInicioVigencia: 'Data de início de vigência',
  dataVencimento: 'Vencimento atual',
  dataNovoVencimento: 'Novo vencimento',
  possibilitaAdesao: 'Possibilita adesão',
  controlaSaldoOrganograma: 'Controlar saldo por organograma',
  isVigente: 'Vigente',
  possuiOcorrenciaProrragacaoQuantitativo: 'Possui ocorrência de prorrogação de quantitativo',
  situacaoDesc: 'Situação',
  situacao: 'Situação (código)',
  valorTotalItens: 'Valor total dos itens',
  quantidadeItens: 'Quantidade de itens',
  observacao: 'Observações',
  processoAdministrativo: 'N° e ano do processo',
}

function camposAta(raw, p) {
  // `ocorrenciaProrrogacaoQuantitativo` é a ocorrência de prorrogação inteira
  // (JSON cru no PDF); ela já sai no documento próprio de ocorrências da ata.
  // `camposAdicionais` sai em blocos próprios ("Dados adicionais" da ata).
  const chaves = Object.keys(raw || {}).filter(
    (k) => k !== 'itensAta' && k !== 'ocorrencias' && k !== 'camposAdicionais' && !/^ocorrenciaProrrogacao/i.test(k),
  )
  const documento = documentoFornecedor(raw)
  const doProcesso = camposDoProcessoNaAta(p).filter((c) => !chaves.some((k) => normalizarChave(k) === normalizarChave(c.label)))
  const campos = []
  chaves.forEach((chave) => {
    const valor = raw[chave]
    // Origem vem como código (`PROCESSO_HOMOLOGADO`); a tela mostra por extenso.
    const origemEnum = chave === 'origem' && typeof valor === 'string' && /^[A-Z][A-Z_]*$/.test(valor)
    const texto = origemEnum ? textoDeEnum(valor) : valorProcesso(chave, valor, p)
    const monetario = ehChaveMonetaria(chave) && valor != null && valor !== '' && !Number.isNaN(Number(valor))
    campos.push({ label: ROTULOS_ATA[chave] || formatarChave(chave), valor: monetario ? `R$ ${formatarValor(valor)}` : texto })
    if (chave === 'fornecedor' && documento) campos.push({ label: 'CPF/CNPJ do fornecedor', valor: documento })
    if (chave === 'processoAdministrativo') campos.push(...doProcesso)
  })
  if (!chaves.includes('processoAdministrativo')) campos.push(...doProcesso)
  return campos
}

// Dados do processo que a tela de edição da ata mostra ao lado do nº do processo
// (forma de contratação, nº e ano da licitação, modalidade, tipo de objeto) e
// que a ata em si não traz — vêm do processo e da `contratacao` dele
// (conferência do processo 76/2025, 2026-11-03). Campo sem valor não entra.
function camposDoProcessoNaAta(p) {
  const c = p && p.contratacao && typeof p.contratacao === 'object' ? p.contratacao : {}
  const lista = [
    { label: 'Forma de contratação', valor: c.formaContratacaoDesc || (typeof c.formaContratacao === 'string' ? textoDeEnum(c.formaContratacao) : rotuloCadastro(c.formaContratacao)) },
    { label: 'N° da licitação', valor: c.numeroSequencial },
    { label: 'Ano da licitação', valor: c.anoSequencial },
    { label: 'Modalidade', valor: rotuloCadastro(c.modalidade) },
    { label: 'Tipo de objeto', valor: descricaoTipoObjeto(p && p.tipoObjeto) },
  ]
  return lista.filter((campo) => campo.valor != null && campo.valor !== '').map((campo) => ({ label: campo.label, valor: String(campo.valor) }))
}

// Uma entrada por ata: título do PDF, campos (todos os que a API devolveu),
// tabela dos itens da ata (`itensAta`, ver completarAtasProcesso no
// service-worker.js) e os anexos (`arquivos` inline ou do GET da ata).
export function montarAtasRegistroPreco(p) {
  return subrecurso(p, 'atas').map((raw, index) => {
    const numero = numeroAta(raw, index)
    const itens = Array.isArray(raw && raw.itensAta) ? raw.itensAta : []
    return {
      numero,
      titulo: `ata ${numero} do ${tituloProcesso(p)}`,
      // Valores monetários da ata (ex.: valorTotalItens) saíam crus, sem
      // separadores nem R$ — formatados como "R$ 1.234,56".
      campos: camposAta(raw, p),
      // Aba "Dados adicionais" do cadastro da ata.
      dadosAdicionais: montarDadosAdicionais(raw && raw.camposAdicionais),
      itens: montarTabelaItensAta(itens),
      // Aba "Entidades" da edição de cada item: quantidade por entidade,
      // utilizada e saldo.
      entidadesItens: montarTabelaEntidadesItensAta(itens),
      // Ocorrências são adendos da ata: relatório próprio na pasta dela, um
      // bloco por ocorrência com todos os campos (pedido do usuário, 2026-11-03).
      // Sem nenhuma ocorrência, o documento não sai.
      // Em ordem cronológica (a API não garante a ordem), pra "ocorrência 1,
      // 2, 3…" seguir a sequência dos fatos. O registro da ocorrência não traz
      // `sequencial` (visto ao vivo em 2026-12-15): vale `dhOcorrencia`.
      ocorrencias: ordenarOcorrencias(Array.isArray(raw && raw.ocorrencias) ? raw.ocorrencias : []).map((oc, i) => ({
        titulo: oc && oc.tipoOcorrenciaDesc ? `ocorrência ${i + 1} (${oc.tipoOcorrenciaDesc})` : `ocorrência ${i + 1}`,
        campos: camposOcorrencia(oc, p),
        dadosAdicionais: montarDadosAdicionais(oc && oc.camposAdicionais),
        itens: montarTabelaItensOcorrencia(Array.isArray(oc && oc.itensOcorrencia) ? oc.itensOcorrencia : [], oc),
      })),
      tabelaAnexados: montarTabelaHistoricoAnexos(raw && raw.arquivos),
      anexos: (Array.isArray(raw && raw.arquivos) ? raw.arquivos : [])
        .map((a) => ({ ...a, origem: `Ata ${numero}` }))
        .filter((a) => a && a.id),
    }
  })
}

// Campos de um texto do processo: `conteudo` (HTML do editor) vira texto
// corrido, igual nos textos da contratação; o resto segue valorProcesso.
function camposTextoProcesso(raw, p) {
  return Object.entries(raw || {}).map(([chave, valor]) => ({
    label: formatarChave(chave),
    valor: chave === 'conteudo' ? conteudoTexto(valor) : valorProcesso(chave, valor, p),
  }))
}

