import { Decimal } from "@sage/core";

interface Valued {
  marketValue: { amount: string; currency: string } | null;
}

/**
 * Each position's share of the book's market value, as a fraction (0.25 =
 * 25%), for get_holdings. The web app works weights out on the client, so the
 * view carries none; an agent should not have to.
 *
 * A weight is null when it would be a guess: the position has no price, or the
 * book's market values are not all in one currency (no FX rate to bring them
 * together), where a share of the whole cannot be stated.
 */
export function withWeights<T extends Valued>(positions: T[]): (T & { weight: number | null })[] {
  const valued = positions.filter((p) => p.marketValue != null);
  const currencies = new Set(valued.map((p) => p.marketValue!.currency));
  const total =
    currencies.size === 1
      ? valued.reduce((sum, p) => sum.plus(new Decimal(p.marketValue!.amount)), new Decimal(0))
      : null;
  return positions.map((p) => ({
    ...p,
    weight:
      total && p.marketValue && !total.isZero()
        ? Number(new Decimal(p.marketValue.amount).dividedBy(total).toFixed(6))
        : null,
  }));
}
