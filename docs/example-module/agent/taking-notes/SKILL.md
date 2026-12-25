---
name: taking-notes
description: Write lists and notes in VRMX Studio's example module Notes. Use it when somebody wants something written down there, and before the first use of notes_do.
---

# Notes

A note is a list of short lines. One is open at a time, and the person sees each change.

1. `notes_read` says what is there. Don't write twice what stands there already.
2. `notes_do` changes it: `write` adds a line, `strike` takes one away. Put what belongs together into one call, which is one step of their undo.
3. `studio_save` with `module`: "notes" keeps it, when they asked for that.

One thought to a line, and no line that needs another to be understood.
