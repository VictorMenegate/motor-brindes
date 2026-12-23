import { useState, type CSSProperties } from 'react'
import type { Avaliacao, Condicao, IdCondicao, Resultado } from '../core/avaliar.ts'
import type { Campanha } from '../core/tipos.ts'
import { Estampa, Laco, Objeto } from './desenhos.tsx'
import { centavos, dinheiro } from './kit/formato.ts'
import { Vazio } from './kit/ui.tsx'

type B = { id: number; nome: string; icone: string }
export function Brindes(p: { linhas: { brindeId: number; qtd: number }[]; brindes: B[]; vazio?: string }) {
  if (!p.linhas.length) return <span className="mudo">{p.vazio ?? 'Nenhum'}</span>
  return <span className="mimos">{p.linhas.map((l, i) => {
    const b = p.brindes.find((x) => x.id === l.brindeId)
    return <span className="mimo" key={i}><Objeto nome={b?.icone} tam={34} />{l.qtd > 1 && <b>{l.qtd} ×</b>}{b?.nome}</span>
  })}</span>
}

export const EtiquetaBrinde = (p: { campanhaId: number | null; nome: string; de?: string }) => (
  <div className="etiqueta">{p.campanhaId !== null && <Estampa id={p.campanhaId} escala={0.5} />}<strong>{p.nome}</strong>{p.de && <small>{p.de}</small>}</div>
)

const curto = (v: number) => dinheiro(v).replace(',00', '')
/** As faixas ficam a distâncias iguais: em escala de valor, 80 e 100 se sobreporiam ao lado de 500. */
export function Fita(p: { faixas: Campanha['faixas']; base: number; dada: number | null; brindes: B[]; nome?: string }) {
  const passo = 90 / p.faixas.length
  const marcos = [0, ...p.faixas.map((f) => f.minimo)]
  const trecho = marcos.findLastIndex((m) => p.base >= m)
  const seguinte = marcos[trecho + 1]
  const cheio = seguinte === undefined ? 100 : passo * (trecho + (p.base - marcos[trecho]!) / (seguinte - marcos[trecho]!))
  return (
    <div className={`fita ${p.nome ? 'fita-longa' : ''}`} role="img" aria-label={`${p.nome ? `${p.nome}: ` : ''}${dinheiro(p.base)} de ${p.faixas.map((f) => dinheiro(f.minimo)).join(', ')}`}>
      {p.nome && <div className="fita-ponta"><strong>{p.nome}</strong><span>{dinheiro(p.base)}</span></div>}
      <div className="fita-trilho">
        <div className="fita-pano"><i style={{ width: `${cheio}%` }} /></div>
        {p.faixas.map((f, i) => {
          const b = p.brindes.find((x) => x.id === f.brindeId)
          return (
            <div key={i} className={`no ${p.base >= f.minimo ? 'no-atingido' : ''} ${p.dada === f.minimo ? 'no-dado' : ''}`} style={{ left: `${passo * (i + 1)}%` } as CSSProperties} title={b?.nome}>
              <span><Objeto nome={b?.icone} tam={p.nome ? 58 : 36} />{p.dada === f.minimo && <Laco />}{f.qtd > 1 && <b>{f.qtd}</b>}</span><small>{curto(f.minimo)}</small>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const NOMES: Record<IdCondicao, string> = { periodo: 'Período', canal: 'Canal', cliente: 'Cliente', itens: 'Itens', valor: 'Valor', estoque: 'Estoque', acumulo: 'Acúmulo' }
const DITO = { sim: 'passa', nao: 'não passa', espera: 'em espera' }
const Carimbo = (p: { c: Condicao }) => <i className={`carimbo carimbo-${p.c.estado}`} aria-hidden="true"><svg viewBox="0 0 20 20">{p.c.estado === 'sim' ? <path d="M5 10.500l3.500 3.500L15 6.500" /> : p.c.estado === 'nao' ? <path d="M6 6l8 8M14 6l-8 8" /> : <path d="M7 10h6" />}</svg></i>

function Linha(p: { r: Resultado; campanha: Campanha; brindes: B[]; aberta: boolean; aoAbrir: () => void }) {
  const { r } = p
  const dado = r.faixa && p.brindes.find((b) => b.id === r.faixa!.brindeId)
  return (
    <li className={`camp ${r.faixa ? 'camp-dada' : ''} ${p.aberta ? 'camp-aberta' : ''}`}>
      <button type="button" className="camp-topo" aria-expanded={p.aberta} onClick={p.aoAbrir}>
        <Estampa id={r.campanhaId} escala={0.6} className="amostra" />
        <span className="camp-nome"><strong>{r.nome}</strong><em>{r.motivo}</em></span>
        <span className="marcas" role="img" aria-label={r.condicoes.map((c) => `${NOMES[c.id]} ${DITO[c.estado]}`).join(', ')}>{r.condicoes.map((c) => <Carimbo key={c.id} c={c} />)}</span>
        <span className="camp-fim">{dado ? <Objeto nome={dado.icone} tam={48} /> : <span className="mudo">Não ganha</span>}</span>
      </button>
      {p.aberta && <div className="camp-dentro">
        <ul className="condicoes">{r.condicoes.map((c) => <li key={c.id} className={c.estado === 'nao' ? 'barrou' : ''}><b>{NOMES[c.id]}</b><span>{c.texto}</span></li>)}</ul>
        <Fita faixas={p.campanha.faixas} base={r.base} dada={r.faixa?.minimo ?? null} brindes={p.brindes} />
      </div>}
    </li>
  )
}
export function Explicacao(p: { titulo: string; avaliacao: Avaliacao; campanhas: Campanha[]; brindes: B[] }) {
  const [aberta, setAberta] = useState<number | null | undefined>()
  // Quem está fora de período, canal ou limite vai para o fim; entre as demais vale a ordem de decisão.
  const fora = (r: Resultado) => Number(r.condicoes.slice(0, 3).some((c) => c.estado === 'nao'))
  const ordem = [...p.avaliacao.resultados].sort((a, b) => fora(a) - fora(b))
  const atual = aberta === undefined ? (ordem.find((r) => r.faixa) ?? ordem[0])?.campanhaId : aberta
  return (
    <section className="matriz">
      <header><h2>{p.titulo}</h2><div className="marcas" aria-hidden="true">{Object.values(NOMES).map((n) => <span key={n}>{n}</span>)}</div></header>
      {!p.avaliacao.resultados.length && <Vazio>Nenhuma campanha</Vazio>}
      <ol>{ordem.map((r) => (
        <Linha key={r.campanhaId} r={r} campanha={p.campanhas.find((c) => c.id === r.campanhaId)!} brindes={p.brindes} aberta={atual === r.campanhaId} aoAbrir={() => setAberta(atual === r.campanhaId ? null : r.campanhaId)} />
      ))}</ol>
    </section>
  )
}

export function Dinheiro(p: { id?: string; valor: number | null; aoMudar: (v: number | null) => void; rotulo?: string }) {
  const [texto, setTexto] = useState(p.valor === null ? '' : (p.valor / 100).toFixed(2).replace('.', ','))
  const ruim = texto !== '' && centavos(texto) === null
  return <span className="reais"><i aria-hidden="true">R$</i><input id={p.id} aria-label={p.rotulo} aria-invalid={ruim} inputMode="decimal" value={texto} onChange={(e) => { setTexto(e.target.value); p.aoMudar(centavos(e.target.value)) }} /></span>
}
