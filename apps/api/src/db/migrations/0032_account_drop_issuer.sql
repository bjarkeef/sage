-- Reverses 0028. better-auth 1.7.0 through 1.7.2 required an `issuer` column on
-- `account` and a unique index on (issuer, account_id); 1.7.3 dropped both and
-- keys accounts by (provider_id, account_id) again, as in 1.6. A NOT NULL
-- column the library never writes makes every insert into the table fail, so
-- on 1.7.3+ sign-up is broken until this runs. 1.7.7 is the floor because of
-- two account-takeover advisories, so the two land together.
--
-- The column held only `local:credential` on stock Sage (see 0028), which is
-- derivable from provider_id, so dropping it loses nothing. better-auth's
-- upgrade guide asks for a duplicate check on (provider_id, account_id) first;
-- for credential rows account_id is the user id, and 0028's unique index has
-- held (issuer, account_id) unique since, so there are none to find.
--
-- Drop the index before the column, as the guide orders it.
ALTER TABLE "account" DROP CONSTRAINT "account_issuer_account_id";--> statement-breakpoint
ALTER TABLE "account" DROP COLUMN "issuer";
