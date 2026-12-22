import { useState, type CSSProperties, type ReactNode } from 'react'
import type { Avaliacao, Condicao, IdCondicao, Resultado } from '../core/avaliar.ts'
import type { Campanha } from '../core/tipos.ts'
import { centavos, dinheiro } from './kit/formato.ts'
import { Selo } from './kit/ui.tsx'

const desenhos: Record<string, ReactNode> = {
  caneca: <><path d="M4 7h12v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z" /><path d="M16 10h2a2.5 2.5 0 0 1 0 5h-2" /><path d="M8 2.5v2M12 2.5v2" /></>,
  sacola: <><path d="M5 8h14l1 13H4z" /><path d="M9 11V6a3 3 0 0 1 6 0v5" /></>,
  colher: <><ellipse cx="8" cy="8" rx="4.5" ry="5" transform="rotate(-45 8 8)" /><path d="m11.5 11.5 9 9" /></>,
  pacote: <><path d="M6 3h12l1 4v14H5V7z" /><path d="M5 7h14" /><ellipse cx="12" cy="14" rx="2.6" ry="3.4" /><path d="M12.6 10.8c-1.6 2.2.6 4-1 6.4" /></>,
  lata: <><ellipse cx="12" cy="5.5" rx="7" ry="2.5" /><path d="M5 5.5v13c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-13" /><path d="M5 10.5c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5" /></>,
  adesivo: <><path d="M20 12a8 8 0 1 0-8 8z" /><path d="M20 12c-5 0-8 3-8 8" /><path d="M9 10h.01M14 9h.01" /></>,
  caixa: <><path d="M4 11h16v10H4zM3 7h18v4H3zM12 7v14" /><path d="M12 7C9 7 7 6 7 4.5S10 2 12 7c2-5 5-4 5-2.5S15 7 12 7" /></>,
}
export const NOME_ICONE: Record<string, string> = { caneca: 'Caneca', sacola: 'Sacola', colher: 'Colher', pacote: 'Pacote', lata: 'Lata', adesivo: 'Adesivo', caixa: 'Caixa' }
export const Icone = (p: { nome?: string; tam?: number }) => (
  <svg className="icone" width={p.tam ?? 20} height={p.tam ?? 20} viewBox="0 0 24 24" aria-hidden="true">{desenhos[p.nome ?? 'caixa'] ?? desenhos.caixa}</svg>
)

type B = { id: number; nome: string; icone: string }
export function Brindes(p: { linhas: { brindeId: number; qtd: number }[]; brindes: B[]; vazio?: string }) {
  if (!p.linhas.length) return <span className="mudo">{p.vazio ?? 'Nenhum'}</span>
  return <span className="etiquetas">{p.linhas.map((l, i) => {
    const b = p.brindes.find((x) => x.id === l.brindeId)
    return <span className="etiqueta" key={i}><Icone nome={b?.icone} tam={16} />{l.qtd > 1 && <b>{l.qtd} ×</b>}{b?.nome}</span>
  })}</span>
}

/** As faixas ficam a distâncias iguais: em escala de valor, 80 e 100 se sobreporiam ao lado de 500. */
export function Fita(p: { faixas: Campanha['faixas']; base: number; dada: number | null; brindes: B[] }) {
  const passo = 88 / p.faixas.length
  const marcos = [0, ...p.faixas.map((f) => f.minimo)]
  const trecho = marcos.findLastIndex((m) => p.base >= m)
  const seguinte = marcos[trecho + 1]
  const cheio = seguinte === undefined ? 100 : passo * (trecho + (p.base - marcos[trecho]!) / (seguinte - marcos[trecho]!))
  return (
    <div className="fita" role="img" aria-label={`${dinheiro(p.base)} de ${p.faixas.map((f) => dinheiro(f.minimo)).join(', ')}`}>
      <div className="fita-pano"><i style={{ width: `${cheio}%` }} /></div>
      {p.faixas.map((f, i) => {
        const b = p.brindes.find((x) => x.id === f.brindeId)
        return (
          <div key={i} className={`no ${p.base >= f.minimo ? 'no-atingido' : ''} ${p.dada === f.minimo ? 'no-dado' : ''}`} style={{ left: `${passo * (i + 1)}%` } as CSSProperties} title={b?.nome}>
            <span>{p.dada === f.minimo && <Laco />}<Icone nome={b?.icone} />{f.qtd > 1 && <b>{f.qtd}</b>}</span><small>{dinheiro(f.minimo).replace(',00', '')}</small>
          </div>
        )
      })}
    </div>
  )
}
export const Laco = () => (
  <svg className="laco" viewBox="0 0 40 20" aria-hidden="true"><path d="M20 12C12 0 2 0 3 7s11 7 17 5c6 2 16 2 17-5S28 0 20 12z" /><circle cx="20" cy="11.5" r="3.5" /></svg>
)

const NOMES: Record<IdCondicao, string> = { periodo: 'Período', canal: 'Canal', cliente: 'Cliente', itens: 'Itens', valor: 'Valor', estoque: 'Estoque', acumulo: 'Acúmulo' }
const DITO = { sim: 'passa', nao: 'não passa', espera: 'em espera' }
const Marca = (p: { c: Condicao }) => <i className={`marca-c marca-${p.c.estado}`} aria-hidden="true">{p.c.estado === 'sim' ? '✓' : p.c.estado === 'nao' ? '×' : ''}</i>

function Linha(p: { r: Resultado; campanha: Campanha; brindes: B[]; aberta: boolean; aoAbrir: () => void }) {
  const { r } = p
  const passaDeFora = !r.condicoes.some((c) => c.estado === 'nao' && ['periodo', 'canal', 'cliente'].includes(c.id))
  return (
    <li className={`camp ${r.faixa ? 'camp-dada' : ''} ${passaDeFora ? '' : 'camp-fora'}`}>
      <button type="button" className="camp-topo" aria-expanded={p.aberta} onClick={p.aoAbrir}>
        <span><strong>{r.nome}</strong><em>{r.motivo}</em></span>
        <span className="marcas" role="img" aria-label={r.condicoes.map((c) => `${NOMES[c.id]} ${DITO[c.estado]}`).join(', ')}>{r.condicoes.map((c) => <Marca key={c.id} c={c} />)}</span>
        <Selo tom={r.faixa ? 'destaque' : 'neutro'}>{r.faixa ? 'Ganha' : 'Não ganha'}</Selo>
      </button>
      {passaDeFora && <Fita faixas={p.campanha.faixas} base={r.base} dada={r.faixa?.minimo ?? null} brindes={p.brindes} />}
      {p.aberta && <ul className="condicoes">{r.condicoes.map((c) => <li key={c.id}><Marca c={c} /><b>{NOMES[c.id]}</b><span>{c.texto}</span></li>)}</ul>}
    </li>
  )
}
export function Explicacao(p: { avaliacao: Avaliacao; campanhas: Campanha[]; brindes: B[]; vazio?: string }) {
  const [aberta, setAberta] = useState<number | null | undefined>()
  const atual = aberta === undefined ? p.avaliacao.resultados.find((r) => r.faixa)?.campanhaId ?? p.avaliacao.resultados[0]?.campanhaId : aberta
  // Quem está fora de período, canal ou limite vai para o fim; entre as demais vale a ordem de decisão.
  const fora = (r: Resultado) => Number(r.condicoes.slice(0, 3).some((c) => c.estado === 'nao'))
  return (
    <ol className="camps">
      {[...p.avaliacao.resultados].sort((a, b) => fora(a) - fora(b)).map((r) => (
        <Linha key={r.campanhaId} r={r} campanha={p.campanhas.find((c) => c.id === r.campanhaId)!} brindes={p.brindes} aberta={atual === r.campanhaId} aoAbrir={() => setAberta(atual === r.campanhaId ? null : r.campanhaId)} />
      ))}
      {!p.avaliacao.resultados.length && <li className="vazio">{p.vazio ?? 'Nenhuma campanha'}</li>}
    </ol>
  )
}

export function Dinheiro(p: { id?: string; valor: number | null; aoMudar: (v: number | null) => void; rotulo?: string }) {
  const [texto, setTexto] = useState(p.valor === null ? '' : (p.valor / 100).toFixed(2).replace('.', ','))
  const ruim = texto !== '' && centavos(texto) === null
  return <span className="reais"><i aria-hidden="true">R$</i><input id={p.id} aria-label={p.rotulo} aria-invalid={ruim} inputMode="decimal" value={texto} onChange={(e) => { setTexto(e.target.value); p.aoMudar(centavos(e.target.value)) }} /></span>
}
