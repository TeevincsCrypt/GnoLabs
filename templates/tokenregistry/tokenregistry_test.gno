package tokenregistry

import (
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

var (
	deployer = testutils.TestAddress("deployer")
	alice    = testutils.TestAddress("alice")
	bob      = testutils.TestAddress("bob")
)

func TestListAndGet(cur realm, t *testing.T) {
	admin = deployer // in unit tests init() has no deploying account
	testing.SetRealm(testing.NewUserRealm(alice))
	List(cross(cur), "GNOT2", "Example Token", 6, "gno.land/r/example/token")

	tok, ok := Get("GNOT2")
	uassert.True(t, ok)
	uassert.Equal(t, "Example Token", tok.Name)
	uassert.Equal(t, alice.String(), tok.Lister.String())
	uassert.False(t, tok.Verified)
}

func TestDuplicateSymbolAborts(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(bob))
	uassert.AbortsWithMessage(t, cur, "symbol already listed: GNOT2", func() {
		List(cross(cur), "GNOT2", "Copycat", 6, "")
	})
}

func TestOnlyAdminVerifies(cur realm, t *testing.T) {
	admin = deployer
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsWithMessage(t, cur, "caller is not the admin", func() {
		SetVerified(cross(cur), "GNOT2", true)
	})

	testing.SetRealm(testing.NewUserRealm(deployer))
	SetVerified(cross(cur), "GNOT2", true)
	tok, _ := Get("GNOT2")
	uassert.True(t, tok.Verified)
}

func TestEditClearsVerification(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(bob))
	uassert.AbortsWithMessage(t, cur, "only the lister can edit GNOT2", func() {
		UpdateName(cross(cur), "GNOT2", "Hijacked")
	})

	testing.SetRealm(testing.NewUserRealm(alice))
	UpdateName(cross(cur), "GNOT2", "Example Token v2")
	tok, _ := Get("GNOT2")
	uassert.Equal(t, "Example Token v2", tok.Name)
	uassert.False(t, tok.Verified)
}

func TestSymbolValidation(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsWithMessage(t, cur, "symbol may only contain A-Z and 0-9", func() {
		List(cross(cur), "bad", "x", 0, "")
	})
}
