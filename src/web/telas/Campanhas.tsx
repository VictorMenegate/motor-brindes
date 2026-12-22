import { emOrdem } from '../../core/avaliar.ts'
import { situacao, type Situacao } from '../../core/campanha.ts'
import { useTudo } from '../dados.ts'
import { data } from '../kit/formato.ts'
import { ir } from '../kit/rota.ts'
import { Botao, Cartao, Estado, Selo, Topo, Vazio, type Tom } from '../kit/ui.tsx'
import { Icone } from '../pecas.tsx'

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
    <>
      <Topo titulo="Campanhas"><Botao tipo="primario" onClick={() => ir('/campanhas/nova')}>Nova campanha</Botao></Topo>
      <Estado {...tudo}>{t && (
        <Cartao>
          <div className="agenda">
            <div className="agenda-datas" aria-hidden="true"><span>{local(hoje - JANELA)}</span><b>Hoje</b><span>{local(hoje + JANELA)}</span></div>
            {!t.campanhas.length && <Vazio>Nenhuma campanha</Vazio>}
            {emOrdem(t.campanhas).map((c) => {
              const s = situacao(c, t.agora)
              const de = pos(c.inicio)
              const ate = c.fim ? pos(c.fim) : 100
              return (
                <a key={c.id} href={`#/campanhas/${c.id}`} className={`agenda-linha agenda-${s}`}>
                  <span className="agenda-nome"><strong>{c.nome}</strong><small>{c.canais.length ? c.canais.join(', ') : 'Todos os canais'}</small></span>
                  <span className="agenda-info"><Selo tom={TOM_SITUACAO[s]}>{NOME_SITUACAO[s]}</Selo><small>Prioridade {c.prioridade}{c.acumulavel ? '' : ', não acumula'}</small></span>
                  <span className="agenda-pista"><i className={c.fim ? '' : 'sem-fim'} style={{ left: `${de}%`, width: `${Math.max(1, ate - de)}%` }}>{c.faixas.map((f, i) => <Icone key={i} nome={t.brindes.find((b) => b.id === f.brindeId)?.icone} tam={16} />)}</i></span>
                </a>
              )
            })}
          </div>
        </Cartao>
      )}</Estado>
    </>
  )
}
