/** Uma das conexões do teste de corrida: espera as outras e confirma dez pedidos. */
import { workerData } from 'node:worker_threads'
import { abrirNode } from '../src/server/db-node.ts'
import { confirmar } from '../src/server/pedidos.ts'

const { arquivo, quem, portao } = workerData as { arquivo: string; quem: number; portao: Int32Array }
const db = abrirNode(arquivo)
if (Atomics.add(portao, 0, 1) === 3) { Atomics.store(portao, 1, 1); Atomics.notify(portao, 1) }
Atomics.wait(portao, 1, 0)
for (let n = 0; n < 10; n++) {
  confirmar(db, { chave: `disputa-${quem}-${n}`, canal: 'Vitrine', descontoPct: 0, clienteId: 1, itens: [{ produtoId: 1, qtd: 1 }] }, '2026-06-10T12:00:00.000Z')
}
