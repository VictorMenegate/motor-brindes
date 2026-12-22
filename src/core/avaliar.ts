import type { Alvo, BrindeDado, Campanha, Contexto, Faixa, ItemCarrinho, Produto } from './tipos.ts'

export type IdCondicao = 'periodo' | 'canal' | 'cliente' | 'itens' | 'valor' | 'estoque' | 'acumulo'
export interface Condicao {
  id: IdCondicao
  /** "espera": não dá para responder enquanto outra condição não passar. */
  estado: 'sim' | 'nao' | 'espera'
  texto: string
}
export interface Resultado {
  campanhaId: number
  nome: string
  /** Faixa entregue, ou null se a campanha não deu brinde. */
  faixa: Faixa | null
  condicoes: Condicao[]
  motivo: string
  /** Centavos em itens que contam, já com desconto. */
  base: number
  /** Próxima faixa por valor e quanto falta para ela. */
  proxima: { faixa: Faixa; falta: number } | null
}
export interface Avaliacao { resultados: Resultado[]; brindes: BrindeDado[] }

const real = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const reais = (centavos: number) => real.format(centavos / 100).replace(/\u00a0/g, ' ')
const formatoDia = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
const dia = (iso: string) => formatoDia.format(new Date(iso)).replace(',', ' às')
export const vezes = (qtd: number, nome: string) => (qtd > 1 ? `${qtd} × ${nome}` : nome)

const alvoVazio = (a: Alvo) => !a.categorias.length && !a.produtos.length
const noAlvo = (a: Alvo, i: { produtoId: number; categoria: string }) => a.produtos.includes(i.produtoId) || a.categorias.includes(i.categoria)
export const conta = (c: Pick<Campanha, 'incluir' | 'excluir'>, i: { produtoId: number; categoria: string }) =>
  !noAlvo(c.excluir, i) && (alvoVazio(c.incluir) || noAlvo(c.incluir, i))

/** O desconto é arredondado por linha, como sai na nota. */
export const totalLinha = (i: ItemCarrinho, descontoPct: number) => i.preco * i.qtd - Math.round((i.preco * i.qtd * descontoPct) / 100)
export const subtotal = (itens: ItemCarrinho[], descontoPct: number) => itens.reduce((s, i) => s + totalLinha(i, descontoPct), 0)

export const emOrdem = <T extends { prioridade: number; id: number }>(cs: T[]) => [...cs].sort((a, b) => b.prioridade - a.prioridade || a.id - b.id)

export function avaliar(campanhas: Campanha[], ctx: Contexto): Avaliacao {
  const resultados: Resultado[] = []
  const brindes: BrindeDado[] = []
  const dadas: Campanha[] = []
  // Duas campanhas podem dar o mesmo brinde: a segunda só vê o que a primeira deixou.
  const livres = { ...ctx.livres }
  const nome = (id: number) => ctx.nomes[id] ?? `Brinde ${id}`

  for (const c of emOrdem(campanhas)) {
    const cond: Condicao[] = []
    const por = (id: IdCondicao, passa: boolean | null, texto: string) => { cond.push({ id, estado: passa === null ? 'espera' : passa ? 'sim' : 'nao', texto }) }

    if (!c.ativa) por('periodo', false, 'Campanha pausada')
    else if (ctx.agora < c.inicio) por('periodo', false, `Começa em ${dia(c.inicio)}`)
    else if (c.fim && ctx.agora >= c.fim) por('periodo', false, `Terminou em ${dia(c.fim)}`)
    else por('periodo', true, c.fim ? `No ar até ${dia(c.fim)}` : 'No ar, sem data de fim')

    if (!c.canais.length) por('canal', true, 'Vale em todos os canais')
    else {
      const vale = c.canais.includes(ctx.canal)
      por('canal', vale, vale ? `Vale em ${ctx.canal}` : `Só vale em ${c.canais.join(' e ')}`)
    }

    const usos = ctx.usos[c.id] ?? 0
    if (c.limitePorCliente === null) por('cliente', true, 'Sem limite por cliente')
    else por('cliente', usos < c.limitePorCliente, `Cliente usou ${usos} de ${c.limitePorCliente}`)

    const contam = ctx.itens.filter((i) => conta(c, i))
    if (!ctx.itens.length) por('itens', false, 'Carrinho vazio')
    else if (!contam.length) por('itens', false, 'Nenhum item do carrinho conta')
    else por('itens', true, contam.length === ctx.itens.length ? 'Todos os itens contam' : `${contam.length} de ${ctx.itens.length} itens contam`)

    const base = subtotal(contam, ctx.descontoPct)
    const atingidas = c.faixas.filter((f) => base >= f.minimo).reverse()
    const seguinte = c.faixas.find((f) => base < f.minimo)
    const proxima = seguinte ? { faixa: seguinte, falta: seguinte.minimo - base } : null
    const topo = atingidas[0]
    por('valor', !!topo, topo ? `${reais(base)}, passou de ${reais(topo.minimo)}` : `${reais(base)}, faltam ${reais(proxima?.falta ?? 0)}`)

    const cabe = (f: Faixa) => (livres[f.brindeId] ?? 0) >= f.qtd
    const faixa = (c.semEstoque === 'desce' ? atingidas : atingidas.slice(0, 1)).find(cabe)
    if (!topo) por('estoque', null, 'Depende do valor')
    else if (!faixa) por('estoque', false, `${nome(topo.brindeId)}: precisa de ${topo.qtd}, há ${livres[topo.brindeId] ?? 0}`)
    else if (faixa !== topo) por('estoque', true, `${nome(topo.brindeId)} acabou, vai ${vezes(faixa.qtd, nome(faixa.brindeId))}`)
    else por('estoque', true, `${livres[faixa.brindeId]} livres de ${nome(faixa.brindeId)}`)

    let dada: Faixa | null = null
    if (!faixa || cond.some((x) => x.estado !== 'sim')) por('acumulo', null, c.acumulavel ? 'Aceita outras campanhas' : 'Só vale sozinha')
    else {
      const barra = c.acumulavel ? dadas.find((d) => !d.acumulavel) : dadas[0]
      if (barra) por('acumulo', false, c.acumulavel ? `“${barra.nome}” não acumula` : `Não acumula, e “${barra.nome}” vem antes`)
      else {
        por('acumulo', true, dadas.length ? `Soma com “${dadas.at(-1)!.nome}”` : c.acumulavel ? 'Aceita outras campanhas' : 'Primeira da fila, vale sozinha')
        dada = faixa
        dadas.push(c)
        livres[faixa.brindeId]! -= faixa.qtd
        brindes.push({ campanhaId: c.id, brindeId: faixa.brindeId, qtd: faixa.qtd })
      }
    }
    const barrou = cond.find((x) => x.estado === 'nao')
    resultados.push({ campanhaId: c.id, nome: c.nome, faixa: dada, condicoes: cond, base, proxima, motivo: barrou ? barrou.texto : `Ganha ${vezes(dada!.qtd, nome(dada!.brindeId))}` })
  }
  return { resultados, brindes }
}

export interface Passo {
  campanhaId: number
  falta: number
  produto: Produto
  qtd: number
  custo: number
  ganha: { brindeId: number; qtd: number }[]
  perde: { brindeId: number; qtd: number }[]
}

export function somarBrindes(l: { brindeId: number; qtd: number }[]) {
  const m = new Map<number, number>()
  for (const b of l) m.set(b.brindeId, (m.get(b.brindeId) ?? 0) + b.qtd)
  return m
}
export function sobra(a: { brindeId: number; qtd: number }[], b: { brindeId: number; qtd: number }[]) {
  const tem = somarBrindes(b)
  return [...somarBrindes(a)].map(([brindeId, qtd]) => ({ brindeId, qtd: qtd - (tem.get(brindeId) ?? 0) })).filter((x) => x.qtd > 0)
}

export function porNoCarrinho(itens: ItemCarrinho[], p: Produto, qtd: number): ItemCarrinho[] {
  return itens.some((i) => i.produtoId === p.id)
    ? itens.map((i) => (i.produtoId === p.id ? { ...i, qtd: i.qtd + qtd } : i))
    : [...itens, { produtoId: p.id, categoria: p.categoria, preco: p.preco, qtd }]
}

/**
 * O que falta para o carrinho ganhar mais. Cada passo é um produto real, reavaliado com todas as campanhas:
 * atingir o valor não basta se outra campanha barra, se o brinde acabou ou se um brinde sai para o outro entrar.
 */
export function proximosPassos(campanhas: Campanha[], ctx: Contexto, produtos: Produto[]): Passo[] {
  const atual = avaliar(campanhas, ctx)
  const passos: Passo[] = []
  for (const r of atual.resultados) {
    const c = campanhas.find((x) => x.id === r.campanhaId)!
    if (r.condicoes.some((x) => x.estado === 'nao' && ['periodo', 'canal', 'cliente'].includes(x.id))) continue
    const candidatos = produtos.filter((p) => conta(c, { produtoId: p.id, categoria: p.categoria }))
    for (const faixa of c.faixas.filter((f) => f.minimo > r.base)) {
      const falta = faixa.minimo - r.base
      let melhor: { produto: Produto; qtd: number; custo: number; itens: ItemCarrinho[] } | undefined
      for (const produto of candidatos) {
        const unidade = totalLinha({ produtoId: produto.id, categoria: produto.categoria, preco: produto.preco, qtd: 1 }, ctx.descontoPct)
        if (unidade <= 0) continue
        // O arredondamento por linha pode tirar um centavo: confere na base real.
        for (let qtd = Math.ceil(falta / unidade); ; qtd++) {
          const itens = porNoCarrinho(ctx.itens, produto, qtd)
          if (subtotal(itens.filter((i) => conta(c, i)), ctx.descontoPct) < faixa.minimo) continue
          const custo = subtotal(itens, ctx.descontoPct) - subtotal(ctx.itens, ctx.descontoPct)
          if (!melhor || custo < melhor.custo || (custo === melhor.custo && qtd < melhor.qtd)) melhor = { produto, qtd, custo, itens }
          break
        }
      }
      if (!melhor) break
      const depois = avaliar(campanhas, { ...ctx, itens: melhor.itens })
      const ganha = sobra(depois.brindes, atual.brindes)
      if (!ganha.length || (depois.resultados.find((x) => x.campanhaId === c.id)?.faixa?.minimo ?? 0) < faixa.minimo) continue
      passos.push({ campanhaId: c.id, falta, produto: melhor.produto, qtd: melhor.qtd, custo: melhor.custo, ganha, perde: sobra(atual.brindes, depois.brindes) })
      break
    }
  }
  return passos.sort((a, b) => a.falta - b.falta || a.campanhaId - b.campanhaId)
}
