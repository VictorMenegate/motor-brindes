import type { Db } from './db.ts'
import { ErroDeRegra } from './erros.ts'

export type TipoMovimento = 'entrada' | 'ajuste' | 'reserva' | 'devolucao'

/** Único caminho que mexe no estoque. A condição no UPDATE é o que impede vender a mesma unidade duas vezes. */
export function movimentar(db: Db, m: { brindeId: number; tipo: TipoMovimento; qtd: number; pedidoId?: number; nota?: string; em: string }) {
  db.tx(() => {
    if (!db.run('UPDATE brinde SET livre = livre + ? WHERE id = ? AND livre + ? >= 0', m.qtd, m.brindeId, m.qtd).mudou) {
      const b = db.get<{ nome: string; livre: number }>('SELECT nome, livre FROM brinde WHERE id = ?', m.brindeId)
      if (!b) throw new ErroDeRegra('Brinde não encontrado', 404)
      throw new ErroDeRegra(`Sem estoque de ${b.nome}: há ${b.livre}`, 409)
    }
    db.run('INSERT INTO movimento (brinde_id, tipo, qtd, pedido_id, nota, em) VALUES (?, ?, ?, ?, ?, ?)', m.brindeId, m.tipo, m.qtd, m.pedidoId ?? null, m.nota ?? null, m.em)
  })
}

export interface BrindeVisto { id: number; nome: string; icone: string; custo: number; livre: number; reservado: number }
export const listarBrindes = (db: Db) => db.all<BrindeVisto>(`
  SELECT b.*, coalesce((SELECT sum(pb.qtd) FROM pedido_brinde pb JOIN pedido p ON p.id = pb.pedido_id
    WHERE pb.brinde_id = b.id AND pb.removido_em IS NULL AND p.estado = 'confirmado'), 0) AS reservado
  FROM brinde b ORDER BY b.nome`)
