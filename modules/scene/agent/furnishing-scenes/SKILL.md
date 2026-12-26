---
name: furnishing-scenes
description: Furnish rooms, shops, yards and other scenes in VRMX Studio with ready-made models and with models of your own, set lights and the time of day, and check that a character can walk through and use everything. Covers the steps of scene_do, how to say where something goes, the distances that work, and what makes a room look lived in. Use it whenever somebody wants a scene, a room or a level made, changed, tidied or checked in VRMX Studio, also when they only say make me a cozy reading room, put a lamp on the table, the sofa stands in the way, or it looks empty, and before the first use of scene_do. The single things in it are made with building-models.
---

# Scenes

A scene is a place with things in it: a room, a shop, a yard. You furnish the one that is open in VRMX Studio, beside the person, who sees every change as you make it. Each call of `scene_do` is one step of their undo.

## How to work

1. `studio_list` with `module`: "scene" says what is open, which scenes there are, and which models can be put in. With `name` it tells one model's settings. What isn't there you build with `model_build` (the guide `building-models`): a draft of yours can be put in at once by its name, without being saved. The scene keeps a copy of its own: what becomes of the draft later doesn't touch it, until you `renew` it or `set` something. Without its draft it stays as it is, but its settings can't be changed any more, so think of that before you delete one. A file on the Mac (.vrmxi, .vrmxw or .glb) you ask for with `studio_import`: once the person has opened it, it is a model like the others, under its name. While that window waits for them, nothing can be built or looked at. A sound is for the person to add, in Scenes under Light and Sound.
2. `studio_open` opens a scene that is there. With `new` it begins one, best with a room: `start`: { "place": "Room", "settings": { … } }.
3. `scene_read` gives the room in numbers (its walls, doorways and windows) and everything in it. Plan with these: write down what stands where before you put anything in.
4. `scene_do` does several steps in one call. Rugs first, then large things, then what goes with them, then small things on top. The first step that fails stops the rest, and what came before it stays.
5. `scene_look` shows it. From above, with the ids and a grid of meters, one sees what is in the way; from the corners and the entrance one sees whether it looks like a place where somebody lives.
6. `scene_check` sends a character through it: she walks from the entrance to everything she can use, and sits down on every seat. She is Spec, of middle height, whoever else walks here. A scene is done when this passes.

## Where things are

Meters and degrees. +X is right, +Y up, +Z to the front, as one looks at the scene from its front with the back wall ahead. Heights count from 0, the ground, everywhere: what you are told and what you give. The floor of a room lies a little higher; `scene_read` says where. Turn 0 looks to the front (+z), 90 to the right (+x), 180 to the back, 270 to the left. A thing's own front is where one sits down, opens it or reads it.

## The steps

`steps` is a list of { "do": …, … }. Things are named by their ids from `scene_read`, or by their names.

- `add` { model, name?, settings?, state?, …where }: puts a model in. A lamp gets its light with it: that is a model with lamp, light, lantern, candle or torch in its name or its `tags`, and a part that glows (`glow:` in its paint). It shines from that part and in its color, in the states in which the part is seen. A thing that hangs goes to a wall or under the ceiling by itself.
- `put` { id, …where }: moves or turns it. What stands on it goes along.
- `set` { id, settings }: makes it anew with other settings: { "id": "sofa", "settings": { "seats": "3" } }. For a light: `color`, `strength` (a lamp in a room about 9, a candle 2), `reach`.
- `renew` { id }: after you changed a draft of yours with `model_build`: the newest version takes the old one's place.
- `copy` { id, name?, …where }, `remove` { id }, `rename` { id, name }: its id stays what it was.
- `use` { id, state }: how it is in the scene: a door open, a lamp lit.
- `light` { at: [x, y, z], color?, strength?, reach? }, `hour` { hour }: the daylight, 0 to 24. Around 19 it is dusk, and what a lamp does shows by itself; the look `evening` is for a scene that is set by day.
- `entrance` { at: [x, z], turn }: where one comes in and which way one looks then.
- `view` { name, from, to }: a place to look from, kept with the scene. The same name again moves it; `remove` takes it away. A scene opens seen from outside; your views are buttons beside Outside, Above and Entrance.
- `name` { name }: what the scene is called.
- `undo` alone in a call: takes back your own last step, never the person's.

Where, one of:

- `at`: [x, z]: its own place, the same that `scene_read` tells, on the floor there, or on a rug or a step that is there. [x, y, z]: with its lowest point at the height y.
- `wall`: "back", "front", "left" or "right": its back to that wall, looking into the room. `along` says where on the wall (x for back and front, z for left and right), `up` the height of the lowest point of what hangs. Without `along` it takes a free place.
- `on`: a thing: on top of it, in its middle or at `at`: [x, z]. With [x, y, z] on the shelf or board of it that is nearest to the height y.
- `beside`: a thing, with `side` "left", "right", "front" or "back" as one looks at that thing's front, `gap` in meters between the two (0.05 when you don't say), and `shift` in meters to one's right along that side.
- nothing: a free place near the middle.

And `turn` in degrees, or `facing`: a thing or [x, z]. A chair at a table: { "do": "add", "model": "Chair", "beside": "table", "side": "front", "gap": 0.05, "facing": "table" }.

## Somebody in the room

With `character` in `scene_look` somebody is in the picture, and nothing of her stays in the scene: { "character": { "sit": "sofa", "seat": 2 } }, or { "character": { "at": [1, 0.5], "facing": "counter" } }. Use it to see whether a table has the right height for its chair, and to show the person their own character in the room you made.

- `name`: Spec, Spec-F, Spec-M, or one of the person's own characters. `studio_list` with `module`: "scene" names them. Without it she is whoever walks when the person does. Another one comes over from the Avatar: `studio_send` with `from`: "avatar" and `to`: "scene". From then on she is also the one who walks here.
- `sit`: something with seats, and `seat` which of them, from 1. She looks where the seat does. What she has in her hand is put away while she sits.
- `at`: [x, z] on the floor, with `turn` or `facing`. You are told where she stands, and when something was in the way.
- Without `views` you see her from in front, from where nothing hides her. Among `views` that is "character", beside the others.

## What makes a room good

- Leave ways: 80 cm between things where somebody walks, 90 cm before a door. The character is 62 cm wide, and where she can't stand she can't get up from a seat either.
- 65 cm between a sofa and the table before it; with less than 60 nobody gets up from it. A chair stands 5 to 10 cm off its table (`gap`), since she gets up beside it: one that is pushed in all the way is out of use.
- Things that belong together stand together, looking at each other; large ones have their backs to walls. Nothing stands in front of a window that is taller than its sill, and nothing in a doorway.
- Small things make it lived in: a plant, books, a lamp, a picture at eye level, a mug on the table.
- A scene should stay under 200,000 triangles.

## What is the person's

You work in what they have open. While they walk through the scene or hold something, you wait. Who walks is their choice too: send another character over when they ask for her. A scene with changes that aren't saved stays open until they save it or you save it with `studio_save`: under a new name, or, when you made it yourself, over itself. That goes for as long as nobody else has worked on it or saved it. Then it is theirs: you never save over a scene of theirs, and you delete none. `studio_import` and `studio_export` ask them, in a window of the Mac's.
