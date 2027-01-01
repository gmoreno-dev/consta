import { useEffect, useState, useSyncExternalStore } from 'react'

/** Its message is written for the person and can go straight to the screen. */
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// The free server sleeps without visits, and takes up to a minute to wake up.
const PATIENCE = 75_000
let slow = 0
const listeners = new Set<() => void>()
function count(change: number) {
  slow += change
  for (const listen of listeners) listen()
}
/** True while something takes longer than a server that is awake. */
export const useSlow = () =>
  useSyncExternalStore(
    (listen) => {
      listeners.add(listen)
      return () => listeners.delete(listen)
    },
    () => slow > 0,
    () => false,
  )

export async function api<T = void>(method: string, path: string, body?: object): Promise<T> {
  const giveUp = Date.now() + PATIENCE
  let late = false
  const timer = setTimeout(() => ((late = true), count(1)), 4000)
  try {
    for (;;) {
      let response: Response
      try {
        response = await fetch('/api' + path, {
          method,
          headers: body && { 'content-type': 'application/json' },
          body: body && JSON.stringify(body),
          signal: AbortSignal.timeout(Math.max(giveUp - Date.now(), 1)),
        })
      } catch {
        throw new ApiError(0, 'Não deu pra falar com a Consta. Confere sua internet e tenta de novo.')
      }
      const data = await response.json().catch(() => null)
      if (response.ok) return data
      if (typeof data?.detail === 'string') throw new ApiError(response.status, data.detail)
      // Not an answer of ours: whoever is in front of the server says that it is still waking up, so nothing was done yet.
      if (![502, 503].includes(response.status) || Date.now() + 3000 > giveUp) {
        throw new ApiError(response.status, 'A Consta tá com um problema. Tenta de novo daqui a pouco.')
      }
      await new Promise((wait) => setTimeout(wait, 3000))
    }
  } finally {
    clearTimeout(timer)
    if (late) count(-1)
  }
}

type Server = { google: boolean; mail: boolean }
let asked: Promise<Server | undefined> | undefined
/** Wakes the server up, and says which of its optional parts are on. */
export const server = () => (asked ??= api<Server>('GET', '/health').catch(() => undefined))

/** Shows it until the server says that it is off. */
export function useServer(part: keyof Server) {
  const [on, setOn] = useState(true)
  useEffect(() => void server().then((parts) => setOn(parts?.[part] ?? true)), [])
  return on
}

// The login cookie is hidden from JavaScript, so this only remembers that it is worth asking the API.
// Some browsers block storage: then the person just logs in again.
const KEY = 'consta.logged-in'
export function rememberLogin(yes: boolean) {
  try {
    if (yes) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch {}
}
export function mayBeLoggedIn() {
  try {
    return localStorage.getItem(KEY) !== null
  } catch {
    return false
  }
}
