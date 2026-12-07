# Community Board Realm

Posts, replies and one-vote-per-address upvotes, with a moderator role.

| Function | Kind | Description |
|---|---|---|
| `CreatePost(cur, title, body) int` | crossing (tx) | Publish a post. |
| `AddReply(cur, postID, body)` | crossing (tx) | Reply to a visible post (max 200 replies). |
| `Upvote(cur, postID) int` | crossing (tx) | One vote per address. |
| `DeletePost(cur, postID)` | crossing (tx) | Author only. |
| `SetHidden(cur, postID, hidden)` | crossing (tx) | Moderator only. |
| `SetModerator(cur, addr)` | crossing (tx) | Moderator only. |
| `GetPost(id)` / `GetReply(id, i)` / `Moderator()` | query | Read-only copies. |
| `Render(path)` | query | Latest 30 visible posts, or `"<id>"` for one post. |

The deployer becomes moderator through `init(cur realm)`. Internal fields
(`replies`, `voters`) are unexported and never returned by pointer.
