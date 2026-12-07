// Package escrow holds GNOT for a buyer until the buyer releases it to a
// seller, or it is refunded.
//
// Flow:
//  1. The buyer calls Open with ugnot attached (-send), naming the seller and
//     a timeout in blocks. The realm holds the coins.
//  2. The buyer calls Release to pay the seller, or
//  3. The seller calls Refund at any time, or the buyer calls Refund once the
//     timeout has passed.
package escrow

import (
	"chain"
	"chain/banker"
	"chain/runtime"
	"chain/runtime/unsafe"
	"strconv"
	"strings"

	"gno.land/p/nt/avl/v0"
	"gno.land/p/nt/ufmt/v0"
)

const denom = "ugnot"

// State of an escrow.
type State int

const (
	StateOpen State = iota
	StateReleased
	StateRefunded
)

func (s State) String() string {
	switch s {
	case StateOpen:
		return "open"
	case StateReleased:
		return "released"
	case StateRefunded:
		return "refunded"
	}
	return "unknown"
}

// Escrow is a single deal. Getters return it by value.
type Escrow struct {
	ID       int
	Buyer    address
	Seller   address
	Amount   int64
	Deadline int64 // block height after which the buyer may refund
	State    State
}

var (
	escrows = avl.NewTree() // zero-padded id -> *Escrow
	nextID  = 1
)

// Open creates an escrow funded by the ugnot sent with this call.
func Open(cur realm, seller address, timeoutBlocks int64) int {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	// Payment guard: only a direct user MsgCall may fund an escrow, so the
	// origin-send envelope really reached this realm (see the Gno security
	// guide, "IsUser() for payment guards").
	if !cur.Previous().IsUserCall() {
		panic("escrows must be opened with a direct user call")
	}
	buyer := cur.Previous().Address()
	if !seller.IsValid() {
		panic("invalid seller address")
	}
	if seller == buyer {
		panic("buyer and seller must differ")
	}
	if timeoutBlocks <= 0 {
		panic("timeout must be positive")
	}

	sent := unsafe.OriginSend()
	if len(sent) != 1 || sent[0].Denom != denom || sent[0].Amount <= 0 {
		panic("send a positive amount of ugnot, and nothing else")
	}

	id := nextID
	nextID++
	escrows.Set(key(id), &Escrow{
		ID:       id,
		Buyer:    buyer,
		Seller:   seller,
		Amount:   sent[0].Amount,
		Deadline: runtime.ChainHeight() + timeoutBlocks,
		State:    StateOpen,
	})
	chain.Emit("EscrowOpened", "id", strconv.Itoa(id), "buyer", buyer.String(), "seller", seller.String())
	return id
}

// Release pays the seller. Buyer only.
func Release(cur realm, id int) {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	e := mustOpen(id)
	if cur.Previous().Address() != e.Buyer {
		panic("only the buyer can release")
	}
	// Update state before moving coins.
	e.State = StateReleased
	pay(cur, e.Seller, e.Amount)
	chain.Emit("EscrowReleased", "id", strconv.Itoa(id))
}

// Refund returns the coins to the buyer. The seller may refund at any time;
// the buyer only after the deadline.
func Refund(cur realm, id int) {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	e := mustOpen(id)
	caller := cur.Previous().Address()
	switch {
	case caller == e.Seller:
	case caller == e.Buyer && runtime.ChainHeight() > e.Deadline:
	case caller == e.Buyer:
		panic("the buyer can refund only after the deadline")
	default:
		panic("only the buyer or seller can refund")
	}
	e.State = StateRefunded
	pay(cur, e.Buyer, e.Amount)
	chain.Emit("EscrowRefunded", "id", strconv.Itoa(id))
}

// Get returns a copy of an escrow.
func Get(id int) (Escrow, bool) {
	v := escrows.Get(key(id))
	if v == nil {
		return Escrow{}, false
	}
	return *v.(*Escrow), true
}

// Render lists escrows, or shows one at path "<id>".
func Render(path string) string {
	if path != "" {
		id, err := strconv.Atoi(path)
		if err != nil {
			return "# Invalid id\n"
		}
		e, ok := Get(id)
		if !ok {
			return "# Not found\n"
		}
		return ufmt.Sprintf("# Escrow #%d\n\n- Buyer: %s\n- Seller: %s\n- Amount: %d%s\n- Deadline: block %d\n- State: **%s**\n",
			e.ID, e.Buyer.String(), e.Seller.String(), e.Amount, denom, e.Deadline, e.State.String())
	}
	var b strings.Builder
	b.WriteString("# Escrow\n\n")
	if escrows.Size() == 0 {
		b.WriteString("_No escrows yet._\n")
		return b.String()
	}
	b.WriteString("| # | Amount | State | Deadline |\n|---|---|---|---|\n")
	// Newest 50 escrows, so the page stays cheap to render.
	escrows.ReverseIterateByOffset(0, 50, func(_ string, v any) bool {
		e := v.(*Escrow)
		b.WriteString(ufmt.Sprintf("| [%d](:%d) | %d%s | %s | %d |\n", e.ID, e.ID, e.Amount, denom, e.State.String(), e.Deadline))
		return false
	})
	return b.String()
}

func pay(cur realm, to address, amount int64) {
	bnk := banker.NewBanker(banker.BankerTypeRealmSend, cur)
	bnk.SendCoins(cur.Address(), to, chain.Coins{chain.NewCoin(denom, amount)})
}

func mustOpen(id int) *Escrow {
	v := escrows.Get(key(id))
	if v == nil {
		panic("unknown escrow: " + strconv.Itoa(id))
	}
	e := v.(*Escrow)
	if e.State != StateOpen {
		panic("escrow is " + e.State.String())
	}
	return e
}

func key(id int) string {
	return ufmt.Sprintf("%010d", id)
}
