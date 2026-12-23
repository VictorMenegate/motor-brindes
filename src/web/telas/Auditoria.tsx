import { useState } from 'react'
import type { Achado } from '../../core/auditoria.ts'
import type { BrindeVisto } from '../../server/estoque.ts'
import { Objeto } from '../desenhos.tsx'
import { useTudo } from '../dados.ts'
import { api, useDados } from '../kit/api.ts'
import { dataHora, dinheiro, numero } from '../kit/formato.ts'
import { Abas, Botao, Campo, Dialogo, Estado, Vazio, tentar } from '../kit/ui.tsx'


type Linha = { brindeId: number; qtd: number }
interface Item { id: number; cliente: string; canal: string; estado: string; criadoEm: string; brindes: Linha[]; esperado: Linha[]; achados: Achado[]; aceite: string | null }
type Filtro = 'pendentes' | Achado['tipo'] | 'aceitos'
const TIPO: Record<Achado['tipo'], string> = { faltando: 'Faltando', a_mais: 'A mais', errado: 'Errado' }
const tipos = (p: Item) => [...new Set(p.achados.map((x) => TIPO[x.tipo]))].join(', ')

export function Auditoria() {
  const tudo = useTudo()
  const [dias, setDias] = useState(30)
  const [regras, setRegras] = useState<'epoca' | 'atuais'>('epoca')
  const [filtro, setFiltro] = useState<Filtro>('pendentes')
  const [escolhido, setEscolhido] = useState<number | null>(null)
  const [aceitando, setAceitando] = useState<number | null>(null)
  const a = useDados<{ conferidos: number; pedidos: Item[] }>(`/api/auditoria?dias=${dias}&regras=${regras}`)
  const brindes = tudo.dados?.brindes ?? []
  const pendentes = a.dados?.pedidos.filter((p) => p.aceite === null) ?? []
  const listas: Record<Filtro, Item[]> = {
    pendentes, aceitos: a.dados?.pedidos.filter((p) => p.aceite !== null) ?? [],
    faltando: pendentes.filter((p) => p.achados.some((x) => x.tipo === 'faltando')), a_mais: pendentes.filter((p) => p.achados.some((x) => x.tipo === 'a_mais')), errado: pendentes.filter((p) => p.achados.some((x) => x.tipo === 'errado')),
  }
  const achados = pendentes.flatMap((p) => p.achados)
  const custo = (l: Linha) => l.qtd * (brindes.find((b) => b.id === l.brindeId)?.custo ?? 0)
  const agir = (url: string, metodo: string, ok: string, corpo?: unknown) => tentar(async () => { await api(`/api/auditoria/${url}`, metodo, corpo); await a.recarregar() }, ok)
  const daVez = listas[filtro].find((p) => p.id === escolhido) ?? listas[filtro][0]
  const deixou = achados.reduce((n, x) => n + ('esperado' in x ? x.esperado.qtd : 0), 0)
  return (
    <div className="conferencia">
      <div className="conf-lado">
        <h1>Auditoria</h1>
        <div className="acoes">
          <select aria-label="Regras" value={regras} onChange={(e) => { setRegras(e.target.value as 'epoca'); setFiltro('pendentes') }}><option value="epoca">Regras da época</option><option value="atuais">Regras de hoje</option></select>
          <select aria-label="Período" value={dias} onChange={(e) => setDias(Number(e.target.value))}>{[7, 30, 90].map((d) => <option key={d} value={d}>{d} dias</option>)}</select>
        </div>
        <Estado carregando={a.carregando || !tudo.dados} erro={a.erro ?? tudo.erro}>
          <p className="placar"><b>{numero(pendentes.length)}</b><span>com diferença, de {numero(a.dados?.conferidos ?? 0)} conferidos<small>{deixou} un. não {deixou === 1 ? 'foi' : 'foram'}</small><small>{dinheiro(achados.reduce((n, x) => n + ('veio' in x ? custo(x.veio) : 0), 0))} foi a mais</small></span></p>
          <Abas atual={filtro} aoTrocar={setFiltro} itens={[
            { id: 'pendentes', rotulo: 'Pendentes', conta: pendentes.length }, { id: 'faltando', rotulo: 'Faltando', conta: listas.faltando.length }, { id: 'a_mais', rotulo: 'A mais', conta: listas.a_mais.length },
            { id: 'errado', rotulo: 'Errado', conta: listas.errado.length }, ...(regras === 'epoca' ? [{ id: 'aceitos' as const, rotulo: 'Aceitos', conta: listas.aceitos.length }] : []),
          ]} />
          <ul className="fila">{listas[filtro].map((p) => (
            <li key={p.id}><button type="button" aria-pressed={p === daVez} onClick={() => setEscolhido(p.id)}><b>{p.id}</b><span>{p.cliente}<small>{p.canal}, {dataHora(p.criadoEm)}</small></span><em>{tipos(p)}</em></button></li>
          ))}</ul>
        </Estado>
      </div>
      {daVez && !a.carregando && tudo.dados ? (
        <section className="conf-caso" aria-label={`Pedido ${daVez.id}`}>
          <Lado titulo="Devia ir" linhas={daVez.esperado} brindes={brindes} />
          <Lado titulo="Foi" linhas={daVez.brindes} brindes={brindes} />
          <span className="conf-tipo">{tipos(daVez)}</span>
          <footer>
            <div><h2><a href={`#/pedidos/${daVez.id}`}>Pedido {daVez.id}</a></h2>{daVez.aceite !== null ? <p>Aceito: {daVez.aceite}</p> : daVez.achados.map((x, i) => <p key={i}>{x.porque}</p>)}</div>
            {regras === 'epoca' && <div className="acoes">{daVez.aceite !== null ? <Botao onClick={() => void agir(`${daVez.id}/aceite`, 'DELETE', 'De volta às pendentes')}>Reabrir</Botao> : <>
              {daVez.estado !== 'confirmado' && <small className="mudo">Já enviado</small>}
              <Botao onClick={() => setAceitando(daVez.id)}>Aceitar</Botao>
              {daVez.estado === 'confirmado' && <Botao tipo="primario" onClick={() => void agir(`${daVez.id}/corrigir`, 'POST', `Pedido ${daVez.id} corrigido`)}>Corrigir</Botao>}
            </>}</div>}
          </footer>
        </section>
      ) : <div className="conf-caso conf-limpo">{!a.carregando && !a.erro && <Vazio>Tudo certo por aqui</Vazio>}</div>}
      {aceitando !== null && <Aceite id={aceitando} aoFechar={() => setAceitando(null)} aoGravar={async (nota) => { if (await agir(`${aceitando}/aceitar`, 'POST', 'Diferença aceita', { nota })) setAceitando(null) }} />}
    </div>
  )
}

function Lado(p: { titulo: string; linhas: Linha[]; brindes: BrindeVisto[] }) {
  return (
    <div className="conf-metade">
      <h3>{p.titulo}</h3>
      {p.linhas.length ? <ul>{p.linhas.map((l, i) => { const b = p.brindes.find((x) => x.id === l.brindeId); return <li key={i}><Objeto nome={b?.icone} tam={p.linhas.length > 1 ? 180 : 250} /><span>{l.qtd > 1 && `${l.qtd} × `}{b?.nome}</span></li> })}</ul> : <p className="conf-nada">Nada</p>}
    </div>
  )
}

function Aceite(p: { id: number; aoFechar: () => void; aoGravar: (nota: string) => Promise<void> }) {
  const [nota, setNota] = useState('')
  return (
    <Dialogo titulo={`Aceitar o pedido ${p.id}`} aoFechar={p.aoFechar} pe={<Botao tipo="primario" disabled={!nota.trim()} onClick={() => void p.aoGravar(nota)}>Aceitar</Botao>}>
      <Campo rotulo="Motivo">{(id) => <input id={id} value={nota} maxLength={200} onChange={(e) => setNota(e.target.value)} autoFocus />}</Campo>
    </Dialogo>
  )
}
