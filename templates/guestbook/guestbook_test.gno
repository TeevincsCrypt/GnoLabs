package guestbook

import (
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

var (
	alice = testutils.TestAddress("alice")
	bob   = testutils.TestAddress("bob")
)

func TestSign(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	id := Sign(cross(cur), "  hello from alice  ")
	uassert.Equal(t, 1, id)
	uassert.True(t, HasSigned(alice))

	author, msg, _, ok := GetEntry(1)
	uassert.True(t, ok)
	uassert.Equal(t, alice.String(), author.String())
	uassert.Equal(t, "hello from alice", msg)

	testing.SetRealm(testing.NewUserRealm(bob))
	uassert.Equal(t, 2, Sign(cross(cur), "hi from bob"))
	uassert.Equal(t, 2, Count())

	out := Render("")
	uassert.True(t, strings.Contains(out, "hi from bob"))
}

func TestSignTwiceAborts(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsWithMessage(t, cur, "this address already signed the guestbook", func() {
		Sign(cross(cur), "again")
	})
}

func TestEmptyMessageAborts(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(testutils.TestAddress("carol")))
	uassert.AbortsWithMessage(t, cur, "message cannot be empty", func() {
		Sign(cross(cur), "   ")
	})
}
