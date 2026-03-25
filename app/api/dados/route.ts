import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase'

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  }
  const token = authHeader.slice(7)

  let userId: string
  let financiadorNome: string
  let investidor: { nome: string; email: string; telefone: string | null }

  try {
    const supabase = createServerClient()

    // Verifica o JWT e obtém o user_id
    const { data: { user }, error: authErr } = await supabase.auth.getUser(token)
    if (authErr || !user) return NextResponse.json({ error: 'Token inválido' }, { status: 401 })
    userId = user.id

    // Busca perfil do investidor na tabela investidores
    const { data: inv, error: invErr } = await supabase
      .from('investidores')
      .select('nome, email, telefone, financiador_nome, ativo')
      .eq('user_id', userId)
      .single()

    if (invErr || !inv) {
      return NextResponse.json(
        { error: 'Perfil de investidor não encontrado. Solicite acesso ao administrador.' },
        { status: 403 }
      )
    }
    if (!inv.ativo) {
      return NextResponse.json({ error: 'Acesso desativado. Entre em contato com o administrador.' }, { status: 403 })
    }

    financiadorNome = inv.financiador_nome
    investidor = { nome: inv.nome, email: inv.email, telefone: inv.telefone }
  } catch {
    return NextResponse.json({ error: 'Erro ao verificar autenticação' }, { status: 500 })
  }

  try {
    const supabase = createServerClient()

    // Busca descontos do investidor com join nas notas/contratos/obras
    const { data: descontos, error: descErr } = await supabase
      .from('descontos')
      .select(`
        id, valor_face, valor_liquido, custo, taxa,
        data_desconto, vencimento, data_pagamento, status,
        lote_id, nota_id,
        notas (
          sei_pagamento,
          data_medicao_prevista,
          valor_total,
          valor_liquido,
          contratos (
            sacado,
            numero_contrato,
            obras ( nome )
          )
        )
      `)
      .eq('financiador_nome', financiadorNome)
      .order('data_desconto', { ascending: false })

    if (descErr) return NextResponse.json({ error: descErr.message }, { status: 500 })

    // Busca números de NF vinculados às notas
    const notaIds = (descontos ?? []).map((d) => d.nota_id).filter(Boolean)
    let nfMap: Record<string, string> = {}

    if (notaIds.length > 0) {
      const { data: nfData } = await supabase
        .from('notas_saida_servico')
        .select('nota_id, numero_nf')
        .in('nota_id', notaIds)
      ;(nfData ?? []).forEach((n) => {
        if (n.nota_id) nfMap[n.nota_id] = n.numero_nf
      })
    }

    // KPIs
    const ativos = (descontos ?? []).filter((d) => d.status === 'ativo')
    const liquidados = (descontos ?? []).filter((d) => d.status === 'liquidado')

    const kpis = {
      totalInvestido: (descontos ?? []).reduce((s, d) => s + (d.valor_liquido ?? 0), 0),
      contratosAtivos: ativos.length,
      retornoAcumulado: liquidados.reduce((s, d) => s + (d.custo ?? 0), 0),
      proximoVencimento: ativos
        .map((d) => d.vencimento)
        .filter(Boolean)
        .sort()[0] ?? null,
      passivoAberto: ativos.reduce((s, d) => s + (d.valor_face ?? 0), 0),
    }

    return NextResponse.json({
      descontos: descontos ?? [],
      nfMap,
      kpis,
      financiadorNome,
      investidor,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
