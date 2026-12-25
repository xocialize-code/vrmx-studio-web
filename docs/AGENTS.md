# A module for AI agents

A host can let AI agents work in the page, beside the person who uses it. VRMX Studio on the Mac does: an agent such as Claude Code reaches it over the Model Context Protocol. A module takes part by declaring itself and answering one function. The host needs no code of its own for it.

`docs/example-module` is a whole module with all of this, in a few short files.

## What the module has

```
agent/module.json              what it offers, in words for the agent and for the person
agent/<guide>/SKILL.md         how to do its work well, a skill in the Agent Skills format, with pages beside it if it needs them
```

They lie in the module's folder: `modules/<id>/agent/` here, or `agent/` at the top of a module of its own (`docs/MORE-MODULES.md`).

`module.json`:

| Field | What |
|---|---|
| `id` | The module's id, small letters and digits. Its tools begin with it: `notes_read` |
| `title` | Its name in a sentence: "Scenes", "the Animation Studio" |
| `may` | What agents may do there once the person allows it, as the rest of a sentence: "furnish rooms in Scenes" |
| `note` | What that means for the person, for the switch in Settings |
| `guide` | The name of the guide to read first |
| `gives`, `takes` | The kinds of finished files that come out of it and go in: `character`, `worn`, `item`, `scene`, `motion`, `pose`, `eyes`, `picture`, `model` |
| `tools` | Its own tools, four at most: `read`, `do`, `look`, `check` |
| `list`, `open`, `save`, `delete`, `import`, `export` | What the host's tool of that name does here (`studio_list` …), as `{ "text": "…" }`. Left out: it isn't there |

A tool of its own has:

- `name`, `title`, and `text`: what it does, for the agent. This is most of what an agent knows of it.
- `does`: `looks` (changes nothing), `changes` (Undo takes it back, or it is new), `opens` (puts something else in front of the person), `replaces` (Undo doesn't bring it back). Programs decide by this when to ask the person.
- `runs`: `beside` when it only reads: it waits for no other call and no other for it. `late` when it may take long: the agent gets an answer after 45 seconds in any case, the work goes on, and the next call has what came of it. Left out: one after the other.
- `input`: the properties of a JSON Schema, and `required`.

`export` can have `formats`: `{ "pose": "the pose she is in, .vrma" }`. The first is what an agent gets that names none.

All `do` tools work alike: a list of `steps`, done one after the other. The first that fails stops the rest, what came before it stays, and the whole call is one step of the person's undo, with the agent's name on it.

## What the module answers

One function in the handle it offers the others (`shell.provide(id, { …, agent })`):

```js
agent(tool, given, who, app, tell) → { text } | { picture, text } | { refused: true, text } | …
```

- `tool` is one of its own, or one of the host's without `studio_`. `given` is what the agent sent. `who` is the agent's name, for the step of undo.
- `app` is what the page can't know: `author`, the name the person puts into files (empty while they haven't said), and `library`, whether there is one to save in.
- `tell(done, of, words)` says how far it is. `of` may be null. **It throws once the person has stopped the agent.** So call it before each step that takes a while, and treat that like a step that failed: nothing after it is done, and what came before it is still one step of undo.
- It never throws. What is wrong is told in words, with what to do instead. `refused` says that nothing was done.
- It waits until the module can answer, and says why when it never will.

| Tool | Given | Answer |
|---|---|---|
| `status` | | One line on what is open and whether it is saved. It has to be quick: the host asks for it often |
| `read`, `do`, `look` | as declared | `text`, for a picture also `picture`: a PNG in base64 |
| `check` | as declared | `text`; or `file` and `try: { name, asked, wrong }`. Then the host holds the file to its format and has a character try it. `asked` can have `walk`, `stop`, `from` and `at`, and what the module found itself goes into `wrong` |
| `list` | `filter`, `name`; `short` when the host lists every module | |
| `open` | `name`, `new`, `start` | Refused while something open isn't saved |
| `save` | `name` | Nothing of the person's is ever replaced |
| `may` | `name`, a file's | Asked before the person is: `endings`, what it takes, and `most`, how many megabytes (300 when left out); or refused |
| `import` | `name`, `url`, and what else the agent gave | The person has opened the file: the page reads it at `url` |
| `export` | `format` | `file: { name, base64 }`, `words`: what it is, for the question ("the pose she is in"), and `note`: what the person should know before they agree |

The host asks the person for every file, in a window of the Mac's, and comes to the front only when nobody is busy with something else. A module never does that itself.

**Nothing may wait for a frame.** An agent's own window mostly covers the page, and WebKit then draws none. See `modules/scene/src/stage/covered.js` for a way to draw all the same.

## Trying it

`npm run test:shell` holds the example to all this. To try a module in VRMX Studio, build the app with `VRMX_MORE_MODULES=/path/to/module`, then run `node scripts/agent-check.mjs <the app>` there.
