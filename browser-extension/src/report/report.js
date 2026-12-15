import {
  montarCamposRelatorio,
  montarSecoesAditivos,
  montarSecoesApostilamentos,
  montarSecoesRescisoes,
  montarSecoesSuspensoes,
  montarSecoesOutrasAlteracoes,
  montarTabelaItens,
  montarTabelaHistoricoAnexos,
  montarTabelaResponsaveis,
  montarSecoesSolicitacoesFornecimento,
  montarSecoesInteracoesContabilidade,
  montarSecoesRecebimentos,
  montarDocumentoPublicacoes,
  montarDocumentoDespesas,
  montarDocumentoTextos,
  montarDadosAdicionais,
  MENSAGEM_SEM_RESPONSAVEIS,
  MENSAGEM_SEM_DESPESAS,
  MENSAGEM_SEM_TEXTOS,
  MENSAGEM_SEM_PUBLICACOES,
  MENSAGEM_SEM_ITENS,
  MENSAGEM_SEM_ITENS_CONTRATO,
  MENSAGEM_SEM_HISTORICO,
  MENSAGEM_SEM_ANULACOES,
  COLECOES_CONTRATO,
} from '../shared/campos-relatorio.js'
import { criarZip } from '../shared/zip.js'
import { formatarTitulo } from '../shared/titulo.js'
import { listarDocumentosRelatorio } from '../shared/pdf-relatorio.js'
import { criarTabelaCampos, criarTabelaDinamica } from '../shared/dom-relatorio.js'
import { baixarBlob, coletarArquivosPacote } from '../shared/pacote.js'
import { coletarAnexosContrato, nomeArquivoZipContrato, pastaAnexosContrato } from '../shared/pacote-contrato.js'

const STORAGE_KEY = 'centralDados.relatorioAtual'

// Gera o PDF do relatório e baixa cada anexo via service worker (que tem a
// sessão do Betha), agrupando tudo num único .zip (pedido do usuário — em
// vez de um download separado por arquivo). Um PDF por documento (contrato,
// cada aditivo, cada solicitação de fornecimento) — pedido do usuário:
// relatórios separados, não um único PDF juntando tudo.
async function montarPacoteRelatorio(contrato, anexos, container) {
  const titulo = document.createElement('h2')
  titulo.textContent = formatarTitulo('Anexos e relatório em PDF')
  container.appendChild(titulo)

  const lista = document.createElement('ul')
  lista.className = 'lista-anexos'
  container.appendChild(lista)

  const baixados = await coletarArquivosPacote({
    documentos: listarDocumentosRelatorio(contrato),
    anexos,
    pasta: pastaAnexosContrato(contrato),
    lista,
  })
  if (!baixados.length) return

  const nomeZip = nomeArquivoZipContrato(contrato)
  baixarBlob(criarZip(baixados), nomeZip)

  const resumo = document.createElement('p')
  resumo.className = 'sem-itens'
  resumo.textContent = `${baixados.length} arquivo(s) agrupado(s) em ${nomeZip}`
  container.appendChild(resumo)
}

// Tabela "Anexados por" (quem anexou cada arquivo e quando) — nada se não
// houver anexo com autor/data.
function adicionarAnexadosPor(container, tabela) {
  const tabelaDom = criarTabelaDinamica(tabela)
  if (!tabelaDom) return
  const h4 = document.createElement('h4')
  h4.textContent = formatarTitulo('Anexados por')
  container.appendChild(h4)
  container.appendChild(tabelaDom)
}

// Blocos "dados adicionais — <configuração>" (montarDadosAdicionais).
function adicionarDadosAdicionais(container, blocos, tag) {
  for (const bloco of blocos || []) {
    const titulo = document.createElement(tag)
    titulo.textContent = formatarTitulo(bloco.titulo)
    container.appendChild(titulo)
    container.appendChild(criarTabelaCampos(bloco.campos))
  }
}

// Mensagem em itálico cinza (ex.: "Sem itens vinculados").
function adicionarAviso(container, texto) {
  const p = document.createElement('p')
  p.className = 'sem-itens'
  p.textContent = texto
  container.appendChild(p)
}

// Tabela ou, sem linhas, o aviso — nenhuma seção/subseção some quando vem
// vazia (pedido do usuário, 2026-12-11: todo relatório aparece sempre).
function adicionarTabelaOuAviso(container, tabela, aviso) {
  const tabelaDom = criarTabelaDinamica(tabela)
  if (tabelaDom) container.appendChild(tabelaDom)
  else adicionarAviso(container, aviso)
}

// Subtítulo + tabela (ou o aviso), dentro do bloco de um registro.
function adicionarSubsecao(container, titulo, tabela, aviso) {
  const h4 = document.createElement('h4')
  h4.textContent = formatarTitulo(titulo)
  container.appendChild(h4)
  adicionarTabelaOuAviso(container, tabela, aviso)
}

// Título "<Rótulo> (N)" da seção; sem registros, já vem com o aviso.
function iniciarSecao(id, rotulo, quantidade, aviso) {
  const container = document.getElementById(id)
  const titulo = document.createElement('h2')
  titulo.textContent = formatarTitulo(`${rotulo} (${quantidade})`)
  container.appendChild(titulo)
  if (!quantidade) adicionarAviso(container, aviso)
  return container
}

// Bloco de um registro (aditivo, solicitação…): título + tabela de campos.
function novoBloco(titulo, campos) {
  const bloco = document.createElement('div')
  bloco.className = 'aditivo-secao'
  const h3 = document.createElement('h3')
  h3.textContent = formatarTitulo(titulo)
  bloco.appendChild(h3)
  if (campos) bloco.appendChild(criarTabelaCampos(campos))
  return bloco
}

async function carregar() {
  const stored = await chrome.storage.local.get(STORAGE_KEY)
  const contrato = stored[STORAGE_KEY]

  if (!contrato) {
    document.getElementById('vazio').hidden = false
    document.getElementById('imprimir').disabled = true
    return
  }

  document.getElementById('tabela').replaceWith(criarTabelaCampos(montarCamposRelatorio(contrato)))

  // Itens do contrato — logo abaixo dos dados do contrato (e dos dados
  // adicionais, quando houver).
  const containerItensContrato = document.getElementById('itensContrato')
  adicionarDadosAdicionais(containerItensContrato, montarDadosAdicionais(contrato.camposAdicionais), 'h2')
  const tabelaItensContrato = montarTabelaItens(contrato.itens)
  const tituloItens = document.createElement('h2')
  tituloItens.textContent = formatarTitulo(`Itens do contrato (${tabelaItensContrato.linhas.length})`)
  containerItensContrato.appendChild(tituloItens)
  adicionarTabelaOuAviso(containerItensContrato, tabelaItensContrato, MENSAGEM_SEM_ITENS_CONTRATO)

  // Quem anexou cada arquivo do contrato e quando.
  adicionarAnexadosPor(containerItensContrato, montarTabelaHistoricoAnexos(contrato.arquivos))

  // Responsáveis do contrato (fiscal, gestor etc.) — seção própria com nome,
  // tipo e período de cada um, em vez de um campo único na tabela principal.
  const tabelaResponsaveis = montarTabelaResponsaveis(contrato.responsaveis)
  const containerResponsaveis = iniciarSecao('responsaveis', 'Responsáveis', tabelaResponsaveis.linhas.length, MENSAGEM_SEM_RESPONSAVEIS)
  if (tabelaResponsaveis.linhas.length) containerResponsaveis.appendChild(criarTabelaDinamica(tabelaResponsaveis))

  // Daqui pra baixo toda seção aparece sempre: sem registros, com o aviso.
  const secoesAditivos = montarSecoesAditivos(contrato.aditivos)
  const containerAditivos = iniciarSecao('aditivos', 'Aditivos', secoesAditivos.length, COLECOES_CONTRATO.aditivos.vazio)
  for (const secao of secoesAditivos) {
    const bloco = novoBloco(secao.titulo, secao.campos)
    // Itens vinculados a ESTE aditivo, logo abaixo dos dados dele — ou a
    // mensagem explícita de que não há nenhum (aditivo sem itens é um estado
    // normal, não um erro).
    adicionarTabelaOuAviso(bloco, secao.tabelaItens, `Aditivo ${secao.numero} sem itens vinculados`)
    adicionarAnexadosPor(bloco, secao.tabelaHistoricoAnexos)
    containerAditivos.appendChild(bloco)
  }

  // Apostilamentos — mesma estrutura dos aditivos. Rescisões, suspensões e
  // alterações de tipo desconhecido seguem o mesmo formato (também são
  // alterações contratuais).
  const alteracoesSemItens = [
    { id: 'apostilamentos', rotulo: 'Apostilamentos', secoes: montarSecoesApostilamentos(contrato.apostilamentos) },
    { id: 'rescisoes', rotulo: 'Rescisões', secoes: montarSecoesRescisoes(contrato.rescisoes) },
    { id: 'suspensoes', rotulo: 'Suspensões', secoes: montarSecoesSuspensoes(contrato.suspensoes) },
    { id: 'outrasAlteracoes', rotulo: 'Outras alterações', secoes: montarSecoesOutrasAlteracoes(contrato.outrasAlteracoes) },
  ]
  for (const { id, rotulo, secoes } of alteracoesSemItens) {
    const container = iniciarSecao(id, rotulo, secoes.length, COLECOES_CONTRATO[id].vazio)
    for (const secao of secoes) {
      const bloco = novoBloco(secao.titulo, secao.campos)
      adicionarTabelaOuAviso(bloco, secao.tabelaItens, MENSAGEM_SEM_ITENS)
      adicionarAnexadosPor(bloco, secao.tabelaHistoricoAnexos)
      container.appendChild(bloco)
    }
  }

  // Solicitações de fornecimento vinculadas ao contrato — cada uma com TODOS
  // os campos que a API devolveu (pedido do usuário: "todas as
  // informações"), no mesmo estilo de seção dos aditivos.
  const secoesSf = montarSecoesSolicitacoesFornecimento(contrato.solicitacoesFornecimento, contrato)
  const containerSf = iniciarSecao(
    'solicitacoesFornecimento',
    'Solicitações de fornecimento',
    secoesSf.length,
    COLECOES_CONTRATO.solicitacoesFornecimento.vazio,
  )
  for (const secao of secoesSf) {
    const bloco = novoBloco(secao.titulo, secao.campos)

    // Itens vinculados a ESTA solicitação, logo abaixo dos dados dela — ou a
    // mensagem explícita de que não há nenhum (mesmo estilo dos aditivos).
    adicionarTabelaOuAviso(bloco, secao.tabelaItens, `${secao.titulo} sem itens vinculados`)

    // Aba "Despesas" e "Dados adicionais" da solicitação.
    adicionarSubsecao(bloco, `Despesas (${secao.tabelaDespesas.linhas.length})`, secao.tabelaDespesas, MENSAGEM_SEM_DESPESAS)
    adicionarDadosAdicionais(bloco, secao.dadosAdicionais, 'h4')

    // Histórico (quem registrou cada situação e quando).
    adicionarSubsecao(bloco, 'Histórico', secao.tabelaHistorico, MENSAGEM_SEM_HISTORICO)

    // Anulações desta solicitação — cada uma com todos os campos e os itens
    // anulados; sem nenhuma, o aviso.
    const h4Anulacoes = document.createElement('h4')
    h4Anulacoes.textContent = formatarTitulo(`Anulações (${secao.anulacoes.length})`)
    bloco.appendChild(h4Anulacoes)
    if (!secao.anulacoes.length) adicionarAviso(bloco, MENSAGEM_SEM_ANULACOES)

    for (const anulacao of secao.anulacoes) {
      const h4Anulacao = document.createElement('h4')
      h4Anulacao.textContent = formatarTitulo(anulacao.titulo)
      bloco.appendChild(h4Anulacao)
      bloco.appendChild(criarTabelaCampos(anulacao.campos))
      adicionarTabelaOuAviso(bloco, anulacao.tabelaItens, `${anulacao.titulo} sem itens vinculados`)
    }

    // Resumo final: todos os itens anulados desta solicitação juntos.
    if (secao.anulacoes.length) {
      adicionarSubsecao(bloco, 'Itens anulados', secao.tabelaItensAnulados, MENSAGEM_SEM_ITENS)
    }

    containerSf.appendChild(bloco)
  }

  // Interações contábeis (empenhar/liquidar/pagar) vinculadas ao contrato —
  // mesmo estilo de seção das solicitações de fornecimento.
  const secoesInteracoes = montarSecoesInteracoesContabilidade(
    contrato.interacoesContabilidade,
    contrato.fornecedor && contrato.fornecedor.pessoa && contrato.fornecedor.pessoa.nome,
  )
  const containerInteracoes = iniciarSecao(
    'interacoesContabilidade',
    'Interações contábeis',
    secoesInteracoes.length,
    COLECOES_CONTRATO.interacoesContabilidade.vazio,
  )
  for (const secao of secoesInteracoes) {
    const bloco = novoBloco(secao.titulo, secao.campos)
    // Histórico (quem registrou cada situação e quando).
    adicionarSubsecao(bloco, 'Histórico', secao.tabelaHistorico, MENSAGEM_SEM_HISTORICO)
    containerInteracoes.appendChild(bloco)
  }

  // Recebimentos de cada solicitação de fornecimento — aba própria, separada
  // da seção de solicitações (pedido do usuário, 2026-09-17). Cada
  // solicitação que tem recebimento vira uma subseção, e CADA recebimento
  // dentro dela é seu próprio bloco com TODOS os campos (pedido do usuário:
  // a tela "Editando recebimento" do Betha tem bem mais informação que a
  // listagem — desconto, retenção tributária, provisório, observações,
  // comprovantes).
  const secoesRecebimentos = montarSecoesRecebimentos(contrato.solicitacoesFornecimento)
  const totalRecebimentos = secoesRecebimentos.reduce((total, s) => total + s.recebimentos.length, 0)
  const containerRecebimentos = iniciarSecao('recebimentos', 'Recebimentos', totalRecebimentos, COLECOES_CONTRATO.recebimentos.vazio)
  for (const secaoSf of secoesRecebimentos) {
    const blocoSf = novoBloco(secaoSf.titulo)

    for (const recebimento of secaoSf.recebimentos) {
      const h4 = document.createElement('h4')
      h4.textContent = formatarTitulo(recebimento.titulo)
      blocoSf.appendChild(h4)
      blocoSf.appendChild(criarTabelaCampos(recebimento.campos))

      // Itens efetivamente recebidos (do catálogo da solicitação) — logo
      // abaixo dos campos deste recebimento, ou a mensagem explícita de que
      // não há nenhum.
      adicionarTabelaOuAviso(blocoSf, recebimento.tabelaItens, `${recebimento.titulo} sem itens vinculados`)
    }

    containerRecebimentos.appendChild(blocoSf)
  }

  // Publicações do contrato — mesmo conteúdo do documento "publicação
  // contrato X".
  const documentoPublicacoes = montarDocumentoPublicacoes(contrato)
  const containerPublicacoes = iniciarSecao('publicacoes', 'Publicações', documentoPublicacoes.blocos.length, MENSAGEM_SEM_PUBLICACOES)
  for (const bloco of documentoPublicacoes.blocos) {
    const div = novoBloco(bloco.titulo, bloco.campos)
    adicionarAnexadosPor(div, bloco.tabelaHistoricoAnexos)
    containerPublicacoes.appendChild(div)
  }

  // Despesas vinculadas ao contrato — mesmo conteúdo do documento "despesas
  // contrato X".
  const documentoDespesas = montarDocumentoDespesas(contrato)
  const containerDespesas = iniciarSecao('despesas', 'Despesas', documentoDespesas.blocos.length, MENSAGEM_SEM_DESPESAS)
  for (const bloco of documentoDespesas.blocos) {
    containerDespesas.appendChild(novoBloco(bloco.titulo, bloco.campos))
  }

  // Textos do contrato (rotina "Textos") — mesmo conteúdo do documento
  // "textos contrato X".
  const documentoTextos = montarDocumentoTextos(contrato)
  const containerTextos = iniciarSecao('textos', 'Textos', documentoTextos.blocos.length, MENSAGEM_SEM_TEXTOS)
  for (const bloco of documentoTextos.blocos) {
    const div = novoBloco(bloco.titulo, bloco.campos)
    adicionarAnexadosPor(div, bloco.tabelaHistoricoAnexos)
    containerTextos.appendChild(div)
  }

  // Gera o PDF do relatório e baixa os anexos automaticamente ao abrir a
  // aba, agrupando tudo num único .zip — pedido do usuário: não precisa de
  // clique extra nem de downloads separados.
  await montarPacoteRelatorio(contrato, coletarAnexosContrato(contrato), document.getElementById('anexos'))

  // Consumido uma vez — evita reabrir a mesma aba (ex.: F5) mostrando dados de
  // um relatório antigo por engano.
  await chrome.storage.local.remove(STORAGE_KEY)
}

document.getElementById('imprimir').addEventListener('click', () => window.print())

carregar()
