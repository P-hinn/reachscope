# ADR 2 · Immutable per-package advisory revisions

Store normalized content addressing each revision by its canonical JSON digest.
An exact reimport is idempotent. Scope a revision series by advisory ID and package.
Aliases link information across publishers but are insufficient to establish identity.
A timestamp only supersedes earlier known revisions of the same pair. Keep undated
and tied records visible. Distinct content at the newest instant requires review,
even when the only difference is provenance. Withdrawal is visible metadata.
A disappeared package stays recorded until evidence for that pair supersedes it.

A sorted, single-transaction build avoids clock and input-order dependencies.
A pre-existing database has its own update history. Compare exported data or the
logical digest for cross-version builds. Never replace an unrelated SQLite file.
