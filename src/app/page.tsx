import Link from 'next/link'
import React from 'react'
import { Greeting, TodayLabel } from '@/_components/UserName'

type Transaction = {
  id: number
  name: string
  method: string
  time: string
  status: 'Completed'
  amount: number
  iconBg: string
  iconColor: string
  icon: React.ReactNode
}

type Contact = {
  name: string
  initials: string
  bg: string
  text: string
}

const iconProps = {
  width: 18,
  height: 18,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

const CoffeeIcon = () => (
  <svg {...iconProps}>
    <path d="M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8Z" />
    <path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17" />
    <path d="M8 3v2M12 3v2" />
  </svg>
)

const BriefcaseIcon = () => (
  <svg {...iconProps}>
    <rect x="3" y="7" width="18" height="13" rx="2" />
    <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18" />
  </svg>
)

const CarIcon = () => (
  <svg {...iconProps}>
    <path d="M5 17V9a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v8" />
    <path d="M3 17h18M8 20v-3M16 20v-3M8 12h.01M16 12h.01" />
  </svg>
)

const BagIcon = () => (
  <svg {...iconProps}>
    <path d="M6 8h12l1 12H5L6 8Z" />
    <path d="M9 8V6a3 3 0 0 1 6 0v2" />
  </svg>
)

const SearchIcon = () => (
  <svg {...iconProps} width={18} height={18}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
)

const BellIcon = () => (
  <svg {...iconProps} width={18} height={18}>
    <path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7Z" />
    <path d="M10 20a2 2 0 0 0 4 0" />
  </svg>
)

const SendIcon = () => (
  <svg {...iconProps} width={16} height={16}>
    <path d="M7 17 17 7M8 7h9v9" />
  </svg>
)

const RequestIcon = () => (
  <svg {...iconProps} width={16} height={16}>
    <path d="M17 7 7 17M16 17H7V8" />
  </svg>
)

const PlusIcon = () => (
  <svg {...iconProps} width={16} height={16}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)

const ScanIcon = () => (
  <svg {...iconProps} width={16} height={16}>
    <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M4 12h16" />
  </svg>
)

const transactions: Transaction[] = [
  {
    id: 1,
    name: 'Coffee House',
    method: 'Card',
    time: '10:24 AM',
    status: 'Completed',
    amount: -95,
    iconBg: 'bg-orange-100',
    iconColor: 'text-orange-700',
    icon: <CoffeeIcon />,
  },
  {
    id: 2,
    name: 'Salary',
    method: 'Bank transfer',
    time: '08:00 AM',
    status: 'Completed',
    amount: 18000,
    iconBg: 'bg-emerald-100',
    iconColor: 'text-emerald-700',
    icon: <BriefcaseIcon />,
  },
  {
    id: 3,
    name: 'Ride app',
    method: 'Wallet',
    time: '07:42 AM',
    status: 'Completed',
    amount: -62,
    iconBg: 'bg-indigo-100',
    iconColor: 'text-indigo-700',
    icon: <CarIcon />,
  },
  {
    id: 4,
    name: 'Online Store',
    method: 'Card',
    time: '07:10 AM',
    status: 'Completed',
    amount: -740,
    iconBg: 'bg-purple-100',
    iconColor: 'text-purple-700',
    icon: <BagIcon />,
  },
]

const contacts: Contact[] = [
  { name: 'Sara', initials: 'SA', bg: 'bg-indigo-100', text: 'text-indigo-700' },
  { name: 'Omar', initials: 'OH', bg: 'bg-emerald-100', text: 'text-emerald-700' },
  { name: 'Mona', initials: 'MS', bg: 'bg-orange-100', text: 'text-orange-700' },
  { name: 'Youssef', initials: 'YN', bg: 'bg-purple-100', text: 'text-purple-700' },
]

const quickActions = [
  { label: 'Send', href: '/Transaction', icon: <SendIcon /> },
  { label: 'Request', href: '/Request', icon: <RequestIcon /> },
  { label: 'Top up', href: '/AddMoney', icon: <PlusIcon /> },
  { label: 'Scan to pay', href: '/Request', icon: <ScanIcon /> },
]

const formatAmount = (amount: number) => {
  const sign = amount < 0 ? '-' : '+'
  return `${sign}EGP ${Math.abs(amount).toLocaleString('en-US')}`
}

const Home = () => {
  const budgetPercent = 68
  const radius = 40
  const circumference = 2 * Math.PI * radius
  const dash = (budgetPercent / 100) * circumference

  return (
    <div className="min-h-screen bg-[#f0f2fb] p-4 pb-32 font-sans text-[#0f1233] sm:p-6 sm:pb-32 md:p-9 lg:pb-9">
      {/* Header */}
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500"><TodayLabel /></p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl"><Greeting /></h1>
        </div>

        <div className="flex w-full items-center gap-3 sm:w-auto">
          <div className="flex min-w-0 flex-1 items-center sm:w-72 sm:flex-none gap-3 rounded-2xl bg-white px-4 py-3 text-slate-500 shadow-sm">
            <SearchIcon />
            <input
              type="text"
              placeholder="Search transactions"
              className="w-full bg-transparent text-sm outline-none placeholder:text-slate-500"
            />
          </div>

          <Link
            href="/Notifications"
            aria-label="Notifications"
            className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white shadow-sm"
          >
            <BellIcon />
            <span className="absolute right-3 top-3 h-2 w-2 rounded-full bg-red-500" />
          </Link>

          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-lime-300 to-emerald-400 text-sm font-bold">
            A
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        {/* Left column */}
        <div className="flex min-w-0 flex-col gap-6">
          {/* Balance card */}
          <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-r from-[#2b3fbf] via-[#2d2a82] to-[#6a4be0] p-5 sm:p-7 text-white shadow-xl shadow-indigo-900/20">
            <div className="flex items-center gap-3 text-sm">
              <span className="text-white/80">Total balance</span>
              <span className="rounded-full bg-lime-300 px-3 py-1 text-xs font-bold text-[#1d2a00]">
                +8.4% this month
              </span>
            </div>

            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-lg font-medium text-white/70">EGP</span>
              <span className="text-4xl font-extrabold tracking-tight sm:text-5xl xl:text-6xl">24,580</span>
              <span className="text-2xl font-bold text-white/60 sm:text-3xl">.75</span>
            </div>

            {/* Sparkline */}
            <svg
              className="mt-4 h-20 w-full md:absolute md:right-6 md:top-8 md:mt-0 md:h-28 md:w-64 xl:w-80"
              viewBox="0 0 300 100"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="spark-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                </linearGradient>
              </defs>
              <polygon
                points="0,80 30,72 60,76 90,55 120,62 150,42 180,52 210,32 240,40 270,18 300,12 300,100 0,100"
                fill="url(#spark-fill)"
              />
              <polyline
                points="0,80 30,72 60,76 90,55 120,62 150,42 180,52 210,32 240,40 270,18 300,12"
                fill="none"
                stroke="#c6f135"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>

            <div className="mt-6 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
              {quickActions.map((action) => (
                <Link
                  key={action.label}
                  href={action.href}
                  className="flex items-center justify-center gap-2 rounded-2xl bg-white/15 px-5 py-3 text-sm font-semibold backdrop-blur transition hover:bg-white/25"
                >
                  {action.icon}
                  {action.label}
                </Link>
              ))}
            </div>
          </section>

          {/* Recent transactions */}
          <section className="rounded-[28px] bg-white p-4 shadow-sm sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-bold">Recent transactions</h2>
              <Link href="/Activity" className="text-sm font-semibold text-indigo-700">
                View all
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 font-bold">Transaction</th>
                    <th className="hidden py-3 font-bold md:table-cell">Method</th>
                    <th className="hidden py-3 font-bold md:table-cell">Time</th>
                    <th className="hidden py-3 font-bold md:table-cell">Status</th>
                    <th className="py-3 text-right font-bold">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((t) => (
                    <tr key={t.id} className="border-b border-slate-100 last:border-0">
                      <td className="py-4">
                        <div className="flex items-center gap-3">
                          <span
                            className={`flex h-10 w-10 items-center justify-center rounded-xl ${t.iconBg} ${t.iconColor}`}
                          >
                            {t.icon}
                          </span>
                          <span>
                            <span className="block font-semibold text-slate-600">{t.name}</span>
                            <span className="block text-xs text-slate-500 md:hidden">Today · {t.time}</span>
                          </span>
                        </div>
                      </td>
                      <td className="hidden py-4 text-slate-600 md:table-cell">{t.method}</td>
                      <td className="hidden py-4 text-slate-600 md:table-cell">{t.time}</td>
                      <td className="hidden py-4 md:table-cell">
                        <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                          {t.status}
                        </span>
                      </td>
                      <td
                        className={`whitespace-nowrap py-4 pl-2 text-right text-sm font-bold sm:text-base ${
                          t.amount > 0 ? 'text-emerald-700' : 'text-[#0f1233]'
                        }`}
                      >
                        {formatAmount(t.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Right column */}
        <div className="flex min-w-0 flex-col gap-6">
          {/* Monthly budget */}
          <section className="flex items-center gap-4 rounded-[28px] bg-white p-5 shadow-sm sm:gap-5 sm:p-6">
            <div className="relative h-24 w-24 shrink-0">
              <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                <circle cx="50" cy="50" r={radius} fill="none" stroke="#e4e8fb" strokeWidth="10" />
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="#3b5bff"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={`${dash} ${circumference}`}
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-lg font-bold">
                {budgetPercent}%
              </span>
            </div>

            <div className="min-w-0">
              <p className="text-sm text-slate-600">Monthly budget</p>
              <p className="text-2xl font-extrabold">EGP 8,240</p>
              <p className="text-xs text-slate-500">of 12,000 · 12% less than last month</p>
            </div>
          </section>

          {/* Send again */}
          <section className="rounded-[28px] bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">Send again</h2>
              <Link href="/Transaction" className="text-sm font-semibold text-indigo-700">
                New
              </Link>
            </div>

            <div className="flex flex-wrap justify-between gap-x-2 gap-y-4">
              {contacts.map((c) => (
                <button key={c.name} className="flex flex-col items-center gap-2">
                  <span
                    className={`flex h-14 w-14 items-center justify-center rounded-full text-sm font-bold ${c.bg} ${c.text}`}
                  >
                    {c.initials}
                  </span>
                  <span className="text-sm font-semibold">{c.name}</span>
                </button>
              ))}
            </div>
          </section>

          {/* Card */}
          <section className="flex h-[170px] flex-col justify-between rounded-[28px] bg-gradient-to-br from-[#0f1450] via-[#1a1b6b] to-[#6a4be0] p-6 text-white shadow-xl shadow-indigo-900/20">
            <p className="text-sm font-bold tracking-[0.25em]">NOVA</p>
            <div>
              <p className="text-lg font-bold tracking-[0.25em]">
                <span className="text-white/90">•••• •••• ••••</span> 4821
              </p>
              <p className="mt-2 text-xs font-semibold text-indigo-200">ALEX MORGAN · 09/29</p>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

export default Home