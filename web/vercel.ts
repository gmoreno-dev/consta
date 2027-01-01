// What Vercel does with each address. docs/subir.md says where the two variables come from.
const { API_URL, ORIGIN_SECRET, VERCEL } = process.env
if (VERCEL && !(API_URL && ORIGIN_SECRET))
  throw new Error('Faltam API_URL e ORIGIN_SECRET nas variáveis da Vercel. O passo a passo está em docs/subir.md')

/** Each one is an .html file, besides the home page and the one for what does not exist. */
export const PAGES = ['app', 'cadastro', 'entrar', 'senha', 'termos']

export const SECURITY = {
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
}

export const config = {
  routes: [
    { src: '/(.*)', headers: SECURITY, continue: true },
    { src: '/assets/(.*)', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
    {
      // One domain for the site and the API, so the login cookie just works. The secret proves to the API that it was us.
      src: '/api/(.*)',
      dest: `${API_URL?.replace(/\/$/, '')}/$1`,
      transforms: [{ type: 'request.headers', op: 'set', target: { key: 'x-origin-secret' }, args: '$ORIGIN_SECRET', env: ['ORIGIN_SECRET'] }],
    },
    { src: `/(${PAGES.join('|')})\\.html`, status: 308, headers: { Location: '/$1' } },
    { handle: 'filesystem' },
    { src: `/(${PAGES.join('|')})`, dest: '/$1.html' },
    { src: '/(.*)', status: 404, dest: '/404.html' },
  ],
}
