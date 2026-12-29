export type Account = { name: string; email: string }

/** Its message is written for the person and can go straight to the screen. */
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function api<T = void>(method: string, path: string, body?: object): Promise<T> {
  let response: Response
  try {
    response = await fetch('/api' + path, {
      method,
      headers: body && { 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    })
  } catch {
    throw new ApiError(0, 'Não deu pra falar com a Consta. Confere sua internet e tenta de novo.')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const known = typeof data?.detail === 'string'
    throw new ApiError(response.status, known ? data.detail : 'A Consta tá com um problema. Tenta de novo daqui a pouco.')
  }
  return data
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
