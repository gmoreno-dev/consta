export function Logo({ height }: { height: number }) {
  return <img src="/logo.svg" alt="consta" width={Math.round((height * 3223) / 794)} height={height} />
}
