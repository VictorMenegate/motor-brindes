import { sobra, type Avaliacao } from './avaliar.ts'
import type { Campanha } from './tipos.ts'

type Linha = { brindeId: number; qtd: number }
export type Achado =
  | { tipo: 'faltando'; esperado: Linha; porque: string }
  | { tipo: 'a_mais'; veio: Linha; porque: string }
  | { tipo: 'errado'; esperado: Linha; veio: Linha; porque: string }

/** Falta e sobra no mesmo pedido viram uma troca: é um erro de separação, não dois. */
export function comparar(avaliacao: Avaliacao, veio: (Linha & { campanhaId: number | null })[], campanhas: Campanha[]): Achado[] {
  const faltas = sobra(avaliacao.brindes, veio)
  const sobras = sobra(veio, avaliacao.brindes)
  const motivoDe = (id: number) => { const r = avaliacao.resultados.find((x) => x.campanhaId === id); return r && `${r.nome}: ${r.motivo}` }
  const porqueVai = (l: Linha) => motivoDe(avaliacao.brindes.find((b) => b.brindeId === l.brindeId)!.campanhaId)!
  const porqueNao = (l: Linha) => {
    const daLinha = veio.find((v) => v.brindeId === l.brindeId && v.campanhaId !== null)?.campanhaId
    const c = campanhas.find((x) => x.id === daLinha) ?? campanhas.find((x) => x.faixas.some((f) => f.brindeId === l.brindeId))
    return (c && motivoDe(c.id)) ?? 'Nenhuma campanha tinha este brinde'
  }
  const achados: Achado[] = []
  while (faltas.length && sobras.length) {
    const esperado = faltas.shift()!
    achados.push({ tipo: 'errado', esperado, veio: sobras.shift()!, porque: porqueVai(esperado) })
  }
  for (const esperado of faltas) achados.push({ tipo: 'faltando', esperado, porque: porqueVai(esperado) })
  for (const v of sobras) achados.push({ tipo: 'a_mais', veio: v, porque: porqueNao(v) })
  return achados
}
