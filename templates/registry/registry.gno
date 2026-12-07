// Package registry is a first-come, first-served name registry.
//
// Anyone can claim a free name and point it at a value (a URL, an address,
// any short string). Only the current owner of a name can update it,
// transfer it, or release it.
package registry

import (
	"chain"
	"chain/runtime"
	"strings"

	"gno.land/p/nt/avl/v0"
	"gno.land/p/nt/ufmt/v0"
)

const (
	minNameLen  = 3
	maxNameLen  = 32
	maxValueLen = 256
)

// Record is a registered name. It is only ever returned by value.
type Record struct {
	Name    string
	Value   string
	Owner   address
	Updated int64
}

var records = avl.NewTree() // name -> *Record

// Register claims a free name for the caller.
func Register(cur realm, name, value string) {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	caller := cur.Previous().Address()
	mustValidName(name)
	mustValidValue(value)
	if records.Has(name) {
		panic("name already registered: " + name)
	}
	records.Set(name, &Record{Name: name, Value: value, Owner: caller, Updated: runtime.ChainHeight()})
	chain.Emit("NameRegistered", "name", name, "owner", caller.String())
}

// Update changes the value of a name owned by the caller.
func Update(cur realm, name, value string) {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	rec := mustOwned(name, cur.Previous().Address())
	mustValidValue(value)
	rec.Value = value
	rec.Updated = runtime.ChainHeight()
	chain.Emit("NameUpdated", "name", name)
}

// Transfer hands a name owned by the caller to another address.
func Transfer(cur realm, name string, newOwner address) {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	if !newOwner.IsValid() {
		panic("invalid new owner address")
	}
	rec := mustOwned(name, cur.Previous().Address())
	rec.Owner = newOwner
	rec.Updated = runtime.ChainHeight()
	chain.Emit("NameTransferred", "name", name, "owner", newOwner.String())
}

// Release deletes a name owned by the caller so others can claim it.
func Release(cur realm, name string) {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	mustOwned(name, cur.Previous().Address())
	records.Remove(name)
	chain.Emit("NameReleased", "name", name)
}

// Resolve returns the value of a name.
func Resolve(name string) (value string, ok bool) {
	rec := get(name)
	if rec == nil {
		return "", false
	}
	return rec.Value, true
}

// Lookup returns a copy of the full record of a name.
func Lookup(name string) (Record, bool) {
	rec := get(name)
	if rec == nil {
		return Record{}, false
	}
	return *rec, true
}

// Count returns the number of registered names.
func Count() int {
	return records.Size()
}

// Render lists names, or shows one record at path "<name>".
func Render(path string) string {
	if path != "" {
		rec := get(path)
		if rec == nil {
			return "# Not found\n\nNo record for `" + path + "`.\n"
		}
		return ufmt.Sprintf("# %s\n\n- Value: `%s`\n- Owner: %s\n- Updated at block: %d\n",
			rec.Name, rec.Value, rec.Owner.String(), rec.Updated)
	}
	var b strings.Builder
	b.WriteString("# Registry\n\n")
	if records.Size() == 0 {
		b.WriteString("_No names registered yet._\n")
		return b.String()
	}
	records.IterateByOffset(0, 50, func(_ string, v any) bool {
		rec := v.(*Record)
		b.WriteString(ufmt.Sprintf("- [%s](:%s) → `%s`\n", rec.Name, rec.Name, rec.Value))
		return false
	})
	return b.String()
}

func get(name string) *Record {
	v := records.Get(name)
	if v == nil {
		return nil
	}
	return v.(*Record)
}

func mustOwned(name string, caller address) *Record {
	rec := get(name)
	if rec == nil {
		panic("name not registered: " + name)
	}
	if rec.Owner != caller {
		panic("caller does not own " + name)
	}
	return rec
}

func mustValidName(name string) {
	if len(name) < minNameLen || len(name) > maxNameLen {
		panic(ufmt.Sprintf("name must be %d-%d characters", minNameLen, maxNameLen))
	}
	for _, r := range name {
		if !(r >= 'a' && r <= 'z') && !(r >= '0' && r <= '9') && r != '-' {
			panic("name may only contain a-z, 0-9 and '-'")
		}
	}
}

func mustValidValue(value string) {
	if len(value) > maxValueLen {
		panic(ufmt.Sprintf("value too long: max %d bytes", maxValueLen))
	}
}
