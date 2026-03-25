interface KPICardProps {
  label: string
  value: string
  sub?: string
  icon: React.ReactNode
  color: 'navy' | 'blue' | 'green' | 'amber' | 'red'
}

const colorMap = {
  navy:  { bg: 'bg-[#1a2744]',     text: 'text-white',      sub: 'text-blue-200',   icon: 'text-blue-300' },
  blue:  { bg: 'bg-[#2e5fd4]',     text: 'text-white',      sub: 'text-blue-100',   icon: 'text-blue-200' },
  green: { bg: 'bg-emerald-600',   text: 'text-white',      sub: 'text-emerald-100',icon: 'text-emerald-200' },
  amber: { bg: 'bg-amber-500',     text: 'text-white',      sub: 'text-amber-100',  icon: 'text-amber-200' },
  red:   { bg: 'bg-rose-600',      text: 'text-white',      sub: 'text-rose-100',   icon: 'text-rose-200' },
}

export function KPICard({ label, value, sub, icon, color }: KPICardProps) {
  const c = colorMap[color]
  return (
    <div className={`${c.bg} rounded-2xl p-6 flex flex-col gap-3 shadow-md`}>
      <div className={`${c.icon} opacity-80`}>{icon}</div>
      <div>
        <p className={`text-xs font-medium uppercase tracking-wider ${c.sub} mb-1`}>{label}</p>
        <p className={`text-2xl font-bold ${c.text} leading-tight`}>{value}</p>
        {sub && <p className={`text-xs ${c.sub} mt-1`}>{sub}</p>}
      </div>
    </div>
  )
}
