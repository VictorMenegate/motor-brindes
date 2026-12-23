import type { CSSProperties } from 'react'
import { emOrdem } from '../../core/avaliar.ts'
import { situacao, type Situacao } from '../../core/campanha.ts'
import { Estampa, Objeto } from '../desenhos.tsx'
import { useTudo } from '../dados.ts'
import { data } from '../kit/formato.ts'
import { ir } from '../kit/rota.ts'
import { Botao, Estado, Selo, Topo, Vazio, type Tom } from '../kit/ui.tsx'

export const NOME_SITUACAO: Record<Situacao, string> = { no_ar: 'No ar', agendada: 'Agendada', encerrada: 'Encerrada', pausada: 'Pausada' }
export const TOM_SITUACAO: Record<Situacao, Tom> = { no_ar: 'bom', agendada: 'aviso', encerrada: 'neutro', pausada: 'ruim' }
const JANELA = 30 * 864e5

export function Campanhas() {
  const tudo = useTudo()
  const t = tudo.dados
  const hoje = Date.parse(t?.agora ?? '')
  const pos = (iso: string) => Math.max(0, Math.min(100, ((Date.parse(iso) - hoje + JANELA) / (2 * JANELA)) * 100))
  const local = (ms: number) => data(new Date(ms - new Date(ms).getTimezoneOffset() * 6e4).toISOString()).slice(0, 5)
  return (
    <div className="pagina">
      <Topo titulo="Campanhas"><Botao tipo="primario" onClick={() => ir('/campanhas/nova')}>Nova campanha</Botao></Topo>
      <Estado {...tudo}>{t && (t.campanhas.length ? (
        <div className="rolos">
          <div className="rolos-datas" aria-hidden="true">{[-30, -20, -10, 0, 10, 20, 30].map((d) => <span key={d} className={d ? '' : 'hoje'} style={{ left: `${((d + 30) / 60) * 100}%` }}>{d ? local(hoje + d * 864e5) : 'Hoje'}</span>)}</div>
          <ul>{emOrdem(t.campanhas).map((c) => {
            const s = situacao(c, t.agora)
            const de = pos(c.inicio)
            const ate = c.fim ? pos(c.fim) : 100
            return (
              <li key={c.id}><a href={`#/campanhas/${c.id}`} className={`rolo-linha rolo-${s}`}>
                <span className="rolo-nome"><strong>{c.nome}</strong><small>{c.canais.length ? c.canais.join(', ') : 'Todos os canais'}{!c.acumulavel && ', não acumula'}</small><span><Selo tom={TOM_SITUACAO[s]}>{NOME_SITUACAO[s]}</Selo><small>Prioridade {c.prioridade}</small></span></span>
                <span className="rolo-pista"><span className={`rolo ${c.fim ? '' : 'sem-fim'}`} style={{ '--de': `${de}%`, '--larg': `${Math.max(4, ate - de)}%` } as CSSProperties}>
                  <span className="rolo-papel"><Estampa id={c.id} /></span><i className="rolo-tubo"><Estampa id={c.id} /></i>
                  <span className="rolo-mimos">{c.faixas.map((f, i) => <Objeto key={i} nome={t.brindes.find((b) => b.id === f.brindeId)?.icone} tam={34} />)}</span>
                </span></span>
              </a></li>
            )
          })}</ul>
        </div>
      ) : <Vazio>Nenhuma campanha</Vazio>)}</Estado>
    </div>
  )
}
