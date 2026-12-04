type Coins = { cp: number; sp: number; ep: number; gp: number; pp: number }
type Denom = keyof Coins

// BREAK_RATES.gp.sp is how many sp one gp breaks into
const BREAK_RATES: Partial<Record<Denom, Partial<Record<Denom, number>>>> = {
  sp: { cp: 10 },
  ep: { cp: 50, sp: 5 },
  gp: { cp: 100, sp: 10, ep: 2 },
  pp: { cp: 1000, sp: 100, ep: 20, gp: 10 },
}

const DENOM_ORDER: Denom[] = ["cp", "sp", "ep", "gp", "pp"]

export function cascadeDecrement(coins: Coins, denom: Denom): Coins | null {
  if (coins[denom] > 0) {
    return { ...coins, [denom]: coins[denom] - 1 }
  }

  const denomIndex = DENOM_ORDER.indexOf(denom)
  for (let i = denomIndex + 1; i < DENOM_ORDER.length; i++) {
    const source = DENOM_ORDER[i]
    if (coins[source] > 0) {
      const rate = BREAK_RATES[source]?.[denom] ?? 0
      if (rate > 0) {
        return { ...coins, [source]: coins[source] - 1, [denom]: rate - 1 }
      }
    }
  }

  return null
}
