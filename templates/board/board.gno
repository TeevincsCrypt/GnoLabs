// Package board is a small community board: posts, replies and upvotes.
//
// Anyone can post, reply and upvote (once per post). Authors can delete their
// own posts. The moderator (the deployer, captured in init) can hide posts and
// appoint a new moderator.
package board

import (
	"chain"
	"chain/runtime"
	"strconv"
	"strings"

	"gno.land/p/nt/avl/v0"
	"gno.land/p/nt/ufmt/v0"
)

const (
	maxTitleLen = 100
	maxBodyLen  = 2000
	maxReplies  = 200
)

// Reply to a post.
type Reply struct {
	Author address
	Body   string
	Height int64
}

// Post on the board.
type Post struct {
	ID      int
	Author  address
	Title   string
	Body    string
	Height  int64
	Hidden  bool
	replies []Reply
	voters  *avl.Tree // address -> true
}

// PostView is the read-only copy returned to callers.
type PostView struct {
	ID      int
	Author  address
	Title   string
	Body    string
	Height  int64
	Votes   int
	Replies int
	Hidden  bool
}

var (
	moderator address
	posts     = avl.NewTree() // zero-padded id -> *Post
	nextID    = 1
)

func init(cur realm) {
	moderator = cur.Previous().Address()
}

// CreatePost publishes a post and returns its id.
func CreatePost(cur realm, title, body string) int {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	title = strings.TrimSpace(title)
	body = strings.TrimSpace(body)
	if title == "" || len(title) > maxTitleLen {
		panic(ufmt.Sprintf("title must be 1-%d bytes", maxTitleLen))
	}
	if len(body) > maxBodyLen {
		panic(ufmt.Sprintf("body must be at most %d bytes", maxBodyLen))
	}
	id := nextID
	nextID++
	author := cur.Previous().Address()
	posts.Set(key(id), &Post{
		ID:     id,
		Author: author,
		Title:  title,
		Body:   body,
		Height: runtime.ChainHeight(),
		voters: avl.NewTree(),
	})
	chain.Emit("PostCreated", "id", strconv.Itoa(id), "author", author.String())
	return id
}

// AddReply appends a reply to a visible post.
func AddReply(cur realm, postID int, body string) {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	p := mustVisible(postID)
	body = strings.TrimSpace(body)
	if body == "" || len(body) > maxBodyLen {
		panic(ufmt.Sprintf("reply must be 1-%d bytes", maxBodyLen))
	}
	if len(p.replies) >= maxReplies {
		panic("reply limit reached for this post")
	}
	p.replies = append(p.replies, Reply{Author: cur.Previous().Address(), Body: body, Height: runtime.ChainHeight()})
	chain.Emit("ReplyAdded", "post", strconv.Itoa(postID))
}

// Upvote records one vote per address per post.
func Upvote(cur realm, postID int) int {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	p := mustVisible(postID)
	voter := cur.Previous().Address().String()
	if p.voters.Has(voter) {
		panic("already upvoted")
	}
	p.voters.Set(voter, true)
	return p.voters.Size()
}

// DeletePost removes a post. Author only.
func DeletePost(cur realm, postID int) {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	p := mustGet(postID)
	if p.Author != cur.Previous().Address() {
		panic("only the author can delete a post")
	}
	posts.Remove(key(postID))
	chain.Emit("PostDeleted", "id", strconv.Itoa(postID))
}

// SetHidden hides or unhides a post. Moderator only.
func SetHidden(cur realm, postID int, hidden bool) {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	if cur.Previous().Address() != moderator {
		panic("only the moderator can hide posts")
	}
	mustGet(postID).Hidden = hidden
	chain.Emit("PostModerated", "id", strconv.Itoa(postID), "hidden", ufmt.Sprintf("%t", hidden))
}

// SetModerator appoints a new moderator. Moderator only.
func SetModerator(cur realm, addr address) {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	if cur.Previous().Address() != moderator {
		panic("only the moderator can appoint a moderator")
	}
	if !addr.IsValid() {
		panic("invalid address")
	}
	moderator = addr
}

// Moderator returns the moderator address.
func Moderator() address {
	return moderator
}

// GetPost returns a read-only view of a post.
func GetPost(id int) (PostView, bool) {
	v := posts.Get(key(id))
	if v == nil {
		return PostView{}, false
	}
	return view(v.(*Post)), true
}

// GetReply returns the fields of reply i (0-based) of a post.
func GetReply(postID, i int) (author address, body string, ok bool) {
	v := posts.Get(key(postID))
	if v == nil {
		return "", "", false
	}
	p := v.(*Post)
	if i < 0 || i >= len(p.replies) {
		return "", "", false
	}
	return p.replies[i].Author, p.replies[i].Body, true
}

// Render lists visible posts, or one post with replies at path "<id>".
func Render(path string) string {
	var b strings.Builder
	if path != "" {
		id, err := strconv.Atoi(path)
		if err != nil {
			return "# Invalid post id\n"
		}
		v := posts.Get(key(id))
		if v == nil || v.(*Post).Hidden {
			return "# Post not found\n"
		}
		p := v.(*Post)
		b.WriteString(ufmt.Sprintf("# %s\n\n_by %s at block %d — %d upvote(s)_\n\n%s\n\n## Replies\n\n",
			p.Title, p.Author.String(), p.Height, p.voters.Size(), p.Body))
		if len(p.replies) == 0 {
			b.WriteString("_No replies yet._\n")
		}
		for _, r := range p.replies {
			b.WriteString(ufmt.Sprintf("- **%s**: %s\n", r.Author.String(), r.Body))
		}
		return b.String()
	}
	b.WriteString("# Community Board\n\n")
	count := 0
	posts.ReverseIterate("", "", func(_ string, v any) bool {
		p := v.(*Post)
		if p.Hidden {
			return false
		}
		b.WriteString(ufmt.Sprintf("- [%s](:%d) — %d upvote(s), %d repl(ies)\n", p.Title, p.ID, p.voters.Size(), len(p.replies)))
		count++
		return count >= 30
	})
	if count == 0 {
		b.WriteString("_No posts yet._\n")
	}
	return b.String()
}

func view(p *Post) PostView {
	return PostView{
		ID: p.ID, Author: p.Author, Title: p.Title, Body: p.Body, Height: p.Height,
		Votes: p.voters.Size(), Replies: len(p.replies), Hidden: p.Hidden,
	}
}

func mustGet(id int) *Post {
	v := posts.Get(key(id))
	if v == nil {
		panic("unknown post: " + strconv.Itoa(id))
	}
	return v.(*Post)
}

func mustVisible(id int) *Post {
	p := mustGet(id)
	if p.Hidden {
		panic("post is hidden")
	}
	return p
}

func key(id int) string {
	return ufmt.Sprintf("%010d", id)
}
