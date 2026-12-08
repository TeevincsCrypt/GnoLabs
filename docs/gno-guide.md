# Gno project guide

A short guide to the packages GnoStudio builds, written against the Gno
release Onyx runs (v1.8.x). The six templates in `templates/` are working
examples of everything below; each passes `gno lint` and `gno test`.

## A package

```
counter/
├── gnomod.toml        module path and gno version
├── counter.gno        package code
├── counter_test.gno   tests (gno test)
└── README.md          optional; shipped with the package
```

```toml
module = "gno.land/r/gnostudio/counter"
gno = "0.9"
```

- `gno.land/r/…` paths are **realms**: they have state and an address.
- `gno.land/p/…` paths are **pure packages**: reusable code, no state that
  persists across transactions.
- The `package` clause must equal the last path element, or the element
  before a `/vN` suffix (`gno.land/r/me/app/v2` → `package app`). Onyx rejects
  a mismatch.
- On-chain packages may only contain `.gno`, `.toml`, `.md` and `LICENSE`
  files. GnoStudio ignores other files when building and deploying.

## Crossing functions

A function that changes realm state from outside takes `cur realm` as its
first parameter. Callers cross into it; inside, `cur` describes the current
realm and `cur.Previous()` the caller:

```go
func Increment(cur realm) int {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	count++
	chain.Emit("CounterChanged", "value", strconv.Itoa(count))
	return count
}
```

- Identify the caller with `cur.Previous().Address()`. Do not use
  `unsafe.OriginCaller()` for authorization: in a crossing function it names
  whoever signed the transaction, not the realm or user that called you.
  GnoStudio's analyzer flags this (rule GS001).
- `cur` is a fixed binding: do not reassign it or take its address.
- Read-only functions (`Render`, getters) do not cross and must not mutate
  state.
- `init(cur realm)` runs once, at deployment (on Onyx, when the package is
  enabled).

## State

Package-level variables persist between transactions. Prefer
`gno.land/p/nt/avl/v0` trees over maps for collections that grow:
they are deterministic and paginate.

```go
import "gno.land/p/nt/avl/v0"

var messages = avl.NewTree() // address -> *Message
```

Do not return pointers, maps or slices that alias internal state from
exported functions; return copies or values (analyzer rule GS003).

## Coins

Coins sent with a call (`-send` in gnokey, `send` in a message) are read with
`unsafe.OriginSend()` (`chain/runtime/unsafe`) and only reach the realm on a
direct user call, so guard payment functions with
`cur.Previous().IsUserCall()`. Pay out with a realm banker:

```go
bnk := banker.NewBanker(banker.BankerTypeRealmSend, cur)
bnk.SendCoins(cur.Address(), to, chain.Coins{chain.NewCoin("ugnot", amount)})
```

See `templates/escrow` for a complete example, with tests that use
`testing.IssueCoins` and `testing.SetOriginSend`.

## Render

`func Render(path string) string` returns Markdown. gnoweb shows it at the
realm's URL and GnoLens shows it in the Render tab; the part of the URL after
`:` is passed as `path`.

## Tests

Tests that call crossing functions take the test's realm as their first
parameter and cross with `cross(cur)`:

```go
func TestPostReplyUpvote(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice)) // alice is the caller
	id := CreatePost(cross(cur), "Hello Gno", "First post on the board.")

	testing.SetRealm(testing.NewUserRealm(bob))
	uassert.Equal(t, 1, Upvote(cross(cur), id))
}
```

- `testutils.TestAddress("alice")` (`gno.land/p/nt/testutils/v0`) makes a
  deterministic address.
- A panic inside a crossing call aborts the call across the realm boundary
  and cannot be recovered; assert it with
  `uassert.AbortsWithMessage(t, cur, "message", func() { Decrement(cross(cur)) })`.
- Read-only functions are called directly and need no `cur`.
- `gno test -v` prints gas per test; GnoStudio shows it in the Tests panel.

## Imports

Use the paths the target chain carries. On Onyx and mainnet the standard
library realms are `chain`, `chain/runtime`, `chain/banker` and
`chain/runtime/unsafe`, and the common packages live under `gno.land/p/nt/…/v0`
(`avl`, `ufmt`, `uassert`, `testutils`, `ownable`, `seqid`, …). Sub-packages
carry the version at the leaf: `gno.land/p/nt/avl/rotree/v0`. Code written
for older testnets (pearl, test5) often uses paths such as `p/demo/…` that do
not exist on Onyx; `gno lint` reports them as unresolved.

## Security checklist

The Security page runs 13 static rules derived from the Gno security guide
(`docs/resources/gno-security-guide.md` in gnolang/gno). They are a review
aid: they can miss problems and can flag safe code. Before deploying anything
that holds value, also ask:

- Who can call each crossing function, and how is the caller identified?
- Can any exported function hand out a reference to internal state?
- Are coins received only through guarded functions, and can every coin the
  realm holds be paid out?
- Are loops over user-controlled collections bounded?
- What happens at the boundaries: zero, empty input, the same address twice?
