import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

// Cliente browser — apenas para autenticação (login/logout)
export function createBrowserClient() {
  return createClient(supabaseUrl, supabaseAnonKey)
}

// Cliente servidor com service_role — bypassa RLS, usado apenas em API routes
export function createServerClient() {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY não configurada')
  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  })
}
