// Roda no mundo ISOLATED - compartilha o DOM com o interceptor.js (MAIN) para
// receber o postMessage, e tem acesso a chrome.runtime para repassar ao
// service worker. `sistema` ('contratos' | 'compras') diz de qual Betha veio a
// sessão; `apiOrigin`/`apiBasePath` só vêm do Compras (ver interceptor.js).
window.addEventListener('message', (event) => {
  if (event.source !== window) return
  const data = event.data
  if (!data || typeof data !== 'object') return
  if (data.__centralDadosType === 'headers-capturados') {
    chrome.runtime
      .sendMessage({
        type: 'headers-capturados',
        sistema: data.sistema,
        headers: data.headers,
        apiOrigin: data.apiOrigin,
        apiBasePath: data.apiBasePath,
        contexto: data.contexto,
      })
      .catch(() => {})
    agendarLeituraEntidade(data.sistema, data.headers && data.headers.userAccess)
  }
})

// Nome da entidade conectada: só existe na barra de contexto da página (a URL e
// os headers trazem apenas ids). Seletor igual no Contratos e no Compras, visto
// ao vivo em 2026-12-15. A barra lista também o exercício e, dentro do menu,
// todas as outras entidades — a conectada é o link direto do primeiro item.
function nomeEntidadeDaPagina() {
  const link = document.querySelector('.bth-context__list > li > .megamenu-context > a[title]')
  const nome = ((link && link.getAttribute('title')) || '').trim()
  return /^exerc[íi]cio(\s|$)/i.test(nome) ? '' : nome
}

// As chamadas de API saem ANTES de a barra ser desenhada, e logo após trocar de
// entidade a barra ainda mostra a anterior. Por isso a leitura é atrasada, e
// repetida quando o `User-Access` (um por entidade) muda. O nome vai junto do
// `userAccess` a que pertence, e o service worker só o usa na mesma sessão.
const ATRASO_LEITURA_MS = 1500
const ATRASOS_ENTIDADE_NOVA_MS = [1500, 4000, 9000]
let userAccessAtual = ''
let leituraPendente = false

function enviarEntidade(sistema, userAccess) {
  const nome = nomeEntidadeDaPagina()
  if (!nome || userAccess !== userAccessAtual) return
  chrome.runtime.sendMessage({ type: 'entidade-da-pagina', sistema, userAccess, nome }).catch(() => {})
}

function agendarLeituraEntidade(sistema, userAccess) {
  if (!userAccess) return
  if (userAccess !== userAccessAtual) {
    userAccessAtual = userAccess
    for (const atraso of ATRASOS_ENTIDADE_NOVA_MS) setTimeout(() => enviarEntidade(sistema, userAccess), atraso)
    return
  }
  if (leituraPendente) return
  leituraPendente = true
  setTimeout(() => {
    leituraPendente = false
    enviarEntidade(sistema, userAccess)
  }, ATRASO_LEITURA_MS)
}
