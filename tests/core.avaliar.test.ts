import { describe, expect, test } from 'vitest'
import { avaliar, conta, porNoCarrinho, proximosPassos, subtotal, type IdCondicao } from '../src/core/avaliar.ts'
import type { Campanha, Contexto, ItemCarrinho, Produto } from '../src/core/tipos.ts'

const nada = { categorias: [], produtos: [] }
const camp = (p: Partial<Campanha> = {}): Campanha => ({
  id: 1, nome: 'A', ativa: true, inicio: '2026-06-01T00:00:00.000Z', fim: '2026-07-01T00:00:00.000Z', canais: [], incluir: nada, excluir: nada,
  faixas: [{ minimo: 10000, brindeId: 1, qtd: 1 }], limitePorCliente: null, prioridade: 10, acumulavel: true, semEstoque: 'desce', ...p,
})
const item = (preco: number, p: Partial<ItemCarrinho> = {}): ItemCarrinho => ({ produtoId: 1, categoria: 'Grãos', preco, qtd: 1, ...p })
const ctx = (p: Partial<Contexto> = {}): Contexto => ({
  agora: '2026-06-15T12:00:00.000Z', canal: 'Loja própria', itens: [item(10000)], descontoPct: 0, usos: {}, livres: { 1: 5, 2: 5, 3: 5 }, nomes: { 1: 'Caneca', 2: 'Ecobag', 3: 'Lata' }, ...p,
})
const um = (c: Partial<Campanha>, x: Partial<Contexto> = {}) => avaliar([camp(c)], ctx(x)).resultados[0]!
const estado = (r: ReturnType<typeof um>, id: IdCondicao) => r.condicoes.find((c) => c.id === id)!

describe('condições', () => {
  test('tudo passa: sete condições e o brinde', () => {
    const r = um({})
    expect(r.condicoes.map((c) => c.estado)).toEqual(Array(7).fill('sim'))
    expect(r.faixa).toEqual({ minimo: 10000, brindeId: 1, qtd: 1 })
    expect(r.motivo).toBe('Ganha Caneca')
  })
  test.each([
    ['2026-05-31T23:59:59.999Z', 'nao'], ['2026-06-01T00:00:00.000Z', 'sim'],
    ['2026-06-30T23:59:59.999Z', 'sim'], ['2026-07-01T00:00:00.000Z', 'nao'],
  ])('período em %s: %s', (agora, esperado) => expect(estado(um({}, { agora }), 'periodo').estado).toBe(esperado))
  test('sem fim fica no ar; pausada não', () => {
    expect(um({ fim: null }, { agora: '2040-01-01T00:00:00.000Z' }).faixa).not.toBeNull()
    expect(um({ ativa: false }).motivo).toBe('Campanha pausada')
  })
  test('canal fora da lista', () => {
    expect(um({ canais: ['Vitrine', 'Mercadão'] }).motivo).toBe('Só vale em Vitrine e Mercadão')
    expect(um({ canais: ['Loja própria'] }).faixa).not.toBeNull()
  })
  test('limite por cliente barra ao chegar no limite, não antes', () => {
    expect(um({ limitePorCliente: 2 }, { usos: { 1: 1 } }).faixa).not.toBeNull()
    expect(um({ limitePorCliente: 2 }, { usos: { 1: 2 } }).motivo).toBe('Cliente usou 2 de 2')
    expect(um({ limitePorCliente: 2 }, { usos: { 9: 7 } }).faixa).not.toBeNull()
  })
  test('explica todas as falhas, não só a primeira', () => {
    const r = um({ canais: ['Vitrine'], limitePorCliente: 1 }, { usos: { 1: 1 }, itens: [item(4000)] })
    expect(r.condicoes.filter((c) => c.estado === 'nao').map((c) => c.id)).toEqual(['canal', 'cliente', 'valor'])
    expect(estado(r, 'estoque').estado).toBe('espera')
    expect(estado(r, 'acumulo').estado).toBe('espera')
  })
  test('carrinho vazio', () => {
    const r = um({}, { itens: [] })
    expect(r.motivo).toBe('Carrinho vazio')
    expect(r.proxima?.falta).toBe(10000)
  })
})

describe('itens que contam', () => {
  const cafe = { produtoId: 1, categoria: 'Grãos' }
  test('sem lista vale tudo; exclusão vence inclusão', () => {
    expect(conta({ incluir: nada, excluir: nada }, cafe)).toBe(true)
    expect(conta({ incluir: { categorias: ['Grãos'], produtos: [] }, excluir: { categorias: [], produtos: [1] } }, cafe)).toBe(false)
    expect(conta({ incluir: { categorias: [], produtos: [1] }, excluir: { categorias: ['Grãos'], produtos: [] } }, cafe)).toBe(false)
  })
  test('categoria e produto na inclusão se somam', () => {
    const c = { incluir: { categorias: ['Métodos'], produtos: [1] }, excluir: nada }
    expect(conta(c, cafe)).toBe(true)
    expect(conta(c, { produtoId: 2, categoria: 'Métodos' })).toBe(true)
    expect(conta(c, { produtoId: 3, categoria: 'Grãos' })).toBe(false)
  })
  test('só o que conta entra no valor', () => {
    const r = um({ incluir: { categorias: ['Grãos'], produtos: [] } }, { itens: [item(6000), item(90000, { produtoId: 2, categoria: 'Métodos' })] })
    expect(r.base).toBe(6000)
    expect(r.proxima?.falta).toBe(4000)
    expect(estado(r, 'itens').texto).toBe('1 de 2 itens contam')
  })
})

describe('valor e faixas', () => {
  const faixas = [{ minimo: 5000, brindeId: 1, qtd: 1 }, { minimo: 10000, brindeId: 2, qtd: 2 }, { minimo: 20000, brindeId: 3, qtd: 1 }]
  test.each([[4999, null, 1], [5000, 1, 5000], [9999, 1, 1], [10000, 2, 10000], [20000, 3, null], [99999, 3, null]])(
    '%i centavos', (preco, brinde, falta) => {
      const r = um({ faixas }, { itens: [item(preco)] })
      expect(r.faixa?.brindeId ?? null).toBe(brinde)
      expect(r.proxima?.falta ?? null).toBe(falta)
    })
  test('desconto reduz o valor e arredonda por linha', () => {
    expect(subtotal([item(333, { qtd: 3 }), item(105)], 10)).toBe(999 - 100 + 105 - 11)
    expect(um({}, { itens: [item(10000)], descontoPct: 1 }).proxima?.falta).toBe(100)
  })
})

describe('estoque', () => {
  const faixas = [{ minimo: 5000, brindeId: 1, qtd: 1 }, { minimo: 10000, brindeId: 2, qtd: 2 }]
  test('desce para a faixa anterior com estoque', () => {
    const r = um({ faixas }, { livres: { 1: 1, 2: 1 } })
    expect(r.faixa?.brindeId).toBe(1)
    expect(estado(r, 'estoque').texto).toBe('Ecobag acabou, vai Caneca')
  })
  test('ou não dá nada, conforme a campanha', () => {
    const r = um({ faixas, semEstoque: 'nada' }, { livres: { 1: 1, 2: 1 } })
    expect(r.faixa).toBeNull()
    expect(r.motivo).toBe('Ecobag: precisa de 2, há 1')
  })
  test('a última unidade serve; brinde desconhecido conta como zero', () => {
    expect(um({}, { livres: { 1: 1 } }).faixa).not.toBeNull()
    expect(um({}, { livres: {} }).faixa).toBeNull()
  })
  test('duas campanhas não prometem a mesma unidade', () => {
    const c = ctx({ livres: { 1: 1 } })
    const r = avaliar([camp({ id: 1, prioridade: 1 }), camp({ id: 2, prioridade: 2 })], c)
    expect(r.brindes).toEqual([{ campanhaId: 2, brindeId: 1, qtd: 1 }])
    expect(c.livres).toEqual({ 1: 1 })
  })
})

describe('prioridade e acúmulo', () => {
  const ids = (cs: Campanha[], x: Partial<Contexto> = {}) => avaliar(cs, ctx(x)).brindes.map((b) => b.campanhaId)
  test('empate fica com a mais antiga', () => expect(ids([camp({ id: 7 }), camp({ id: 3 })])).toEqual([3, 7]))
  test('acumuláveis somam', () => expect(ids([camp({ id: 1 }), camp({ id: 2, prioridade: 5 })])).toEqual([1, 2]))
  test('a que não acumula, na frente, encerra a fila', () => {
    const r = avaliar([camp({ id: 1, acumulavel: false }), camp({ id: 2, prioridade: 5 })], ctx())
    expect(r.brindes.map((b) => b.campanhaId)).toEqual([1])
    expect(r.resultados[1]!.motivo).toBe('“A” não acumula')
  })
  test('a que não acumula, atrás, não entra mas não derruba as seguintes', () => {
    expect(ids([camp({ id: 1, prioridade: 9 }), camp({ id: 2, prioridade: 5, acumulavel: false }), camp({ id: 3, prioridade: 1 })])).toEqual([1, 3])
  })
  test('quem falhou por outro motivo não barra ninguém', () => {
    expect(ids([camp({ id: 1, prioridade: 9, acumulavel: false, canais: ['Vitrine'] }), camp({ id: 2 })])).toEqual([2])
  })
})

describe('próximo passo', () => {
  const produtos: Produto[] = [
    { id: 1, nome: 'Café', categoria: 'Grãos', preco: 4000 }, { id: 2, nome: 'Filtro', categoria: 'Acessórios', preco: 1500 }, { id: 3, nome: 'Moedor', categoria: 'Acessórios', preco: 19000 },
  ]
  test('escolhe a compra mais barata que fecha a falta', () => {
    const [p] = proximosPassos([camp()], ctx({ itens: [item(4000, { qtd: 2 })] }), produtos)
    expect(p).toMatchObject({ falta: 2000, qtd: 2, custo: 3000, ganha: [{ brindeId: 1, qtd: 1 }], perde: [] })
    expect(p!.produto.id).toBe(2)
  })
  test('só sugere item que conta', () => {
    const [p] = proximosPassos([camp({ incluir: { categorias: ['Grãos'], produtos: [] } })], ctx({ itens: [item(4000, { qtd: 2 })] }), produtos)
    expect(p!.produto.id).toBe(1)
  })
  test('mostra a troca quando a faixa maior substitui a menor', () => {
    const c = camp({ faixas: [{ minimo: 5000, brindeId: 1, qtd: 1 }, { minimo: 12000, brindeId: 2, qtd: 1 }] })
    expect(proximosPassos([c], ctx(), produtos)[0]).toMatchObject({ ganha: [{ brindeId: 2, qtd: 1 }], perde: [{ brindeId: 1, qtd: 1 }] })
  })
  test('atingir o valor não basta se outra campanha barra', () => {
    const cs = [camp({ id: 1, prioridade: 9 }), camp({ id: 2, prioridade: 5, acumulavel: false, faixas: [{ minimo: 12000, brindeId: 2, qtd: 1 }] })]
    expect(proximosPassos(cs, ctx(), produtos)).toEqual([])
  })
  test('pula faixa sem estoque e aponta a seguinte', () => {
    const c = camp({ faixas: [{ minimo: 12000, brindeId: 2, qtd: 1 }, { minimo: 15000, brindeId: 3, qtd: 1 }] })
    expect(proximosPassos([c], ctx({ livres: { 2: 0, 3: 1 } }), produtos)[0]).toMatchObject({ falta: 5000, ganha: [{ brindeId: 3, qtd: 1 }] })
  })
  test('canal, período e limite não se resolvem comprando mais', () => {
    expect(proximosPassos([camp({ canais: ['Vitrine'] }), camp({ id: 2, ativa: false }), camp({ id: 3, limitePorCliente: 1 })], ctx({ itens: [], usos: { 3: 1 } }), produtos)).toEqual([])
  })
  test('em carrinhos sorteados, pôr o produto sugerido entrega o que foi prometido', () => {
    let s = 7
    const sorteio = (n: number) => { s = (s * 48271) % 2147483647; return s % n }
    let passos = 0
    for (let n = 0; n < 400; n++) {
      const cs = [1, 2, 3].map((id) => camp({
        id, prioridade: sorteio(4), acumulavel: sorteio(3) > 0, semEstoque: sorteio(2) ? 'desce' : 'nada',
        incluir: sorteio(2) ? nada : { categorias: ['Grãos'], produtos: [] },
        faixas: [{ minimo: 1000 + sorteio(9000), brindeId: 1 + sorteio(3), qtd: 1 + sorteio(2) }, { minimo: 11000 + sorteio(9000), brindeId: 1 + sorteio(3), qtd: 1 }],
      }))
      const c = ctx({ descontoPct: sorteio(40), livres: { 1: sorteio(3), 2: sorteio(3), 3: sorteio(3) }, itens: produtos.filter(() => sorteio(2)).map((p) => ({ produtoId: p.id, categoria: p.categoria, preco: p.preco + sorteio(99), qtd: 1 + sorteio(3) })) })
      const antes = avaliar(cs, c)
      for (const [b, dado] of Object.entries(Object.groupBy(antes.brindes, (x) => x.brindeId))) expect(dado!.reduce((t, x) => t + x.qtd, 0)).toBeLessThanOrEqual(c.livres[Number(b)]!)
      for (const p of proximosPassos(cs, c, produtos)) {
        passos++
        const depois = avaliar(cs, { ...c, itens: porNoCarrinho(c.itens, p.produto, p.qtd) })
        const total = (l: typeof antes.brindes, id: number) => l.filter((x) => x.brindeId === id).reduce((t, x) => t + x.qtd, 0)
        for (const g of p.ganha) expect(total(depois.brindes, g.brindeId) - total(antes.brindes, g.brindeId)).toBe(g.qtd)
        for (const g of p.perde) expect(total(antes.brindes, g.brindeId) - total(depois.brindes, g.brindeId)).toBe(g.qtd)
      }
    }
    expect(passos).toBeGreaterThan(50)
  })
})
