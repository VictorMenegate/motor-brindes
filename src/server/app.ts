import { Hono } from 'hono'
import { z } from 'zod'
import { pt } from 'zod/locales'
import { avaliar, proximosPassos } from '../core/avaliar.ts'
import { ensaiar } from '../core/campanha.ts'
import { CANAIS, type Produto } from '../core/tipos.ts'
import { campanhasAtuais, criarCampanha, mudarCampanha } from './campanhas.ts'
import type { Db, Valor } from './db.ts'
import { ErroDeRegra, tratarErros } from './erros.ts'
import { listarBrindes, movimentar } from './estoque.ts'
import { aceitar, ajustarBrindes, auditar, cancelar, confirmar, corrigir, enviar, montarContexto, refazer } from './pedidos.ts'
import { ICONES } from './schema.ts'

z.config(pt())

const id = z.coerce.number().int().positive()
const texto = (max = 80) => z.string().trim().min(1, 'preencha').max(max)
const quando = z.iso.datetime({ offset: true }).transform((s) => new Date(s).toISOString())
const quantidade = z.number().int().min(1).max(999)
const alvo = z.object({ categorias: z.array(texto()), produtos: z.array(z.number().int()) })
const regras = z.object({
  nome: texto(60), ativa: z.boolean(), inicio: quando, fim: quando.nullable(), canais: z.array(z.enum(CANAIS)), incluir: alvo, excluir: alvo,
  faixas: z.array(z.object({ minimo: z.number().int().min(1).max(100_000_000), brindeId: z.number().int(), qtd: quantidade })).max(6),
  limitePorCliente: z.number().int().min(1).max(999).nullable(), prioridade: z.number().int().min(0).max(999), acumulavel: z.boolean(), semEstoque: z.enum(['desce', 'nada']),
})
const linhas = z.array(z.object({ brindeId: z.number().int(), qtd: quantidade })).max(20)
const carrinho = z.object({
  canal: z.enum(CANAIS), descontoPct: z.number().int().min(0).max(90).default(0), clienteId: z.number().int().optional(),
  itens: z.array(z.object({ produtoId: z.number().int(), qtd: quantidade })).max(100)
    .refine((l) => new Set(l.map((i) => i.produtoId)).size === l.length, 'produto repetido'),
})
const pedido = carrinho.extend({
  chave: z.string().min(8).max(80), esperado: linhas.optional(), cliente: z.object({ nome: texto(), email: z.email('inválido') }).optional(),
  itens: carrinho.shape.itens.refine((l) => l.length > 0, 'carrinho vazio'),
})
const produto = z.object({ sku: texto(20), nome: texto(), categoria: texto(40), preco: z.number().int().min(1).max(100_000_000), ativo: z.boolean() })
const brinde = z.object({ nome: texto(60), icone: z.enum(ICONES), custo: z.number().int().min(0).max(100_000_000) })

const unico = (fn: () => { id: number; mudou: number }, mensagem: string) => {
  try { return fn() } catch (e) {
    if (/UNIQUE/.test((e as Error).message)) throw new ErroDeRegra(mensagem, 409)
    throw e
  }
}
const achou = (r: { mudou: number }, oque: string) => { if (!r.mudou) throw new ErroDeRegra(`${oque} não encontrado`, 404) }

export function createApp(db: Db, relogio: () => Date = () => new Date()) {
  const app = new Hono()
  tratarErros(app)
  const agora = () => relogio().toISOString()
  const desde = (dias: string | undefined) => new Date(relogio().getTime() - z.coerce.number().int().min(1).max(365).parse(dias ?? '30') * 864e5).toISOString()
  const produtos = (filtro = '') => db.all<Produto & { sku: string; ativo: number }>(`SELECT * FROM produto ${filtro} ORDER BY categoria, nome`)

  /** Tudo que a tela precisa para avaliar sozinha, com as mesmas funções do servidor. */
  app.get('/api/contexto', (c) => {
    const usos: Record<number, Record<number, number>> = {}
    for (const l of db.all<{ cl: number; ca: number; n: number }>(`SELECT p.cliente_id AS cl, pb.campanha_id AS ca, count(DISTINCT p.id) AS n
      FROM pedido_brinde pb JOIN pedido p ON p.id = pb.pedido_id WHERE pb.removido_em IS NULL AND pb.campanha_id IS NOT NULL GROUP BY 1, 2`)) (usos[l.cl] ??= {})[l.ca] = l.n
    return c.json({ agora: agora(), produtos: produtos(), brindes: listarBrindes(db), campanhas: campanhasAtuais(db), clientes: db.all('SELECT * FROM cliente ORDER BY nome'), usos })
  })
  app.post('/api/avaliar', async (c) => {
    const { quando: em, ...e } = carrinho.extend({ quando: quando.optional() }).parse(await c.req.json())
    const ctx = montarContexto(db, e, em ?? agora())
    const campanhas = campanhasAtuais(db)
    return c.json({ ...avaliar(campanhas, ctx), passos: proximosPassos(campanhas, ctx, produtos('WHERE ativo = 1')) })
  })

  app.get('/api/pedidos', (c) => {
    const { estado, busca } = z.object({ estado: z.enum(['confirmado', 'enviado', 'cancelado']).optional(), busca: z.string().trim().optional() }).parse(c.req.query())
    const onde: string[] = []
    const p: Valor[] = []
    if (estado) { onde.push('p.estado = ?'); p.push(estado) }
    if (busca) { onde.push("(instr(lower(c.nome), lower(?)) OR p.id = ?)"); p.push(busca, Number(busca.replace('#', '')) || 0) }
    const lista = db.all<{ id: number }>(`SELECT p.id, c.nome AS cliente, p.canal, p.estado, p.criado_em AS criadoEm,
      (SELECT sum(preco * qtd - CAST(round(preco * qtd * p.desconto_pct / 100.0) AS INTEGER)) FROM pedido_item WHERE pedido_id = p.id) AS total
      FROM pedido p JOIN cliente c ON c.id = p.cliente_id ${onde.length ? `WHERE ${onde.join(' AND ')}` : ''} ORDER BY p.id DESC LIMIT 200`, ...p)
    const brindes = Map.groupBy(db.all<{ pedidoId: number; brindeId: number; qtd: number }>(`SELECT pedido_id AS pedidoId, brinde_id AS brindeId, qtd FROM pedido_brinde
      WHERE removido_em IS NULL AND pedido_id >= ?`, lista.at(-1)?.id ?? 0), (b) => b.pedidoId)
    return c.json(lista.map((l) => ({ ...l, brindes: brindes.get(l.id) ?? [] })))
  })
  app.post('/api/pedidos', async (c) => {
    const r = confirmar(db, pedido.parse(await c.req.json()), agora())
    return c.json(r, r.repetido ? 200 : 201)
  })
  app.get('/api/pedidos/:id', (c) => {
    const p = refazer(db, { id: id.parse(c.req.param('id')) })[0]
    if (!p) throw new ErroDeRegra('Pedido não encontrado', 404)
    return c.json(p)
  })
  app.post('/api/pedidos/:id/cancelar', (c) => { cancelar(db, id.parse(c.req.param('id')), agora()); return c.json({ ok: true }) })
  app.post('/api/pedidos/:id/enviar', (c) => { enviar(db, id.parse(c.req.param('id'))); return c.json({ ok: true }) })
  app.put('/api/pedidos/:id/brindes', async (c) => {
    ajustarBrindes(db, id.parse(c.req.param('id')), linhas.parse(await c.req.json()), agora())
    return c.json({ ok: true })
  })

  app.get('/api/auditoria', (c) => {
    const modo = z.enum(['epoca', 'atuais']).default('epoca').parse(c.req.query('regras'))
    const todos = auditar(db, { desde: desde(c.req.query('dias')), regras: modo })
    return c.json({
      conferidos: todos.length,
      pedidos: todos.filter((p) => p.achados.length).reverse()
        .map(({ campanhas: _, avaliacao, ...p }) => ({ ...p, esperado: avaliacao.brindes, aceite: modo === 'epoca' ? p.aceite : null })),
    })
  })
  app.post('/api/auditoria/:id/corrigir', (c) => { corrigir(db, id.parse(c.req.param('id')), agora()); return c.json({ ok: true }) })
  app.post('/api/auditoria/:id/aceitar', async (c) => {
    aceitar(db, id.parse(c.req.param('id')), z.object({ nota: texto(200) }).parse(await c.req.json()).nota, agora())
    return c.json({ ok: true })
  })
  app.delete('/api/auditoria/:id/aceite', (c) => { achou(db.run('DELETE FROM aceite WHERE pedido_id = ?', id.parse(c.req.param('id'))), 'Aceite'); return c.json({ ok: true }) })

  app.post('/api/campanhas', async (c) => c.json(criarCampanha(db, regras.parse(await c.req.json()), agora()), 201))
  app.post('/api/campanhas/ensaio', async (c) => {
    const r = regras.parse(await c.req.json())
    return c.json(ensaiar(r, refazer(db, { desde: desde(c.req.query('dias')) }).filter((p) => p.estado !== 'cancelado')))
  })
  app.put('/api/campanhas/:id', async (c) => {
    const { versao, ...r } = regras.extend({ versao: z.number().int() }).parse(await c.req.json())
    return c.json(mudarCampanha(db, id.parse(c.req.param('id')), versao, r, agora()))
  })
  app.get('/api/campanhas/:id/versoes', (c) => c.json(
    db.all<{ versao: number; regras: string; em: string }>('SELECT versao, regras, em FROM campanha_versao WHERE campanha_id = ? ORDER BY versao DESC', id.parse(c.req.param('id')))
      .map((v) => ({ ...v, regras: JSON.parse(v.regras) }))))

  app.post('/api/brindes', async (c) => {
    const { inicial, ...b } = brinde.extend({ inicial: z.number().int().min(0).max(1_000_000) }).parse(await c.req.json())
    return c.json({ id: db.tx(() => {
      const novo = unico(() => db.run('INSERT INTO brinde (nome, icone, custo) VALUES (?, ?, ?)', b.nome, b.icone, b.custo), 'Já existe um brinde com este nome').id
      if (inicial) movimentar(db, { brindeId: novo, tipo: 'entrada', qtd: inicial, nota: 'Estoque inicial', em: agora() })
      return novo
    }) }, 201)
  })
  app.put('/api/brindes/:id', async (c) => {
    const b = brinde.parse(await c.req.json())
    achou(unico(() => db.run('UPDATE brinde SET nome = ?, icone = ?, custo = ? WHERE id = ?', b.nome, b.icone, b.custo, id.parse(c.req.param('id'))), 'Já existe um brinde com este nome'), 'Brinde')
    return c.json({ ok: true })
  })
  app.get('/api/brindes/:id/movimentos', (c) => c.json(
    db.all('SELECT id, tipo, qtd, pedido_id AS pedidoId, nota, em FROM movimento WHERE brinde_id = ? ORDER BY id DESC LIMIT 100', id.parse(c.req.param('id')))))
  app.post('/api/brindes/:id/movimentos', async (c) => {
    const m = z.discriminatedUnion('tipo', [
      z.object({ tipo: z.literal('entrada'), qtd: z.number().int().min(1).max(1_000_000), nota: z.string().trim().max(200).optional() }),
      z.object({ tipo: z.literal('ajuste'), qtd: z.number().int().min(-1_000_000).max(1_000_000).refine((n) => n !== 0, 'não pode ser zero'), nota: texto(200) }),
    ]).parse(await c.req.json())
    movimentar(db, { ...m, brindeId: id.parse(c.req.param('id')), em: agora() })
    return c.json({ ok: true }, 201)
  })

  app.post('/api/produtos', async (c) => {
    const p = produto.parse(await c.req.json())
    return c.json({ id: unico(() => db.run('INSERT INTO produto (sku, nome, categoria, preco, ativo) VALUES (?, ?, ?, ?, ?)', p.sku, p.nome, p.categoria, p.preco, Number(p.ativo)), 'Já existe um produto com este SKU').id }, 201)
  })
  app.put('/api/produtos/:id', async (c) => {
    const p = produto.parse(await c.req.json())
    achou(unico(() => db.run('UPDATE produto SET sku = ?, nome = ?, categoria = ?, preco = ?, ativo = ? WHERE id = ?', p.sku, p.nome, p.categoria, p.preco, Number(p.ativo), id.parse(c.req.param('id'))), 'Já existe um produto com este SKU'), 'Produto')
    return c.json({ ok: true })
  })
  return app
}
