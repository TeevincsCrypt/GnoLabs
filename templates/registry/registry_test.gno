package registry

import (
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

var (
	alice = testutils.TestAddress("alice")
	bob   = testutils.TestAddress("bob")
)

func TestRegisterAndResolve(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	Register(cross(cur), "alice-site", "https://alice.example")

	v, ok := Resolve("alice-site")
	uassert.True(t, ok)
	uassert.Equal(t, "https://alice.example", v)

	rec, ok := Lookup("alice-site")
	uassert.True(t, ok)
	uassert.Equal(t, alice.String(), rec.Owner.String())
}

func TestOnlyOwnerCanUpdate(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(bob))
	uassert.AbortsWithMessage(t, cur, "caller does not own alice-site", func() {
		Update(cross(cur), "alice-site", "https://evil.example")
	})

	testing.SetRealm(testing.NewUserRealm(alice))
	Update(cross(cur), "alice-site", "https://alice.example/v2")
	v, _ := Resolve("alice-site")
	uassert.Equal(t, "https://alice.example/v2", v)
}

func TestTransferAndRelease(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	Transfer(cross(cur), "alice-site", bob)

	testing.SetRealm(testing.NewUserRealm(bob))
	Release(cross(cur), "alice-site")
	_, ok := Resolve("alice-site")
	uassert.False(t, ok)
}

func TestNameValidation(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsWithMessage(t, cur, "name may only contain a-z, 0-9 and '-'", func() {
		Register(cross(cur), "Bad_Name", "x")
	})
	uassert.AbortsWithMessage(t, cur, "name must be 3-32 characters", func() {
		Register(cross(cur), "ab", "x")
	})
}
