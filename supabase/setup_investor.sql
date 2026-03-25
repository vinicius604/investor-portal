-- ═══════════════════════════════════════════════════════════════════════════
-- PORTAL DO INVESTIDOR — Setup completo
-- Execute no Supabase > SQL Editor
-- ═══════════════════════════════════════════════════════════════════════════

-- 1. Tabela de investidores
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.investidores (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  nome          text NOT NULL,
  email         text NOT NULL,
  telefone      text,
  financiador_nome text NOT NULL,  -- deve ser idêntico ao campo em descontos.financiador_nome
  ativo         boolean NOT NULL DEFAULT true,
  created_at    timestamptz DEFAULT now(),
  updated_at    timestamptz DEFAULT now()
);

-- Índice para busca por financiador_nome
CREATE INDEX IF NOT EXISTS idx_investidores_financiador_nome ON public.investidores(financiador_nome);
CREATE INDEX IF NOT EXISTS idx_investidores_user_id ON public.investidores(user_id);

-- 2. RLS
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.investidores ENABLE ROW LEVEL SECURITY;

-- O investidor pode ler apenas seu próprio perfil
CREATE POLICY "investidor_le_proprio_perfil" ON public.investidores
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Service role pode fazer tudo (usada pelas API routes do portal)
-- (service_role bypassa RLS automaticamente — nenhuma policy necessária)

-- 3. Como cadastrar um investidor (passo a passo)
-- ─────────────────────────────────────────────────────────────────────────────
-- Passo A: Crie o usuário em Authentication > Users > Add User
--          Anote o UUID gerado.

-- Passo B: Insira o investidor na tabela (substitua os valores):
/*
INSERT INTO public.investidores (user_id, nome, email, telefone, financiador_nome)
VALUES (
  'uuid-do-usuario-criado-no-auth',   -- cole o UUID do Authentication
  'Nome Completo do Investidor',
  'investidor@email.com',
  '(11) 99999-9999',
  'Nome Exato do Financiador'         -- IDÊNTICO ao financiador_nome nos descontos
);
*/

-- 4. Verificar cadastros
-- ─────────────────────────────────────────────────────────────────────────────
SELECT
  i.nome,
  i.email,
  i.telefone,
  i.financiador_nome,
  i.ativo,
  u.email AS auth_email,
  u.last_sign_in_at
FROM public.investidores i
LEFT JOIN auth.users u ON u.id = i.user_id
ORDER BY i.nome;

-- 5. Verificar quantos descontos cada investidor tem vinculados
-- ─────────────────────────────────────────────────────────────────────────────
SELECT
  i.nome,
  i.financiador_nome,
  COUNT(d.id) AS total_operacoes,
  SUM(d.valor_face) AS valor_face_total,
  SUM(d.valor_liquido) AS investido_total,
  SUM(d.custo) AS retorno_total
FROM public.investidores i
LEFT JOIN public.descontos d ON d.financiador_nome = i.financiador_nome
GROUP BY i.nome, i.financiador_nome
ORDER BY i.nome;
