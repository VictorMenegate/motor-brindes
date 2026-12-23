import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { situacao, type Ensaio } from '../../core/campanha.ts'
import { CANAIS, type Alvo, type Faixa, type Regras } from '../../core/tipos.ts'
import { Estampa, Objeto } from '../desenhos.tsx'
import { deCampo, paraCampo, useTudo, type Tudo } from '../dados.ts'
import { api, useDados } from '../kit/api.ts'
import { dataHora, dinheiro, numero, pct } from '../kit/formato.ts'
import { ir } from '../kit/rota.ts'
import { Botao, Campo, Estado, Selo, Topo, Vazio, tentar } from '../kit/ui.tsx'
import { Dinheiro } from '../pecas.tsx'
import { NOME_SITUACAO, TOM_SITUACAO } from './Campanhas.tsx'

type Forma = Omit<Regras, 'faixas'> & { faixas: (Omit<Faixa, 'minimo'> & { minimo: number | null; chave: number })[] }
let seq = 0
const paraForma = (r: Regras): Forma => ({ ...r, faixas: r.faixas.map((f) => ({ ...f, chave: ++seq })) })
const paraRegras = (f: Forma): Regras => ({ ...f, faixas: f.faixas.map(({ minimo, brindeId, qtd }) => ({ minimo: minimo ?? 0, brindeId, qtd })) })
const inicial = (): Regras => {
  const d = new Date(); d.setHours(0, 0, 0, 0)
  const fim = new Date(d); fim.setDate(fim.getDate() + 15)
  return { nome: '', ativa: true, inicio: d.toISOString(), fim: fim.toISOString(), canais: [], incluir: { categorias: [], produtos: [] }, excluir: { categorias: [], produtos: [] }, faixas: [], limitePorCliente: null, prioridade: 50, acumulavel: true, semEstoque: 'desce' }
}
const CAMPOS: [string, (r: Regras) => unknown][] = [
  ['nome', (r) => r.nome], ['situação', (r) => r.ativa], ['período', (r) => [r.inicio, r.fim]], ['canais', (r) => r.canais], ['itens', (r) => [r.incluir, r.excluir]],
  ['faixas', (r) => r.faixas], ['limite', (r) => r.limitePorCliente], ['prioridade', (r) => r.prioridade], ['acúmulo', (r) => r.acumulavel], ['falta de estoque', (r) => r.semEstoque],
]
const mudou = (a: Regras, b: Regras) => CAMPOS.filter(([, f]) => JSON.stringify(f(a)) !== JSON.stringify(f(b))).map(([n]) => n).join(', ')

export function Editor({ id }: { id: number | null }) {
  const tudo = useTudo()
  const atual = tudo.dados?.campanhas.find((c) => c.id === id)
  if (tudo.dados && id !== null && !atual) return <div className="pagina"><Topo titulo="Campanha não encontrada" /><Vazio><a href="#/campanhas">Ver campanhas</a></Vazio></div>
  if (!tudo.dados) return <div className="pagina"><h1 className="so-leitor">Campanha</h1><Estado {...tudo}>{null}</Estado></div>
  const { id: _, versao, ...regras } = atual ?? { ...inicial(), id: 0, versao: 0 }
  return <Formulario key={versao} t={tudo.dados} id={id} versao={versao} regras={regras} recarregar={tudo.recarregar} />
}

function Formulario({ t, id, versao, regras, recarregar }: { t: Tudo; id: number | null; versao: number; regras: Regras; recarregar: () => Promise<void> }) {
  const [f, setF] = useState(() => paraForma(regras))
  const mudar = (p: Partial<Forma>) => setF((x) => ({ ...x, ...p }))
  const mudarFaixa = (chave: number, p: Partial<Forma['faixas'][number]>) => mudar({ faixas: f.faixas.map((x) => (x.chave === chave ? { ...x, ...p } : x)) })
  const r = paraRegras(f)
  const igual = JSON.stringify(r) === JSON.stringify(regras)
  const gravar = () => tentar(async () => {
    if (id === null) { const novo = await api<{ id: number }>('/api/campanhas', 'POST', r); ir(`/campanhas/${novo.id}`) }
    else { await api(`/api/campanhas/${id}`, 'PUT', { ...r, versao }); await recarregar() }
  }, 'Campanha gravada')
  const s = situacao(r, t.agora)
  const proximoMinimo = Math.max(0, ...f.faixas.map((x) => x.minimo ?? 0))
  return (
    <>
      <h1 className="so-leitor">{id === null ? 'Nova campanha' : regras.nome}</h1>
      <div className="papel-campanha">
        <Estampa id={id ?? 0} escala={1.8} />
        <div className="cartao-nome">
          <input aria-label="Nome" placeholder="Nome" value={f.nome} maxLength={60} onChange={(e) => mudar({ nome: e.target.value })} />
          <div><Selo tom={TOM_SITUACAO[s]}>{NOME_SITUACAO[s]}</Selo>{versao > 0 && <small className="mudo">versão {versao}</small>}<span className="acoes"><Botao onClick={() => ir('/campanhas')}>Voltar</Botao><Botao tipo="primario" disabled={igual} onClick={() => void gravar()}>Gravar</Botao></span></div>
        </div>
      </div>
      <div className="editor">
        <div className="editor-regras">
          <section className="bloco-faixas">
            <header><h2>Faixas</h2><Botao pequeno disabled={f.faixas.length >= 6 || !t.brindes.length} onClick={() => mudar({ faixas: [...f.faixas, { chave: ++seq, minimo: proximoMinimo + 10000, brindeId: t.brindes[0]!.id, qtd: 1 }] })}>Nova faixa</Botao></header>
            {!f.faixas.length && <Vazio>Nenhuma faixa</Vazio>}
            <ul className="degraus">{f.faixas.map((x, n) => (
              <li key={x.chave}>
                <div className="degrau-brinde"><Objeto nome={t.brindes.find((b) => b.id === x.brindeId)?.icone} tam={104} /><button type="button" className="fechar" aria-label={`Tirar faixa ${n + 1}`} onClick={() => mudar({ faixas: f.faixas.filter((y) => y.chave !== x.chave) })}>×</button></div>
                <div className="degrau-valor"><small>A partir de</small><Dinheiro rotulo={`Valor da faixa ${n + 1}`} valor={x.minimo} aoMudar={(minimo) => mudarFaixa(x.chave, { minimo })} /></div>
                <div className="degrau-leva"><input type="number" min="1" max="999" aria-label={`Quantidade da faixa ${n + 1}`} value={x.qtd || ''} onChange={(e) => mudarFaixa(x.chave, { qtd: Math.trunc(Number(e.target.value)) })} />
                  <select aria-label={`Brinde da faixa ${n + 1}`} value={x.brindeId} onChange={(e) => mudarFaixa(x.chave, { brindeId: Number(e.target.value) })}>{t.brindes.map((b) => <option key={b.id} value={b.id}>{b.nome} ({b.livre} livres)</option>)}</select></div>
              </li>
            ))}</ul>
            <Campo rotulo="Se o brinde da faixa acabar">{(i) => <select id={i} value={f.semEstoque} onChange={(e) => mudar({ semEstoque: e.target.value as Regras['semEstoque'] })}><option value="desce">Dar o da faixa anterior</option><option value="nada">Não dar brinde</option></select>}</Campo>
          </section>
          <section>
            <h2>Quando e onde</h2>
            <div className="grade">
              <div className="grade g2">
                <Campo rotulo="Início">{(i) => <input id={i} type="datetime-local" value={paraCampo(f.inicio)} onChange={(e) => e.target.value && mudar({ inicio: deCampo(e.target.value) })} />}</Campo>
                <Campo rotulo="Fim">{(i) => <input id={i} type="datetime-local" value={f.fim ? paraCampo(f.fim) : ''} onChange={(e) => mudar({ fim: e.target.value ? deCampo(e.target.value) : null })} />}</Campo>
              </div>
              <div className="fichas" role="group" aria-label="Canais">{CANAIS.map((c) => <Ficha key={c} ligada={f.canais.includes(c)} aoTrocar={() => mudar({ canais: CANAIS.filter((x) => (x === c) !== f.canais.includes(x)) })}>{c}</Ficha>)}{!f.canais.length && <small className="mudo">Vale em todos</small>}</div>
              <label className="caixa"><input type="checkbox" checked={f.ativa} onChange={(e) => mudar({ ativa: e.target.checked })} />Ativa</label>
            </div>
          </section>
          <section>
            <h2>Itens que contam</h2>
            <div className="grade g2">
              <EscolhaAlvo titulo="Incluir" vazio="Todos" alvo={f.incluir} t={t} aoMudar={(incluir) => mudar({ incluir })} />
              <EscolhaAlvo titulo="Excluir" vazio="Nenhum" alvo={f.excluir} t={t} aoMudar={(excluir) => mudar({ excluir })} />
            </div>
          </section>
          <section>
            <h2>Disputa</h2>
            <div className="grade">
              <div className="grade g2">
                <Campo rotulo="Prioridade" dica="Maior decide antes">{(i) => <input id={i} type="number" min="0" max="999" value={f.prioridade} onChange={(e) => mudar({ prioridade: Math.trunc(Number(e.target.value)) })} />}</Campo>
                <Campo rotulo="Limite por cliente" dica="Em pedidos">{(i) => <input id={i} type="number" min="1" max="999" placeholder="Sem limite" value={f.limitePorCliente ?? ''} onChange={(e) => mudar({ limitePorCliente: e.target.value ? Math.trunc(Number(e.target.value)) : null })} />}</Campo>
              </div>
              <label className="caixa"><input type="checkbox" checked={f.acumulavel} onChange={(e) => mudar({ acumulavel: e.target.checked })} />Acumula com outras</label>
            </div>
          </section>
        </div>
        <aside>
          <PainelEnsaio t={t} regras={r} />
          {id !== null && <Versoes id={id} atual={versao} aoTrazer={(x) => setF(paraForma(x))} />}
        </aside>
      </div>
    </>
  )
}

const Ficha = (p: { ligada: boolean; aoTrocar: () => void; children: string }) => <button type="button" className="ficha" aria-pressed={p.ligada} onClick={p.aoTrocar}>{p.children}</button>

function EscolhaAlvo(p: { titulo: string; vazio: string; alvo: Alvo; t: Tudo; aoMudar: (a: Alvo) => void }) {
  const { alvo } = p
  const categorias = [...new Set([...p.t.produtos.map((x) => x.categoria), ...alvo.categorias])]
  const sem = <T,>(l: T[], x: T) => l.filter((y) => y !== x)
  return (
    <div className="grade alvo">
      <h3>{p.titulo}{!alvo.categorias.length && !alvo.produtos.length && <small className="mudo">{p.vazio}</small>}</h3>
      <div className="fichas">{categorias.map((c) => <Ficha key={c} ligada={alvo.categorias.includes(c)} aoTrocar={() => p.aoMudar({ ...alvo, categorias: alvo.categorias.includes(c) ? sem(alvo.categorias, c) : [...alvo.categorias, c] })}>{c}</Ficha>)}</div>
      {alvo.produtos.map((id) => { const nome = p.t.produtos.find((x) => x.id === id)?.nome; return <div className="alvo-produto" key={id}><span>{nome}</span><button type="button" className="fechar" aria-label={`Tirar ${nome}`} onClick={() => p.aoMudar({ ...alvo, produtos: sem(alvo.produtos, id) })}>×</button></div> })}
      <select aria-label={`${p.titulo} produto`} value="" onChange={(e) => p.aoMudar({ ...alvo, produtos: [...alvo.produtos, Number(e.target.value)] })}>
        <option value="" disabled>Um produto</option>{p.t.produtos.filter((x) => !alvo.produtos.includes(x.id)).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
      </select>
    </div>
  )
}

function PainelEnsaio({ t, regras }: { t: Tudo; regras: Regras }) {
  const [e, setE] = useState<{ dados?: Ensaio; erro?: string }>({})
  // O nome não muda a conta e, vazio, não pode impedir o ensaio.
  const corpo = JSON.stringify({ ...regras, nome: 'Ensaio' })
  const primeira = useRef(true)
  useEffect(() => {
    let vale = true
    const espera = setTimeout(() => {
      api<Ensaio>('/api/campanhas/ensaio', 'POST', JSON.parse(corpo)).then((dados) => vale && setE({ dados }), (x: Error) => vale && setE({ erro: x.message }))
    }, primeira.current ? 0 : 250)
    primeira.current = false
    return () => { vale = false; clearTimeout(espera) }
  }, [corpo])
  const custo = e.dados?.unidades.reduce((s, u) => s + u.qtd * (t.brindes.find((b) => b.id === u.brindeId)?.custo ?? 0), 0) ?? 0
  return (
    <section className="ensaio">
      <h2>Nos últimos 30 dias</h2>
      {e.erro && <div className="erro">{e.erro}</div>}
      {!e.erro && !e.dados && <div className="carregando" role="status" aria-label="Carregando"><i /><i /></div>}
      {e.dados && (
        <>
          <p className="ensaio-ganham"><b>{numero(e.dados.ganham)}</b><span>de {numero(e.dados.pedidos)} pedidos ganhariam{e.dados.pedidos > 0 && ` (${pct(e.dados.ganham / e.dados.pedidos, 0)})`}</span></p>
          <ul className="ensaio-faixas">{e.dados.faixas.map((f, i) => {
            const b = t.brindes.find((x) => x.id === regras.faixas[i]?.brindeId)
            return <li key={i}><Objeto nome={b?.icone} tam={34} /><span>{dinheiro(f.minimo)}</span><i style={{ '--v': f.pedidos / Math.max(1, ...e.dados!.faixas.map((x) => x.pedidos)) } as CSSProperties} /><b>{f.pedidos}</b></li>
          })}</ul>
          <dl className="gasto">
            {e.dados.unidades.map((u) => { const b = t.brindes.find((x) => x.id === u.brindeId); return <div key={u.brindeId}><dt>{b?.nome}</dt><dd>{u.qtd} un.<small className={b && b.livre < u.qtd ? 'falta-livre' : ''}>{b?.livre} livres</small></dd></div> })}
            <div className="gasto-total"><dt>Custo</dt><dd>{dinheiro(custo)}</dd></div>
          </dl>
          <small>Sozinha, sem as outras campanhas nem falta de estoque</small>
        </>
      )}
    </section>
  )
}

function Versoes(p: { id: number; atual: number; aoTrazer: (r: Regras) => void }) {
  const v = useDados<{ versao: number; regras: Regras; em: string }[]>(`/api/campanhas/${p.id}/versoes`)
  return (
    <section><h2>Versões</h2><Estado {...v}>
      <ul className="versoes">{v.dados?.map((x, i) => {
        const antes = v.dados![i + 1]
        return <li key={x.versao}><span><b>{x.versao}</b> {antes ? `Mudou ${mudou(antes.regras, x.regras) || 'nada'}` : 'Criada'}<small>{dataHora(x.em)}</small></span>{x.versao === p.atual ? <Selo tom="bom">Atual</Selo> : <Botao pequeno onClick={() => p.aoTrazer(x.regras)}>Trazer</Botao>}</li>
      })}</ul>
    </Estado></section>
  )
}
