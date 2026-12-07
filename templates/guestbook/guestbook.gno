// Package guestbook lets every address leave one short message.
package guestbook

import (
	"chain"
	"chain/runtime"
	"strconv"
	"strings"

	"gno.land/p/nt/avl/v0"
	"gno.land/p/nt/ufmt/v0"
)

const (
	maxMessageLen = 280
	renderLimit   = 20
)

// Entry is a single guestbook signature.
type Entry struct {
	Author  address
	Message string
	Height  int64
}

var (
	// entries maps a zero-padded sequence number to *Entry, so iteration is
	// in signing order.
	entries = avl.NewTree()
	// signed records which addresses already signed.
	signed = avl.NewTree()
)

// Sign records a message from the calling address. Each address may sign once.
func Sign(cur realm, message string) int {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	caller := cur.Previous().Address()

	message = strings.TrimSpace(message)
	if message == "" {
		panic("message cannot be empty")
	}
	if len(message) > maxMessageLen {
		panic(ufmt.Sprintf("message too long: %d > %d bytes", len(message), maxMessageLen))
	}
	if signed.Has(caller.String()) {
		panic("this address already signed the guestbook")
	}

	id := entries.Size() + 1
	entries.Set(seqKey(id), &Entry{
		Author:  caller,
		Message: message,
		Height:  runtime.ChainHeight(),
	})
	signed.Set(caller.String(), id)
	chain.Emit("GuestbookSigned", "author", caller.String(), "id", strconv.Itoa(id))
	return id
}

// Count returns the number of signatures.
func Count() int {
	return entries.Size()
}

// HasSigned reports whether addr already signed.
func HasSigned(addr address) bool {
	return signed.Has(addr.String())
}

// GetEntry returns a copy of the fields of entry id (1-based).
func GetEntry(id int) (author address, message string, height int64, ok bool) {
	v := entries.Get(seqKey(id))
	if v == nil {
		return "", "", 0, false
	}
	e := v.(*Entry)
	return e.Author, e.Message, e.Height, true
}

// Render shows the most recent signatures, newest first.
func Render(_ string) string {
	var b strings.Builder
	b.WriteString("# Guestbook\n\n")
	if entries.Size() == 0 {
		b.WriteString("_No signatures yet. Be the first to call `Sign`._\n")
		return b.String()
	}
	b.WriteString(ufmt.Sprintf("%d signature(s).\n\n", entries.Size()))
	shown := 0
	entries.ReverseIterate("", "", func(_ string, v any) bool {
		e := v.(*Entry)
		b.WriteString(ufmt.Sprintf("- **%s** (block %d): %s\n", e.Author.String(), e.Height, e.Message))
		shown++
		return shown >= renderLimit
	})
	return b.String()
}

func seqKey(id int) string {
	return ufmt.Sprintf("%010d", id)
}
