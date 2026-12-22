import { useMemo, useState } from 'react'
import { avaliar, porNoCarrinho, proximosPassos, subtotal, totalLinha, type Passo } from '../../core/avaliar.ts'
import { CANAIS, type Canal, type Contexto } from '../../core/tipos.ts'
import { deCampo, novaChave, paraCampo, useTudo, type Tudo } from '../dados.ts'
import { api } from '../kit/api.ts'
import { dataHora, dinheiro } from '../kit/formato.ts'
import { ir } from '../kit/rota.ts'
import { Botao, Campo, Cartao, Dialogo, Estado, avisar, tentar } from '../kit/ui.tsx'
import { Explicacao, Icone, Laco } from '../pecas.tsx'

interface Rascunho { canal: Canal; clienteId: number; descontoPct: number; quando: string | null; itens: { produtoId: number; qtd: number }[]; chave: string }
const vazio = (): Rascunho => ({ canal: 'Loja própria', clienteId: 1, descontoPct: 0, quando: null, itens: [], chave: novaChave() })
// Fora do componente para o carrinho sobreviver à troca de tela.
let guardado: Rascunho = { ...vazio(), itens: [{ produtoId: 1, qtd: 2 }, { produtoId: 5, qtd: 1 }] }

export function Simulador() {
  const tudo = useTudo()
  return <><h1 className="so-leitor">Simulador</h1><Estado {...tudo}>{tudo.dados && <Mesa t={tudo.dados} recarregar={tudo.recarregar} />}</Estado></>
}

function Mesa({ t, recarregar }: { t: Tudo; recarregar: () => Promise<void> }) {
  const [r, setR] = useState(guardado)
  const [cadastro, setCadastro] = useState(false)
  const [enviando, setEnviando] = useState(false)
  // Mudou o carrinho, muda a chave: só o reenvio do mesmo pedido é repetição.
  const mudar = (p: Partial<Rascunho>) => setR((x) => (guardado = { ...x, ...p, chave: novaChave() }))

  const { ctx, avaliacao, passos } = useMemo(() => {
    const ctx: Contexto = {
      agora: r.quando ?? new Date().toISOString(), canal: r.canal, descontoPct: r.descontoPct, usos: t.usos[r.clienteId] ?? {},
      itens: r.itens.flatMap((i) => { const p = t.produtos.find((x) => x.id === i.produtoId && x.ativo); return p ? [{ produtoId: p.id, categoria: p.categoria, preco: p.preco, qtd: i.qtd }] : [] }),
      livres: Object.fromEntries(t.brindes.map((b) => [b.id, b.livre])), nomes: Object.fromEntries(t.brindes.map((b) => [b.id, b.nome])),
    }
    return { ctx, avaliacao: avaliar(t.campanhas, ctx), passos: proximosPassos(t.campanhas, ctx, t.produtos.filter((p) => p.ativo)) }
  }, [r, t])

  const guardarItens = (itens: { produtoId: number; qtd: number }[]) => mudar({ itens: itens.map(({ produtoId, qtd }) => ({ produtoId, qtd })) })
  const por = (id: number, qtd: number) => guardarItens(porNoCarrinho(ctx.itens, t.produtos.find((p) => p.id === id)!, qtd).filter((i) => i.qtd > 0 && i.qtd <= 999))
  const confirmar = async (cliente?: { nome: string; email: string }) => {
    setEnviando(true)
    let id = 0
    const ok = await tentar(async () => {
      id = (await api<{ id: number }>('/api/pedidos', 'POST', {
        chave: r.chave, canal: r.canal, descontoPct: r.descontoPct, itens: ctx.itens.map(({ produtoId, qtd }) => ({ produtoId, qtd })),
        ...(cliente ? { cliente } : { clienteId: r.clienteId }), esperado: avaliacao.brindes.map(({ brindeId, qtd }) => ({ brindeId, qtd })),
      })).id
    })
    setEnviando(false)
    if (!ok) return recarregar()
    guardado = vazio()
    avisar(`Pedido ${id} confirmado`)
    ir(`/pedidos/${id}`)
  }
  const cheio = subtotal(ctx.itens, 0)
  const total = subtotal(ctx.itens, r.descontoPct)
  const fora = t.produtos.filter((p) => p.ativo && !ctx.itens.some((i) => i.produtoId === p.id))

  return (
    <div className="mesa">
      <div className="mesa-lado">
        <Cartao titulo="Carrinho" acao={ctx.itens.length > 0 && <Botao tipo="fantasma" pequeno onClick={() => mudar({ itens: [] })}>Esvaziar</Botao>}>
          <div className="segmentos" role="group" aria-label="Canal">{CANAIS.map((c) => <button type="button" key={c} aria-pressed={r.canal === c} onClick={() => mudar({ canal: c })}>{c}</button>)}</div>
          <ul className="carrinho">
            {ctx.itens.map((i) => { const p = t.produtos.find((x) => x.id === i.produtoId)!; return (
              <li key={p.id}>
                <span><b>{p.nome}</b><small>{p.categoria}, {dinheiro(p.preco)}</small></span>
                <span className="passador"><button type="button" aria-label={`Tirar ${p.nome}`} onClick={() => por(p.id, -1)}>−</button><output>{i.qtd}</output><button type="button" aria-label={`Pôr mais ${p.nome}`} onClick={() => por(p.id, 1)}>+</button></span>
                <strong>{dinheiro(totalLinha(i, 0))}</strong>
              </li>
            ) })}
          </ul>
          <select className="por" aria-label="Pôr produto" value="" onChange={(e) => por(Number(e.target.value), 1)}>
            <option value="" disabled>Pôr produto</option>
            {[...new Set(fora.map((p) => p.categoria))].map((c) => <optgroup key={c} label={c}>{fora.filter((p) => p.categoria === c).map((p) => <option key={p.id} value={p.id}>{p.nome}, {dinheiro(p.preco)}</option>)}</optgroup>)}
          </select>
          <div className="soma">
            <label htmlFor="desconto">Desconto</label><span className="pct"><input id="desconto" type="number" min="0" max="90" value={r.descontoPct || ''} placeholder="0" onChange={(e) => mudar({ descontoPct: Math.max(0, Math.min(90, Math.trunc(Number(e.target.value)) || 0)) })} />%</span><span>{cheio > total ? `−${dinheiro(cheio - total)}` : ''}</span>
            <b>Total</b><strong>{dinheiro(total)}</strong>
          </div>
        </Cartao>
        <Cartao>
          <div className="grade">
            <Campo rotulo="Cliente">{(id) => <select id={id} value={r.clienteId} onChange={(e) => mudar({ clienteId: Number(e.target.value) })}><option value={0}>Cliente novo</option>{t.clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>}</Campo>
            <Campo rotulo="Simular em">{(id) => <span className="linha-flex"><input id={id} className="cresce" type="datetime-local" value={paraCampo(r.quando ?? new Date().toISOString())} onChange={(e) => mudar({ quando: e.target.value ? deCampo(e.target.value) : null })} />{r.quando && <Botao onClick={() => mudar({ quando: null })}>Agora</Botao>}</span>}</Campo>
            <Botao tipo="primario" disabled={!ctx.itens.length || !!r.quando || enviando} title={r.quando ? 'Volte para agora para confirmar' : undefined} onClick={() => (r.clienteId ? void confirmar() : setCadastro(true))}>Confirmar pedido</Botao>
          </div>
        </Cartao>
      </div>
      <div className="mesa-centro">
        <Presente t={t} dados={avaliacao.brindes} passo={passos[0]} outros={passos.slice(1)} aoPor={(p) => guardarItens(porNoCarrinho(ctx.itens, p.produto, p.qtd))} quando={r.quando} />
        <Cartao titulo="Por que sim, por que não"><Explicacao avaliacao={avaliacao} campanhas={t.campanhas} brindes={t.brindes} /></Cartao>
      </div>
      {cadastro && <NovoCliente aoFechar={() => setCadastro(false)} aoConfirmar={async (c) => { await confirmar(c); setCadastro(false) }} />}
    </div>
  )
}

function Presente(p: { t: Tudo; dados: { campanhaId: number; brindeId: number; qtd: number }[]; passo?: Passo; outros: Passo[]; aoPor: (p: Passo) => void; quando: string | null }) {
  const brinde = (id: number) => p.t.brindes.find((b) => b.id === id)
  const lista = (l: { brindeId: number; qtd: number }[]) => l.map((b) => (b.qtd > 1 ? `${b.qtd} × ` : '') + brinde(b.brindeId)?.nome).join(' e ')
  return (
    <section className="presente" aria-live="polite">
      <div className="presente-fita"><Laco /></div>
      <div className="ganhos">
        {p.dados.map((b) => (
          <div className="ganho" key={b.campanhaId}><Icone nome={brinde(b.brindeId)?.icone} tam={44} /><span><strong>{b.qtd > 1 && `${b.qtd} × `}{brinde(b.brindeId)?.nome}</strong><small>{p.t.campanhas.find((c) => c.id === b.campanhaId)?.nome}</small></span></div>
        ))}
        {!p.dados.length && <div className="ganho ganho-nada"><Icone nome="caixa" tam={44} /><span><strong>Sem brinde</strong><small>{p.quando ? `Em ${dataHora(p.quando)}` : 'Neste carrinho'}</small></span></div>}
      </div>
      {p.passo ? (
        <div className="passo">
          <p className="falta">Faltam <b>{dinheiro(p.passo.falta)}</b></p>
          <p>para {lista(p.passo.ganha)}{p.passo.perde.length > 0 && <>, no lugar de {lista(p.passo.perde)}</>}</p>
          <button type="button" onClick={() => p.aoPor(p.passo!)}>Pôr {p.passo.qtd > 1 && `${p.passo.qtd} × `}{p.passo.produto.nome}, {dinheiro(p.passo.custo)}</button>
          {p.outros.length > 0 && <ul>{p.outros.map((o) => <li key={o.campanhaId}>ou {dinheiro(o.falta)} para {lista(o.ganha)}{o.perde.length > 0 && `, no lugar de ${lista(o.perde)}`}</li>)}</ul>}
        </div>
      ) : <div className="passo"><p className="falta">{p.dados.length ? 'Nada a mais para ganhar' : 'Nenhuma campanha ao alcance'}</p></div>}
    </section>
  )
}

function NovoCliente(p: { aoFechar: () => void; aoConfirmar: (c: { nome: string; email: string }) => Promise<void> }) {
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  return (
    <Dialogo titulo="Cliente novo" aoFechar={p.aoFechar} pe={<Botao tipo="primario" disabled={!nome.trim() || !email.trim()} onClick={() => void p.aoConfirmar({ nome, email })}>Confirmar pedido</Botao>}>
      <Campo rotulo="Nome">{(id) => <input id={id} value={nome} onChange={(e) => setNome(e.target.value)} autoFocus />}</Campo>
      <Campo rotulo="E-mail">{(id) => <input id={id} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />}</Campo>
    </Dialogo>
  )
}
