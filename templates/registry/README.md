# Simple Registry Realm

A first-come, first-served name registry with per-name ownership.

| Function | Kind | Description |
|---|---|---|
| `Register(cur, name, value)` | crossing (tx) | Claim a free name (3–32 chars, `a-z0-9-`). |
| `Update(cur, name, value)` | crossing (tx) | Owner only. |
| `Transfer(cur, name, newOwner)` | crossing (tx) | Owner only. |
| `Release(cur, name)` | crossing (tx) | Owner only; frees the name. |
| `Resolve(name)` / `Lookup(name)` | query | Read a record (returned by value). |
| `Render(path)` | query | `""` lists names, `"<name>"` shows one record. |

Ownership is derived from `cur.Previous().Address()` behind a
`cur.IsCurrent()` guard, the pattern recommended by the Gno security guide.
