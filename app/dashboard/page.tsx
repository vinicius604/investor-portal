'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase'
import { KPICard } from '@/components/KPICard'

// ─── Types ────────────────────────────────────────────────────────────────────

interface Desconto {
  id: string
  nota_id: string
  valor_face: number
  valor_liquido: number
  custo: number | null
  taxa: number | null
  data_desconto: string | null
  vencimento: string | null
  data_pagamento: string | null
  status: 'ativo' | 'liquidado' | 'cancelado'
  lote_id: string | null
  notas?: {
    sei_pagamento: string | null
    data_medicao_prevista: string | null
    valor_total: number
    valor_liquido: number | null
    contratos?: {
      sacado: string
      numero_contrato: string
      obras?: { nome: string } | null
    } | null
  } | null
}

interface KPIs {
  totalInvestido: number
  contratosAtivos: number
  retornoAcumulado: number
  proximoVencimento: string | null
  passivoAberto: number
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmt(v: number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
}

function fmtDate(d: string | null | undefined) {
  if (!d) return '—'
  return new Date(d + 'T00:00:00').toLocaleDateString('pt-BR')
}

function buildNFLabel(nfNum?: string, sei?: string | null) {
  if (nfNum) return `NF ${nfNum}`
  if (sei) return `SEI ${sei}`
  return '—'
}

function statusBadge(status: string) {
  const map: Record<string, { label: string; cls: string }> = {
    ativo:     { label: 'Ativo',     cls: 'bg-blue-100 text-blue-800 border border-blue-200' },
    liquidado: { label: 'Liquidado', cls: 'bg-emerald-100 text-emerald-800 border border-emerald-200' },
    cancelado: { label: 'Cancelado', cls: 'bg-red-100 text-red-800 border border-red-200' },
  }
  const s = map[status] ?? { label: status, cls: 'bg-gray-100 text-gray-700' }
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${s.cls}`}>
      {s.label}
    </span>
  )
}

function isVencendo(d: Desconto) {
  if (!d.vencimento || d.status !== 'ativo') return false
  const dias = Math.ceil((new Date(d.vencimento + 'T00:00:00').getTime() - Date.now()) / 86400000)
  return dias <= 7 && dias >= 0
}

function isVencido(d: Desconto) {
  if (!d.vencimento || d.status !== 'ativo') return false
  return new Date(d.vencimento + 'T00:00:00') < new Date()
}

// ─── Icons ────────────────────────────────────────────────────────────────────

const IconWallet = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z"/>
    <path d="M16 11h2"/><circle cx="17" cy="11" r="0"/>
  </svg>
)
const IconActivity = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
  </svg>
)
const IconTrending = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>
  </svg>
)
const IconCalendar = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
  </svg>
)
const IconLogout = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>
  </svg>
)

// ─── Dashboard ────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [financiadorNome, setFinanciadorNome] = useState('')
  const [descontos, setDescontos] = useState<Desconto[]>([])
  const [nfMap, setNfMap] = useState<Record<string, string>>({})
  const [kpis, setKpis] = useState<KPIs | null>(null)
  const [filtroStatus, setFiltroStatus] = useState<'todos' | 'ativo' | 'liquidado'>('todos')
  const [busca, setBusca] = useState('')

  const fetchData = useCallback(async () => {
    setLoading(true)
    setError('')

    const supabase = createBrowserClient()
    const { data: { session } } = await supabase.auth.getSession()

    if (!session) {
      router.push('/login')
      return
    }

    try {
      const res = await fetch('/api/dados', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
      const json = await res.json()

      if (!res.ok) {
        setError(json.error ?? 'Erro ao carregar dados.')
        setLoading(false)
        return
      }

      setDescontos(json.descontos)
      setNfMap(json.nfMap)
      setKpis(json.kpis)
      setFinanciadorNome(json.financiadorNome)
    } catch {
      setError('Erro de conexão. Tente novamente.')
    } finally {
      setLoading(false)
    }
  }, [router])

  useEffect(() => { fetchData() }, [fetchData])

  const handleLogout = async () => {
    const supabase = createBrowserClient()
    await supabase.auth.signOut()
    router.push('/login')
  }

  const filtered = descontos.filter((d) => {
    if (filtroStatus !== 'todos' && d.status !== filtroStatus) return false
    if (busca) {
      const q = busca.toLowerCase()
      const sacado = d.notas?.contratos?.sacado ?? ''
      const nf = nfMap[d.nota_id] ?? ''
      const sei = d.notas?.sei_pagamento ?? ''
      const obra = d.notas?.contratos?.obras?.nome ?? ''
      if (!sacado.toLowerCase().includes(q) && !nf.includes(q) && !sei.includes(q) && !obra.toLowerCase().includes(q)) return false
    }
    return true
  })

  return (
    <div className="min-h-screen bg-[#f5f7fb]">
      {/* Header */}
      <header className="bg-[#1a2744] text-white shadow-lg sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#2e5fd4] flex items-center justify-center">
                <svg width="20" height="20" viewBox="0 0 32 32" fill="none">
                  <path d="M16 4L28 26H4L16 4Z" fill="white" fillOpacity="0.8" />
                  <circle cx="16" cy="17" r="4" fill="#2e5fd4" />
                </svg>
              </div>
              <div>
                <p className="text-xs text-blue-300 font-medium leading-none">Portal do Investidor</p>
                <p className="text-sm font-bold leading-tight">VA Construções</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              {financiadorNome && (
                <span className="hidden sm:block text-sm text-blue-200">
                  Olá, <strong className="text-white">{financiadorNome}</strong>
                </span>
              )}
              <button
                onClick={handleLogout}
                className="flex items-center gap-2 text-sm text-blue-200 hover:text-white transition-colors px-3 py-1.5 rounded-lg hover:bg-white/10"
              >
                <IconLogout /> Sair
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-32 gap-4">
            <div className="w-12 h-12 border-4 border-[#2e5fd4] border-t-transparent rounded-full animate-spin" />
            <p className="text-gray-400 text-sm">Carregando suas operações...</p>
          </div>
        ) : error ? (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-6 text-center">
            <p className="text-red-700 font-medium">{error}</p>
            <button onClick={fetchData} className="btn-primary mt-4">Tentar novamente</button>
          </div>
        ) : (
          <>
            {/* KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
              <KPICard
                label="Total Investido"
                value={fmt(kpis?.totalInvestido ?? 0)}
                sub="Capital alocado"
                icon={<IconWallet />}
                color="navy"
              />
              <KPICard
                label="Contratos Ativos"
                value={String(kpis?.contratosAtivos ?? 0)}
                sub={`${fmt(kpis?.passivoAberto ?? 0)} a receber`}
                icon={<IconActivity />}
                color="blue"
              />
              <KPICard
                label="Retorno Realizado"
                value={fmt(kpis?.retornoAcumulado ?? 0)}
                sub="Deságio recebido"
                icon={<IconTrending />}
                color="green"
              />
              <KPICard
                label="Próximo Vencimento"
                value={fmtDate(kpis?.proximoVencimento)}
                sub={kpis?.proximoVencimento ? 'Pagamento previsto' : 'Nenhum em aberto'}
                icon={<IconCalendar />}
                color="amber"
              />
            </div>

            {/* Operações */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100">
              {/* Toolbar */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-5 border-b border-gray-100">
                <div>
                  <h2 className="text-base font-bold text-[#1a2744]">Minhas Operações</h2>
                  <p className="text-xs text-gray-400 mt-0.5">{descontos.length} operaç{descontos.length === 1 ? 'ão' : 'ões'} no total</p>
                </div>
                <div className="flex flex-col sm:flex-row gap-3 sm:ml-auto w-full sm:w-auto">
                  {/* Busca */}
                  <div className="relative">
                    <svg className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
                    </svg>
                    <input
                      type="text"
                      placeholder="Buscar sacado, NF..."
                      value={busca}
                      onChange={(e) => setBusca(e.target.value)}
                      className="pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#2e5fd4]/30 focus:border-[#2e5fd4] w-full sm:w-56"
                    />
                  </div>
                  {/* Filtro status */}
                  <select
                    value={filtroStatus}
                    onChange={(e) => setFiltroStatus(e.target.value as any)}
                    className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2e5fd4]/30 focus:border-[#2e5fd4] bg-white"
                  >
                    <option value="todos">Todos os status</option>
                    <option value="ativo">Ativos</option>
                    <option value="liquidado">Liquidados</option>
                  </select>
                </div>
              </div>

              {/* Table */}
              {filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-gray-400">
                  <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="mb-3 opacity-40">
                    <rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>
                  </svg>
                  <p className="font-medium">Nenhuma operação encontrada</p>
                  {busca && <p className="text-sm mt-1">Tente outro termo de busca</p>}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="bg-[#f5f7fb] text-xs font-semibold text-gray-500 uppercase tracking-wider">
                        <th className="text-left px-5 py-3">Sacado / Obra</th>
                        <th className="text-left px-5 py-3">NF / SEI</th>
                        <th className="text-right px-5 py-3">Investido</th>
                        <th className="text-right px-5 py-3">A Receber</th>
                        <th className="text-right px-5 py-3">Rendimento</th>
                        <th className="text-center px-5 py-3">Desconto em</th>
                        <th className="text-center px-5 py-3">Vencimento</th>
                        <th className="text-center px-5 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {filtered.map((d) => {
                        const sacado = d.notas?.contratos?.sacado ?? '—'
                        const obra = d.notas?.contratos?.obras?.nome
                        const nfLabel = buildNFLabel(nfMap[d.nota_id], d.notas?.sei_pagamento)
                        const rendimento = d.custo ?? (d.valor_face - d.valor_liquido)
                        const taxaPct = d.valor_liquido > 0
                          ? ((rendimento / d.valor_liquido) * 100).toFixed(2) + '%'
                          : '—'
                        const vencido = isVencido(d)
                        const vencendo = isVencendo(d)

                        return (
                          <tr key={d.id} className={`hover:bg-[#f5f7fb]/60 transition-colors ${vencido ? 'bg-red-50/40' : vencendo ? 'bg-amber-50/40' : ''}`}>
                            <td className="px-5 py-4">
                              <p className="font-semibold text-sm text-[#1a2744]">{sacado}</p>
                              {obra && <p className="text-xs text-gray-400 mt-0.5">{obra}</p>}
                            </td>
                            <td className="px-5 py-4 text-sm text-gray-600">{nfLabel}</td>
                            <td className="px-5 py-4 text-right">
                              <p className="text-sm font-semibold text-[#1a2744]">{fmt(d.valor_liquido)}</p>
                            </td>
                            <td className="px-5 py-4 text-right">
                              <p className="text-sm font-bold text-[#2e5fd4]">{fmt(d.valor_face)}</p>
                            </td>
                            <td className="px-5 py-4 text-right">
                              <p className="text-sm font-semibold text-emerald-700">{fmt(rendimento)}</p>
                              <p className="text-xs text-gray-400">{taxaPct}</p>
                            </td>
                            <td className="px-5 py-4 text-center text-sm text-gray-500">
                              {fmtDate(d.data_desconto)}
                            </td>
                            <td className="px-5 py-4 text-center">
                              <div className="flex items-center justify-center gap-1">
                                {vencido && (
                                  <span title="Vencido">
                                    <svg width="14" height="14" className="text-red-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                      <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                                    </svg>
                                  </span>
                                )}
                                {vencendo && !vencido && (
                                  <span title="Vence em breve">
                                    <svg width="14" height="14" className="text-amber-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                      <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
                                    </svg>
                                  </span>
                                )}
                                <span className={`text-sm ${vencido ? 'text-red-600 font-semibold' : vencendo ? 'text-amber-600 font-medium' : 'text-gray-500'}`}>
                                  {fmtDate(d.vencimento)}
                                </span>
                              </div>
                              {d.data_pagamento && (
                                <p className="text-xs text-emerald-600 mt-0.5">Pago: {fmtDate(d.data_pagamento)}</p>
                              )}
                            </td>
                            <td className="px-5 py-4 text-center">{statusBadge(d.status)}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Totais */}
              {filtered.length > 0 && (
                <div className="border-t border-gray-100 bg-[#f5f7fb] px-5 py-4">
                  <div className="flex flex-wrap gap-6 text-sm">
                    <span className="text-gray-500">
                      Total investido: <strong className="text-[#1a2744]">{fmt(filtered.reduce((s, d) => s + d.valor_liquido, 0))}</strong>
                    </span>
                    <span className="text-gray-500">
                      Total a receber: <strong className="text-[#2e5fd4]">{fmt(filtered.reduce((s, d) => s + d.valor_face, 0))}</strong>
                    </span>
                    <span className="text-gray-500">
                      Rendimento: <strong className="text-emerald-700">{fmt(filtered.reduce((s, d) => s + (d.custo ?? d.valor_face - d.valor_liquido), 0))}</strong>
                    </span>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </main>

      <footer className="text-center py-6 text-xs text-gray-400 mt-8">
        VA Construções · Portal do Investidor · {new Date().getFullYear()}
      </footer>
    </div>
  )
}
