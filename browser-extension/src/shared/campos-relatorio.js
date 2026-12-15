// Lista de campos do relatório de um contrato — compartilhada entre o popup
// (pré-visualização, se um dia precisar) e a página de relatório/PDF.
// Mesmo conjunto de campos do relatório em Excel gerado pela Central de Dados
// (backend/src/routes/contratos.ts), pra manter os dois relatórios consistentes.
function formatarNumeroContrato(c) {
  if (c.numeroTermo != null) return c.ano ? `${c.numeroTermo}/${c.ano}` : String(c.numeroTermo)
  if (c.sequencial != null) return `Seq. ${c.sequencial}`
  return ''
}

// Descrição do documento do contrato — pedido do usuário: "contrato 12/2026"
// pro contrato de número de termo 12, ano 2026 (sem a palavra "relatório").
// Usada como título dentro do PDF e como base do nome do arquivo.
export function tituloContrato(c) {
  const numero = formatarNumeroContrato(c)
  return numero ? `contrato ${numero}` : 'contrato'
}

// Valores em enum do Betha (ex.: CONTRATACAO_DIRETA) como aparecem na tela
// ("Contratação direta"): troca o `_` por espaço e capitaliza a primeira letra.
// Os que têm acento na tela entram em ROTULOS_ENUM.
const ROTULOS_ENUM = {
  CONTRATACAO_DIRETA: 'Contratação direta',
  LICITACAO: 'Licitação',
  QUANTIDADE: 'Quantidade',
  VALOR: 'Valor',
  SOLICITACAO_FORNECIMENTO: 'Solicitação de fornecimento',
  ORDINARIO: 'Ordinário',
}

// Campos que vêm como código no registro e a tela mostra por extenso
// ("QUANTIDADE" -> "Quantidade", "N" -> "Não").
const CHAVES_ENUM = new Set(['origem', 'tipoEmpenho', 'tipoControleSaldo'])
const CHAVES_SIM_NAO = new Set(['referenciaAditivo'])

function rotuloEnum(valor) {
  if (typeof valor !== 'string' || !valor.trim()) return ''
  const chave = valor.trim()
  if (ROTULOS_ENUM[chave]) return ROTULOS_ENUM[chave]
  const texto = chave.replace(/_/g, ' ').toLowerCase()
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

function simNao(valor) {
  return valor == null ? '' : valor ? 'Sim' : 'Não'
}

// "Qtde de dias" da tela: diferença entre início e fim da vigência.
function quantidadeDeDias(inicio, fim) {
  const a = new Date(inicio)
  const b = new Date(fim)
  if (!inicio || !fim || Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return ''
  return Math.round((b.getTime() - a.getTime()) / 86400000)
}

// "Lei 14.133/2021, Art. 74, II" — `descricao` do cadastro de fundamentos
// legais (buscado por popup.js, ver enriquecerFundamentoLegal); sem ela, monta
// o mesmo texto a partir de lei/artigo/inciso quando vierem no registro.
function textoFundamentoLegal(f) {
  if (!f || typeof f !== 'object') return ''
  if (f.descricao) return String(f.descricao)
  const partes = [f.leiFormatado ? `Lei ${f.leiFormatado}` : '', f.artigo != null ? `Art. ${f.artigo}` : '', f.inciso || '']
  return partes.filter(Boolean).join(', ')
}

// "Nº e ano da ata de RP" da tela (616/2026). A ata do contrato
// (`ataRegistroPrecoContratoBO`, visto ao vivo em 2026-12-14) traz `numeroAta`
// e as datas, sem o ano solto: o ano sai da data da ata.
function textoAtaContrato(ata) {
  if (!ata || typeof ata !== 'object' || ata.numeroAta == null) return ''
  const data = ata.dataAta || ata.dataAssinatura
  const ano = ata.ano ?? ata.anoAta ?? (typeof data === 'string' && /^\d{4}/.test(data) ? data.slice(0, 4) : null)
  return ano != null ? `${ata.numeroAta}/${ano}` : String(ata.numeroAta)
}

// "Envolve contratação para" (Saúde, Educação, Covid): só os marcados.
function textoDestinatarios(c) {
  const marcados = [
    c.destinatarioSaude && 'Saúde',
    c.destinatarioEducacao && 'Educação',
    c.destinatarioCovid && 'Covid-19',
  ].filter(Boolean)
  return marcados.join(', ')
}

// "Organograma(s) autorizado(s)" como na tela: "10.001.00001 - SECRETARIA DE
// TURISMO…". Só vem no GET contratacoes/{id} (não na listagem) — popup.js
// completa o contrato com ele (ver completarContrato).
function textoOrganogramasAutorizados(lista) {
  if (!Array.isArray(lista)) return ''
  return lista
    .map((item) => {
      const org = item && typeof item === 'object' && item.organograma ? item.organograma : item
      if (!org || typeof org !== 'object') return valorTexto(org)
      const codigo = org.numeroFormatado || org.numero
      return codigo && org.descricao ? `${codigo} - ${org.descricao}` : valorTexto(org)
    })
    .filter(Boolean)
    .join('; ')
}

// Campo de escolha da aba "Dados adicionais" (garantia, subcontratação…):
// pode vir booleano, enum ou cadastro — formato não visto preenchido ao vivo.
function textoOpcao(valor) {
  if (typeof valor === 'string' && /^[A-Z0-9_]+$/.test(valor.trim())) return rotuloEnum(valor)
  return valorTexto(valor)
}

export function montarCamposRelatorio(c) {
  const numero = formatarNumeroContrato(c)
  const tipoInstrumento = c.tipoInstrumento || {}
  const fornecedorPessoa = (c.fornecedor && c.fornecedor.pessoa) || {}
  const entidade = c.entidade || {}
  const processo = c.processoAdministrativo || {}
  // Dados do processo/licitação de origem (tela "Informações gerais").
  const origemProcesso = c.processoAdministrativoContratoBO || {}
  const entidadeOrigem = processo.entidade || {}
  const nomeEntidadeOrigem = entidadeOrigem.nome || (entidadeOrigem.id != null && entidadeOrigem.id === entidade.id ? entidade.nome : '')
  const licitacao =
    origemProcesso.numeroSequencial != null
      ? `${origemProcesso.numeroSequencial}/${origemProcesso.anoSequencial ?? ''}`
      : ''

  return [
    { label: 'Sequencial', valor: c.sequencial ?? '' },
    { label: 'Número/Ano', valor: numero },
    { label: 'Tipo de instrumento', valor: tipoInstrumento.descricao || '' },
    { label: 'Situação', valor: c.situacaoDesc || c.situacao || '' },
    { label: 'Objeto', valor: c.objetoContratacao || '' },
    { label: 'Fornecedor', valor: fornecedorPessoa.nome || '' },
    { label: 'CPF/CNPJ do fornecedor', valor: formatarCpfCnpj(fornecedorPessoa.cpfCnpj) || fornecedorPessoa.cpfCnpj || '' },
    { label: 'Entidade', valor: entidade.nome || '' },
    { label: 'CNPJ da entidade', valor: formatarCpfCnpj(entidade.cnpj) || entidade.cnpj || '' },
    { label: 'Origem', valor: c.origemDesc || rotuloEnum(c.origem) },
    { label: 'Entidade origem do processo', valor: nomeEntidadeOrigem },
    { label: 'Processo administrativo', valor: processo.numero != null ? `${processo.numero}/${processo.ano ?? ''}` : '' },
    { label: 'Nº e ano da ata de RP', valor: textoAtaContrato(c.ataRegistroPrecoContratoBO) },
    { label: 'Contrato multientidade', valor: simNao(c.contratoUnico) },
    { label: 'Forma de contratação', valor: rotuloEnum(c.formaContratacao || origemProcesso.tipoContratacao) },
    { label: 'Modalidade', valor: origemProcesso.descricaoModalidade || '' },
    { label: 'Fundamento legal', valor: textoFundamentoLegal(c.fundamentacaoLegal) },
    { label: 'Nº/ano da licitação', valor: licitacao },
    { label: 'Tipo de objeto', valor: (c.tipoObjeto && (c.tipoObjeto.descricao || c.tipoObjeto.tipoDescricao)) || '' },
    { label: 'Convênio', valor: valorTexto(c.numeroConvenio) },
    { label: 'Controlar saldo por', valor: rotuloEnum(c.tipoControleSaldo) },
    { label: 'Controlar itens por organograma', valor: simNao(c.controlaSaldoOrganograma) },
    { label: 'Orçamento sigiloso', valor: simNao(c.orcamentoSigiloso) },
    { label: 'Controlar saldo por aditivo de prazo e acréscimo', valor: simNao(c.controlarSaldoIndividualAditivos) },
    { label: 'Itens com valor unitário zerado', valor: simNao(c.habilitaItensValorUnitarioZerado) },
    { label: 'Envolve contratação para', valor: textoDestinatarios(c) },
    { label: 'Data de assinatura', valor: formatarData(c.dataAssinatura) },
    { label: 'Início da vigência', valor: formatarData(c.dataInicioVigencia) },
    { label: 'Fim da vigência', valor: formatarData(c.dataFimVigencia) },
    { label: 'Quantidade de dias', valor: quantidadeDeDias(c.dataInicioVigencia, c.dataFimVigencia) },
    { label: 'Vigência por prazo indeterminado', valor: simNao(c.vigenciaIndeterminada) },
    { label: 'Nova data de vigência', valor: formatarData(c.dataNovaVigenciaFinal) },
    { label: 'Organograma(s) autorizado(s)', valor: textoOrganogramasAutorizados(c.organogramasAutorizados) },
    // Aba "Dados adicionais" do cadastro da contratação (mesmos nomes da tela).
    { label: 'Categoria do processo', valor: rotuloEnum(c.categoriaProcesso) },
    { label: 'Número de parcelas', valor: valorTexto(c.numeroParcela) },
    { label: 'Valor da parcela (R$)', valor: formatarValor(c.valorParcela) },
    { label: 'Prazo de entrega/execução', valor: valorTexto(c.prazoEntrega) },
    { label: 'Condição de pagamento', valor: valorTexto(c.formaPagamento) },
    { label: 'Fornecimento imediato', valor: textoOpcao(c.fornecimentoImediato) },
    { label: 'Multa rescisória (R$)', valor: formatarValor(c.multaRescisoria) },
    { label: 'Multa por inadimplência (R$)', valor: formatarValor(c.multaInadimplencia) },
    { label: 'Tipo de garantia', valor: textoOpcao(c.tipoGarantia) },
    { label: 'Previsão de subcontratação', valor: textoOpcao(c.previsaoSubcontratacao) },
    { label: 'Previsão de cessão contratual', valor: textoOpcao(c.previsaoCessaoContratual) },
    { label: 'Observações', valor: valorTexto(c.observacao) },
    { label: 'Nº sequencial da contratação no PNCP', valor: valorTexto(c.numeroSequencialContratacaoPncp) },
    { label: 'Ano da contratação no PNCP', valor: valorTexto(c.anoContratacaoPncp) },
    { label: 'Valor original (R$)', valor: formatarValor(c.valorOriginal) },
    { label: 'Valor de aditivos (R$)', valor: formatarValor(c.valorAditivos) },
    { label: 'Valor de solicitações de fornecimento (R$)', valor: formatarValor(c.valorSolFornec) },
    ...camposResumoValores(c.resumo),
    { label: 'Quantidade de itens', valor: Array.isArray(c.itens) ? c.itens.length : 0 },
    { label: 'Quantidade de aditivos', valor: Array.isArray(c.aditivos) ? c.aditivos.length : 0 },
    { label: 'Quantidade de apostilamentos', valor: Array.isArray(c.apostilamentos) ? c.apostilamentos.length : 0 },
    { label: 'Quantidade de rescisões', valor: Array.isArray(c.rescisoes) ? c.rescisoes.length : 0 },
    { label: 'Quantidade de suspensões', valor: Array.isArray(c.suspensoes) ? c.suspensoes.length : 0 },
  ]
}

// "Resumo dos valores do contrato" da tela (contratacoes/{id}/resumo, buscado
// por popup.js): acréscimos, supressões, reajustes, total, executado e saldo.
// Sem o resumo (busca falhou, ou contrato salvo antes desta versão), nada é
// impresso — melhor que mostrar zeros inventados.
function camposResumoValores(resumo) {
  if (!resumo || typeof resumo !== 'object') return []
  return [
    { label: 'Valor de acréscimos (R$)', valor: formatarValor(resumo.valorAcrescimos) },
    { label: 'Valor de supressões (R$)', valor: formatarValor(resumo.valorSupressoes) },
    { label: 'Valor de reajustes (R$)', valor: formatarValor(resumo.valorReajustes) },
    { label: 'Valor total do contrato (R$)', valor: formatarValor(resumo.valorTotalContrato) },
    { label: 'Valor executado (R$)', valor: formatarValor(resumo.valorExecutado) },
    { label: 'Saldo do contrato (R$)', valor: formatarValor(resumo.saldoContrato) },
  ]
}

// Colunas fixas do relatório de itens (pedido do usuário: só isso interessa,
// não o restante do catálogo bruto do Betha). Cada campo tenta várias chaves
// candidatas, em ordem — `qtdItem`/`valorItem`/`valorTotal`/`unidadeMedida`
// confirmados ao vivo pelo usuário (2026-09-16, item de aditivo); "Nº do
// item"/"Descrição" ainda não, mantidos como palpite defensivo. `extrair` tem
// prioridade sobre `chaves` quando presente — usado pros dois campos que só
// existem aninhados num sub-objeto (confirmado ao vivo pelo usuário,
// 2026-09-16, item do contrato em si, não de aditivo):
// unidadeMedida.simbolo (ex.: "MES") e itemPropostaBO.valorUnitarioPercentual.
// No item de ADITIVO, `unidadeMedida` vem como string pronta (ex.: "UN",
// confirmado ao vivo pelo usuário, 2026-09-23), com o objeto completo só em
// especificacao.unidadeMedida — por isso o extrator aceita os dois formatos.
function extrairUnidade(raw) {
  const u = raw.unidadeMedida
  if (typeof u === 'string' && u.trim()) return u.trim()
  if (u && typeof u === 'object' && u.simbolo) return u.simbolo
  const daEspecificacao = raw.especificacao && raw.especificacao.unidadeMedida
  return daEspecificacao && typeof daEspecificacao === 'object' ? daEspecificacao.simbolo : undefined
}

const CAMPOS_ITEM = [
  { header: 'Nº do item', chaves: ['numero', 'numeroItem', 'item', 'ordem'] },
  { header: 'Descrição', chaves: ['material', 'especificacao', 'descricaoItem', 'descricao'] },
  {
    header: 'Unidade',
    chaves: ['unidade', 'unidade_medida', 'undMedida'],
    extrair: extrairUnidade,
  },
  // Marca e Lote são colunas da tela "Listando itens do contrato" que só saem
  // quando algum item traz valor (os nomes `marca`/`lote` são palpite, não
  // confirmados ao vivo — o item do contrato 185/2026 não trazia nenhum dos
  // dois). Saldo (QTD) é `saldoItemContrato`, confirmado ao vivo (2026-10-29).
  { header: 'Marca', chaves: ['marca'], opcional: true },
  // Item do contrato traz `descricaoLote` ("Lote 1") e `numeroLote` (visto ao
  // vivo no contrato 718/2026, 2026-12-14).
  { header: 'Lote', chaves: ['descricaoLote', 'lote', 'numeroLote'], opcional: true },
  { header: 'Quantidade', chaves: ['qtdItem', 'quantidade', 'qtde', 'qtd'] },
  { header: 'Saldo (QTD)', chaves: ['saldoItemContrato'], opcional: true },
  {
    header: 'Valor unitário (R$)',
    // `vlUnitario` confirmado ao vivo pelo usuário (2026-09-17, item de
    // recebimento) — chave própria desse sub-recurso, diferente das demais.
    chaves: ['valorItem', 'valorUnitario', 'valorUnit', 'precoUnitario', 'vlUnitario'],
    extrair: (raw) => raw.itemPropostaBO && raw.itemPropostaBO.valorUnitarioPercentual,
    moeda: true,
  },
  // `vlTotal` confirmado ao vivo pelo usuário (2026-09-17, item de
  // recebimento) — chave própria desse sub-recurso, diferente das demais.
  { header: 'Valor total (R$)', chaves: ['valorTotal', 'valor', 'vlTotal'], moeda: true },
]

function extrairCampoItem(raw, campo) {
  if (!raw || typeof raw !== 'object') return undefined
  if (campo.extrair) {
    const viaExtrator = campo.extrair(raw)
    if (viaExtrator !== undefined && viaExtrator !== null) return viaExtrator
  }
  for (const chave of campo.chaves) {
    if (raw[chave] !== undefined) return raw[chave]
  }
  return undefined
}

// Tabela de itens (do contrato ou de um aditivo) com as colunas FIXAS acima
// — usada pros itens do contrato e de cada aditivo.
export function montarTabelaItens(registros) {
  if (!Array.isArray(registros) || !registros.length) return { colunas: [], linhas: [] }
  const linhas = registros.map((raw) =>
    CAMPOS_ITEM.map((c) => {
      const bruto = extrairCampoItem(raw, c)
      return c.moeda ? formatarValor(bruto) : valorTexto(bruto)
    }),
  )
  // Coluna opcional (Marca, Lote, Saldo) só aparece se algum item tiver valor.
  const mantidas = CAMPOS_ITEM.map((c, i) => !c.opcional || linhas.some((linha) => linha[i] !== ''))
  return {
    colunas: CAMPOS_ITEM.filter((_, i) => mantidas[i]).map((c) => c.header),
    linhas: linhas.map((linha) => linha.filter((_, i) => mantidas[i])),
  }
}

// Melhor palpite de um identificador próprio do aditivo — mesma lógica do
// backend (extrairIdentificadorAditivo em contratos.ts), pra ordenar os
// aditivos cronologicamente pelo sequencial antes de numerá-los.
function extrairIdentificadorAditivo(raw) {
  const v = raw && (raw.sequencial ?? raw.id)
  const n = Number(v)
  return v != null && !Number.isNaN(n) ? n : null
}

// Cada aditivo vira uma SEÇÃO própria, numerada na ordem CRONOLÓGICA do
// sequencial (não a ordem em que a API devolveu) — identificada também pelo
// sequencial/id do próprio aditivo, quando existir. Os itens vinculados ao
// aditivo (se houver) viram uma tabela própria logo abaixo dos campos dele —
// nunca misturados com os do contrato ou de outro aditivo.
export function montarSecoesAditivos(aditivos) {
  return montarSecoesAlteracao(aditivos, 'aditivo')
}

// Apostilamentos — a outra alteração contratual além do aditivo (pedido do
// usuário, 2026-10-21: considerar todas as alterações contratuais). Mesma
// estrutura e ordenação do aditivo; título "apostilamento 1".
export function montarSecoesApostilamentos(apostilamentos) {
  return montarSecoesAlteracao(apostilamentos, 'apostilamento')
}

// Rescisões contratuais — também alteração contratual (pedido do usuário,
// 2026-10-27). Mesma estrutura e ordenação do apostilamento; título
// "rescisão 1".
export function montarSecoesRescisoes(rescisoes) {
  return montarSecoesAlteracao(rescisoes, 'rescisão')
}

// Suspensões contratuais — o tipo "Suspensões" da tela Alterações contratuais
// (conferido no Betha em 2026-10-29; antes eram descartadas). Mesma estrutura
// do apostilamento; título "suspensão 1".
export function montarSecoesSuspensoes(suspensoes) {
  return montarSecoesAlteracao(suspensoes, 'suspensão')
}

// Alterações de um tipo que a Central ainda não conhece: saem com o JSON
// completo em vez de serem descartadas em silêncio.
export function montarSecoesOutrasAlteracoes(outras) {
  return montarSecoesAlteracao(outras, 'alteração')
}

function montarSecoesAlteracao(registros, rotulo) {
  if (!Array.isArray(registros) || !registros.length) return []

  const ordenados = registros
    .map((raw, indiceOriginal) => ({ raw, indiceOriginal, chave: extrairIdentificadorAditivo(raw) ?? Infinity }))
    .sort((a, b) => a.chave - b.chave || a.indiceOriginal - b.indiceOriginal)
    .map((x) => x.raw)

  return ordenados.map((raw, index) => {
    const identificador = extrairIdentificadorAditivo(raw)
    const numero = index + 1
    // Descrição do documento — pedido do usuário: "aditivo 1" pro aditivo de
    // número sequencial 1 (sem a palavra "relatório"). Usa o sequencial do
    // próprio registro quando existir; cai pra posição cronológica só quando
    // o Betha não trouxe nenhum identificador próprio.
    const titulo = `${rotulo} ${identificador ?? numero}`

    const { itens, ...demaisCampos } = raw || {}
    const campos = camposDinamicos(demaisCampos, raw)
    const tabelaItens = montarTabelaItens(itens)

    return { numero, titulo, campos, tabelaItens, tabelaHistoricoAnexos: montarTabelaHistoricoAnexos(raw && raw.arquivos) }
  })
}

// Cada solicitação de fornecimento vinculada ao contrato vira uma SEÇÃO
// própria — mostra TODOS os campos que a API devolve (pedido do usuário:
// "todas as informações"), sem recorte pra um subconjunto fixo (diferente de
// CAMPOS_ITEM). Já vem ordenada pela própria API (`sort: data desc`), não
// reordenamos aqui. `numeroAno` já é o número formatado pelo próprio Betha
// (ex.: "2373/2026") — confirmado no projeto irmão Delta Intelligence
// (CONTEXTO_PROJETO.md §5). Os itens vinculados à solicitação viram uma
// tabela própria logo abaixo dos campos (mesmas colunas fixas dos itens de
// contrato/aditivo, ver montarTabelaItens); `itens` e `recebimentos` (este com
// documento próprio, ver montarSecoesRecebimentos) não entram como campo.
// `contrato` (opcional) completa o que a tela "Editando solicitação de
// fornecimento" mostra e a listagem não traz: processo administrativo e ata de
// RP de origem, que são os do próprio contrato.
export function montarSecoesSolicitacoesFornecimento(solicitacoes, contrato = null) {
  if (!Array.isArray(solicitacoes) || !solicitacoes.length) return []

  const processo = (contrato && contrato.processoAdministrativo) || {}
  const camposOrigem = contrato
    ? [
        { label: 'Processo administrativo', valor: processo.numero != null ? `${processo.numero}/${processo.ano ?? ''}` : '' },
        { label: 'Ata de RP', valor: textoAtaContrato(contrato.ataRegistroPrecoContratoBO) },
      ].filter((campo) => campo.valor)
    : []

  return solicitacoes.map((raw, index) => {
    const numero = (raw && (raw.numeroAno || (raw.numero != null ? String(raw.numero) : null))) || null
    // Descrição do documento — pedido do usuário: "solicitação de
    // fornecimento 197/2026" pra solicitação 197 de 2026 (sem a palavra
    // "relatório").
    const titulo = `solicitação de fornecimento ${numero ?? index + 1}`
    const {
      itens,
      recebimentos: _recebimentos,
      historico,
      anulacoes,
      despesas,
      camposAdicionais,
      ...demaisCampos
    } = raw || {}
    const campos = [...camposDinamicos(demaisCampos, raw), ...camposOrigem]
    const tabelaItens = montarTabelaItens(itens)
    return {
      titulo,
      campos,
      tabelaItens,
      // Aba "Despesas" da solicitação (solicitacoesfornecimento/{id}/despesas).
      tabelaDespesas: montarTabelaDespesas(despesas),
      dadosAdicionais: montarDadosAdicionais(camposAdicionais),
      tabelaHistorico: montarTabelaHistorico(historico),
      anulacoes: montarAnulacoes(anulacoes),
      tabelaItensAnulados: montarTabelaItensAnulados(anulacoes),
    }
  })
}

// Despesa como a tela mostra: "Desp. 918 Manutenção - Desenvolvimento
// Econômico - 10.002.23.691.0102.2554.3.3.90.30.00 / 1.759.0000.2117 - Fundo
// Municipal de Desenvolvimento". Campos vistos ao vivo (2026-12-14) em
// contratacoes/{id}/despesas e solicitacoesfornecimento/{id}/despesas:
// `despesa.{numeroDespesa, descricao, mascaraFormatada, recursoContabil}`.
// Despesa sem nada disso cai no valorTexto (JSON cru, pra conferência).
export function textoDespesa(despesa) {
  if (!despesa || typeof despesa !== 'object') return valorTexto(despesa)
  const numero = despesa.numeroDespesa ?? despesa.numero
  const principal = [numero != null ? `Desp. ${numero}` : '', despesa.descricao || ''].filter(Boolean).join(' ')
  const comMascara = [principal, despesa.mascaraFormatada].filter(Boolean).join(' - ')
  const r = despesa.recursoContabil
  const recurso = r && typeof r === 'object' ? [r.numeroFormatado || r.numero, r.descricao].filter(Boolean).join(' - ') : ''
  const texto = recurso ? `${comMascara} / ${recurso}` : comMascara
  return texto || valorTexto(despesa)
}

function exercicioDespesa(raw) {
  const p = raw && (raw.parametroExercicio || (raw.despesa && raw.despesa.paramExerc))
  return p && typeof p === 'object' && p.exercicio != null ? String(p.exercicio) : ''
}

// Colunas da grade "Despesas" da tela (contrato e solicitação).
const COLUNAS_DESPESAS = ['Exercício', 'Despesa', 'Distribuição (R$)', 'Valor estimado (R$)', 'Saldo despesa (R$)']

export function montarTabelaDespesas(despesas) {
  if (!Array.isArray(despesas) || !despesas.length) return { colunas: [], linhas: [] }
  return {
    colunas: COLUNAS_DESPESAS,
    linhas: despesas.map((raw) => [
      exercicioDespesa(raw),
      textoDespesa(raw && raw.despesa),
      formatarValor(raw && raw.valorDistribuidoDespesas),
      formatarValor(raw && raw.valorEstimado),
      formatarValor(raw && raw.saldoDespesa),
    ]),
  }
}

// Tabela final com TODOS os itens anulados da solicitação (pedido do usuário,
// 2026-11-17): anulação de origem, item, quantidade, valor unitário e valor
// total, mais uma linha com o total anulado. Valor total ausente no item é
// calculado como quantidade × valor unitário quando os dois existem. Vazia
// (sem linhas) quando nenhuma anulação trouxe itens.
const COLUNAS_ITENS_ANULADOS = ['Anulação', 'Nº do item', 'Descrição', 'Quantidade', 'Valor unitário (R$)', 'Valor total (R$)']

function montarTabelaItensAnulados(anulacoes) {
  if (!Array.isArray(anulacoes)) return { colunas: [], linhas: [] }
  const porCampo = (cabecalho) => CAMPOS_ITEM.find((c) => c.header === cabecalho)
  const campoNumero = porCampo('Nº do item')
  const campoDescricao = porCampo('Descrição')
  const campoQuantidade = porCampo('Quantidade')
  const campoUnitario = porCampo('Valor unitário (R$)')
  const campoTotal = porCampo('Valor total (R$)')
  const numeroOuNulo = (v) => {
    const n = Number(v)
    return v != null && v !== '' && Number.isFinite(n) ? n : null
  }

  const linhas = []
  let somaTotal = 0
  let temTotal = false
  anulacoes.forEach((anulacao, indiceAnulacao) => {
    const itens = anulacao && Array.isArray(anulacao.itens) ? anulacao.itens : []
    const rotuloAnulacao = String((anulacao && (anulacao.numero ?? anulacao.sequencial)) ?? indiceAnulacao + 1)
    for (const item of itens) {
      const quantidade = extrairCampoItem(item, campoQuantidade)
      const unitario = extrairCampoItem(item, campoUnitario)
      let total = numeroOuNulo(extrairCampoItem(item, campoTotal))
      if (total == null) {
        const q = numeroOuNulo(quantidade)
        const u = numeroOuNulo(unitario)
        if (q != null && u != null) total = q * u
      }
      if (total != null) {
        somaTotal += total
        temTotal = true
      }
      linhas.push([
        rotuloAnulacao,
        valorTexto(extrairCampoItem(item, campoNumero)),
        valorTexto(extrairCampoItem(item, campoDescricao)),
        valorTexto(quantidade),
        formatarValor(unitario),
        formatarValor(total),
      ])
    }
  })
  if (!linhas.length) return { colunas: [], linhas: [] }
  if (temTotal) linhas.push(['Total anulado', '', '', '', '', formatarValor(somaTotal)])
  return { colunas: COLUNAS_ITENS_ANULADOS, linhas }
}

// Anulações de UMA solicitação de fornecimento (pedido do usuário,
// 2026-11-17): cada anulação é um bloco com TODOS os campos que a API devolveu
// (catálogo não confirmado ao vivo, mesmo princípio dos recebimentos) e, logo
// abaixo, os itens anulados. `solFornec`/`solicitacaoFornecimento` ficam de
// fora porque a solicitação já é o contexto da seção. Sem anulação, lista
// vazia — a seção então não mostra nada.
function montarAnulacoes(anulacoes) {
  if (!Array.isArray(anulacoes)) return []
  return anulacoes.map((raw, index) => ({
    titulo: `anulação ${(raw && (raw.numero ?? raw.sequencial)) ?? index + 1}`,
    campos: montarCamposRecebimento(raw),
    tabelaItens: montarTabelaItens(raw && raw.itens),
  }))
}

// Histórico de um registro (tela "Histórico" do Betha) — trilha de auditoria:
// quem registrou cada mudança de situação e quando. Cronológico (mais antigo
// primeiro). `dataHoraCriacao` vem como "2026-10-29 11:10:42.363" (horário
// local do Betha, sem fuso) — exibido como dd/mm/aaaa hh:mm:ss sem converter.
export function montarTabelaHistorico(historico) {
  if (!Array.isArray(historico) || !historico.length) return { colunas: [], linhas: [] }
  // Solicitação de fornecimento: `dataHoraCriacao`/`observacao`; interação
  // contábil (integracaocontabildados): `dhHistorico`/`informacao`.
  const dataHora = (h) => (h && (h.dataHoraCriacao || h.dhHistorico)) || ''
  const ordenados = [...historico].sort((a, b) => String(dataHora(a)).localeCompare(String(dataHora(b))))
  return {
    colunas: ['Registrado por', 'Data/hora', 'Situação', 'Observação'],
    linhas: ordenados.map((h) => {
      const usuario = h && h.usuario
      return [
        (usuario && (usuario.nome || usuario.id)) || '',
        formatarDataHora(dataHora(h)),
        valorTexto(h && (h.situacaoDesc || h.situacao)),
        valorTexto(h && (h.observacao || h.informacao)),
      ]
    }),
  }
}

function formatarDataHora(texto) {
  const m = typeof texto === 'string' && texto.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}:\d{2}:\d{2})/)
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}` : texto ? String(texto) : ''
}

// Cada interação contábil (empenhar/liquidar/pagar) vinculada ao contrato
// vira uma SEÇÃO própria — mesmo estilo das solicitações de fornecimento:
// mostra TODOS os campos que a API devolve, sem recorte pra um subconjunto
// fixo (o `desdobramento` interno já vem com o essencial de cada rateio
// orçamentário e é exibido por completo via valorTexto). Não há um
// "número/ano" formatado como o de solicitação de fornecimento — usa
// `sequencial` (posição da interação dentro do contrato) + o tipo de ação
// (Empenhar/Liquidar/Pagar) pra identificar cada uma no título.
// `fornecedorContrato` (nome) é o fallback do campo "Fornecedor" quando a
// interação não vem de uma solicitação de fornecimento.
export function montarSecoesInteracoesContabilidade(interacoes, fornecedorContrato = '') {
  if (!Array.isArray(interacoes) || !interacoes.length) return []

  return interacoes.map((raw, index) => {
    const identificador = (raw && raw.sequencial) ?? index + 1
    const tipoAcao = raw && (raw.tipoAcaoDesc || raw.tipoAcao)
    const titulo = `interação contábil ${identificador}${tipoAcao ? ` (${tipoAcao})` : ''}`
    const campos = []
    const contexto = { entidades: indexarEntidades(raw) }
    let fornecedorIncluido = false
    const campoFornecedor = () => ({ label: 'Fornecedor', valor: fornecedorInteracao(raw, fornecedorContrato) })
    for (const [chave, valor] of Object.entries(raw || {})) {
      // `historico` vira tabela própria (ver montarTabelaHistorico), não campo.
      if (chave === 'historico') continue
      // Fornecedor é sintetizado logo após a solicitação (ver fornecedorInteracao).
      if (chave === 'fornecedor') continue
      // `contratacao` vira "Sequencial da contratação" — só o sequencial
      // (injetado por popup.js, ver enriquecerSequenciaisContratacao), não o
      // objeto cru com flags/id interno que o Betha devolve.
      if (chave === 'contratacao') {
        campos.push({
          label: 'Sequencial da contratação',
          valor: valor && typeof valor === 'object' && valor.sequencial != null ? String(valor.sequencial) : '',
        })
        continue
      }
      // Campo monetário (`valor`, `valorTotalIntegrar`): símbolo R$ +
      // separadores pt-BR (1.234,56).
      if (
        (chave === 'valor' || chave === 'valorTotalIntegrar') &&
        valor != null &&
        valor !== '' &&
        !Number.isNaN(Number(valor))
      ) {
        campos.push({ label: formatarChave(chave), valor: `R$ ${formatarValor(valor)}` })
        continue
      }
      campos.push({ label: formatarChave(chave), valor: valorCampoDinamico(chave, valor, contexto) })
      if (chave === 'solicitacaoFornecimento') {
        campos.push(campoFornecedor())
        fornecedorIncluido = true
      }
      // Campo extra "Despesa" logo após "Desdobramento" — pedido do usuário
      // (2026-09-22): o número da despesa (ex.: 291), não o id interno
      // (`despesa.id`) que já aparece dentro de cada rateio. Não é uma chave
      // própria do retorno da Betha; é sintetizado aqui a partir de
      // `despesa.numero` que popup.js injeta em cada item de
      // `desdobramento` (ver enriquecerNumerosDespesa).
      if (chave === 'desdobramento') {
        campos.push({ label: 'Despesa', valor: valorNumeroDespesa(valor) })
        campos.push({ label: 'Descrição da despesa', valor: valorDescricaoDespesa(valor) })
        campos.push({ label: 'Recurso', valor: valorRecursoDespesa(valor) })
        campos.push({ label: 'Número/ano do empenho', valor: valorNumeroEmpenho(raw) })
        campos.push(...camposLinhasInteracao(raw))
      }
    }
    if (!fornecedorIncluido) campos.push(campoFornecedor())
    return { titulo, campos, tabelaHistorico: montarTabelaHistorico(raw && raw.historico) }
  })
}

// Campos de UM recebimento — TODOS os que a API devolver, sem recorte pra um
// subconjunto fixo. Pedido do usuário (2026-09-17): a tela "Editando
// recebimento" do Betha mostra bem mais do que as colunas da listagem
// (desconto, retenção tributária, provisório e datas, observações,
// comprovantes com nota fiscal/saldo/valor) — um recorte fixo perderia
// qualquer um desses campos que a listagem eventualmente trouxer. Mesmo
// estilo de montarSecoesSolicitacoesFornecimento: `comprovantes`/`arquivos`
// (arrays de objetos) já caem no fallback genérico de valorTexto. `itens` é
// excluído daqui — vira tabela própria (ver montarTabelaItens), não faz
// sentido como um campo de texto genérico. `solFornec`/`solicitacaoFornecimento`
// também ficam de fora (pedido do usuário, 2026-10-23): a solicitação já está
// no título do documento ("recebimentos da solicitação de fornecimento X").
function montarCamposRecebimento(raw) {
  const { itens: _itens, solFornec: _solFornec, solicitacaoFornecimento: _solicitacao, ...demaisCampos } = raw || {}
  return camposDinamicos(demaisCampos, raw)
}

// Recebimentos vinculados a CADA solicitação de fornecimento viram uma
// seção própria numa aba específica de "Recebimentos" — pedido do usuário
// (2026-09-17): separados da seção de solicitações de fornecimento, mas
// identificando a qual solicitação cada grupo pertence. Dentro da seção,
// cada recebimento é seu próprio bloco com todos os campos (ver
// montarCamposRecebimento) e, logo abaixo, os itens efetivamente recebidos
// (mesma tabela de colunas fixas dos itens de contrato/aditivo — pedido do
// usuário, 2026-09-17). Só gera seção pra solicitação que efetivamente tem
// recebimento.
export function montarSecoesRecebimentos(solicitacoes) {
  if (!Array.isArray(solicitacoes) || !solicitacoes.length) return []

  return solicitacoes
    .filter((sf) => Array.isArray(sf && sf.recebimentos) && sf.recebimentos.length)
    .map((sf) => {
      const numero = (sf.numeroAno || (sf.numero != null ? String(sf.numero) : null)) ?? sf.id
      const titulo = `recebimentos da solicitação de fornecimento ${numero}`
      const recebimentos = sf.recebimentos.map((raw, index) => ({
        titulo: `recebimento ${(raw && raw.numero) ?? index + 1}`,
        campos: montarCamposRecebimento(raw),
        tabelaItens: montarTabelaItens(raw && raw.itens),
      }))
      return { titulo, recebimentos }
    })
}

// Documento "publicação contrato 12/2026" (pedido do usuário, 2026-10-19) —
// um por contratação, gerado mesmo sem publicação cadastrada (aí `blocos` vem
// vazio e o documento avisa). Cada publicação da janela "Publicação" do
// Betha vira um bloco com TODOS os campos que a API devolveu (catálogo não
// confirmado ao vivo, mesmo princípio das solicitações de fornecimento).
export function tituloPublicacoes(c) {
  return `publicação ${tituloContrato(c)}`
}

export function montarDocumentoPublicacoes(c) {
  const publicacoes = Array.isArray(c.publicacoes) ? c.publicacoes : []
  return {
    titulo: tituloPublicacoes(c),
    blocos: publicacoes.map((raw, index) => ({
      titulo: `publicação ${index + 1}`,
      tabelaHistoricoAnexos: montarTabelaHistoricoAnexos(raw && raw.arquivos),
      campos: camposDinamicos(raw, raw),
    })),
  }
}

// Todo relatório sai sempre (pedido do usuário, 2026-12-11): sem registros, a
// seção da tela e o documento aparecem com um aviso em vez de sumirem, pra
// ficar explícito que a Central consultou e não havia nada cadastrado.
export const MENSAGEM_SEM_PUBLICACOES = 'Sem publicações cadastradas'
export const MENSAGEM_SEM_ITENS = 'Sem itens vinculados'
export const MENSAGEM_SEM_ITENS_CONTRATO = 'O contrato não tem itens cadastrados'
export const MENSAGEM_SEM_HISTORICO = 'Sem histórico registrado'
export const MENSAGEM_SEM_ANULACOES = 'Sem anulações registradas'

// Coleções do contrato que viram um documento POR REGISTRO (cada aditivo, cada
// solicitação…). Sem nenhum registro, sai um único documento
// "<rótulo> contrato X" só com o aviso.
export const COLECOES_CONTRATO = {
  aditivos: { rotulo: 'aditivos', vazio: 'Sem aditivos cadastrados' },
  apostilamentos: { rotulo: 'apostilamentos', vazio: 'Sem apostilamentos cadastrados' },
  rescisoes: { rotulo: 'rescisões', vazio: 'Sem rescisões cadastradas' },
  suspensoes: { rotulo: 'suspensões', vazio: 'Sem suspensões cadastradas' },
  outrasAlteracoes: { rotulo: 'outras alterações', vazio: 'Sem outras alterações contratuais' },
  solicitacoesFornecimento: { rotulo: 'solicitações de fornecimento', vazio: 'Sem solicitações de fornecimento vinculadas' },
  interacoesContabilidade: { rotulo: 'interações contábeis', vazio: 'Sem interações contábeis vinculadas' },
  recebimentos: { rotulo: 'recebimentos', vazio: 'Sem recebimentos registrados' },
}

export function tituloColecaoVazia(chave, c) {
  return `${COLECOES_CONTRATO[chave].rotulo} ${tituloContrato(c)}`
}

// Documento "despesas contrato 12/2026" — as despesas vinculadas ao contrato
// (tela "Despesas" do Betha, contratacoes/{id}/despesas), um bloco por
// despesa com TODOS os campos que a API devolveu. Gerado sempre, um por
// contratação, mesmo sem despesas (aí `blocos` vem vazio e o documento avisa).
export const MENSAGEM_SEM_DESPESAS = 'Sem despesas vinculadas'

export function tituloDespesas(c) {
  return `despesas ${tituloContrato(c)}`
}

// Cada despesa com as colunas da tela "Despesas" (exercício, despesa,
// distribuição, valor estimado, saldo) e a entidade pelo nome; o resto que a
// API devolver segue como campo genérico. `contratacao` é o próprio contrato e
// `entidadeParticipante` é só o vínculo interno (id + total das solicitações),
// por isso ficam de fora.
const CHAVES_DESPESA_TRATADAS = new Set([
  'contratacao',
  'despesa',
  'parametroExercicio',
  'valorDistribuidoDespesas',
  'valorEstimado',
  'saldoDespesa',
  'entidade',
  'entidadeParticipante',
  'dataHoraConsultaSaldoContabil',
])

export function montarDocumentoDespesas(c) {
  const despesas = Array.isArray(c.despesas) ? c.despesas : []
  const entidades = indexarEntidades(c)
  return {
    titulo: tituloDespesas(c),
    blocos: despesas.map((raw, index) => {
      const despesa = (raw && raw.despesa) || {}
      const demais = Object.fromEntries(Object.entries(raw || {}).filter(([chave]) => !CHAVES_DESPESA_TRATADAS.has(chave)))
      return {
        titulo: `despesa ${despesa.numeroDespesa ?? (raw && raw.numero) ?? index + 1}`,
        campos: [
          { label: 'Exercício', valor: exercicioDespesa(raw) },
          { label: 'Despesa', valor: textoDespesa(raw && raw.despesa) },
          { label: 'Entidade', valor: raw && raw.entidade ? valorCampoDinamico('entidade', raw.entidade, { entidades }) : '' },
          { label: 'Distribuição (R$)', valor: formatarValor(raw && raw.valorDistribuidoDespesas) },
          { label: 'Valor estimado (R$)', valor: formatarValor(raw && raw.valorEstimado) },
          { label: 'Saldo despesa (R$)', valor: formatarValor(raw && raw.saldoDespesa) },
          { label: 'Consulta do saldo contábil', valor: formatarDataHora(raw && raw.dataHoraConsultaSaldoContabil) },
          ...camposDinamicos(demais, raw),
        ],
      }
    }),
  }
}

// Documento "textos contrato 12/2026" (pedido do usuário, 2026-10-21) — os
// registros da rotina "Textos" ("Listando textos") da contratação, um bloco
// por texto com TODOS os campos que a API devolveu (título, tipo, conteúdo,
// arquivos anexados…). Gerado sempre, um por contratação, mesmo sem textos
// (aí `blocos` vem vazio e o documento avisa) — mesmo princípio das
// publicações. Os arquivos em si vão na pasta de anexos do zip.
export const MENSAGEM_SEM_TEXTOS = 'Sem textos cadastrados'

export function tituloTextos(c) {
  return `textos ${tituloContrato(c)}`
}

export function montarDocumentoTextos(c) {
  const textos = Array.isArray(c.textos) ? c.textos : []
  // Entidades só com id resolvidas pelo contrato inteiro (o próprio
  // `c.entidade` traz o nome).
  const contexto = { entidades: indexarEntidades(c) }
  return {
    titulo: tituloTextos(c),
    blocos: textos.map((raw, index) => ({
      titulo: tituloBlocoTexto(raw, index),
      campos: camposTexto(raw, contexto),
      tabelaHistoricoAnexos: montarTabelaHistoricoAnexos(raw && raw.arquivos),
    })),
  }
}

// Quem anexou cada arquivo (do texto, do contrato, das alterações e das
// publicações) e quando — o "Detalhes do anexo" do Betha
// (confirmado ao vivo, 2026-10-30): vem inline em cada item de `arquivos`
// como `usuarioCriacao` e `dhCriacao` ("2026-10-28 16:50:22.887"), sem
// endpoint próprio de histórico.
export function montarTabelaHistoricoAnexos(arquivos) {
  const linhas = (Array.isArray(arquivos) ? arquivos : [])
    .filter((arquivo) => arquivo && (arquivo.usuarioCriacao || arquivo.dhCriacao))
    .map((arquivo) => [valorTexto(arquivo.nome), arquivo.usuarioCriacao || '', formatarDataHora(arquivo.dhCriacao)])
  return linhas.length
    ? { colunas: ['Arquivo', 'Anexado por', 'Data/hora'], linhas }
    : { colunas: [], linhas: [] }
}

// "texto 1 — Termo de Referência": o `titulo` do próprio texto, quando houver
// — mesmo título dos blocos de textos do processo.
export function tituloBlocoTexto(raw, index) {
  const titulo = raw && typeof raw.titulo === 'string' ? raw.titulo.trim() : ''
  return titulo ? `texto ${index + 1} — ${titulo}` : `texto ${index + 1}`
}

function camposTexto(raw, contexto) {
  return Object.entries(raw || {}).map(([chave, valor]) => {
    // `contratacao` vira "Sequencial da contratação" — só o sequencial
    // (injetado por popup.js, ver enriquecerSequenciaisContratacao), não o
    // objeto cru com o id interno (pedido do usuário, 2026-10-23).
    if (chave === 'contratacao') {
      return {
        label: 'Sequencial da contratação',
        valor: valor && typeof valor === 'object' && valor.sequencial != null ? String(valor.sequencial) : '',
      }
    }
    return {
      label: formatarChave(chave),
      valor: chave === 'conteudo' ? conteudoTexto(valor) : valorCampoDinamico(chave, valor, contexto),
    }
  })
}

// `conteudo` do texto vem do editor do Betha — pode ser HTML (parágrafos,
// quebras, negrito). No relatório vira texto corrido, uma linha por
// parágrafo, sem as tags. Texto sem tag nenhuma passa direto.
// Entidades HTML mais comuns no editor do Betha (acentos do português
// incluídos): o texto da ata da sessão vem SEM tags, mas com "Licita&ccedil;&atilde;o"
// (processo 713/2026, 2026-12-14).
const ENTIDADES_HTML = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  ordm: 'º',
  ordf: 'ª',
  deg: '°',
  sect: '§',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
  bull: '•',
  middot: '·',
  euro: '€',
}
const BASES_ACENTO = { acute: '\u0301', grave: '\u0300', circ: '\u0302', tilde: '\u0303', uml: '\u0308', cedil: '\u0327' }

function decodificarEntidade(original, codigo) {
  if (codigo[0] === '#') {
    const n = codigo[1].toLowerCase() === 'x' ? parseInt(codigo.slice(2), 16) : parseInt(codigo.slice(1), 10)
    return Number.isNaN(n) || n > 0x10ffff ? original : String.fromCodePoint(n)
  }
  if (ENTIDADES_HTML[codigo] != null) return ENTIDADES_HTML[codigo]
  if (ENTIDADES_HTML[codigo.toLowerCase()] != null) return ENTIDADES_HTML[codigo.toLowerCase()]
  // &aacute; &Ccedil; &otilde;… -> letra + acento combinado, normalizado.
  const m = codigo.match(/^([a-zA-Z])(acute|grave|circ|tilde|uml|cedil)$/)
  return m ? (m[1] + BASES_ACENTO[m[2]]).normalize('NFC') : original
}

function decodificarEntidades(texto) {
  return texto.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, decodificarEntidade)
}

export function conteudoTexto(valor) {
  if (typeof valor !== 'string') return valorTexto(valor)
  if (!/<[a-z!/][^>]*>/i.test(valor)) return decodificarEntidades(valor)
  return decodificarEntidades(
    valor
      .replace(/<\s*br\s*\/?>/gi, '\n')
      .replace(/<\/\s*(p|div|li|h[1-6]|tr)\s*>/gi, '\n')
      .replace(/<[^>]*>/g, ''),
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

// Todos os campos de `campos` (label + valor exibido), com as entidades só
// com id resolvidas pelo que aparecer no registro inteiro (`raw`, que pode ter
// mais chaves do que as exibidas — ex.: os itens que viram tabela própria).
function camposDinamicos(campos, raw) {
  const contexto = { entidades: indexarEntidades(raw) }
  return Object.entries(campos || {}).flatMap(([chave, valor]) => {
    // Valor em reais (`vlTotalSolFornec`, `valorAditivo`…) como a tela: 39.720,00.
    const monetario = /^(vl|valor)[A-Z]/.test(chave) && typeof valor === 'number'
    const campo = { label: formatarChave(chave), valor: monetario ? formatarValor(valor) : valorCampoDinamico(chave, valor, contexto) }
    const codigo = ehChaveOrganograma(chave) ? codigoOrganograma(valor) : ''
    return codigo ? [campo, { label: 'Código do organograma', valor: codigo }] : [campo]
  })
}

// Responsáveis do contrato (fiscal, gestor etc.) em seção própria — pedido
// do usuário: nome, tipo e período de cada um, não misturados nos campos do
// contrato. Formato confirmado ao vivo pelo usuário (2026-09-17) contra o
// retorno real do sub-recurso `responsaveiscontratacao`: nome em
// `responsavel.pessoa.nome`, tipo em `tipoResponsavelContrato.descricao`,
// período em `dataInicioResponsabilidade`/`dataFinalResponsabilidade`.
// Aviso do documento "responsáveis do contrato X" quando não há nenhum —
// mesmo texto no PDF, na página do relatório e no Excel do backend.
export const MENSAGEM_SEM_RESPONSAVEIS = 'O contrato não tem responsáveis cadastrados'

export function montarTabelaResponsaveis(responsaveis) {
  if (!Array.isArray(responsaveis) || !responsaveis.length) return { colunas: [], linhas: [] }
  return {
    colunas: ['Responsável', 'Tipo', 'Período'],
    linhas: responsaveis.map((r) => {
      const pessoa = (r && r.responsavel && r.responsavel.pessoa) || {}
      const tipo = (r && r.tipoResponsavelContrato && r.tipoResponsavelContrato.descricao) || ''
      const periodo = formatarPeriodo(r && r.dataInicioResponsabilidade, r && r.dataFinalResponsabilidade)
      return [pessoa.nome || '', tipo, periodo]
    }),
  }
}

function formatarPeriodo(inicio, fim) {
  const dataInicio = formatarData(inicio)
  const dataFim = formatarData(fim)
  if (dataInicio && dataFim) return `${dataInicio} a ${dataFim}`
  if (dataInicio) return `A partir de ${dataInicio}`
  if (dataFim) return `Até ${dataFim}`
  return ''
}

// Rótulos das telas do Contratos (conferidas no contrato 718/2026,
// 2026-12-14) pras chaves cruas que os documentos mostram por inteiro —
// publicação, texto, solicitação de fornecimento, interação contábil. Só
// chaves sem ambiguidade entre esses cadastros; o resto segue o padrão de
// separar as palavras da chave.
const ROTULOS_CAMPOS = {
  // Publicação
  dataPublicacao: 'Data',
  fonteDivulgacao: 'Meio de divulgação',
  veiculoPublicacao: 'Veículo de publicação',
  nroPublicacao: 'Número',
  tipoPublicacaoContrato: 'Tipo',
  campoAdicional: 'Dados adicionais',
  // Texto
  titulo: 'Título',
  referencia: 'Referência (código)',
  referenciaDesc: 'Referência',
  modeloDocumento: 'Modelo',
  conteudo: 'Conteúdo',
  // Solicitação de fornecimento
  numeroAno: 'Nº e ano da solicitação',
  dataSolicitacao: 'Data da solicitação',
  entidadeContrato: 'Entidade gestora',
  nomeSolicitante: 'Solicitante',
  nomeFornecedor: 'Nome do fornecedor',
  localEntrega: 'Local da entrega',
  prazoEntrega: 'Prazo de entrega',
  referenciaAditivo: 'Referente a aditivo?',
  objetoContratacao: 'Objeto da contratação',
  tipoObjeto: 'Tipo de objeto',
  tipoControleSaldo: 'Controlar saldo por',
  qtdTotalSolFornec: 'Quantidade total solicitada',
  vlTotalSolFornec: 'Valor total da solicitação',
  vlTotalRecebimento: 'Valor total recebido',
  vlTotalAnulacaoRecebimento: 'Valor total de anulações de recebimento',
  vlTotalAnulacaoSoLFornecimento: 'Valor total de anulações da solicitação',
  utilizaAutorizacaoSolicitacao: 'Utiliza autorização da solicitação',
  hasInteracao: 'Possui interação contábil',
  repactuacao: 'Repactuação',
  numeroAnoInteracao: 'Nº e ano na interação',
  // Interação contábil
  dataReferencia: 'Data de referência',
  tipoAcao: 'Tipo de ação (código)',
  tipoAcaoDesc: 'Tipo de ação',
  tipoEmpenho: 'Tipo do empenho',
  entidadeEmpenho: 'Entidade do empenho',
  valorTotalIntegrar: 'Valor total a integrar',
  solicitacaoFornecimento: 'Solicitação de fornecimento',
  // Comuns
  contratacao: 'Contratação',
  numero: 'Número',
  situacao: 'Situação (código)',
  situacaoDesc: 'Situação',
  observacao: 'Observação',
  arquivos: 'Anexos',
  ano: 'Ano',
  id: 'Id',
}

export function formatarChave(chave) {
  if (Object.prototype.hasOwnProperty.call(ROTULOS_CAMPOS, chave)) return ROTULOS_CAMPOS[chave]
  return chave.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase())
}

// Datas SEMPRE em dd/mm/aaaa neste relatório — nunca ISO (aaaa-mm-dd).
function formatarDataBr(d) {
  const dia = String(d.getUTCDate()).padStart(2, '0')
  const mes = String(d.getUTCMonth() + 1).padStart(2, '0')
  const ano = d.getUTCFullYear()
  return `${dia}/${mes}/${ano}`
}

// Detecta string de data ISO (ex.: "2025-06-01" ou "2025-06-01T00:00:00Z")
// entre os campos dinâmicos de aditivo/item — o catálogo desses sub-recursos
// não define tipos, então datas chegam como string solta.
function pareceDataIso(v) {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2})?/.test(v)
}

// Simplifica objetos/listas comuns do Betha pra exibição em relatório — mostra
// só o dado que interessa em vez do objeto/array/string bruta. Ex.:
// - "2025-06-01T00:00:00Z" -> "01/06/2025"
// - contratacao: { numeroTermo, ano, ... } -> "86/2025"
// - tipoAditivo: { descricao, classificacao } -> "Aditivo de Prazo e Valor (Acréscimo)"
// - arquivos: [{ nome, id, tipo }, ...] -> "arquivo1.pdf, arquivo2.pdf"
export function valorTexto(v) {
  if (v == null) return ''
  // Relatório é lido por gente: "Sim/Não" em vez de "true/false" (mesmo
  // rótulo do Excel da Central, valorCelula em backend/src/routes/contratos.ts).
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não'
  if (pareceDataIso(v)) {
    const d = new Date(v)
    if (!Number.isNaN(d.getTime())) return formatarDataBr(d)
  }
  if (Array.isArray(v)) return v.map((item) => valorTexto(item)).join(', ')
  if (typeof v === 'object') {
    if (v.numeroTermo != null) return v.ano != null ? `${v.numeroTermo}/${v.ano}` : String(v.numeroTermo)
    if (v.descricao != null) return String(v.descricao)
    if (v.nome != null) return String(v.nome)
    // Fornecedor/responsável do Betha: o nome fica em `pessoa.nome` (ex.:
    // fornecedor da solicitação de fornecimento, pedido do usuário,
    // 2026-10-14) — sem isso cai no JSON.stringify do objeto inteiro.
    if (v.pessoa && typeof v.pessoa === 'object' && v.pessoa.nome != null) return String(v.pessoa.nome)
    // Objeto vazio (ex.: `protocolo: {}` do processo) não tem nada pra
    // conferir — fica em branco, igual a uma lista vazia.
    if (!Object.keys(v).length) return ''
    // Valor não reconhecido fica como JSON cru de propósito, pra um analista
    // conferir manualmente — não trocar por texto vazio/simplificado.
    return JSON.stringify(v)
  }
  return String(v)
}

// Campo "organograma" (unidade orçamentária) — pedido do usuário: além da
// descrição, mostrar também o código do organograma, que o fallback genérico
// de valorTexto descarta (mostra só `descricao`, igual faz pra tipoAditivo
// etc.). Restrito à chave "organograma" mesmo — não vale pra todo objeto que
// tiver um `codigo` solto, só pra esse campo específico.
function ehChaveOrganograma(chave) {
  return typeof chave === 'string' && /organograma/i.test(chave)
}

// Código do organograma como campo próprio ("Código do organograma"), logo
// abaixo do "Organograma" — pedido do usuário: a solicitação de fornecimento
// mostrava só a descrição. Confirmado no retorno real do Betha (2026-10-28): o
// objeto traz `numero` (ex.: "0200300203", sem máscara) além de `descricao`.
function codigoOrganograma(valor) {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return ''
  return valor.numero != null && typeof valor.numero !== 'object' ? String(valor.numero).trim() : ''
}

// Campo "desdobramento" de uma interação contábil (empenhar/liquidar/pagar) —
// pedido do usuário (2026-09-22): o Betha devolve, pra cada rateio
// orçamentário, um OBJETO cheio de metadados (empenho, natureza de despesa,
// arquivos...) e não só o número do desdobramento em si (ex.:
// "33903900000000"). O fallback genérico de valorTexto cai no
// JSON.stringify(v) desse objeto por não reconhecer nenhuma chave conhecida
// (numeroTermo/descricao/nome) — mostra o campo ilegível no relatório. Aqui
// extrai só `item.desdobramento` de cada rateio (pode vir mais de um, por
// isso o array), unindo por vírgula igual ao restante do relatório.
function ehChaveDesdobramento(chave) {
  return chave === 'desdobramento'
}

function valorDesdobramento(valor) {
  const lista = Array.isArray(valor) ? valor : [valor]
  return lista
    .map((item) => (item && typeof item === 'object' ? item.desdobramento : item))
    .filter((v) => v != null)
    .join(', ')
}

// Número da despesa (ex.: "291") de cada rateio — `despesa.numero` só existe
// quando popup.js já enriqueceu o item (ver enriquecerNumerosDespesa); sem
// isso o campo simplesmente fica em branco no relatório, nunca mostra o id
// interno (`despesa.id`) no lugar por engano.
function valorNumeroDespesa(valor) {
  const lista = Array.isArray(valor) ? valor : [valor]
  return lista
    .map((item) => (item && typeof item === 'object' && item.despesa ? item.despesa.numero ?? item.despesa.numeroDespesa : null))
    .filter((v) => v != null)
    .join(', ')
}

// Descrição e máscara da despesa, como na grade da tela "Editando dados para
// interações" ("Manutenção - Desenvolvimento Econômico -
// 10.002.23.691.0102.2554.3.3.90.30.00"). Vem no detalhe da interação
// (`despesa.descricao`/`mascaraFormatada`, visto ao vivo em 2026-12-14).
function valorDescricaoDespesa(valor) {
  const lista = Array.isArray(valor) ? valor : [valor]
  return lista
    .map((item) => {
      const d = item && typeof item === 'object' ? item.despesa : null
      return d && typeof d === 'object' ? [d.descricao, d.mascaraFormatada].filter(Boolean).join(' - ') : ''
    })
    .filter(Boolean)
    .join(', ')
}

// Recurso da despesa (ex.: "1.500.1001.0500 - MDE") — `despesa.recurso`,
// injetado por popup.js junto com o número da despesa, ou o
// `despesa.recursoContabil` do detalhe; a descrição vem do recursoContabil
// quando houver. Em branco quando não veio nenhum dos dois.
function valorRecursoDespesa(valor) {
  const lista = Array.isArray(valor) ? valor : [valor]
  return lista
    .map((item) => {
      const d = item && typeof item === 'object' ? item.despesa : null
      if (!d || typeof d !== 'object') return null
      const rc = d.recursoContabil && typeof d.recursoContabil === 'object' ? d.recursoContabil : null
      const numero = d.recurso ?? (rc ? rc.numeroFormatado || rc.numero : null)
      if (numero == null) return null
      return rc && rc.descricao ? `${numero} - ${rc.descricao}` : String(numero)
    })
    .filter((v) => v != null)
    .join(', ')
}

// Número/ano do empenho (ex.: 5426/2026) gerado quando a interação é
// contabilizada — pedido do usuário (2026-10-21), ano incluído a pedido de
// 2026-10-27. Confirmado no retorno real do Betha: cada rateio do
// `desdobramento` traz `empenhoContabilidadeBO.numeroEmpenho` (presente em
// empenhar/liquidar/pagar) e, só no "Empenhar", também `numeroEmpenho` direto
// no rateio. O ano vem em `empenhoContabilidadeBO.anoEmpenho` (confirmado no
// retorno real, em empenhar e liquidar); sem ele, mostra só o número.
// Interação não contabilizada fica em branco.
function interacaoContabilizada(raw) {
  const situacao = raw && (raw.situacao || raw.situacaoDesc)
  return typeof situacao === 'string' && /^contabilizad/i.test(situacao.trim())
}

function anoDoEmpenho(...origens) {
  for (const origem of origens) {
    const v = origem && typeof origem === 'object' ? origem.anoEmpenho : null
    if (typeof v === 'number' || (typeof v === 'string' && /^\d{4}$/.test(v.trim()))) return String(v).trim()
  }
  return null
}

function valorNumeroEmpenho(raw) {
  if (!interacaoContabilizada(raw)) return ''
  const lista = Array.isArray(raw.desdobramento) ? raw.desdobramento : []
  const empenhos = lista
    .map((item) => {
      if (!item || typeof item !== 'object') return null
      const bo = item.empenhoContabilidadeBO
      const origemNumero = bo && typeof bo === 'object' && bo.numeroEmpenho != null ? bo : item
      const numero = origemNumero.numeroEmpenho
      if (numero == null) return null
      const ano = anoDoEmpenho(bo, item)
      return ano ? `${numero}/${ano}` : String(numero)
    })
    .filter((v) => v != null)
  return [...new Set(empenhos)].join(', ')
}

// Colunas de cada linha (rateio) da tela "Editando dados para interações" do
// Betha que não são chaves de primeiro nível da interação — pedido do
// usuário (2026-12-09), a começar pelo "Nº do recebimento". Estrutura
// confirmada ao vivo no GET contratacoes/{id}/interacaocontabil/{interacaoId}
// (a listagem `integracao-filtros` NÃO traz `recebimento` nem
// `descricaoDesdobramento`; o service worker completa cada interação com esse
// detalhe): cada item de `desdobramento` traz `descricaoDesdobramento`,
// `valorEmpenho`, `valorIntegrar`, `tipoLiquidacao`/`tipoLiquidacaoDesc`,
// `recebimento` ({ numero, nomeResponsavel, ... }), `arquivos` e, só quando
// preenchido, `subempenho` (formato ainda não visto ao vivo — sem número
// reconhecível cai no JSON cru pra conferência manual).
const ACOES_LIQUIDACAO = new Set(['LIQUIDAR', 'EM_LIQUIDACAO'])

const ROTULO_VALOR_INTEGRAR = {
  EMPENHAR: 'Valor a empenhar',
  EMPENHO_COMPLEMENTAR: 'Valor a empenhar',
  ANULAR_EMPENHO: 'Valor da anulação',
  LIQUIDAR: 'Valor da liquidação',
  EM_LIQUIDACAO: 'Valor da liquidação',
}

function linhasDesdobramento(raw) {
  const lista = raw && raw.desdobramento
  return (Array.isArray(lista) ? lista : [lista]).filter((item) => item && typeof item === 'object')
}

function juntarLinhas(linhas, extrair) {
  return linhas
    .map(extrair)
    .filter((v) => v != null && v !== '')
    .join(', ')
}

function textoMonetario(v) {
  return v != null && v !== '' && !Number.isNaN(Number(v)) ? `R$ ${formatarValor(v)}` : null
}

function textoSubempenho(sub) {
  if (sub == null || sub === '') return null
  if (typeof sub !== 'object') return String(sub)
  const numero = sub.numeroSubempenho ?? sub.numeroSubEmpenho ?? sub.numero
  if (numero == null || typeof numero === 'object') return valorTexto(sub)
  const ano = sub.anoSubempenho ?? sub.anoSubEmpenho ?? sub.ano ?? sub.anoEmpenho
  return ano != null ? `${numero}/${ano}` : String(numero)
}

// Mesmo texto da tela: "1 - Recebido por Camila da Silva Santos".
function textoRecebimento(rec) {
  if (rec == null || rec === '') return null
  if (typeof rec !== 'object') return String(rec)
  if (rec.numero == null) return valorTexto(rec)
  return rec.nomeResponsavel ? `${rec.numero} - Recebido por ${rec.nomeResponsavel}` : String(rec.numero)
}

export function camposLinhasInteracao(raw) {
  const linhas = linhasDesdobramento(raw)
  const tipoAcao = raw && typeof raw.tipoAcao === 'string' ? raw.tipoAcao : ''
  const liquidacao = ACOES_LIQUIDACAO.has(tipoAcao)
  const campos = []
  // Linha só aparece quando faz sentido pra ação ou quando algum rateio tem valor.
  const incluir = (label, valor, sempre) => {
    if (sempre || valor) campos.push({ label, valor })
  }

  incluir(
    'Descrição do desdobramento',
    juntarLinhas(
      linhas,
      (l) => l.descricaoDesdobramento ?? (l.naturezaDespesaContabil && l.naturezaDespesaContabil.descricao),
    ),
    false,
  )
  incluir('Subempenho', juntarLinhas(linhas, (l) => textoSubempenho(l.subempenho)), liquidacao)
  incluir('Nº do recebimento', juntarLinhas(linhas, (l) => textoRecebimento(l.recebimento)), liquidacao)
  incluir(
    'Valor do empenho',
    juntarLinhas(linhas, (l) =>
      textoMonetario(l.valorEmpenho ?? (l.empenhoContabilidadeBO && l.empenhoContabilidadeBO.valorEmpenho)),
    ),
    false,
  )
  incluir('Tipo de liquidação', juntarLinhas(linhas, (l) => l.tipoLiquidacaoDesc || l.tipoLiquidacao), liquidacao)
  incluir(
    ROTULO_VALOR_INTEGRAR[tipoAcao] || 'Valor a integrar',
    juntarLinhas(linhas, (l) => textoMonetario(l.valorIntegrar)),
    false,
  )
  incluir(
    'Anexos da linha',
    juntarLinhas(linhas, (l) => (Array.isArray(l.arquivos) && l.arquivos.length ? valorTexto(l.arquivos) : null)),
    false,
  )
  return campos
}

// Fornecedor da interação — a tela mostra o da solicitação de fornecimento
// (`nomeFornecedor`, confirmado ao vivo em 2026-12-09); sem solicitação, cai
// no recebimento da linha e, por fim, no fornecedor do contrato.
function fornecedorInteracao(raw, fornecedorContrato) {
  const sf = raw && raw.solicitacaoFornecimento
  const candidatos = [
    sf && sf.nomeFornecedor,
    sf && sf.fornecedor && sf.fornecedor.pessoa && sf.fornecedor.pessoa.nome,
    raw && raw.fornecedor ? valorTexto(raw.fornecedor) : null,
    ...linhasDesdobramento(raw).map((l) => l.recebimento && l.recebimento.nomeFornecedor),
    fornecedorContrato,
  ]
  const nome = candidatos.find((v) => typeof v === 'string' && v.trim())
  return nome ? nome.trim() : ''
}

// Campo "solicitacaoFornecimento" de uma interação contábil — pedido do
// usuário (2026-10-14): o Betha devolve o objeto inteiro da solicitação, mas
// só interessa o número/ano formatado (`numeroAno`, ex.: "4641/2025"). Sem
// isso o fallback genérico de valorTexto cai no JSON.stringify do objeto.
function ehChaveSolicitacaoFornecimento(chave) {
  return chave === 'solicitacaoFornecimento'
}

function valorSolicitacaoFornecimento(valor) {
  const lista = Array.isArray(valor) ? valor : [valor]
  return lista
    .map((item) => (item && typeof item === 'object' ? item.numeroAno : item))
    .filter((v) => v != null)
    .join(', ')
}

// Campo "aditivo" da solicitação de fornecimento — pedido do usuário
// (2026-10-23): o Betha devolve só `{ arquivos: [], id }`; popup.js completa
// com o aditivo da listagem de alterações (ver enriquecerAditivosSolicitacoes).
// Mostra o sequencial (o mesmo do documento "aditivo N"), o tipo, a data e o
// valor (pedido do usuário, 2026-10-23), ex.: "4 (Renovação Contratual) -
// 27/11/2025 - R$ 50.510,16". Data/valor ausentes simplesmente não aparecem.
// Sem sequencial (aditivo não resolvido) cai no valorTexto, que mantém o JSON
// cru pra conferência manual.
function ehChaveAditivo(chave) {
  return chave === 'aditivo'
}

function valorAditivo(valor) {
  if (valor.sequencial == null) return valorTexto(valor)
  const tipo = valor.tipoAditivo && valor.tipoAditivo.descricao
  const data = formatarData(valor.dataAditivoFonte || valor.dataAssinatura || valor.dataAditivo)
  const montante = valor.valorAditivo ?? valor.valor
  return [
    tipo ? `${valor.sequencial} (${tipo})` : String(valor.sequencial),
    data,
    montante != null ? `R$ ${formatarValor(montante)}` : '',
  ]
    .filter(Boolean)
    .join(' - ')
}

// Veículo de publicação (campo da publicação do contrato cuja chave contém
// "veiculo") — pedido do usuário (2026-10-19): o nome exibido é o do
// fornecedor do veículo, `fornecedor.pessoa.nome` (ex.: "MUNICIPIO DE ARROIO
// DO TIGRE"), formato confirmado ao vivo em `veiculospublicacao` do Compras.
// Veículo sem esse nome cai no valorTexto (e no JSON cru, se nada servir).
function ehChaveVeiculo(chave) {
  return typeof chave === 'string' && /veiculo/i.test(chave)
}

function nomeVeiculo(item) {
  const pessoa = item && typeof item === 'object' && item.fornecedor && item.fornecedor.pessoa
  return pessoa && pessoa.nome != null ? String(pessoa.nome) : valorTexto(item)
}

// Entidade (`entidade`, `entidadeContrato`, `entidadeParticipante`…) — o
// Betha costuma devolver só `{ id }` (ex.: "Entidade Contrato" da solicitação
// de fornecimento, "Entidade" do processo; confirmado nos relatórios gerados
// pelo usuário, 2026-10-21), mas o cadastro completo, com `nome`, aparece em
// outro ponto do mesmo registro (a própria `entidade` da solicitação, a
// entidade aninhada no histórico do processo...). `indexarEntidades` varre o
// registro inteiro e monta id -> nome só a partir de objetos sob chaves de
// entidade, pra não confundir com ids de outros cadastros.
function ehChaveEntidade(chave) {
  return typeof chave === 'string' && /^entidade/i.test(chave)
}

export function indexarEntidades(raiz) {
  const nomes = new Map()
  const visitar = (no, chave) => {
    if (Array.isArray(no)) {
      no.forEach((item) => visitar(item, chave))
      return
    }
    if (!no || typeof no !== 'object') return
    if (ehChaveEntidade(chave) && no.id != null && no.nome != null && !nomes.has(String(no.id))) {
      nomes.set(String(no.id), String(no.nome))
    }
    for (const [k, v] of Object.entries(no)) visitar(v, k)
  }
  visitar(raiz, '')
  return nomes
}

// `entidadeParticipante` (despesas do processo) embrulha a entidade em
// `{ entidade: { id }, orgaoExterno }`. Devolve null quando não resolve, pra
// cair no valorTexto (e no JSON cru).
function nomeEntidade(valor, entidades) {
  const alvo = valor.entidade && typeof valor.entidade === 'object' ? valor.entidade : valor
  if (alvo.nome != null) return String(alvo.nome)
  const nome = alvo.id != null && entidades ? entidades.get(String(alvo.id)) : undefined
  if (nome) return nome
  if (valor.orgaoExterno && typeof valor.orgaoExterno === 'object' && !valor.entidade) return valorTexto(valor.orgaoExterno)
  return null
}

// `contexto.entidades` vem de indexarEntidades (opcional — sem ele, entidade
// só com id fica como JSON cru).
export function valorCampoDinamico(chave, valor, contexto = {}) {
  if (CHAVES_ENUM.has(chave) && typeof valor === 'string' && /^[A-Z][A-Z0-9_]*$/.test(valor)) return rotuloEnum(valor)
  if (CHAVES_SIM_NAO.has(chave) && (valor === 'S' || valor === 'N')) return valor === 'S' ? 'Sim' : 'Não'
  if (ehChaveEntidade(chave) && valor && typeof valor === 'object' && !Array.isArray(valor)) {
    const nome = nomeEntidade(valor, contexto.entidades)
    if (nome != null) return nome
  }
  if (ehChaveSolicitacaoFornecimento(chave) && valor != null) {
    return valorSolicitacaoFornecimento(valor)
  }
  if (ehChaveAditivo(chave) && valor && typeof valor === 'object' && !Array.isArray(valor)) {
    return valorAditivo(valor)
  }
  if (ehChaveVeiculo(chave) && valor && typeof valor === 'object') {
    return Array.isArray(valor) ? valor.map(nomeVeiculo).join(', ') : nomeVeiculo(valor)
  }
  if (ehChaveOrganograma(chave) && valor && typeof valor === 'object' && !Array.isArray(valor)) {
    const descricao = valor.descricao != null ? String(valor.descricao) : ''
    const codigo = valor.codigo != null ? String(valor.codigo) : ''
    if (descricao && codigo) return `${descricao} (${codigo})`
  }
  if (ehChaveDesdobramento(chave) && valor != null) {
    return valorDesdobramento(valor)
  }
  return valorTexto(valor)
}

export function formatarData(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return String(iso)
  return formatarDataBr(d)
}

export function formatarValor(v) {
  if (v == null) return ''
  const n = Number(v)
  if (Number.isNaN(n)) return String(v)
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function formatarCpfCnpj(valor) {
  const d = String(valor || '').replace(/\D/g, '')
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  return d
}

// "Dados adicionais" do processo (`camposAdicionais`, buscado pelo service
// worker em processosadministrativo/campos-adicionais/{id}): um bloco por
// configuração (TCE, Portal de Compras Públicas, Compras.gov.br…), só com os
// campos preenchidos, valor como a tela mostra — opção pela descrição ("1" ->
// "Aberto"), data/hora em dd/mm/aaaa hh:mm:ss, decimal com vírgula.
export function valorCampoAdicional(campo) {
  const valor = campo && campo.valor
  if (valor == null || valor === '') return ''
  if (Array.isArray(campo.opcoes)) {
    const valores = Array.isArray(valor) ? valor : [valor]
    return valores
      .map((v) => {
        const opcao = campo.opcoes.find((o) => o && String(o.valor) === String(v))
        if (opcao && opcao.descricao != null) return String(opcao.descricao)
        if (v === 'true' || v === true) return 'Sim'
        if (v === 'false' || v === false) return 'Não'
        return String(v)
      })
      .join(', ')
  }
  if (typeof valor === 'object') return valorTexto(valor)
  const texto = String(valor)
  const dataHora = texto.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2})?))?/)
  if (dataHora && /^DATE/i.test(campo.formato || '')) return `${dataHora[3]}/${dataHora[2]}/${dataHora[1]}${dataHora[4] ? ` ${dataHora[4]}` : ''}`
  if (/^(DECIMAL|MONETARIO|MOEDA)/i.test(campo.formato || '') && !Number.isNaN(Number(texto))) return formatarValor(texto)
  if (/^(CPF|CNPJ|CPF_CNPJ)$/i.test(campo.formato || '')) return formatarCpfCnpj(texto) || texto
  // SELECT sem lista de opções no registro (TCE do Contratos: "NAO"/"SIM").
  if (texto === 'true' || texto === 'SIM') return 'Sim'
  if (texto === 'false' || texto === 'NAO') return 'Não'
  return texto
}

// Mesmos blocos pra qualquer cadastro com "Dados adicionais" (processo, ata,
// ocorrência da ata) — formato de buscarCamposAdicionais no service worker.
export function montarDadosAdicionais(camposAdicionais) {
  const configuracoes = Array.isArray(camposAdicionais) ? camposAdicionais : []
  return configuracoes
    .map((c) => {
      const grupos = Array.isArray(c && c.grupos) ? c.grupos : []
      const varios = grupos.filter((g) => g && Array.isArray(g.campos) && g.campos.length).length > 1
      const campos = grupos.flatMap((g) =>
        (Array.isArray(g && g.campos) ? g.campos : [])
          .map((campo) => ({
            label: varios && g.titulo ? `${g.titulo} — ${campo.titulo}` : String(campo.titulo || ''),
            valor: valorCampoAdicional(campo),
          }))
          .filter((campo) => campo.valor !== ''),
      )
      return { titulo: `dados adicionais — ${(c && c.descricao) || 'campos adicionais'}`, campos }
    })
    .filter((bloco) => bloco.campos.length)
}
