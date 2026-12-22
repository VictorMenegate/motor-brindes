import { useState } from 'react'
import type { BrindeVisto, TipoMovimento } from '../../server/estoque.ts'
import { useTudo } from '../dados.ts'
import { api, useDados } from '../kit/api.ts'
import { dataHora, dinheiro, numero } from '../kit/formato.ts'
import { Botao, Campo, Dialogo, Estado, Selo, Tabela, Topo, Vazio, avisar, tentar } from '../kit/ui.tsx'
import { Dinheiro, Icone, NOME_ICONE } from '../pecas.tsx'

type Aberto = { tipo: 'cadastro'; b?: BrindeVisto } | { tipo: 'movimentos'; b: BrindeVisto } | null
const NOME_MOV: Record<TipoMovimento, string> = { entrada: 'Entrada', ajuste: 'Ajuste', reserva: 'Reserva', devolucao: 'Devolução' }

export function Estoque() {
  const tudo = useTudo()
  const [aberto, setAberto] = useState<Aberto>(null)
  const fechar = () => setAberto(null)
  const t = tudo.dados
  return (
    <>
      <Topo titulo="Brindes"><Botao tipo="primario" onClick={() => setAberto({ tipo: 'cadastro' })}>Novo brinde</Botao></Topo>
      <Estado {...tudo}>
        {!t?.brindes.length && <Vazio>Nenhum brinde</Vazio>}
        <div className="estante">{t?.brindes.map((b) => {
          const usam = t.campanhas.filter((c) => c.ativa && (!c.fim || c.fim > t.agora) && c.faixas.some((f) => f.brindeId === b.id))
          return (
            <section className="prateleira" key={b.id}>
              <div className="prateleira-topo"><Icone nome={b.icone} tam={40} /><div><h2>{b.nome}</h2><small className="mudo">{dinheiro(b.custo)} cada</small></div>{b.livre === 0 && <Selo tom="ruim">Acabou</Selo>}</div>
              <div className="lugares" role="img" aria-label={`${b.livre} livres, ${b.reservado} reservados`}><i style={{ flexGrow: b.livre }} /><i className="reservado" style={{ flexGrow: b.reservado }} /></div>
              <p><b>{numero(b.livre)}</b> {b.livre === 1 ? 'livre' : 'livres'} <span className="mudo">{numero(b.reservado)} {b.reservado === 1 ? 'reservado' : 'reservados'}</span></p>
              <small className="mudo">{usam.length ? usam.map((c) => c.nome).join(', ') : 'Fora de campanha'}</small>
              <div className="linha-flex"><Botao pequeno onClick={() => setAberto({ tipo: 'movimentos', b })}>Estoque</Botao><Botao pequeno tipo="fantasma" onClick={() => setAberto({ tipo: 'cadastro', b })}>Editar</Botao></div>
            </section>
          )
        })}</div>
      </Estado>
      {aberto?.tipo === 'cadastro' && <Cadastro b={aberto.b} aoFechar={fechar} aoGravar={() => { fechar(); void tudo.recarregar() }} />}
      {aberto?.tipo === 'movimentos' && <Movimentos b={t?.brindes.find((x) => x.id === aberto.b.id) ?? aberto.b} aoFechar={fechar} aoGravar={() => void tudo.recarregar()} />}
    </>
  )
}

function Cadastro(p: { b?: BrindeVisto; aoFechar: () => void; aoGravar: () => void }) {
  const [nome, setNome] = useState(p.b?.nome ?? '')
  const [icone, setIcone] = useState(p.b?.icone ?? 'caixa')
  const [custo, setCusto] = useState<number | null>(p.b?.custo ?? null)
  const [inicial, setInicial] = useState('0')
  const gravar = async () => {
    if (custo === null) return avisar('Informe o custo', 'ruim')
    const corpo = { nome, icone, custo }
    if (await tentar(() => (p.b ? api(`/api/brindes/${p.b.id}`, 'PUT', corpo) : api('/api/brindes', 'POST', { ...corpo, inicial: Number(inicial) })), 'Brinde gravado')) p.aoGravar()
  }
  return (
    <Dialogo titulo={p.b ? 'Editar brinde' : 'Novo brinde'} aoFechar={p.aoFechar} pe={<Botao tipo="primario" disabled={!nome.trim()} onClick={() => void gravar()}>Gravar</Botao>}>
      <Campo rotulo="Nome">{(id) => <input id={id} value={nome} maxLength={60} onChange={(e) => setNome(e.target.value)} />}</Campo>
      <div className="fichas" role="group" aria-label="Desenho">{Object.keys(NOME_ICONE).map((i) => <button type="button" className="ficha ficha-icone" key={i} aria-label={NOME_ICONE[i]} aria-pressed={i === icone} onClick={() => setIcone(i)}><Icone nome={i} tam={24} /></button>)}</div>
      <div className="grade g2">
        <Campo rotulo="Custo">{(id) => <Dinheiro id={id} valor={custo} aoMudar={setCusto} />}</Campo>
        {!p.b && <Campo rotulo="Quantidade">{(id) => <input id={id} type="number" min="0" value={inicial} onChange={(e) => setInicial(e.target.value)} />}</Campo>}
      </div>
    </Dialogo>
  )
}

function Movimentos(p: { b: BrindeVisto; aoFechar: () => void; aoGravar: () => void }) {
  const m = useDados<{ id: number; tipo: TipoMovimento; qtd: number; pedidoId: number | null; nota: string | null; em: string }[]>(`/api/brindes/${p.b.id}/movimentos`)
  const [tipo, setTipo] = useState<'entrada' | 'ajuste'>('entrada')
  const [qtd, setQtd] = useState('')
  const [nota, setNota] = useState('')
  const gravar = async () => {
    if (await tentar(() => api(`/api/brindes/${p.b.id}/movimentos`, 'POST', { tipo, qtd: Number(qtd), ...(nota.trim() ? { nota } : {}) }), 'Estoque atualizado')) { setQtd(''); setNota(''); void m.recarregar(); p.aoGravar() }
  }
  return (
    <Dialogo largo titulo={`${p.b.nome}: ${p.b.livre} livres`} aoFechar={p.aoFechar}>
      <div className="movimento-novo">
        <Campo rotulo="Tipo">{(id) => <select id={id} value={tipo} onChange={(e) => setTipo(e.target.value as 'entrada')}><option value="entrada">Entrada</option><option value="ajuste">Ajuste</option></select>}</Campo>
        <Campo rotulo="Quantidade">{(id) => <input id={id} type="number" value={qtd} placeholder={tipo === 'ajuste' ? '-2' : '10'} onChange={(e) => setQtd(e.target.value)} />}</Campo>
        <Campo rotulo="Motivo">{(id) => <input id={id} value={nota} onChange={(e) => setNota(e.target.value)} />}</Campo>
        <Botao tipo="primario" disabled={!Number(qtd) || (tipo === 'ajuste' && !nota.trim())} onClick={() => void gravar()}>Lançar</Botao>
      </div>
      <Estado {...m}><Tabela linhas={m.dados ?? []} chave={(l) => l.id} vazio="Nenhum movimento" colunas={[
        { titulo: 'Quando', ver: (l) => dataHora(l.em) }, { titulo: 'Tipo', ver: (l) => NOME_MOV[l.tipo] }, { titulo: 'Origem', ver: (l) => (l.pedidoId ? <a href={`#/pedidos/${l.pedidoId}`}>Pedido {l.pedidoId}</a> : l.nota) },
        { titulo: 'Qtd.', num: true, ver: (l) => <span className={l.qtd > 0 ? 'tom-bom' : ''}>{l.qtd > 0 ? `+${l.qtd}` : `−${-l.qtd}`}</span> },
      ]} /></Estado>
    </Dialogo>
  )
}
