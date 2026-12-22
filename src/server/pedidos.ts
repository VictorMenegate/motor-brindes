import { comparar, type Achado } from '../core/auditoria.ts'
import { avaliar, sobra, subtotal, type Avaliacao } from '../core/avaliar.ts'
import type { Campanha, Canal, Contexto, ItemCarrinho, Regras } from '../core/tipos.ts'
import { campanhasAtuais } from './campanhas.ts'
import type { Db } from './db.ts'
import { ErroDeRegra } from './erros.ts'
import { movimentar } from './estoque.ts'

type Linha = { brindeId: number; qtd: number }
export interface Entrada {
  chave: string
  canal: Canal
  descontoPct: number
  itens: { produtoId: number; qtd: number }[]
  clienteId?: number
  cliente?: { nome: string; email: string }
  /** Brindes que a tela mostrou. Se a conta de agora der outra coisa, o pedido não entra. */
  esperado?: Linha[]
}

const igual = (a: Linha[], b: Linha[]) => !sobra(a, b).length && !sobra(b, a).length

export function usosDoCliente(db: Db, clienteId: number): Record<number, number> {
  return Object.fromEntries(db.all<{ c: number; n: number }>(
    `SELECT pb.campanha_id AS c, count(DISTINCT p.id) AS n FROM pedido_brinde pb JOIN pedido p ON p.id = pb.pedido_id
     WHERE p.cliente_id = ? AND pb.removido_em IS NULL AND pb.campanha_id IS NOT NULL GROUP BY pb.campanha_id`, clienteId).map((l) => [l.c, l.n]))
}

export function montarContexto(db: Db, e: Pick<Entrada, 'canal' | 'descontoPct' | 'itens' | 'clienteId'>, agora: string): Contexto {
  const itens = e.itens.map(({ produtoId, qtd }): ItemCarrinho => {
    const p = db.get<{ categoria: string; preco: number }>('SELECT categoria, preco FROM produto WHERE id = ? AND ativo = 1', produtoId)
    if (!p) throw new ErroDeRegra(`Produto ${produtoId} não está à venda`, 404)
    return { produtoId, qtd, ...p }
  })
  if (e.clienteId && !db.get('SELECT 1 FROM cliente WHERE id = ?', e.clienteId)) throw new ErroDeRegra('Cliente não encontrado', 404)
  const brindes = db.all<{ id: number; nome: string; livre: number }>('SELECT id, nome, livre FROM brinde')
  return {
    agora, canal: e.canal, descontoPct: e.descontoPct, itens, usos: e.clienteId ? usosDoCliente(db, e.clienteId) : {},
    livres: Object.fromEntries(brindes.map((b) => [b.id, b.livre])), nomes: Object.fromEntries(brindes.map((b) => [b.id, b.nome])),
  }
}

function incluirBrinde(db: Db, pedidoId: number, l: Linha & { campanhaId: number | null }, em: string) {
  movimentar(db, { brindeId: l.brindeId, tipo: 'reserva', qtd: -l.qtd, pedidoId, em })
  db.run('INSERT INTO pedido_brinde (pedido_id, brinde_id, campanha_id, qtd, incluido_em) VALUES (?, ?, ?, ?, ?)', pedidoId, l.brindeId, l.campanhaId, l.qtd, em)
}

export function confirmar(db: Db, e: Entrada, agora: string) {
  return db.tx(() => {
    const repetido = db.get<{ id: number }>('SELECT id FROM pedido WHERE chave = ?', e.chave)
    if (repetido) return { id: repetido.id, repetido: true }
    let clienteId = e.clienteId
    if (!clienteId) {
      if (!e.cliente) throw new ErroDeRegra('Informe o cliente')
      clienteId = db.get<{ id: number }>('SELECT id FROM cliente WHERE email = ?', e.cliente.email)?.id
        ?? db.run('INSERT INTO cliente (nome, email) VALUES (?, ?)', e.cliente.nome, e.cliente.email).id
    }
    const ctx = montarContexto(db, { ...e, clienteId }, agora)
    const { brindes } = avaliar(campanhasAtuais(db), ctx)
    if (e.esperado && !igual(e.esperado, brindes)) {
      const lista = brindes.map((b) => ctx.nomes[b.brindeId]).join(' e ') || 'nenhum'
      throw new ErroDeRegra(`Os brindes deste pedido mudaram. Agora: ${lista}`, 409)
    }
    const id = db.get<{ n: number }>('SELECT coalesce(max(id), 1000) + 1 AS n FROM pedido')!.n
    db.run(`INSERT INTO pedido (id, chave, cliente_id, canal, desconto_pct, criado_em, mov_ate, versao_ate)
      VALUES (?, ?, ?, ?, ?, ?, (SELECT coalesce(max(id), 0) FROM movimento), (SELECT coalesce(max(id), 0) FROM campanha_versao))`, id, e.chave, clienteId, e.canal, e.descontoPct, agora)
    for (const i of ctx.itens) db.run('INSERT INTO pedido_item (pedido_id, produto_id, nome, categoria, preco, qtd) SELECT ?, id, nome, ?, ?, ? FROM produto WHERE id = ?', id, i.categoria, i.preco, i.qtd, i.produtoId)
    for (const b of brindes) incluirBrinde(db, id, b, agora)
    return { id, repetido: false }
  })
}

const estadoDe = (db: Db, id: number) => {
  const p = db.get<{ estado: string }>('SELECT estado FROM pedido WHERE id = ?', id)
  if (!p) throw new ErroDeRegra('Pedido não encontrado', 404)
  return p.estado
}
type LinhaBrinde = Linha & { id: number; campanhaId: number | null }
const brindesAtivos = (db: Db, id: number) =>
  db.all<LinhaBrinde>('SELECT id, brinde_id AS brindeId, qtd, campanha_id AS campanhaId FROM pedido_brinde WHERE pedido_id = ? AND removido_em IS NULL ORDER BY id', id)

function devolver(db: Db, pedidoId: number, l: LinhaBrinde, em: string) {
  if (db.run('UPDATE pedido_brinde SET removido_em = ? WHERE id = ? AND removido_em IS NULL', em, l.id).mudou) {
    movimentar(db, { brindeId: l.brindeId, tipo: 'devolucao', qtd: l.qtd, pedidoId, em })
  }
}

export function cancelar(db: Db, id: number, em: string) {
  db.tx(() => {
    const estado = estadoDe(db, id)
    if (estado !== 'confirmado') throw new ErroDeRegra(`Pedido já ${estado}`, 409)
    db.run("UPDATE pedido SET estado = 'cancelado' WHERE id = ?", id)
    for (const l of brindesAtivos(db, id)) devolver(db, id, l, em)
  })
}
export function enviar(db: Db, id: number) {
  db.tx(() => {
    const estado = estadoDe(db, id)
    if (estado !== 'confirmado') throw new ErroDeRegra(`Pedido já ${estado}`, 409)
    db.run("UPDATE pedido SET estado = 'enviado' WHERE id = ?", id)
  })
}

/** Deixa o pedido com exatamente estes brindes. O que já estava certo não se mexe. */
export function ajustarBrindes(db: Db, id: number, alvo: (Linha & { campanhaId?: number | null })[], em: string) {
  db.tx(() => {
    const estado = estadoDe(db, id)
    if (estado !== 'confirmado') throw new ErroDeRegra(`Pedido já ${estado}, os brindes não mudam mais`, 409)
    const novos = [...alvo]
    const saem = brindesAtivos(db, id).filter((l) => {
      const i = novos.findIndex((n) => n.brindeId === l.brindeId && n.qtd === l.qtd)
      if (i < 0) return true
      novos.splice(i, 1)
      return false
    })
    for (const l of saem) devolver(db, id, l, em)
    for (const n of novos) incluirBrinde(db, id, { ...n, campanhaId: n.campanhaId ?? saem.find((s) => s.brindeId === n.brindeId)?.campanhaId ?? null }, em)
  })
}

export interface PedidoRefeito {
  id: number; clienteId: number; cliente: string; canal: Canal; estado: string; criadoEm: string; descontoPct: number; total: number
  itens: (ItemCarrinho & { nome: string })[]
  brindes: LinhaBrinde[]
  campanhas: Campanha[]
  avaliacao: Avaliacao
}

/**
 * Refaz a decisão de cada pedido como ela era na hora: regras em vigor, estoque livre e usos do cliente de então.
 * Uma passada só, em ordem de pedido, somando os movimentos e as versões até o marco que cada pedido gravou.
 */
export function refazer(db: Db, f: { desde?: string; id?: number; regras?: 'epoca' | 'atuais' } = {}): PedidoRefeito[] {
  const pedidos = db.all<{ id: number; clienteId: number; cliente: string; canal: Canal; estado: string; criadoEm: string; descontoPct: number; movAte: number; versaoAte: number }>(
    `SELECT p.id, cliente_id AS clienteId, c.nome AS cliente, canal, estado, criado_em AS criadoEm, desconto_pct AS descontoPct, mov_ate AS movAte, versao_ate AS versaoAte
     FROM pedido p JOIN cliente c ON c.id = p.cliente_id WHERE criado_em >= ? AND (? = 0 OR p.id = ?) ORDER BY p.id`, f.desde ?? '', f.id ?? 0, f.id ?? 0)
  const movimentos = db.all<{ id: number; b: number; qtd: number }>('SELECT id, brinde_id AS b, qtd FROM movimento ORDER BY id')
  const versoes = db.all<{ id: number; c: number; regras: string }>('SELECT id, campanha_id AS c, regras FROM campanha_versao ORDER BY id')
  const nomes = Object.fromEntries(db.all<{ id: number; nome: string }>('SELECT id, nome FROM brinde').map((b) => [b.id, b.nome]))
  const itens = Map.groupBy(db.all<ItemCarrinho & { nome: string; pedidoId: number }>('SELECT pedido_id AS pedidoId, produto_id AS produtoId, nome, categoria, preco, qtd FROM pedido_item WHERE ? = 0 OR pedido_id = ? ORDER BY rowid', f.id ?? 0, f.id ?? 0), (i) => i.pedidoId)
  const linhas = db.all<LinhaBrinde & { pedidoId: number; clienteId: number; incluido: string; removido: string | null }>(
    `SELECT pb.id, pedido_id AS pedidoId, cliente_id AS clienteId, brinde_id AS brindeId, campanha_id AS campanhaId, qtd, incluido_em AS incluido, removido_em AS removido
     FROM pedido_brinde pb JOIN pedido p ON p.id = pb.pedido_id ORDER BY pb.id`)
  const porPedido = Map.groupBy(linhas, (l) => l.pedidoId)
  const porCliente = Map.groupBy(linhas.filter((l) => l.campanhaId), (l) => l.clienteId)
  const atuais = f.regras === 'atuais' ? campanhasAtuais(db) : null
  const livres: Record<number, number> = {}
  const vigentes = new Map<number, Campanha>()
  let m = 0
  let v = 0
  return pedidos.map(({ movAte, versaoAte, ...p }) => {
    for (; movimentos[m] && movimentos[m]!.id <= movAte; m++) livres[movimentos[m]!.b] = (livres[movimentos[m]!.b] ?? 0) + movimentos[m]!.qtd
    for (; versoes[v] && versoes[v]!.id <= versaoAte; v++) vigentes.set(versoes[v]!.c, { ...(JSON.parse(versoes[v]!.regras) as Regras), id: versoes[v]!.c })
    const usados = new Map<number, Set<number>>()
    for (const l of porCliente.get(p.clienteId) ?? []) {
      if (l.pedidoId >= p.id || l.incluido > p.criadoEm || (l.removido && l.removido <= p.criadoEm)) continue
      usados.set(l.campanhaId!, (usados.get(l.campanhaId!) ?? new Set()).add(l.pedidoId))
    }
    const meus = (itens.get(p.id) ?? []).map(({ pedidoId: _, ...i }) => i)
    const campanhas = atuais ?? [...vigentes.values()]
    const ctx: Contexto = { agora: p.criadoEm, canal: p.canal, itens: meus, descontoPct: p.descontoPct, livres, nomes, usos: Object.fromEntries([...usados].map(([c, s]) => [c, s.size])) }
    return {
      ...p, itens: meus, campanhas, total: subtotal(meus, p.descontoPct), avaliacao: avaliar(campanhas, ctx),
      brindes: (porPedido.get(p.id) ?? []).filter((l) => !l.removido).map(({ id, brindeId, qtd, campanhaId }) => ({ id, brindeId, qtd, campanhaId })),
    }
  })
}

export function auditar(db: Db, f: { desde?: string; id?: number; regras?: 'epoca' | 'atuais' }) {
  const aceites = new Map(db.all<{ pedidoId: number; achados: string; nota: string }>('SELECT pedido_id AS pedidoId, achados, nota FROM aceite').map((a) => [a.pedidoId, a]))
  return refazer(db, f).filter((p) => p.estado !== 'cancelado').map((p) => {
    const achados: Achado[] = comparar(p.avaliacao, p.brindes, p.campanhas)
    const aceite = aceites.get(p.id)
    // O aceite vale para o erro que a pessoa viu: se os brindes mudarem depois, o pedido volta para a fila.
    return { ...p, achados, aceite: aceite && aceite.achados === JSON.stringify(achados) ? aceite.nota : null }
  })
}

const comAchado = (db: Db, id: number) => {
  estadoDe(db, id)
  const p = auditar(db, { id })[0]
  if (!p?.achados.length) throw new ErroDeRegra('Este pedido não tem diferença', 409)
  return p
}
export const corrigir = (db: Db, id: number, em: string) => db.tx(() => ajustarBrindes(db, id, comAchado(db, id).avaliacao.brindes, em))
export const aceitar = (db: Db, id: number, nota: string, em: string) => db.tx(() => {
  db.run('INSERT INTO aceite (pedido_id, achados, nota, em) VALUES (?, ?, ?, ?) ON CONFLICT (pedido_id) DO UPDATE SET achados = excluded.achados, nota = excluded.nota, em = excluded.em',
    id, JSON.stringify(comAchado(db, id).achados), nota, em)
})
