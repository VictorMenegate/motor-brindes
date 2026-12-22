import { avaliar } from './avaliar.ts'
import type { Canal, ItemCarrinho, Regras } from './tipos.ts'

/** Problemas que o formato dos campos não pega. Vazio quer dizer que pode gravar. */
export function conferirRegras(r: Regras): string[] {
  const erros: string[] = []
  if (r.fim && r.fim <= r.inicio) erros.push('O fim precisa ser depois do início')
  if (!r.faixas.length) erros.push('Inclua ao menos uma faixa')
  r.faixas.forEach((f, i) => { if (i && f.minimo <= r.faixas[i - 1]!.minimo) erros.push(`A faixa ${i + 1} precisa ter valor maior que a anterior`) })
  const nunca = [...r.incluir.categorias.filter((c) => r.excluir.categorias.includes(c)), ...r.incluir.produtos.filter((p) => r.excluir.produtos.includes(p))]
  if (nunca.length) erros.push('O mesmo item está incluído e excluído')
  return erros
}

export type Situacao = 'no_ar' | 'agendada' | 'encerrada' | 'pausada'
export function situacao(r: Pick<Regras, 'ativa' | 'inicio' | 'fim'>, agora: string): Situacao {
  if (r.fim && agora >= r.fim) return 'encerrada'
  if (!r.ativa) return 'pausada'
  return agora < r.inicio ? 'agendada' : 'no_ar'
}

export interface PedidoPassado { clienteId: number; canal: Canal; itens: ItemCarrinho[]; descontoPct: number }
export interface Ensaio { pedidos: number; ganham: number; faixas: { minimo: number; pedidos: number }[]; unidades: { brindeId: number; qtd: number }[] }

/** Roda a campanha sozinha em pedidos passados (em ordem), como se estivesse no ar e sem faltar brinde. */
export function ensaiar(r: Regras, pedidos: PedidoPassado[]): Ensaio {
  const campanha = { ...r, id: 1, ativa: true, inicio: '', fim: null }
  const livres = Object.fromEntries(r.faixas.map((f) => [f.brindeId, Number.MAX_SAFE_INTEGER]))
  const usos = new Map<number, number>()
  const faixas = r.faixas.map((f) => ({ minimo: f.minimo, pedidos: 0 }))
  const unidades = new Map<number, number>()
  let ganham = 0
  for (const p of pedidos) {
    const usou = usos.get(p.clienteId) ?? 0
    const f = avaliar([campanha], { agora: '1', canal: p.canal, itens: p.itens, descontoPct: p.descontoPct, usos: { 1: usou }, livres, nomes: {} }).resultados[0]!.faixa
    if (!f) continue
    ganham++
    usos.set(p.clienteId, usou + 1)
    faixas.find((x) => x.minimo === f.minimo)!.pedidos++
    unidades.set(f.brindeId, (unidades.get(f.brindeId) ?? 0) + f.qtd)
  }
  return { pedidos: pedidos.length, ganham, faixas, unidades: [...unidades].map(([brindeId, qtd]) => ({ brindeId, qtd })) }
}
