import { describe, expect, test } from 'vitest'
import { comparar } from '../src/core/auditoria.ts'
import type { Avaliacao } from '../src/core/avaliar.ts'
import { conferirRegras, ensaiar, situacao, type PedidoPassado } from '../src/core/campanha.ts'
import type { Campanha, Regras } from '../src/core/tipos.ts'

const nada = { categorias: [], produtos: [] }
const regras = (p: Partial<Regras> = {}): Regras => ({
  nome: 'A', ativa: true, inicio: '2026-06-01T00:00:00.000Z', fim: null, canais: [], incluir: nada, excluir: nada,
  faixas: [{ minimo: 100, brindeId: 1, qtd: 1 }], limitePorCliente: null, prioridade: 1, acumulavel: true, semEstoque: 'desce', ...p,
})

describe('conferência das regras', () => {
  test('regra boa passa', () => expect(conferirRegras(regras())).toEqual([]))
  test('fim antes do início e sem faixa', () => expect(conferirRegras(regras({ fim: '2026-06-01T00:00:00.000Z', faixas: [] }))).toHaveLength(2))
  test('faixas repetidas ou fora de ordem', () => {
    const f = (minimo: number) => ({ minimo, brindeId: 1, qtd: 1 })
    expect(conferirRegras(regras({ faixas: [f(100), f(100)] }))[0]).toMatch('faixa 2')
    expect(conferirRegras(regras({ faixas: [f(100), f(300), f(200)] }))[0]).toMatch('faixa 3')
  })
  test('item incluído e excluído', () => expect(conferirRegras(regras({ incluir: { categorias: ['X'], produtos: [] }, excluir: { categorias: ['X'], produtos: [] } }))).toHaveLength(1))
})

test('situação', () => {
  const r = { ativa: true, inicio: '2026-02', fim: '2026-03' }
  expect(['2026-01', '2026-02', '2026-03'].map((a) => situacao(r, a))).toEqual(['agendada', 'no_ar', 'encerrada'])
  expect(situacao({ ...r, ativa: false }, '2026-02')).toBe('pausada')
})

describe('ensaio em pedidos passados', () => {
  const p = (clienteId: number, preco: number): PedidoPassado => ({ clienteId, canal: 'Vitrine', descontoPct: 0, itens: [{ produtoId: 1, categoria: 'X', preco, qtd: 1 }] })
  const faixas = [{ minimo: 100, brindeId: 1, qtd: 2 }, { minimo: 200, brindeId: 2, qtd: 1 }]
  test('conta por faixa e soma unidades, mesmo com a campanha pausada e no futuro', () => {
    expect(ensaiar(regras({ faixas, ativa: false, inicio: '2099-01-01T00:00:00.000Z' }), [p(1, 50), p(1, 100), p(2, 150), p(2, 200)])).toEqual({
      pedidos: 4, ganham: 3, faixas: [{ minimo: 100, pedidos: 2 }, { minimo: 200, pedidos: 1 }], unidades: [{ brindeId: 1, qtd: 4 }, { brindeId: 2, qtd: 1 }],
    })
  })
  test('respeita o limite por cliente', () => expect(ensaiar(regras({ limitePorCliente: 1 }), [p(1, 100), p(1, 100), p(2, 100)]).ganham).toBe(2))
})

describe('auditoria', () => {
  const campanhas = [{ ...regras(), id: 1 }, { ...regras({ nome: 'B', faixas: [{ minimo: 1, brindeId: 2, qtd: 1 }] }), id: 2 }] as Campanha[]
  const av = (brindes: Avaliacao['brindes']): Avaliacao => ({ brindes, resultados: campanhas.map((c) => ({ campanhaId: c.id, nome: c.nome, motivo: `motivo ${c.nome}`, faixa: null, condicoes: [], base: 0, proxima: null })) })
  const e = (brindeId: number, qtd = 1, campanhaId = 1) => ({ campanhaId, brindeId, qtd })
  test('igual não gera achado, nem com as linhas divididas de outro jeito', () => {
    expect(comparar(av([e(1)]), [e(1)], campanhas)).toEqual([])
    expect(comparar(av([e(1), e(1, 1, 2)]), [{ brindeId: 1, qtd: 2, campanhaId: null }], campanhas)).toEqual([])
  })
  test('faltando, a mais e errado', () => {
    expect(comparar(av([e(1, 2)]), [e(1)], campanhas)).toEqual([{ tipo: 'faltando', esperado: { brindeId: 1, qtd: 1 }, porque: 'A: motivo A' }])
    expect(comparar(av([]), [{ ...e(2), campanhaId: null }], campanhas)).toEqual([{ tipo: 'a_mais', veio: { brindeId: 2, qtd: 1 }, porque: 'B: motivo B' }])
    expect(comparar(av([e(1)]), [e(2)], campanhas)).toEqual([{ tipo: 'errado', esperado: { brindeId: 1, qtd: 1 }, veio: { brindeId: 2, qtd: 1 }, porque: 'A: motivo A' }])
  })
  test('uma troca e uma sobra', () => {
    expect(comparar(av([e(1)]), [e(2), { brindeId: 9, qtd: 1, campanhaId: null }], campanhas).map((a) => a.tipo)).toEqual(['errado', 'a_mais'])
    expect(comparar(av([]), [{ brindeId: 9, qtd: 1, campanhaId: null }], campanhas)[0]!.porque).toBe('Nenhuma campanha tinha este brinde')
  })
})
