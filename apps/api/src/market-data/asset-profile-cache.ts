/**
 * Asset profile cache: the one place that fetches a profile from a provider and
 * stores it in `asset_profile`.
 *
 * It used to live inside the asset route, which meant a profile existed only
 * for symbols whose asset page someone had opened. Every other reader —
 * diversification above all — reads this table and got nothing, so a freshly
 * imported book showed `Unknown` for sector, country and region until the owner
 * had visited each holding's page one at a time. Nothing said so.
 * `backfillProfiles` is the other half of the fix: the paths that introduce
 * held symbols call it, so the data is there before anyone looks.
 */
import { eq, inArray } from "drizzle-orm";
import { Decimal, Money } from "@sage/core";
import type {
  IMarketDataProvider,
  AssetProfile,
  AssetType,
  FundProfile,
  FundHolding,
  SectorWeight,
} from "@sage/provider-interface";
import type { Database } from "../db/client";
import { instrument, assetProfile } from "../db/schema";

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

/** Rebuild a FundProfile from cached asset_profile columns, or null for non-funds. */
function fundFromCache(c: {
  fundExpenseRatio: string | null;
  fundTotalAssets: string | null;
  fundFamily: string | null;
  fundCategory: string | null;
  fundLegalType: string | null;
  fundHoldings: FundHolding[] | null;
  fundSectorWeightings: SectorWeight[] | null;
}): FundProfile | null {
  const hasFund =
    c.fundFamily != null ||
    c.fundExpenseRatio != null ||
    c.fundLegalType != null ||
    c.fundCategory != null ||
    c.fundTotalAssets != null ||
    (c.fundHoldings?.length ?? 0) > 0;
  if (!hasFund) return null;
  return {
    expenseRatio: c.fundExpenseRatio ? new Decimal(c.fundExpenseRatio) : null,
    totalAssets: c.fundTotalAssets ? new Decimal(c.fundTotalAssets) : null,
    family: c.fundFamily,
    category: c.fundCategory,
    legalType: c.fundLegalType,
    holdings: c.fundHoldings ?? [],
    sectorWeightings: c.fundSectorWeightings ?? [],
  };
}

type AssetProfileRow = typeof assetProfile.$inferSelect;

/** A stored `asset_profile` row as the provider interface's AssetProfile. */
function profileFromRow(row: AssetProfileRow): AssetProfile {
  return {
    symbol: row.symbol,
    name: row.name,
    exchange: row.exchange,
    currency: row.currency,
    assetType: row.assetType as AssetType,
    sector: row.sector,
    industry: row.industry,
    marketCap: row.marketCap ? new Decimal(row.marketCap) : null,
    peRatio: row.peRatio ? new Decimal(row.peRatio) : null,
    beta: row.beta ? new Decimal(row.beta) : null,
    fiftyTwoWeekHigh: row.fiftyTwoWeekHigh ? Money.of(row.fiftyTwoWeekHigh, row.currency) : null,
    fiftyTwoWeekLow: row.fiftyTwoWeekLow ? Money.of(row.fiftyTwoWeekLow, row.currency) : null,
    dividendYield: row.dividendYield ? new Decimal(row.dividendYield) : null,
    payoutRatio: row.payoutRatio ? new Decimal(row.payoutRatio) : null,
    trailingAnnualDividend: row.trailingAnnualDividend
      ? Money.of(row.trailingAnnualDividend, row.currency)
      : null,
    website: row.website,
    description: row.description,
    ceo: row.ceo,
    fullTimeEmployees: row.fullTimeEmployees,
    ipoDate: row.ipoDate,
    country: row.country ?? null,
    countryIso: row.countryIso ?? null,
    fund: fundFromCache(row),
  };
}

/** The stored profile for `symbol` whatever its age, or null when none is
 *  stored. Never asks a provider: the public demo serves from this alone. */
export async function readStoredProfile(
  db: Database,
  symbol: string,
): Promise<AssetProfile | null> {
  const [row] = await db.select().from(assetProfile).where(eq(assetProfile.symbol, symbol));
  return row ? profileFromRow(row) : null;
}

export async function getCachedOrFetchProfile(
  db: Database,
  provider: IMarketDataProvider,
  symbol: string,
  /** Ask the provider even when the stored profile is fresh. */
  opts: { refresh?: boolean } = {},
): Promise<AssetProfile> {
  const [cached] = await db.select().from(assetProfile).where(eq(assetProfile.symbol, symbol));

  if (!opts.refresh && cached && Date.now() - cached.fetchedAt.getTime() < CACHE_TTL_MS) {
    return profileFromRow(cached);
  }

  const profile = await provider.getAssetProfile(symbol);

  // Ensure the instrument row exists (asset_profile has a FK to instrument.symbol).
  // Non-held symbols won't be in the instrument table yet.
  //
  // On conflict, upgrade a PLACEHOLDER name. A CSV without a name column
  // imports every row with the ticker as its name, and this fetch is the only
  // thing that ever learns better — `onConflictDoNothing` threw that away, so
  // holdings lists read "ABBV / ABBV" for good. The guard is deliberately
  // narrow: only a name equal to the symbol is a placeholder. Any other name
  // may have been set on purpose, and a provider does not get to overwrite it.
  await db
    .insert(instrument)
    .values({
      symbol: profile.symbol,
      name: profile.name,
      exchange: profile.exchange,
      currency: profile.currency,
      assetType: profile.assetType,
    })
    .onConflictDoUpdate({
      target: instrument.symbol,
      set: { name: profile.name },
      where: eq(instrument.name, instrument.symbol),
    });

  const row = {
    symbol: profile.symbol,
    name: profile.name,
    exchange: profile.exchange,
    currency: profile.currency,
    assetType: profile.assetType,
    sector: profile.sector,
    industry: profile.industry,
    marketCap: profile.marketCap?.toFixed() ?? null,
    peRatio: profile.peRatio?.toFixed() ?? null,
    beta: profile.beta?.toFixed() ?? null,
    fiftyTwoWeekHigh: profile.fiftyTwoWeekHigh?.toDecimal().toFixed() ?? null,
    fiftyTwoWeekLow: profile.fiftyTwoWeekLow?.toDecimal().toFixed() ?? null,
    dividendYield: profile.dividendYield?.toFixed() ?? null,
    payoutRatio: profile.payoutRatio?.toFixed() ?? null,
    trailingAnnualDividend: profile.trailingAnnualDividend?.toDecimal().toFixed() ?? null,
    website: profile.website,
    description: profile.description,
    ceo: profile.ceo,
    fullTimeEmployees: profile.fullTimeEmployees,
    ipoDate: profile.ipoDate,
    country: profile.country ?? null,
    countryIso: profile.countryIso ?? null,
    fundExpenseRatio: profile.fund?.expenseRatio?.toFixed() ?? null,
    fundTotalAssets: profile.fund?.totalAssets?.toFixed() ?? null,
    fundFamily: profile.fund?.family ?? null,
    fundCategory: profile.fund?.category ?? null,
    fundLegalType: profile.fund?.legalType ?? null,
    fundHoldings: profile.fund?.holdings ?? null,
    fundSectorWeightings: profile.fund?.sectorWeightings ?? null,
    fetchedAt: new Date(),
  };

  await db
    .insert(assetProfile)
    .values(row)
    .onConflictDoUpdate({ target: assetProfile.symbol, set: row });

  return profile;
}

/**
 * Populate `asset_profile` for symbols that have no fresh entry, one at a time.
 *
 * Best-effort by design: it is called for its side effect on a table every
 * other view reads, never for a value, and a provider that is down or rate
 * limiting must not fail the import or the transaction that triggered it. Each
 * symbol is caught on its own so one bad ticker cannot strand the rest.
 *
 * Sequential on purpose. The provider is an unofficial, unkeyed endpoint; a
 * hundred-row import firing a hundred parallel profile requests is exactly the
 * shape of traffic that gets an IP throttled, and nothing here is on a path
 * anyone is waiting for.
 */
export async function backfillProfiles(
  db: Database,
  provider: IMarketDataProvider,
  symbols: readonly string[],
  opts: { refresh?: boolean } = {},
): Promise<{ fetched: number; failed: number }> {
  let fetched = 0;
  let failed = 0;
  for (const symbol of symbols) {
    try {
      await getCachedOrFetchProfile(db, provider, symbol, opts);
      fetched += 1;
    } catch {
      failed += 1;
    }
  }
  return { fetched, failed };
}

/** How old a held symbol's profile may get before a read asks for it again.
 *  Sector and country barely move, so a week, not the 24h read cache: a
 *  background pass that re-fetched a whole book daily would spend a keyed
 *  provider's quota on data that has not changed. */
export const PROFILE_REFRESH_MS = 7 * 24 * 60 * 60 * 1000;

/** How long a symbol is left alone after any attempt, successful or not. Every
 *  page load that reads profiles calls the refresh, and a ticker the provider
 *  does not know must not be asked about on each of them. */
const ATTEMPT_COOLDOWN_MS = 6 * 60 * 60 * 1000;

/** In-memory, like the price refreshers' attempt maps: a restart costs at most
 *  one extra request per symbol. */
const lastProfileAttempt = new Map<string, number>();

export function resetProfileAttemptsForTests(): void {
  lastProfileAttempt.clear();
}

/** Background refreshes still running, so a test can wait for the write it
 *  asserts on instead of sleeping. */
const inFlightProfileRefreshes = new Set<Promise<void>>();

export async function drainProfileRefreshesForTests(): Promise<void> {
  while (inFlightProfileRefreshes.size > 0) {
    await Promise.allSettled([...inFlightProfileRefreshes]);
  }
}

/** Fire-and-forget {@link refreshHeldProfiles} for a read path: never awaited,
 *  never throws into the request that started it. */
export function refreshHeldProfilesInBackground(
  db: Database,
  provider: IMarketDataProvider,
  symbols: readonly string[],
): void {
  const p = refreshHeldProfiles(db, provider, symbols).catch((err: unknown) => {
    console.warn("profile refresh failed:", err instanceof Error ? err.message : err);
  });
  inFlightProfileRefreshes.add(p);
  void p.finally(() => inFlightProfileRefreshes.delete(p));
}

/**
 * Fetch profiles for held symbols that have none, or one older than
 * {@link PROFILE_REFRESH_MS}.
 *
 * `backfillProfiles` at import time is a single chance. A throttled request, a
 * book imported before backfill existed, or a row written before the
 * country-code fix all stayed wrong for good, because nothing but opening an
 * asset page ever fetched a profile again — so a large share of a book read
 * "Unknown" on Diversification. Readers call this fire-and-forget; the next
 * load shows the result.
 */
export async function refreshHeldProfiles(
  db: Database,
  provider: IMarketDataProvider,
  symbols: readonly string[],
): Promise<void> {
  if (symbols.length === 0) return;
  const now = Date.now();
  const rows = await db
    .select({ symbol: assetProfile.symbol, fetchedAt: assetProfile.fetchedAt })
    .from(assetProfile)
    .where(inArray(assetProfile.symbol, [...symbols]));
  const fetchedAt = new Map(rows.map((r) => [r.symbol, r.fetchedAt.getTime()]));

  const due = symbols.filter((symbol) => {
    const at = fetchedAt.get(symbol);
    if (at !== undefined && now - at < PROFILE_REFRESH_MS) return false;
    const attempted = lastProfileAttempt.get(symbol);
    return attempted === undefined || now - attempted >= ATTEMPT_COOLDOWN_MS;
  });
  for (const symbol of due) lastProfileAttempt.set(symbol, now);

  await backfillProfiles(db, provider, due);
}
