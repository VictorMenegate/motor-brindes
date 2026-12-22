import type { Canal, Regras } from '../core/tipos.ts'
import { criarCampanha, mudarCampanha } from './campanhas.ts'
import type { Db } from './db.ts'
import { movimentar } from './estoque.ts'
import { aceitar, ajustarBrindes, auditar, cancelar, confirmar, enviar } from './pedidos.ts'

const HORA = 36e5
const DIA = 24 * HORA
const nada = { categorias: [], produtos: [] }

/** Dados fictícios e sempre iguais, relativos a hoje. Só entra com o banco vazio. */
export function semear(db: Db, hoje = new Date()) {
  db.tx(() => {
    if (db.get('SELECT 1 FROM produto LIMIT 1')) return
    let s = 20
    const sorteio = (n: number) => { s = (s * 48271) % 2147483647; return s % n }
    // Meia-noite em Brasília.
    const base = Math.floor((hoje.getTime() - 3 * HORA) / DIA) * DIA + 3 * HORA
    const em = (dias: number, horas = 0) => new Date(base + dias * DIA + horas * HORA).toISOString()

    const produtos: [string, string, string, number][] = [
      ['GR-01', 'Café Serra Clara 250 g', 'Grãos', 4290], ['GR-02', 'Café Baixada Doce 250 g', 'Grãos', 3850], ['GR-03', 'Microlote Figueira 250 g', 'Grãos', 6400],
      ['GR-04', 'Descafeinado 250 g', 'Grãos', 4590], ['MT-01', 'Coador de vidro 01', 'Métodos', 12900], ['MT-02', 'Prensa francesa 350 ml', 'Métodos', 11990],
      ['MT-03', 'Cafeteira italiana, 3 xícaras', 'Métodos', 14900], ['AC-01', 'Filtro de papel, 100 un.', 'Acessórios', 2490], ['AC-02', 'Moedor manual', 'Acessórios', 18900],
      ['AC-03', 'Balança com timer', 'Acessórios', 15990], ['VP-01', 'Vale-presente', 'Vale', 10000],
    ]
    for (const p of produtos) db.run('INSERT INTO produto (sku, nome, categoria, preco) VALUES (?, ?, ?, ?)', ...p)
    const nomes = ['Aline Prado', 'Bento Siqueira', 'Clara Monteiro', 'Davi Fontes', 'Elisa Rocha', 'Fábio Lemos', 'Gilda Araújo', 'Heitor Vidal', 'Iara Campos', 'Jonas Peixoto', 'Lívia Tavares', 'Mauro Bastos', 'Nina Sampaio', 'Otávio Reis']
    for (const n of nomes) db.run('INSERT INTO cliente (nome, email) VALUES (?, ?)', n, `${n.normalize('NFD').replace(/[^a-zA-Z ]/g, '').toLowerCase().replace(' ', '.')}@example.com`)
    const brindes: [string, string, number, number][] = [
      ['Amostra 50 g', 'pacote', 630, 60], ['Caneca esmaltada', 'caneca', 1420, 40], ['Lata de café', 'lata', 1890, 6],
      ['Colher medidora', 'colher', 460, 45], ['Ecobag de algodão', 'sacola', 980, 25], ['Cartela de adesivos', 'adesivo', 120, 90],
    ]
    for (const [nome, icone, custo, qtd] of brindes) {
      const { id } = db.run('INSERT INTO brinde (nome, icone, custo) VALUES (?, ?, ?)', nome, icone, custo)
      movimentar(db, { brindeId: id, tipo: 'entrada', qtd, nota: 'Estoque inicial', em: em(-32) })
    }

    const regras = (r: Partial<Regras> & Pick<Regras, 'nome' | 'faixas' | 'prioridade'>): Regras => ({
      ativa: true, inicio: em(-30), fim: null, canais: [], incluir: nada, excluir: nada, limitePorCliente: null, acumulavel: true, semEstoque: 'desce', ...r,
    })
    const f = (minimo: number, brindeId: number, qtd = 1) => ({ minimo, brindeId, qtd })
    const graos = regras({
      nome: 'Mês do grão', prioridade: 80, inicio: em(-24), fim: em(9), incluir: { categorias: ['Grãos'], produtos: [] }, excluir: { categorias: [], produtos: [4] },
      faixas: [f(9000, 1), f(16000, 2), f(24000, 3)], limitePorCliente: 2,
    })
    const c1 = criarCampanha(db, graos, em(-31))
    criarCampanha(db, regras({ nome: 'Método novo em casa', prioridade: 60, incluir: { categorias: ['Métodos'], produtos: [] }, faixas: [f(11000, 4)] }), em(-31, 1))
    const c3 = criarCampanha(db, regras({ nome: 'Ecobag acima de 250', prioridade: 50, excluir: { categorias: ['Vale'], produtos: [] }, faixas: [f(30000, 5)], acumulavel: false }), em(-31, 2))
    criarCampanha(db, regras({ nome: 'Oi, Vitrine', prioridade: 40, canais: ['Vitrine'], faixas: [f(6000, 6)], limitePorCliente: 1, semEstoque: 'nada' }), em(-31, 3))
    criarCampanha(db, regras({ nome: 'Aniversário da loja', prioridade: 95, inicio: em(-28), fim: em(-20), faixas: [f(20000, 2), f(40000, 2, 2)], acumulavel: false }), em(-31, 4))
    criarCampanha(db, regras({ nome: 'Esquenta de verão', prioridade: 90, inicio: em(5), fim: em(19), canais: ['Loja própria', 'Mercadão'], faixas: [f(15000, 5), f(35000, 3)], acumulavel: false }), em(-3))

    const canais: Canal[] = ['Loja própria', 'Loja própria', 'Mercadão', 'Vitrine']
    const agora = hoje.toISOString()
    const ids: number[] = []
    let mudouGraos = false
    let mudouEcobag = false
    for (let d = -29; d <= 0; d++) {
      if (d >= -12 && !mudouGraos) { mudarCampanha(db, c1.id, 1, { ...graos, faixas: [f(8000, 1), f(14000, 2), f(22000, 3)] }, em(d, 1)); mudouGraos = true }
      if (d >= -8 && !mudouEcobag) {
        mudarCampanha(db, c3.id, 1, regras({ nome: 'Ecobag acima de 250', prioridade: 50, excluir: { categorias: ['Vale'], produtos: [] }, faixas: [f(25000, 5)], acumulavel: false }), em(d, 1))
        mudouEcobag = true
      }
      for (let n = 0, h = 9; n < 1 + sorteio(4); n++) {
        h += 1 + sorteio(3)
        const quando = em(d, h)
        if (quando >= agora) break
        const itens = new Map<number, number>()
        for (let i = 0; i < 1 + sorteio(3); i++) itens.set(1 + (sorteio(3) ? sorteio(4) : sorteio(11)), 1 + sorteio(3))
        const { id } = confirmar(db, {
          chave: `semente-${d}-${n}`, canal: canais[sorteio(4)]!, descontoPct: sorteio(5) ? 0 : 10, clienteId: 1 + sorteio(nomes.length),
          itens: [...itens].map(([produtoId, qtd]) => ({ produtoId, qtd })),
        }, quando)
        ids.push(id)
        if (sorteio(12) === 0) cancelar(db, id, em(d, h + 0.5))
      }
    }

    // Erros de separação, para a auditoria ter o que achar.
    const vivos = auditar(db, { desde: em(-14) })
    const com = vivos.filter((p) => p.brindes.length)
    const sem = vivos.filter((p) => !p.brindes.length)
    const tarde = agora
    ajustarBrindes(db, com[1]!.id, [], tarde)
    ajustarBrindes(db, com[4]!.id, [{ brindeId: com[4]!.brindes[0]!.brindeId === 6 ? 4 : 6, qtd: 1 }], tarde)
    ajustarBrindes(db, com[7]!.id, [...com[7]!.brindes, { brindeId: 5, qtd: 1 }], tarde)
    ajustarBrindes(db, com.at(-2)!.id, [], tarde)
    ajustarBrindes(db, sem.at(-1)!.id, [{ brindeId: 2, qtd: 1 }], tarde)
    ajustarBrindes(db, sem[0]!.id, [{ brindeId: 4, qtd: 1 }], tarde)
    aceitar(db, sem[0]!.id, 'Cortesia do atendimento', tarde)
    const limite = em(-2)
    for (const p of auditar(db, {})) if (p.criadoEm < limite && p.estado === 'confirmado' && p.id !== com[4]!.id) enviar(db, p.id)
  })
}
