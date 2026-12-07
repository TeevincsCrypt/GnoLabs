# Guestbook Realm

Every address can leave one message of up to 280 bytes.

| Function | Kind | Description |
|---|---|---|
| `Sign(cur realm, message string) int` | crossing (tx) | Records a signature from the caller; returns its id. |
| `Count() int` | query | Number of signatures. |
| `HasSigned(addr address) bool` | query | Whether an address signed. |
| `GetEntry(id int)` | query | Author, message, height of an entry. |
| `Render(path string) string` | query | Latest 20 signatures. |

State lives in two `avl.Tree`s (`gno.land/p/nt/avl/v0`), which is part of the
Onyx genesis package set. Getters return copies of fields, never pointers to
stored entries.
