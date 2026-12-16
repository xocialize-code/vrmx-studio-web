# The Avatar Editor's host

The Avatar Editor runs on its own in a browser and inside VRMX Studio on the Mac. With no host the page works as on the
web. `window.__avatarEditor.host` is what it offers a host:

| Member | What |
|---|---|
| `state()` | `{ module, name, fileName, unsaved, busy }`. `unsaved` is true when closing would lose work: a saved character changed since, or a new one edited |
| `onState(fn)` | Calls `fn(state)` when it changes; returns a function that stops it |
| `save()` | Save, as ⌘S does → `{ saved: true, name }`, `{ cancelled: true }` or `{ failed: why }`. Plain values: the bytes went to `saveFile` |
| `setHost(parts)` | Replaces parts of the host (below); returns a function that puts back what was there |
| `parts()` | The parts a host has replaced |

| Part | Without a host | What it's for |
|---|---|---|
| `saveFile({ name, base64, type })` → `{ saved, name }`, `{ cancelled }` or `{ failed }` | the browser's download | Save, Export VRM and an item's export: the host puts the file where the person chooses and says what became of it. `name` is the name the file got. Any other answer is taken as failed |

A Save that was cancelled or failed leaves the character as it was: not saved, at the same revision, its file name
unchanged. A browser's download never says how it ended, so on the web Save takes it as kept.
