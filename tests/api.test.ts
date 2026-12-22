import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Worker } from 'node:worker_threads'
import { beforeEach, describe, expect, test } from 'vitest'
import type { Avaliacao, Passo } from '../src/core/avaliar.ts'
import type { Achado } from '../src/core/auditoria.ts'
import { createApp } from '../src/server/app.ts'
import { abrirNode } from '../src/server/db-node.ts'
import type { Db } from '../src/server/db.ts'
import { criarTabelas, semear } from '../src/server/schema.ts'

const nada = { categorias: [], produtos: [] }
const campanha = {
  nome: 'Teste', ativa: true, inicio: '2026-06-01T00:00:00Z', fim: null, canais: [], incluir: nada, excluir: nada,
  faixas: [{ minimo: 5000, brindeId: 1, qtd: 1 }], limitePorCliente: null, prioridade: 1, acumulavel: true, semEstoque: 'desce',
}
let db: Db
let app: ReturnType<typeof createApp>
let agora: Date
let n = 0
const chamar = async (metodo: string, url: string, corpo?: unknown) => {
  const r = await app.request(url, { method: metodo, ...(corpo === undefined ? {} : { body: JSON.stringify(corpo), headers: { 'content-type': 'application/json' } }) })
  return { status: r.status, corpo: (await r.json()) as any }
}
const comprar = (p: object = {}) => chamar('POST', '/api/pedidos', { chave: `chave-numero-${++n}`, canal: 'Vitrine', clienteId: 1, itens: [{ produtoId: 1, qtd: 1 }], ...p })
const livre = (id = 1) => db.get<{ livre: number }>('SELECT livre FROM brinde WHERE id = ?', id)!.livre
const passar = (min: number) => { agora = new Date(agora.getTime() + min * 6e4) }
const conferirLivro = () => expect(db.all('SELECT b.id FROM brinde b LEFT JOIN movimento m ON m.brinde_id = b.id GROUP BY b.id HAVING b.livre <> coalesce(sum(m.qtd), 0)')).toEqual([])

beforeEach(async () => {
  db = abrirNode()
  criarTabelas(db)
  agora = new Date('2026-06-10T12:00:00Z')
  app = createApp(db, () => agora)
  await chamar('POST', '/api/produtos', { sku: 'A', nome: 'Caderno', categoria: 'Papel', preco: 6000, ativo: true })
  await chamar('POST', '/api/produtos', { sku: 'B', nome: 'Lápis', categoria: 'Escrita', preco: 500, ativo: true })
  await chamar('POST', '/api/brindes', { nome: 'Caneca', icone: 'caneca', custo: 1000, inicial: 2 })
  await chamar('POST', '/api/brindes', { nome: 'Adesivo', icone: 'adesivo', custo: 100, inicial: 5 })
  db.run("INSERT INTO cliente (nome, email) VALUES ('Ana', 'ana@example.com')")
  db.run("INSERT INTO cliente (nome, email) VALUES ('Rui', 'rui@example.com')")
  await chamar('POST', '/api/campanhas', campanha)
})

describe('confirmar e cancelar', () => {
  test('reserva ao confirmar, devolve uma vez só ao cancelar', async () => {
    const { status, corpo } = await comprar()
    expect(status).toBe(201)
    expect(livre()).toBe(1)
    expect((await chamar('POST', `/api/pedidos/${corpo.id}/cancelar`)).status).toBe(200)
    expect((await chamar('POST', `/api/pedidos/${corpo.id}/cancelar`)).status).toBe(409)
    expect(livre()).toBe(2)
    conferirLivro()
  })
  test('a mesma chave não cria nem reserva de novo', async () => {
    const a = await comprar({ chave: 'duplo-clique' })
    const b = await comprar({ chave: 'duplo-clique' })
    expect(b).toEqual({ status: 200, corpo: { id: a.corpo.id, repetido: true } })
    expect(livre()).toBe(1)
  })
  test('se o brinde visto acabou, nada é gravado', async () => {
    await comprar(); await comprar()
    const r = await comprar({ clienteId: undefined, cliente: { nome: 'Novo', email: 'novo@example.com' }, esperado: [{ brindeId: 1, qtd: 1 }] })
    expect(r).toEqual({ status: 409, corpo: { erro: 'Os brindes deste pedido mudaram. Agora: nenhum' } })
    expect(db.get<{ n: number }>('SELECT count(*) AS n FROM pedido')!.n).toBe(2)
    expect(db.get("SELECT 1 FROM cliente WHERE email = 'novo@example.com'")).toBeUndefined()
    expect((await comprar({ esperado: [] })).status).toBe(201)
  })
  test('e-mail conhecido usa o cliente que já existe e o limite dele', async () => {
    await chamar('PUT', '/api/campanhas/1', { ...campanha, limitePorCliente: 1, versao: 1 })
    await comprar()
    expect((await comprar({ clienteId: undefined, cliente: { nome: 'Ana', email: 'ANA@example.com' }, esperado: [{ brindeId: 1, qtd: 1 }] })).status).toBe(409)
  })
  test('cancelar libera o limite do cliente', async () => {
    await chamar('PUT', '/api/campanhas/1', { ...campanha, limitePorCliente: 1, versao: 1 })
    const { corpo } = await comprar()
    await chamar('POST', `/api/pedidos/${corpo.id}/cancelar`)
    await comprar()
    expect(livre()).toBe(1)
  })
  test('enviado não cancela nem muda de brinde', async () => {
    const { corpo } = await comprar()
    await chamar('POST', `/api/pedidos/${corpo.id}/enviar`)
    expect((await chamar('POST', `/api/pedidos/${corpo.id}/cancelar`)).status).toBe(409)
    expect((await chamar('PUT', `/api/pedidos/${corpo.id}/brindes`, [])).status).toBe(409)
    expect(livre()).toBe(1)
  })
  test('entradas inválidas', async () => {
    expect((await comprar({ itens: [] })).status).toBe(400)
    expect((await comprar({ itens: [{ produtoId: 1, qtd: 1 }, { produtoId: 1, qtd: 2 }] })).status).toBe(400)
    expect((await comprar({ canal: 'Feira' })).status).toBe(400)
    expect((await comprar({ itens: [{ produtoId: 99, qtd: 1 }] })).status).toBe(404)
    expect((await comprar({ clienteId: 99 })).status).toBe(404)
    expect((await comprar({ clienteId: undefined })).status).toBe(422)
    expect((await app.request('/api/pedidos', { method: 'POST', body: '{' })).status).toBe(400)
  })
})

test('quatro conexões disputando cinco brindes entregam exatamente cinco', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'brindes-'))
  try {
    const arquivo = join(pasta, 'app.db')
    const d = abrirNode(arquivo)
    criarTabelas(d)
    d.exec(`INSERT INTO produto (sku, nome, categoria, preco) VALUES ('A', 'Caderno', 'Papel', 6000); INSERT INTO cliente (nome, email) VALUES ('Ana', 'ana@example.com');
      INSERT INTO brinde (nome, icone, custo) VALUES ('Caneca', 'caneca', 1); UPDATE brinde SET livre = 5; INSERT INTO movimento (brinde_id, tipo, qtd, em) VALUES (1, 'entrada', 5, '');
      INSERT INTO campanha (versao) VALUES (1);`)
    d.run("INSERT INTO campanha_versao (campanha_id, versao, regras, em) VALUES (1, 1, ?, '')", JSON.stringify(campanha))
    const portao = new Int32Array(new SharedArrayBuffer(8))
    const filhos = [0, 1, 2, 3].map((quem) => new Promise<void>((ok, falha) => {
      const w = new Worker(new URL('./disputa.ts', import.meta.url), { workerData: { arquivo, quem, portao } })
      w.on('error', falha)
      w.on('exit', (c) => (c ? falha(new Error(`saiu com ${c}`)) : ok()))
    }))
    await Promise.all(filhos)
    expect(d.get('SELECT count(*) AS pedidos FROM pedido')).toEqual({ pedidos: 40 })
    expect(d.get('SELECT sum(qtd) AS dados, (SELECT livre FROM brinde) AS livre FROM pedido_brinde')).toEqual({ dados: 5, livre: 0 })
  } finally {
    rmSync(pasta, { recursive: true, force: true })
  }
}, 30_000)

describe('campanhas', () => {
  test('conflito de versão e regra ruim', async () => {
    expect((await chamar('PUT', '/api/campanhas/1', { ...campanha, versao: 1 })).corpo.versao).toBe(2)
    expect((await chamar('PUT', '/api/campanhas/1', { ...campanha, versao: 1 })).status).toBe(409)
    expect((await chamar('PUT', '/api/campanhas/9', { ...campanha, versao: 1 })).status).toBe(404)
    expect((await chamar('POST', '/api/campanhas', { ...campanha, faixas: [] })).status).toBe(422)
    expect((await chamar('POST', '/api/campanhas', { ...campanha, faixas: [{ minimo: 1, brindeId: 77, qtd: 1 }] })).status).toBe(422)
    expect((await chamar('POST', '/api/campanhas', { ...campanha, inicio: 'ontem' })).status).toBe(400)
    expect((await chamar('GET', '/api/campanhas/1/versoes')).corpo).toHaveLength(2)
  })
  test('ensaio olha os pedidos sem gravar nada', async () => {
    await comprar(); await comprar({ itens: [{ produtoId: 2, qtd: 1 }] })
    const { corpo } = await chamar('POST', '/api/campanhas/ensaio', { ...campanha, faixas: [{ minimo: 100, brindeId: 2, qtd: 3 }] })
    expect(corpo).toMatchObject({ pedidos: 2, ganham: 2, unidades: [{ brindeId: 2, qtd: 6 }] })
    expect(livre(2)).toBe(5)
  })
  test('avaliar explica e aponta o próximo passo', async () => {
    const { corpo } = await chamar('POST', '/api/avaliar', { canal: 'Vitrine', itens: [{ produtoId: 2, qtd: 9 }] })
    const r = corpo as Avaliacao & { passos: Passo[] }
    expect(r.brindes).toEqual([])
    expect(r.passos[0]).toMatchObject({ falta: 500, qtd: 1, produto: { nome: 'Lápis' } })
    expect((await chamar('POST', '/api/avaliar', { canal: 'Vitrine', itens: [], quando: '2020-01-01T00:00:00Z' })).corpo.resultados[0].motivo).toMatch('Começa em')
  })
})

describe('auditoria', () => {
  const achados = async (q = '') => ((await chamar('GET', `/api/auditoria${q}`)).corpo.pedidos as { id: number; achados: Achado[]; aceite: string | null }[])
  test('pedido do motor sai limpo, mesmo depois de mudar regra, estoque e uso', async () => {
    await chamar('PUT', '/api/campanhas/1', { ...campanha, limitePorCliente: 1, versao: 1 })
    await comprar(); passar(1); await comprar(); passar(1)
    await comprar({ clienteId: 2 }); passar(1)
    await comprar({ clienteId: undefined, cliente: { nome: 'Zeca', email: 'zeca@example.com' } }); passar(1)
    await chamar('POST', '/api/brindes/1/movimentos', { tipo: 'entrada', qtd: 50 })
    await chamar('PUT', '/api/campanhas/1', { ...campanha, faixas: [{ minimo: 100, brindeId: 2, qtd: 1 }], versao: 2 })
    expect(await achados()).toEqual([])
    expect((await achados('?regras=atuais')).length).toBe(4)
  })
  test('acha, corrige e devolve ao estoque', async () => {
    const { corpo } = await comprar()
    passar(5)
    await chamar('PUT', `/api/pedidos/${corpo.id}/brindes`, [{ brindeId: 2, qtd: 1 }])
    expect((await achados())[0]!.achados).toMatchObject([{ tipo: 'errado', esperado: { brindeId: 1 }, veio: { brindeId: 2 } }])
    expect([livre(1), livre(2)]).toEqual([2, 4])
    expect((await chamar('POST', `/api/auditoria/${corpo.id}/corrigir`)).status).toBe(200)
    expect([livre(1), livre(2)]).toEqual([1, 5])
    expect(await achados()).toEqual([])
    expect((await chamar('POST', `/api/auditoria/${corpo.id}/corrigir`)).status).toBe(409)
    conferirLivro()
  })
  test('sem estoque a correção falha inteira', async () => {
    const { corpo } = await comprar()
    await chamar('PUT', `/api/pedidos/${corpo.id}/brindes`, [{ brindeId: 2, qtd: 1 }])
    await chamar('POST', '/api/brindes/1/movimentos', { tipo: 'ajuste', qtd: -2, nota: 'Quebra' })
    expect((await chamar('POST', `/api/auditoria/${corpo.id}/corrigir`)).status).toBe(409)
    expect(livre(2)).toBe(4)
    conferirLivro()
  })
  test('o aceite cai quando os brindes mudam de novo', async () => {
    const { corpo } = await comprar()
    await chamar('PUT', `/api/pedidos/${corpo.id}/brindes`, [])
    await chamar('POST', `/api/auditoria/${corpo.id}/aceitar`, { nota: 'Cliente recusou' })
    expect((await achados())[0]!.aceite).toBe('Cliente recusou')
    await chamar('PUT', `/api/pedidos/${corpo.id}/brindes`, [{ brindeId: 2, qtd: 1 }])
    expect((await achados())[0]!.aceite).toBeNull()
    expect((await chamar('DELETE', `/api/auditoria/${corpo.id}/aceite`)).status).toBe(200)
    expect((await chamar('DELETE', `/api/auditoria/${corpo.id}/aceite`)).status).toBe(404)
  })
  test('cancelado fica fora', async () => {
    const { corpo } = await comprar()
    await chamar('POST', `/api/pedidos/${corpo.id}/cancelar`)
    expect((await chamar('GET', '/api/auditoria')).corpo).toEqual({ conferidos: 0, pedidos: [] })
    expect((await chamar('POST', `/api/auditoria/${corpo.id}/corrigir`)).status).toBe(409)
  })
})

test('estoque não fica negativo e nome não repete', async () => {
  expect((await chamar('POST', '/api/brindes/1/movimentos', { tipo: 'ajuste', qtd: -3, nota: 'Quebra' })).status).toBe(409)
  expect((await chamar('POST', '/api/brindes/1/movimentos', { tipo: 'ajuste', qtd: -1 })).status).toBe(400)
  expect((await chamar('POST', '/api/brindes/9/movimentos', { tipo: 'entrada', qtd: 1 })).status).toBe(404)
  expect((await chamar('POST', '/api/brindes', { nome: 'Caneca', icone: 'caneca', custo: 1, inicial: 0 })).status).toBe(409)
  expect((await chamar('PUT', '/api/produtos/2', { sku: 'A', nome: 'X', categoria: 'Y', preco: 1, ativo: true })).status).toBe(409)
  expect(livre()).toBe(2)
})

test.each(['2026-06-10T12:00:00Z', '2026-06-10T03:30:00Z', '2026-12-31T23:59:00Z', '2026-03-01T15:00:00Z'])('semente em %s: livro fecha e a auditoria tem o que mostrar', async (dia) => {
  db = abrirNode()
  criarTabelas(db)
  agora = new Date(dia)
  semear(db, agora)
  semear(db, agora)
  app = createApp(db, () => agora)
  conferirLivro()
  const { corpo } = await chamar('GET', '/api/auditoria')
  expect(corpo.conferidos).toBeGreaterThan(40)
  expect(corpo.pedidos).toHaveLength(6)
  expect(new Set(corpo.pedidos.flatMap((p: { achados: Achado[] }) => p.achados.map((a) => a.tipo)))).toEqual(new Set(['faltando', 'a_mais', 'errado']))
  expect((await chamar('GET', '/api/pedidos?busca=aline')).corpo.length).toBeGreaterThan(0)
  const { id, total } = (await chamar('GET', '/api/pedidos')).corpo[0]
  expect((await chamar('GET', `/api/pedidos/${id}`)).corpo.total).toBe(total)
})
