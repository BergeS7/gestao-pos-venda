/**
 * components/dashboard/MesVazio.tsx — O que o Dashboard mostra quando o mês não tem ligações
 *
 * Antes era só uma linha cinza ("Nenhuma ligação registrada..."), e no começo
 * do mês parecia que o sistema tinha perdido os números. Agora:
 *  - explica o motivo: mês que acabou de começar, mês antigo sem ligações ou
 *    filtros que não acharam nada;
 *  - procura o último mês com ligações (GET /api/relatorios/evolucao, 12 meses,
 *    com os mesmos filtros) e oferece um botão para ir até ele;
 *  - com filtros escolhidos, oferece "Limpar filtros";
 *  - sem ligação nenhuma em 12 meses, aponta para a Agenda do dia, onde as
 *    ligações são registradas.
 * Para a operadora, a API já limita a busca aos números dela.
 */

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiGet, montarQuery, type MesEvolucao } from '../../lib/api.ts'
import { ultimoMesComLigacoes } from '../../lib/dashboard.ts'
import { mesPorExtenso, plural } from '../../lib/formatar.ts'

type Props = {
  mes: string
  mesAtual: string
  unidade: string
  operador: string
  /** Vai para outro mês (muda o filtro na URL). */
  irParaMes: (mes: string) => void
  /** Tira unidade e operadora (o mês fica). */
  limparFiltros: () => void
}

/** Resultado da busca do último mês com ligações, marcado com os filtros a que pertence. */
type Busca = { chave: string; ultimo?: ReturnType<typeof ultimoMesComLigacoes> }

export default function MesVazio({ mes, mesAtual, unidade, operador, irParaMes, limparFiltros }: Props) {
  const temFiltros = Boolean(unidade || operador)
  const chave = montarQuery({ mes, meses: 12, unidade, operador })
  const [busca, setBusca] = useState<Busca>()

  useEffect(() => {
    const controle = new AbortController()
    apiGet<MesEvolucao[]>(`/relatorios/evolucao${chave}`, controle.signal)
      .then((meses) => setBusca({ chave, ultimo: ultimoMesComLigacoes(meses, mes) }))
      .catch(() => {
        // Sem a sugestão, o aviso continua útil; não vale mostrar outro erro
        if (!controle.signal.aborted) setBusca({ chave })
      })
    return () => controle.abort()
  }, [chave, mes])

  const procurando = busca?.chave !== chave
  const ultimo = procurando ? undefined : busca?.ultimo
  const nomeMes = mesPorExtenso(mes)
  const filtros = temFiltros ? ' com os filtros escolhidos' : ''

  return (
    <div className="card border-0 shadow-sm mb-3" role="status">
      <div className="card-body text-center py-5">
        <i className="bi bi-calendar2-x display-5 text-secondary" aria-hidden="true" />
        <h2 className="h5 mt-3 mb-2">
          {mes === mesAtual ? `${nomeMes} ainda não tem ligações${filtros}` : `Nenhuma ligação em ${nomeMes}${filtros}`}
        </h2>
        <p className="text-secondary mb-4 mx-auto" style={{ maxWidth: 520 }}>
          {mes === mesAtual
            ? 'Os números aparecem aqui assim que a equipe registrar as primeiras ligações do mês, na Agenda do dia ou na Fila de revisões.'
            : 'O Dashboard conta as ligações registradas no mês. Neste mês nenhuma foi registrada.'}
          {temFiltros && ' Experimente tirar os filtros de unidade e operadora.'}
        </p>

        <div className="d-flex flex-wrap justify-content-center gap-2">
          {procurando && (
            <span className="text-secondary small">
              <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
              Procurando o último mês com ligações…
            </span>
          )}
          {ultimo && (
            <button type="button" className="btn btn-primary" onClick={() => irParaMes(ultimo.mes)}>
              <i className="bi bi-arrow-left me-1" aria-hidden="true" />
              Ver {mesPorExtenso(ultimo.mes)}
              <span className="d-block small fw-normal opacity-75">
                {plural(ultimo.clientes, 'cliente', 'clientes')}, {plural(ultimo.agendados, 'agendado', 'agendados')}
              </span>
            </button>
          )}
          {temFiltros && (
            <button type="button" className="btn btn-outline-secondary" onClick={limparFiltros}>
              <i className="bi bi-funnel me-1" aria-hidden="true" /> Limpar filtros
            </button>
          )}
          {!procurando && !ultimo && (
            <Link className="btn btn-outline-primary" to="/agenda">
              <i className="bi bi-telephone me-1" aria-hidden="true" /> Ir para a Agenda do dia
            </Link>
          )}
        </div>
        {!procurando && !ultimo && (
          <p className="text-secondary small mt-3 mb-0">Nenhuma ligação registrada nos 12 meses anteriores{filtros}.</p>
        )}
      </div>
    </div>
  )
}
