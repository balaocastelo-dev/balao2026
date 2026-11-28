import { NextResponse, type NextRequest } from 'next/server'
import { ehHostSoubots } from './lib/soubots'
import { slugReservado } from './lib/vendedor-slug'

/**
 * Tranca do administrativo.
 *
 * Até aqui, TODA a administração do site estava aberta na internet: qualquer
 * pessoa que soubesse o endereço podia abrir /admin/produtos, mudar preço,
 * apagar produto, trocar o carrossel, criar cupom ou rodar a "rollback" da
 * migração de imagens — sem senha nenhuma. As rotas de API por trás dessas
 * telas também aceitavam POST/PUT/DELETE de qualquer origem.
 *
 * A trava é a senha do painel (cookie de sessão). Desde que a administração
 * inteira passou a morar em /painel — catálogo, pedidos, CRM, equipe, Arena —
 * é uma porta só: /admin, /crm e os outros endereços antigos levam para lá
 * (lib/painel/enderecos-antigos.ts). Nada muda para quem usa a
 * loja — leitura (GET) continua pública, e as rotas do site (checkout,
 * contato, leads, validação de cupom, rastreio, descadastro, webhook do Pix)
 * ficam de fora desta lista de propósito.
 *
 * Para script ou automação sem navegador existe a alternativa do cabeçalho
 * `x-balao-admin-token`, conferido contra a variável ADMIN_API_TOKEN.
 * Enquanto essa variável não existir, só o cookie vale.
 */

const COOKIE = 'balao_painel_session'

// A loja tem DUAS portas de entrada, e as duas são legítimas:
//  - a senha do painel (cookie acima), que abre o /painel inteiro;
//  - a senha do dia do balcão (cookie abaixo), que abre /controle/admin e
//    /fechamento — é a que o pessoal da loja usa no dia a dia.
//
// A tranca do administrativo só conhecia a primeira. Resultado: quem entrava
// com a senha do dia para fechar a semana recebia 401 ao salvar, e o
// fechamento simplesmente não gravava. Aqui a segunda porta volta a valer,
// mas só nas rotas que são dela.
const COOKIE_BALCAO = 'controle_admin_auth'
const API_DO_BALCAO = ['/api/weekly', '/api/upload', '/api/controle']

/** A senha do dia: 56676009 + dia + mês + ano, no fuso de São Paulo. */
function senhaDoDia() {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .formatToParts(new Date())
    .filter((p) => p.type !== 'literal')
  const m = Object.fromEntries(partes.map((p) => [p.type, p.value])) as Record<string, string>
  return `56676009${m.day}${m.month}${m.year}`
}

function ehApiDoBalcao(pathname: string) {
  return API_DO_BALCAO.some((p) => pathname === p || pathname.startsWith(`${p}/`))
}

// Rotas de API em que só o administrador pode ESCREVER (GET segue liberado).
const API_SO_ESCRITA = [
  '/api/products',
  '/api/categories',
  '/api/carousel',
  '/api/coupons',
  '/api/home-blocks',
  '/api/topbar',
  '/api/seminovos',
  '/api/vitrine/pages',
  '/api/vitrine/images',
  '/api/weekly',
  '/api/upload',
  '/api/scrape',
  '/api/admin',
  '/api/ai',
  '/api/history',
  // Mudar a situação de um pedido (que dispara e-mail para o cliente) e apagar
  // pedido eram chamadas abertas. A consulta que a página de "obrigado" faz,
  // /api/orders/status, é GET e continua pública.
  '/api/orders',
]

// Dentro dos prefixos acima, estas continuam públicas (a loja depende delas).
// O formulário da página /seminovos grava o lead do cliente (sem senha, é o público).
const EXCECOES_PUBLICAS = ['/api/coupons/validate', '/api/seminovos/lead']

/**
 * Rotas em que NEM LER é público, porque o GET delas ESCREVE no banco.
 *
 * `/api/admin/seed-categories` começa com `DELETE FROM categories`: abrir esse
 * endereço no navegador apagava a árvore de categorias da loja inteira e
 * recriava a de fábrica. `/api/seed` insere a árvore de fábrica de novo, o que
 * duplica tudo. Nenhuma das duas pedia senha, e por serem GET a trava de
 * escrita acima não as pegava — bastava alguém ter o endereço.
 */
// `/api/precos` entra aqui inteiro: até a leitura mostra as margens da loja e
// de onde cada preço vem, e isso não é assunto de quem não tem a senha.
//
// `/api/dashboard` também: faturamento e pedidos (`/metrics`) e o movimento
// do site (`/trafego` e `/online`). A página /dashboard pede a senha no
// próprio layout; estas APIs não respondem sem o cookie do painel.
// `/api/entregas/painel`: lista as corridas com nome e endereço de cliente e
// chama motoboy (custa dinheiro). A cotação do carrinho (/api/entregas/cotar) e
// o aviso da 99 (/api/entregas/webhook, com segredo próprio) ficam públicos.
const API_PROTEGIDA_SEMPRE = ['/api/seed', '/api/admin/seed-categories', '/api/precos', '/api/dashboard', '/api/entregas/painel']

/**
 * Endereços protegidos só no caminho exato, não no que vem embaixo.
 *
 * `/api/orders` devolve a lista de TODOS os pedidos com nome, e-mail, WhatsApp,
 * endereço e CPF de cada cliente — e respondia para qualquer pessoa, sem senha.
 * Quem usa é só a tela de pedidos do painel. Fica fora da regra de prefixo
 * porque `/api/orders/status` (a página de "obrigado" consulta se o Pix caiu)
 * precisa continuar pública.
 */
const API_PROTEGIDA_SEMPRE_EXATA = ['/api/orders']

function ehApiProtegidaSempre(pathname: string) {
  if (API_PROTEGIDA_SEMPRE_EXATA.includes(pathname.replace(/\/+$/, ''))) return true
  return API_PROTEGIDA_SEMPRE.some((p) => pathname === p || pathname.startsWith(`${p}/`))
}

function ehApiProtegida(pathname: string) {
  if (EXCECOES_PUBLICAS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return false
  return API_SO_ESCRITA.some((p) => pathname === p || pathname.startsWith(`${p}/`))
}

/**
 * O mesmo token de sessão que `lib/painel-auth.ts` monta — só que aqui pelo
 * Web Crypto, porque o proxy não roda no Node.
 */
let tokenEsperado: Promise<string> | null = null
function calcularToken(senha: string) {
  if (!tokenEsperado) {
    tokenEsperado = crypto.subtle
      .digest('SHA-256', new TextEncoder().encode(`${senha}:balao-painel`))
      .then((buf) =>
        Array.from(new Uint8Array(buf))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
      )
  }
  return tokenEsperado
}

/** Comparação de tempo constante, para não vazar o token letra por letra. */
function iguais(a: string, b: string) {
  if (a.length !== b.length) return false
  let diferenca = 0
  for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diferenca === 0
}

async function estaAutenticado(request: NextRequest) {
  const senha = process.env.PAINEL_PASSWORD || ''
  // Sem senha configurada ninguém entra — a mesma guarda de lib/painel-auth.
  if (!senha) return false

  const token = process.env.ADMIN_API_TOKEN
  if (token) {
    const enviado = request.headers.get('x-balao-admin-token') || ''
    if (enviado && iguais(enviado, token)) return true
  }

  const sessao = request.cookies.get(COOKIE)?.value
  if (!sessao) return false
  return iguais(sessao, await calcularToken(senha))
}

function pedidoEhSoubots(request: NextRequest) {
  // Na Vercel o domínio pedido chega no host e no x-forwarded-host. No teste
  // local o curl manda só o Host. Qualquer um dos dois, se for o soubots,
  // vale. Outro domínio (www.balao.info, localhost) não entra.
  return (
    ehHostSoubots(request.headers.get('x-forwarded-host')) ||
    ehHostSoubots(request.headers.get('host')) ||
    ehHostSoubots(request.nextUrl.host)
  )
}

/**
 * Endereço de uma palavra que não é página do site.
 * Se for vendedor, segue para a página pessoal. Se não for, reescreve para
 * um caminho que não existe, e o 404 normal (status 404, página de sempre)
 * responde. Sem isto, a rota dinâmica /[slug] engole o endereço e o
 * notFound() sai com status 200, porque o layout já começou a responder.
 */
async function paginaDeVendedorOu404(request: NextRequest) {
  const metodo = request.method.toUpperCase()
  if (metodo !== 'GET' && metodo !== 'HEAD') return null
  const bruto = request.nextUrl.pathname.replace(/\/+$/, '')
  if (!bruto || bruto === '/' || bruto.includes('.')) return null
  const partes = bruto.split('/').filter(Boolean)
  if (partes.length !== 1) return null
  const slug = partes[0]
  if (slugReservado(slug)) return null
  if (!/^[a-z0-9]+$/i.test(slug)) {
    const destino = request.nextUrl.clone()
    destino.pathname = '/404/pagina'
    destino.search = ''
    return NextResponse.rewrite(destino)
  }

  const url = request.nextUrl.clone()
  url.pathname = '/api/vendedor/existe'
  url.search = `?slug=${encodeURIComponent(slug)}`
  try {
    const resposta = await fetch(url, { cache: 'no-store', headers: { 'x-balao-interno': '1' } })
    if (resposta.ok) return null
  } catch {
    // Sem o servidor do CRM, a página ainda decide (os vendedores já
    // publicados no código continuam abrindo). Não transformar isso em 404.
    return null
  }
  const destino = request.nextUrl.clone()
  destino.pathname = '/404/pagina'
  destino.search = ''
  return NextResponse.rewrite(destino)
}

function hostPublico(request: NextRequest) {
  return (request.headers.get('x-forwarded-host') || request.headers.get('host') || '')
    .split(',')[0]
    .trim()
    .toLowerCase()
    .replace(/:\d+$/, '')
}

/** Apex e http da loja caem no https://www com 301. Preview e localhost não entram. */
function redirecionarHost(request: NextRequest) {
  const host = hostPublico(request)
  const proto = (request.headers.get('x-forwarded-proto') || request.nextUrl.protocol.replace(':', '')).toLowerCase()
  const loja = host === 'balao.info' || host === 'www.balao.info'
  if (!loja) return null
  if (host === 'www.balao.info' && proto !== 'http') return null
  const destino = request.nextUrl.clone()
  destino.protocol = 'https:'
  destino.hostname = 'www.balao.info'
  destino.port = ''
  return NextResponse.redirect(destino, 301)
}

/** /Pcgamer e /TONER (e qualquer caixa) vão para a URL minúscula. */
function redirecionarCaixa(request: NextRequest) {
  const bruto = request.nextUrl.pathname.replace(/\/+$/, '') || '/'
  const minusculo = bruto.toLowerCase()
  if (minusculo !== '/pcgamer' && minusculo !== '/toner') return null
  if (bruto === minusculo) return null
  const destino = request.nextUrl.clone()
  destino.pathname = minusculo
  return NextResponse.redirect(destino, 301)
}

/**
 * Caminhos que a Vercel só repassa (rewrite) e que têm arquivo com ponto
 * no nome: JS, CSS, manifest. Se o 404 novo pegar antes, a tela fica branca.
 * /sistema é o MEU BLING na VPS. /mybots e /app são o Hub. /3d, /chacara3d
 * e /convite são páginas prontas com o próprio JS.
 */
const PREFIXOS_REPASSADOS = ['/sistema', '/mybots', '/app', '/3d', '/chacara3d', '/convite', '/downloads']

function ehRepassado(pathname: string) {
  const p = pathname.toLowerCase()
  return PREFIXOS_REPASSADOS.some((prefixo) => p === prefixo || p.startsWith(`${prefixo}/`))
}

/**
 * Extensões de arquivo estático que moram em public/ (vídeo do banner, áudio,
 * fonte, pdf, apk, imagem). A mesma lista está no matcher, em texto fixo:
 * o Next só aceita matcher constante. .html, .json e .txt soltos NÃO entram
 * — um caminho desses que não existe continua 404. Manifesto (.webmanifest
 * ou manifest.json) e o sitemap passam à parte.
 *
 * O proxy não lê o disco (não roda no Node). Por isso a decisão é pela
 * extensão, não por existsSync.
 */
const EXTENSAO_ESTATICA =
  /\.(?:svg|png|jpe?g|gif|webp|avif|ico|mp4|webm|mov|mp3|wav|pdf|apk|woff2?|ttf|otf)$/i

/**
 * Arquivo que não existe (.html, .json, .txt solto, .php) não pode responder 200.
 * robots, sitemap e llms.txt são de verdade e passam.
 */
function arquivoInexistente(pathname: string) {
  if (!pathname.includes('.')) return false
  if (ehRepassado(pathname)) return false
  const p = pathname.toLowerCase().replace(/\/+$/, '')
  if (p === '/robots.txt' || p === '/sitemap.xml' || p === '/llms.txt') return false
  if (p.startsWith('/sitemap/')) return false
  if (p === '/google1b28e73344ff3a8c.html') return false
  if (p.startsWith('/api/') || p.startsWith('/_next/') || p.startsWith('/painel')) return false
  if (p === '/manifest.json' || p.endsWith('/manifest.json') || p.endsWith('.webmanifest')) return false
  if (EXTENSAO_ESTATICA.test(p)) return false
  return true
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const metodo = request.method.toUpperCase()

  // Artigo que saiu do ar (reprovado na régua: link para página que não existe).
  // notFound() dentro do blog responde 200; aqui o status é 404 de verdade.
  if (
    (metodo === 'GET' || metodo === 'HEAD') &&
    pathname === '/blog/avell-storm-480-notebook-gamer-i9-rtx-4080'
  ) {
    const destino = request.nextUrl.clone()
    destino.pathname = '/404/pagina'
    destino.search = ''
    return NextResponse.rewrite(destino)
  }

  // /sitemap.xml é o índice. O Next só gera /sitemap/<id>.xml.
  if ((metodo === 'GET' || metodo === 'HEAD') && pathname === '/sitemap.xml') {
    const destino = request.nextUrl.clone()
    destino.pathname = '/indice-do-sitemap'
    return NextResponse.rewrite(destino)
  }

  const host = redirecionarHost(request)
  if (host) return host
  const caixa = redirecionarCaixa(request)
  if (caixa) return caixa
  if ((metodo === 'GET' || metodo === 'HEAD') && arquivoInexistente(pathname)) {
    const destino = request.nextUrl.clone()
    destino.pathname = '/404/pagina'
    destino.search = ''
    return NextResponse.rewrite(destino)
  }

  // A consulta "este slug é de vendedor?" não pode voltar para cá, senão
  // a tranca chama a si mesma e a página não abre.
  if (pathname === '/api/vendedor/existe') {
    return NextResponse.next({ request })
  }

  const vendedorOu404 = await paginaDeVendedorOu404(request)
  if (vendedorOu404) return vendedorOu404

  // soubots.com e www.soubots.com: a raiz é a landing do MyBots. O endereço
  // na barra continua /. Os arquivos (vídeo, imagens, APK) ficam nos caminhos
  // de sempre e não são reescritos — senão o comercial não carregaria.
  // www.balao.info e o restante dos domínios não passam por aqui.
  if ((pathname === '/' || pathname === '') && pedidoEhSoubots(request)) {
    const destino = request.nextUrl.clone()
    destino.pathname = '/mybots-app'
    return NextResponse.rewrite(destino)
  }

  // Telas do administrativo: pede a senha antes de mostrar qualquer coisa.
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    if (!(await estaAutenticado(request))) {
      const destino = request.nextUrl.clone()
      destino.pathname = '/painel'
      destino.search = ''
      return NextResponse.redirect(destino)
    }
    return NextResponse.next({ request })
  }

  // As áreas de dentro do painel (/painel/produtos, /painel/crm…): sem a senha
  // nem chegam a ser montadas. A pessoa vai para a entrada, em /painel, e de lá
  // volta para a área que tinha pedido.
  if (pathname.startsWith('/painel/')) {
    if (!(await estaAutenticado(request))) {
      const destino = request.nextUrl.clone()
      destino.pathname = '/painel'
      destino.search = ''
      // Com a consulta junto (?segmento=…), para a pessoa cair exatamente
      // onde pediu. Quem confere se esse valor pode ser seguido é a tela de
      // entrada (lib/painel/voltar.ts), não a tranca.
      destino.searchParams.set('voltar', `${pathname}${request.nextUrl.search}`)
      return NextResponse.redirect(destino)
    }
    return NextResponse.next({ request })
  }

  // Rotas cujo GET escreve no banco ou devolve dado que não é público: senha
  // em qualquer método.
  if (ehApiProtegidaSempre(pathname)) {
    if (!(await estaAutenticado(request))) {
      return NextResponse.json(
        { ok: false, error: 'Acesso negado. Entre no painel do Balão para usar esta rota.' },
        { status: 401 }
      )
    }
  }

  // API: leitura continua pública; escrita pede a senha.
  if (metodo !== 'GET' && metodo !== 'HEAD' && metodo !== 'OPTIONS' && ehApiProtegida(pathname)) {
    // Nas rotas do balcão, a senha do dia também abre.
    const comSenhaDoDia =
      ehApiDoBalcao(pathname) && request.cookies.get(COOKIE_BALCAO)?.value === senhaDoDia()
    if (!comSenhaDoDia && !(await estaAutenticado(request))) {
      return NextResponse.json(
        {
          ok: false,
          error: ehApiDoBalcao(pathname)
            ? 'Acesso negado. Entre de novo com a senha do dia e tente outra vez.'
            : 'Acesso negado. Entre no painel do Balão antes de alterar o catálogo.',
        },
        { status: 401 }
      )
    }
  }

  return NextResponse.next({ request })
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     * Feel free to modify this pattern to include more paths.
     */
    // google1b28e73344ff3a8c.html é o arquivo de verificação do Search Console
    // na raiz. Fica fora da tranca para ninguém reescrever nem redirecionar.
    // Imagem, vídeo, áudio, fonte, pdf e apk também: são arquivo de public/.
    // Sem o mp4 aqui, /banner-home.mp4 (banner do iPhone) caía no 404.
    // .html, .json e .txt continuam entrando, para o 404 de arquivo solto.
    // /sistema não está nesta exclusão: o prefixo ehRepassado cuida dele.
    '/((?!_next/static|_next/image|favicon.ico|google1b28e73344ff3a8c\\.html|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|mp4|webm|mov|mp3|wav|pdf|apk|woff|woff2|ttf|otf)$).*)',
    // A regra de cima pula tudo o que termina em .png, .jpg… — pensada para
    // os arquivos de imagem do site. Só que ela pulava também uma chamada de
    // API cujo endereço terminasse assim (DELETE /api/products/qualquer.png),
    // e a tranca nem chegava a olhar. API e painel passam pela tranca sempre.
    '/api/:path*',
    '/painel/:path*',
  ],
}
