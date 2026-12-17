
'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import React, { Suspense, useEffect, useState } from 'react'
import OtpStep, { type Challenge } from '@/_components/ui/OtpStep'
import { api, messageOf } from '@/lib/api'

const safeNext = (n: string | null) => (n && n.startsWith('/') && !n.startsWith('//') ? n : '/')

const Login = () => {
  const router = useRouter()
  const params = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [challenge, setChallenge] = useState<Challenge | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Already signed in? Go straight to the app.
  useEffect(() => {
    let alive = true
    api('/me')
      .then(() => alive && router.replace(safeNext(params.get('next'))))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [router, params])

  const done = () => {
    router.replace(safeNext(params.get('next')))
    router.refresh()
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const r = await api<{ twoFactorRequired: boolean } & Challenge>('/auth/login', {
        body: { identifier: email.trim(), password },
      })
      if (r.twoFactorRequired) setChallenge(r)
      else done()
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="
      flex min-h-screen flex-col md:flex-row
      bg-[radial-gradient(circle_at_95%_0%,rgba(138,92,255,0.9),transparent_55%),radial-gradient(circle_at_0%_100%,rgba(61,90,254,0.8),transparent_60%)]
      bg-[#0F1850]
    ">

      {/* LEFT SECTION */}
      <div className="
        p-5 pt-7
        md:w-1/2 md:min-h-screen
        md:p-[7%] md:flex md:flex-col md:justify-between
      ">

        {/* LOGO */}
        <div className="flex items-center gap-2.5 pb-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-[#5B7CFF] to-[#8A5CFF] text-lg font-extrabold text-white">
            N
          </div>

          <h1 className="text-lg font-extrabold tracking-[0.14em] text-white">
            NOVA
          </h1>
        </div>

        {/* HERO TEXT */}
        <div>
          <h2 className="text-white text-3xl font-bold md:text-5xl lg:text-6xl">
            Money made <span className="text-lime-400">simpler.</span>
          </h2>

          <p className="text-gray-400 mt-3 md:text-lg md:max-w-md md:leading-relaxed">
            One wallet for the things you do everyday. Pay,
            send and track in seconds.
          </p>

          {/* BALANCE CARD - DESKTOP ONLY */}
          <div className="hidden md:block mt-9 max-w-[340px] rounded-3xl border border-white/20 bg-white/10 backdrop-blur-xl p-5">

            <p className="text-gray-300 text-sm font-medium">
              Total balance
            </p>

            <h3 className="text-white text-3xl font-bold mt-2">
              EGP 24,580.75
            </h3>

            <svg viewBox="0 0 300 55" className="w-full mt-3" fill="none">
              <path
                d="M2 40 L45 35 L85 39 L125 25 L165 30 L205 12 L245 17 L298 3"
                stroke="#B4F23D"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>

        {/* SECURITY - DESKTOP ONLY */}
        <div className="hidden md:flex items-center gap-3 text-gray-300 text-sm">
          <i className="fa-solid fa-shield-halved"></i>
          Secured with 256-bit encryption
        </div>

      </div>


      {/* LOGIN SECTION */}
      <div className="
        flex flex-1 flex-col justify-between
        rounded-t-3xl bg-white p-6
        md:w-1/2 md:rounded-none
        md:justify-center md:px-12 lg:px-20 xl:px-28
      ">

        <div className="md:w-full md:max-w-md md:mx-auto">

          {/* WELCOME */}
          <div>
            <h2 className="font-bold text-2xl md:text-3xl">
              Welcome back
            </h2>

            <p className="text-gray-600 mt-2">
              Your money is right where you left it
            </p>
          </div>

          {/* FORM */}
          <div className="mt-4 flex-col flex gap-3">
            {challenge ? (
              <OtpStep challenge={challenge} verifyPath="/auth/login/verify" onChallenge={setChallenge} onDone={done} />
            ) : (
            <form onSubmit={submit}>

              {/* EMAIL */}
              <div className="flex flex-col gap-2">
                <label htmlFor="email" className="font-bold">
                  Email
                </label>

                <input
                  type="email"
                  name="email"
                  id="email"
                  placeholder="alex@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="username"
                  required
                  className="bg-gray-200 border-gray-300 border-2 rounded-xl p-3 md:p-4 w-full outline-none focus:border-purple-500"
                />
              </div>

              {/* PASSWORD */}
              <div className="flex flex-col gap-2 mt-3 relative">

                <label htmlFor="password" className="font-bold text-md">
                  Password
                </label>

                <input
                  type="password"
                  name="password"
                  id="password"
                  placeholder="******"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                  className="bg-gray-200 border-gray-300 border-2 rounded-xl p-3 md:p-4 w-full outline-none focus:border-purple-500"
                />

                <div className="absolute top-0 right-0">
                  <Link
                    href="/forgot-password"
                    className="text-purple-600 text-sm font-bold"
                  >
                    Forgot?
                  </Link>
                </div>

              </div>

              {/* SIGN IN */}
              <div className="flex flex-col items-center gap-2.5 mt-4">

                {error && (
                  <p role="alert" className="w-full rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">{error}</p>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-2xl p-4 w-full border-none text-white font-bold bg-gradient-to-r from-[#405CF5] to-[#7541F5] hover:opacity-90 transition disabled:opacity-60"
                >
                  {busy ? 'Signing in...' : 'Sign in'}
                </button>

                {/* MOBILE SECURITY */}
                <p className="md:hidden text-gray-400 text-sm">
                  <i className="fa-solid fa-lock"></i>
                  {' '}Protected with 256-bit encryption
                </p>

              </div>

              {/* DESKTOP QR LOGIN */}
              <div className="hidden md:flex flex-col gap-4 mt-5">

                <div className="flex items-center gap-3">
                  <div className="h-px bg-gray-200 flex-1"></div>
                  <span className="text-gray-500 text-sm">or</span>
                  <div className="h-px bg-gray-200 flex-1"></div>
                </div>

                <button
                  type="button"
                  className="flex items-center justify-center gap-3 w-full border border-gray-200 rounded-2xl p-4 font-semibold hover:bg-gray-50 transition"
                >
                  <i className="fa-solid fa-qrcode"></i>
                  Sign in with QR code
                </button>

              </div>

            </form>
            )}
          </div>

        </div>

        {/* REGISTER */}
        <div className="flex items-center justify-center text-sm text-gray-600 md:mt-10">
          <p>New to NOVA?</p>

          <Link
            href="/register"
            className="ml-1 border-none text-purple-600 font-bold"
          >
            Create account
          </Link>
        </div>

      </div>

    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense>
      <Login />
    </Suspense>
  )
}
