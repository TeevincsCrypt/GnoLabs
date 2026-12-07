# Token Registry Realm

A directory of token metadata with two roles:

- **Lister** — whoever listed a symbol; can edit its display name (which
  clears the verified flag).
- **Admin** — the account that deployed the realm (captured in
  `init(cur realm)` from `cur.Previous()`); can verify listings and transfer
  the admin role.

| Function | Kind | Description |
|---|---|---|
| `List(cur, symbol, name, decimals, pkgPath)` | crossing (tx) | Add a listing. |
| `UpdateName(cur, symbol, name)` | crossing (tx) | Lister only. |
| `SetVerified(cur, symbol, verified)` | crossing (tx) | Admin only. |
| `TransferAdmin(cur, newAdmin)` | crossing (tx) | Admin only. |
| `Get(symbol)` / `Admin()` | query | Read state (by value). |
| `Render(path)` | query | Table of tokens, or one token. |

This registry stores metadata only; it does not hold or move tokens.
