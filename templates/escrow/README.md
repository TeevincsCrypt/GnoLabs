# Escrow Realm

Holds GNOT for a buyer until it is released to the seller or refunded.

| Function | Kind | Description |
|---|---|---|
| `Open(cur, seller, timeoutBlocks) int` | crossing (tx, payable) | Buyer opens an escrow funded by the `ugnot` sent with the call. |
| `Release(cur, id)` | crossing (tx) | Buyer pays the seller. |
| `Refund(cur, id)` | crossing (tx) | Seller any time; buyer after the deadline. |
| `Get(id)` | query | A copy of the escrow. |
| `Render(path)` | query | `""` lists escrows, `"<id>"` shows one. |

Security notes:

- `Open` requires `cur.Previous().IsUserCall()` before trusting
  `unsafe.OriginSend()`, as the Gno security guide recommends for payment
  guards (`IsUser()` would also accept `MsgRun` ephemeral realms).
- State is set to `released`/`refunded` before coins move.
- Only `ugnot` is accepted, and only one coin denomination per call.

Open an escrow from the CLI once deployed (1 GNOT, 1000-block timeout):

```sh
gnokey maketx call -pkgpath "<pkgpath>" -func "Open" \
  -args "<seller-address>" -args "1000" -send "1000000ugnot" \
  -gas-fee 1000000ugnot -gas-wanted 10000000 \
  -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 <key>
```
