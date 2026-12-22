import { conferirRegras } from '../core/campanha.ts'
import type { Campanha, Regras } from '../core/tipos.ts'
import type { Db } from './db.ts'
import { ErroDeRegra } from './erros.ts'

type LinhaCampanha = { id: number; versao: number; regras: string }
export type CampanhaVersionada = Campanha & { versao: number }
export const campanhasAtuais = (db: Db): CampanhaVersionada[] =>
  db.all<LinhaCampanha>('SELECT c.id, c.versao, v.regras FROM campanha c JOIN campanha_versao v ON v.campanha_id = c.id AND v.versao = c.versao ORDER BY c.id')
    .map((l) => ({ ...(JSON.parse(l.regras) as Regras), id: l.id, versao: l.versao }))

function conferir(db: Db, r: Regras) {
  const erros = conferirRegras(r)
  for (const f of r.faixas) if (!db.get('SELECT 1 FROM brinde WHERE id = ?', f.brindeId)) erros.push(`Brinde ${f.brindeId} não existe`)
  for (const p of [...r.incluir.produtos, ...r.excluir.produtos]) if (!db.get('SELECT 1 FROM produto WHERE id = ?', p)) erros.push(`Produto ${p} não existe`)
  if (erros.length) throw new ErroDeRegra(erros.join('. '))
}
const gravarVersao = (db: Db, id: number, versao: number, r: Regras, em: string) =>
  db.run('INSERT INTO campanha_versao (campanha_id, versao, regras, em) VALUES (?, ?, ?, ?)', id, versao, JSON.stringify(r), em)

export function criarCampanha(db: Db, r: Regras, em: string) {
  return db.tx(() => {
    conferir(db, r)
    const { id } = db.run('INSERT INTO campanha (versao) VALUES (1)')
    gravarVersao(db, id, 1, r, em)
    return { id, versao: 1 }
  })
}

/** `versao` é a que a pessoa estava vendo: se outra já entrou, quem chegou depois recebe o conflito. */
export function mudarCampanha(db: Db, id: number, versao: number, r: Regras, em: string) {
  return db.tx(() => {
    conferir(db, r)
    if (!db.run('UPDATE campanha SET versao = versao + 1 WHERE id = ? AND versao = ?', id, versao).mudou) {
      if (!db.get('SELECT 1 FROM campanha WHERE id = ?', id)) throw new ErroDeRegra('Campanha não encontrada', 404)
      throw new ErroDeRegra('A campanha mudou enquanto você editava. Abra de novo', 409)
    }
    gravarVersao(db, id, versao + 1, r, em)
    return { id, versao: versao + 1 }
  })
}
