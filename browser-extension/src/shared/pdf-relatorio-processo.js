// PDFs do relatório de um processo administrativo do Betha Compras Cloud —
// equivalente de pdf-relatorio.js (contratos), reaproveitando os mesmos
// blocos de desenho. Um PDF por documento: o do próprio processo (campos +
// tabelas de itens, lotes e participantes) e um por sub-recurso que tenha
// registros (pareceres, sessões de julgamento, atos finais, despesas,
// histórico e textos), com todos os campos de cada registro. As atas de
// registro de preço saem à parte, um PDF por ata (ver listarDocumentosAta).
import {
  MENSAGEM_SEM_ATAS,
  MENSAGEM_SEM_OCORRENCIAS_ATA,
  MENSAGEM_SEM_PARTICIPANTES,
  PASTA_ATAS_REGISTRO_PRECO,
  mensagemSemRegistrosTabela,
  SUBRECURSOS_EM_TABELA,
  montarCamposProcesso,
  montarDadosAdicionaisProcesso,
  montarDocumentosParticipantesIndividuais,
  montarDocumentosSubrecursos,
  montarTabelaAnexadosProcesso,
  montarTabelaGenerica,
  subrecurso,
  tituloProcesso,
} from './campos-relatorio-processo.js'
import {
  desenharTabelaCampos,
  desenharTabelaDinamica,
  desenharAviso,
  desenharTitulo,
  finalizarDocumento,
  gerarPdfSemRegistros,
  novoDocumento,
  slug,
} from './pdf-relatorio.js'
import { MENSAGEM_SEM_ITENS } from './campos-relatorio.js'

// PDF do processo: dados + tabelas de itens, lotes e participantes.
export function gerarPdfProcesso(processo) {
  const { doc, cursor: inicio } = novoDocumento(tituloProcesso(processo))
  let cursor = desenharTabelaCampos(doc, inicio, montarCamposProcesso(processo))

  // Aba "Dados adicionais" da tela do processo (TCE, Portal de Compras…).
  for (const bloco of montarDadosAdicionaisProcesso(processo)) {
    cursor = desenharTitulo(doc, cursor, bloco.titulo)
    cursor = desenharTabelaCampos(doc, cursor, bloco.campos)
  }

  // Toda tabela sai sempre — sem registros, com o aviso (pedido do usuário,
  // 2026-12-11).
  for (const { chave, rotulo, excluir, montar } of SUBRECURSOS_EM_TABELA) {
    const registros = subrecurso(processo, chave)
    cursor = desenharTitulo(doc, cursor, `${rotulo} (${registros.length})`)
    if (!registros.length) {
      cursor = desenharAviso(doc, cursor, mensagemSemRegistrosTabela(rotulo))
      continue
    }

    const tabela = montar ? montar(registros, processo) : montarTabelaGenerica(registros, excluir, processo)
    cursor = desenharTabelaDinamica(doc, cursor, tabela)

    cursor = desenharAvisoOmitidas(doc, cursor, tabela.omitidas)
  }

  // Trilha de auditoria dos anexos: quem anexou cada arquivo e quando.
  desenharTabelaAnexados(doc, cursor, montarTabelaAnexadosProcesso(processo))

  return finalizarDocumento(doc)
}

function desenharTabelaAnexados(doc, cursor, tabela) {
  if (!tabela || !tabela.linhas.length) return cursor
  return desenharTabelaDinamica(doc, desenharTitulo(doc, cursor, 'Anexados por'), tabela)
}

// Aviso abaixo de uma tabela que não coube inteira no PDF.
function desenharAvisoOmitidas(doc, cursor, omitidas) {
  if (!(omitidas > 0)) return cursor
  return desenharAviso(doc, cursor, `Mais ${omitidas} campo(s) por registro estão no relatório em Excel da Central de Dados.`, 8)
}

// PDF de UM sub-recurso: cada registro é um bloco com todos os campos. Sem
// registros (só os documentos que saem sempre, como o de textos), o aviso
// `documento.vazio`.
export function gerarPdfSubrecurso(documento) {
  const { doc, cursor: inicioDoc } = novoDocumento(documento.titulo)
  let cursor = inicioDoc
  if (!documento.blocos.length && documento.vazio) {
    cursor = desenharAviso(doc, cursor, documento.vazio)
  }
  // Histórico: resumo cronológico (quem, quando, situação) antes do detalhe.
  if (documento.tabelaHistorico && documento.tabelaHistorico.linhas.length) {
    cursor = desenharTitulo(doc, cursor, `Trilha de auditoria (${documento.tabelaHistorico.linhas.length})`)
    cursor = desenharTabelaDinamica(doc, cursor, documento.tabelaHistorico)
  }
  for (const bloco of documento.blocos) {
    cursor = desenharTitulo(doc, cursor, bloco.titulo)
    cursor = desenharTabelaCampos(doc, cursor, bloco.campos)
  }
  // Quadros em tabela (ex.: a classificação, um por agrupamento).
  for (const { titulo, tabela } of documento.tabelas || []) {
    if (!tabela.linhas.length) continue
    cursor = desenharTitulo(doc, cursor, titulo)
    cursor = desenharTabelaDinamica(doc, cursor, tabela)
  }
  return finalizarDocumento(doc)
}

// Documentos a gerar — um pro processo e um por sub-recurso (sem registros,
// com o aviso) — sem gerar os bytes ainda (`gerar` é preguiçoso, pra um erro num documento
// não derrubar os demais; mesma regra de listarDocumentosRelatorio).
// As atas de registro de preço ficam de fora: cada uma vai pra sua subpasta
// em PASTA_ATAS_REGISTRO_PRECO (ver listarDocumentosAta).
export function listarDocumentosProcesso(processo) {
  const documentos = [{ nome: `${slug(tituloProcesso(processo))}.pdf`, gerar: () => gerarPdfProcesso(processo) }]
  for (const documento of montarDocumentosSubrecursos(processo)) {
    if (documento.chave === 'atas' || documento.chave === 'participantes') continue
    documentos.push({ nome: `${slug(documento.arquivo || documento.titulo)}.pdf`, gerar: () => gerarPdfSubrecurso(documento) })
  }
  return documentos
}

// Um PDF por participante (com as propostas dele), pra pasta
// PASTA_PARTICIPANTES do zip. Sem participantes, a pasta sai mesmo assim, com
// um PDF só com o aviso.
export function listarDocumentosParticipantes(processo) {
  const documentos = montarDocumentosParticipantesIndividuais(processo)
  if (!documentos.length) {
    const titulo = `participantes do ${tituloProcesso(processo)}`
    return [{ nome: `${slug(titulo)}.pdf`, gerar: () => gerarPdfSemRegistros(titulo, MENSAGEM_SEM_PARTICIPANTES) }]
  }
  return documentos.map((documento) => ({
    nome: `${slug(documento.titulo)}.pdf`,
    gerar: () => gerarPdfParticipante(documento),
  }))
}

// PDF de UM participante: os campos dele e, em lista, as propostas por item.
function gerarPdfParticipante(documento) {
  const { doc, cursor: inicio } = novoDocumento(documento.titulo)
  let cursor = inicio
  for (const bloco of documento.blocosParticipante) {
    cursor = desenharTitulo(doc, cursor, bloco.titulo)
    cursor = desenharTabelaCampos(doc, cursor, bloco.campos)
  }
  const { propostas } = documento
  cursor = desenharTitulo(doc, cursor, `Propostas do participante (${propostas.linhas.length})`)
  if (propostas.linhas.length) {
    cursor = desenharTabelaDinamica(doc, cursor, propostas)
    desenharAvisoOmitidas(doc, cursor, propostas.omitidas)
  } else {
    desenharAviso(doc, cursor, 'Nenhuma proposta encontrada')
  }
  return finalizarDocumento(doc)
}

// PDF de UMA ata de registro de preço (ver montarAtasRegistroPreco): todos os
// campos da ata e a tabela dos itens dela (ou o aviso, sem itens).
export function gerarPdfAta(ata) {
  const { doc, cursor: inicio } = novoDocumento(ata.titulo)
  let cursor = desenharTabelaCampos(doc, inicio, ata.campos)
  // Aba "Dados adicionais" do cadastro da ata (Licitacon/TCE-RS…).
  for (const bloco of ata.dadosAdicionais || []) {
    cursor = desenharTitulo(doc, cursor, bloco.titulo)
    cursor = desenharTabelaCampos(doc, cursor, bloco.campos)
  }
  cursor = desenharTitulo(doc, cursor, `Itens da ata (${ata.itens.linhas.length})`)
  if (ata.itens.linhas.length) {
    cursor = desenharTabelaDinamica(doc, cursor, ata.itens)
    cursor = desenharAvisoOmitidas(doc, cursor, ata.itens.omitidas)
  } else {
    cursor = desenharAviso(doc, cursor, MENSAGEM_SEM_ITENS)
  }
  // Aba "Entidades" da edição de cada item.
  if (ata.entidadesItens && ata.entidadesItens.linhas.length) {
    cursor = desenharTitulo(doc, cursor, 'Entidades participantes por item')
    cursor = desenharTabelaDinamica(doc, cursor, ata.entidadesItens)
  }
  desenharTabelaAnexados(doc, cursor, ata.tabelaAnexados)
  return finalizarDocumento(doc)
}

export function listarDocumentosAta(ata) {
  return [{ nome: `${slug(ata.titulo)}.pdf`, gerar: () => gerarPdfAta(ata) }]
}

// Um PDF por ocorrência (adendo) da ata, pra pasta "Ocorrências ata N" dentro
// da subpasta da ata. Ata sem ocorrências: a pasta sai com um PDF só com o
// aviso (pedido do usuário, 2026-12-11).
function gerarPdfOcorrenciaAta(titulo, bloco) {
  const { doc, cursor: inicio } = novoDocumento(titulo)
  let cursor = desenharTitulo(doc, inicio, bloco.titulo)
  cursor = desenharTabelaCampos(doc, cursor, bloco.campos)
  for (const adicional of bloco.dadosAdicionais || []) {
    cursor = desenharTitulo(doc, cursor, adicional.titulo)
    cursor = desenharTabelaCampos(doc, cursor, adicional.campos)
  }
  cursor = desenharTitulo(doc, cursor, `Itens da ocorrência (${bloco.itens.linhas.length})`)
  if (bloco.itens.linhas.length) desenharTabelaDinamica(doc, cursor, bloco.itens)
  else desenharAviso(doc, cursor, 'Nenhum item vinculado a esta ocorrência')
  return finalizarDocumento(doc)
}

export function listarDocumentosOcorrenciasAta(ata) {
  if (!ata.ocorrencias.length) {
    const titulo = `ocorrências da ${ata.titulo}`
    return [{ nome: `${slug(titulo)}.pdf`, gerar: () => gerarPdfSemRegistros(titulo, MENSAGEM_SEM_OCORRENCIAS_ATA) }]
  }
  return ata.ocorrencias.map((bloco, i) => {
    const titulo = `ocorrência ${i + 1} da ${ata.titulo}`
    return { nome: `${slug(titulo)}.pdf`, gerar: () => gerarPdfOcorrenciaAta(titulo, bloco) }
  })
}

// Processo de registro de preço ainda sem nenhuma ata: a pasta
// PASTA_ATAS_REGISTRO_PRECO sai mesmo assim, com um PDF avisando.
export function listarDocumentosSemAtas(processo) {
  const titulo = `${PASTA_ATAS_REGISTRO_PRECO.toLowerCase()} do ${tituloProcesso(processo)}`
  return [{ nome: `${slug(titulo)}.pdf`, gerar: () => gerarPdfSubrecurso({ titulo, blocos: [], vazio: MENSAGEM_SEM_ATAS }) }]
}
