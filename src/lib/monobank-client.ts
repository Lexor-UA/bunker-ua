export function buildPersonalizedJarUrl(
  baseJarUrl: string,
  nickname?: string | null,
  amountUah = 100
): string {
  const params = new URLSearchParams();
  if (amountUah > 0) {
    params.set('a', String(Math.round(amountUah)));
  }
  if (nickname && nickname.trim()) {
    params.set('t', `BUNKER ${nickname.trim()}`);
  } else {
    params.set('t', 'BUNKER ZSU');
  }
  return `${baseJarUrl}?${params.toString()}`;
}
