package board

import (
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

var (
	mod   = testutils.TestAddress("mod")
	alice = testutils.TestAddress("alice")
	bob   = testutils.TestAddress("bob")
)

func TestPostReplyUpvote(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	id := CreatePost(cross(cur), "Hello Gno", "First post on the board.")

	testing.SetRealm(testing.NewUserRealm(bob))
	AddReply(cross(cur), id, "Welcome!")
	uassert.Equal(t, 1, Upvote(cross(cur), id))

	p, ok := GetPost(id)
	uassert.True(t, ok)
	uassert.Equal(t, 1, p.Votes)
	uassert.Equal(t, 1, p.Replies)

	author, body, ok := GetReply(id, 0)
	uassert.True(t, ok)
	uassert.Equal(t, bob.String(), author.String())
	uassert.Equal(t, "Welcome!", body)

	uassert.True(t, strings.Contains(Render(""), "Hello Gno"))
}

func TestUpvoteOnce(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	id := CreatePost(cross(cur), "Vote", "")
	Upvote(cross(cur), id)
	uassert.AbortsWithMessage(t, cur, "already upvoted", func() {
		Upvote(cross(cur), id)
	})
}

func TestOnlyAuthorDeletes(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	id := CreatePost(cross(cur), "Mine", "")

	testing.SetRealm(testing.NewUserRealm(bob))
	uassert.AbortsWithMessage(t, cur, "only the author can delete a post", func() {
		DeletePost(cross(cur), id)
	})

	testing.SetRealm(testing.NewUserRealm(alice))
	DeletePost(cross(cur), id)
	_, ok := GetPost(id)
	uassert.False(t, ok)
}

func TestModeration(cur realm, t *testing.T) {
	moderator = mod // in unit tests init() has no deploying account
	testing.SetRealm(testing.NewUserRealm(alice))
	id := CreatePost(cross(cur), "Spam", "buy now")

	testing.SetRealm(testing.NewUserRealm(bob))
	uassert.AbortsWithMessage(t, cur, "only the moderator can hide posts", func() {
		SetHidden(cross(cur), id, true)
	})

	testing.SetRealm(testing.NewUserRealm(mod))
	SetHidden(cross(cur), id, true)
	uassert.False(t, strings.Contains(Render(""), "Spam"))

	testing.SetRealm(testing.NewUserRealm(bob))
	uassert.AbortsWithMessage(t, cur, "post is hidden", func() {
		AddReply(cross(cur), id, "hello?")
	})
}

func TestTitleValidation(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(alice))
	uassert.AbortsWithMessage(t, cur, "title must be 1-100 bytes", func() {
		CreatePost(cross(cur), "   ", "")
	})
}
