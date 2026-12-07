package escrow

import (
	"chain"
	"chain/banker"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

var (
	buyer  = testutils.TestAddress("buyer")
	seller = testutils.TestAddress("seller")
	other  = testutils.TestAddress("other")
)

// fund simulates the buyer attaching coins to the call: the coins land in
// the realm's account and are reported by OriginSend.
func fund(cur realm, amount int64) {
	coins := chain.Coins{chain.NewCoin("ugnot", amount)}
	testing.IssueCoins(cur.Address(), coins)
	testing.SetOriginSend(coins)
	testing.SetRealm(testing.NewUserRealm(buyer))
}

func balance(addr address) int64 {
	return banker.NewReadonlyBanker().GetCoins(addr).AmountOf("ugnot")
}

func TestOpenAndRelease(cur realm, t *testing.T) {
	fund(cur, 1_000_000)
	id := Open(cross(cur), seller, 100)

	e, ok := Get(id)
	uassert.True(t, ok)
	uassert.Equal(t, int64(1_000_000), e.Amount)
	uassert.Equal(t, "open", e.State.String())

	before := balance(seller)
	testing.SetRealm(testing.NewUserRealm(buyer))
	Release(cross(cur), id)
	uassert.Equal(t, before+1_000_000, balance(seller))

	e, _ = Get(id)
	uassert.Equal(t, "released", e.State.String())
}

func TestOnlyBuyerReleases(cur realm, t *testing.T) {
	fund(cur, 500)
	id := Open(cross(cur), seller, 100)

	testing.SetRealm(testing.NewUserRealm(seller))
	uassert.AbortsWithMessage(t, cur, "only the buyer can release", func() {
		Release(cross(cur), id)
	})
}

func TestSellerRefund(cur realm, t *testing.T) {
	fund(cur, 700)
	id := Open(cross(cur), seller, 100)

	before := balance(buyer)
	testing.SetRealm(testing.NewUserRealm(seller))
	Refund(cross(cur), id)
	uassert.Equal(t, before+700, balance(buyer))
}

func TestBuyerRefundNeedsDeadline(cur realm, t *testing.T) {
	fund(cur, 900)
	id := Open(cross(cur), seller, 10)

	testing.SetRealm(testing.NewUserRealm(buyer))
	uassert.AbortsWithMessage(t, cur, "the buyer can refund only after the deadline", func() {
		Refund(cross(cur), id)
	})

	testing.SkipHeights(11)
	testing.SetRealm(testing.NewUserRealm(buyer))
	Refund(cross(cur), id)
	e, _ := Get(id)
	uassert.Equal(t, "refunded", e.State.String())
}

func TestStrangerCannotRefund(cur realm, t *testing.T) {
	fund(cur, 100)
	id := Open(cross(cur), seller, 10)

	testing.SetRealm(testing.NewUserRealm(other))
	uassert.AbortsWithMessage(t, cur, "only the buyer or seller can refund", func() {
		Refund(cross(cur), id)
	})
}

func TestOpenRequiresCoins(cur realm, t *testing.T) {
	testing.SetOriginSend(chain.Coins{})
	testing.SetRealm(testing.NewUserRealm(buyer))
	uassert.AbortsWithMessage(t, cur, "send a positive amount of ugnot, and nothing else", func() {
		Open(cross(cur), seller, 10)
	})
}
