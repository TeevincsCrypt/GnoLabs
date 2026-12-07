// Package tokenregistry is a directory of token metadata.
//
// Anyone can list a token under a unique symbol. The lister can edit its
// metadata. The realm admin (the deployer, captured in init) can mark
// listings as verified and hand the admin role to another address.
package tokenregistry

import (
	"chain"
	"strings"

	"gno.land/p/nt/avl/v0"
	"gno.land/p/nt/ufmt/v0"
)

// Token is a listing. Getters return it by value.
type Token struct {
	Symbol   string
	Name     string
	Decimals int
	PkgPath  string // realm implementing the token, if any
	Lister   address
	Verified bool
}

var (
	admin  address
	tokens = avl.NewTree() // symbol -> *Token
)

func init(cur realm) {
	// During deployment the previous realm is the account that submitted
	// the addpkg transaction: it becomes the admin.
	admin = cur.Previous().Address()
}

// List adds a token under a new symbol (2-10 uppercase letters or digits).
func List(cur realm, symbol, name string, decimals int, pkgPath string) {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	caller := cur.Previous().Address()
	mustValidSymbol(symbol)
	name = strings.TrimSpace(name)
	if name == "" || len(name) > 64 {
		panic("name must be 1-64 bytes")
	}
	if decimals < 0 || decimals > 18 {
		panic("decimals must be between 0 and 18")
	}
	if len(pkgPath) > 256 {
		panic("pkgPath must be at most 256 bytes")
	}
	if tokens.Has(symbol) {
		panic("symbol already listed: " + symbol)
	}
	tokens.Set(symbol, &Token{Symbol: symbol, Name: name, Decimals: decimals, PkgPath: pkgPath, Lister: caller})
	chain.Emit("TokenListed", "symbol", symbol, "lister", caller.String())
}

// UpdateName lets the lister change a token's display name.
// Editing a verified listing clears its verified flag.
func UpdateName(cur realm, symbol, name string) {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	tok := mustGet(symbol)
	if tok.Lister != cur.Previous().Address() {
		panic("only the lister can edit " + symbol)
	}
	name = strings.TrimSpace(name)
	if name == "" || len(name) > 64 {
		panic("name must be 1-64 bytes")
	}
	tok.Name = name
	tok.Verified = false
	chain.Emit("TokenUpdated", "symbol", symbol)
}

// SetVerified marks or unmarks a listing as verified. Admin only.
func SetVerified(cur realm, symbol string, verified bool) {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	mustBeAdmin(cur.Previous().Address())
	tok := mustGet(symbol)
	tok.Verified = verified
	chain.Emit("TokenVerification", "symbol", symbol, "verified", ufmt.Sprintf("%t", verified))
}

// TransferAdmin hands the admin role to another address. Admin only.
func TransferAdmin(cur realm, newAdmin address) {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	mustBeAdmin(cur.Previous().Address())
	if !newAdmin.IsValid() {
		panic("invalid admin address")
	}
	admin = newAdmin
	chain.Emit("AdminTransferred", "admin", newAdmin.String())
}

// Admin returns the current admin address.
func Admin() address {
	return admin
}

// Get returns a copy of a listing.
func Get(symbol string) (Token, bool) {
	v := tokens.Get(symbol)
	if v == nil {
		return Token{}, false
	}
	return *v.(*Token), true
}

// Render lists all tokens, or one token at path "<SYMBOL>".
func Render(path string) string {
	if path != "" {
		tok, ok := Get(path)
		if !ok {
			return "# Not found\n"
		}
		return ufmt.Sprintf("# %s — %s\n\n- Decimals: %d\n- Realm: `%s`\n- Lister: %s\n- Verified: %t\n",
			tok.Symbol, tok.Name, tok.Decimals, tok.PkgPath, tok.Lister.String(), tok.Verified)
	}
	var b strings.Builder
	b.WriteString("# Token Registry\n\n")
	b.WriteString("Admin: " + admin.String() + "\n\n")
	if tokens.Size() == 0 {
		b.WriteString("_No tokens listed yet._\n")
		return b.String()
	}
	b.WriteString("| Symbol | Name | Decimals | Verified |\n|---|---|---|---|\n")
	// Show at most 100 rows so the page stays cheap to render.
	tokens.IterateByOffset(0, 100, func(_ string, v any) bool {
		tok := v.(*Token)
		check := ""
		if tok.Verified {
			check = "✓"
		}
		b.WriteString(ufmt.Sprintf("| [%s](:%s) | %s | %d | %s |\n", tok.Symbol, tok.Symbol, tok.Name, tok.Decimals, check))
		return false
	})
	return b.String()
}

func mustGet(symbol string) *Token {
	v := tokens.Get(symbol)
	if v == nil {
		panic("unknown symbol: " + symbol)
	}
	return v.(*Token)
}

func mustBeAdmin(caller address) {
	if caller != admin {
		panic("caller is not the admin")
	}
}

func mustValidSymbol(symbol string) {
	if len(symbol) < 2 || len(symbol) > 10 {
		panic("symbol must be 2-10 characters")
	}
	for _, r := range symbol {
		if !(r >= 'A' && r <= 'Z') && !(r >= '0' && r <= '9') {
			panic("symbol may only contain A-Z and 0-9")
		}
	}
}
