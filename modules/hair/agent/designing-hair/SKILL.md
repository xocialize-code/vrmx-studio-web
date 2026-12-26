---
name: designing-hair
description: Design hairstyles for characters in VRMX Studio. Recolor, shorten, cut, curl, braid and reshape hair, grow new locks, a fringe or a ponytail, add bows and pins, and check that nothing hangs in the eyes or shows the scalp. Covers the steps of hair_do, how places on the head are said, which measures look right, and how whole hairstyles are built. Use it whenever somebody wants hair made or changed in VRMX Studio, also when they only say give her a bob, longer hair, bangs, make it wavy, a braid, blonde with dark roots, or her hair is in her eyes, and before the first use of hair_do. Putting the finished hair on the character is studio_send.
---

# Hair

A hairstyle is made of locks: long shapes that grow from the head, each along a line, wide in the middle and narrower to both ends. Locks belong to groups, such as Fringe and Back. A group has one color. In a game every lock swings by itself.

You work on the hairstyle that is open in VRMX Studio, beside the person, who sees every change as you make it. Each call of `hair_do` is one step of their undo.

## How to work

1. `studio_list` with `module`: "hair" says what is open and which hairstyles there are, ready-made ones too. Start from the one that is nearest to what is wanted: changing one is faster than growing one, and looks better.
2. `studio_open` with its name. A ready-made one opens as a copy. With `new` you begin with nothing, or with `start`: "sample", a short hairstyle.
3. `hair_read` lists every lock with where it grows, how long it is and where it ends.
4. `hair_look` shows it from the front, her left and the back. `ids`: true writes on each lock what it is called.
5. `hair_do` does several steps in one call. Its answer tells what is wrong with the hair afterwards. Look again after each call: numbers don't tell whether it looks good.
6. `hair_check` when you are done. Then `studio_save` keeps it under a new name, and `studio_send` with `from`: "hair" and `to`: "avatar" puts it on the character.

## Where things are

Centimeters and degrees. Left is always the character's own left.

- On the head: `around` in degrees from the front to her left (0 the forehead, 90 her left ear, 180 the back, -90 her right ear), and `down` in degrees from the top of the head (0 the top, 50 the hairline in front, 85 at the ears, 105 at the back).
- In the air: [x, y, z] from the chin: x to her left, y up, z to the front. Heights are the same y: the eyes are at about 7, the chin at 0, what hangs below it has a minus. `hair_read` gives the heights of this character: shoulders, chest, waist.

## The steps

`steps` is a list of { "do": …, … }. `of` names the locks: "all", a group, a lock such as "c12", or a list; without it all of them. `side` takes only those that grow on her "left", "right", in "front" or at the "back".

Color and look, for whole groups or all the hair:

- `color` { of?, color, root?, shade? }: "#rrggbb". The roots and the shadows are worked out from it unless you say them. For dark roots give `root`; for a streak give its locks a group of their own first.
- `look` { shine, rim, outline, lines }: shine is the light band with jagged edges that goes round the head, as in drawn hair: it is meant to be there, 0.5 is usual, and 0 leaves it out. Rim is the light along the edges, 0 to 1. The outline is in millimeters (0.8 is usual), and lines are fine lines on each lock (5 is usual).
- `swing` { stiffness, gravity, drag }: how it moves. 0.6, 0 and 0.4 are usual; short stiff hair wants a stiffness of 2 or more.

Shape:

- `length` { of, by | to, from? }: longer or shorter by so much, or all of them so long. The first third from the root stays as it is.
- `cut` { of, height, back?, sides? }: one straight line across whole groups, for a blunt fringe or a bob. It comes off again with `off`: true.
- `width` { of, width | times, root?, tip? }, `tips` { of, end: "point" | "blunt", taper }.
- `wave` { of, depth, count, plane? }: 0.5 to 1.5 deep looks natural, 2 to 4 waves on long hair. `plane` turns them from side to side (0) to in and out (90). `curl` { of, radius, turns }: an open coil. `ringlet` { of, turns }: a tight one, 6 to 8 turns down to the waist. `twist` { of, turns }. All of these with `off`: true again.
- `braid` { of, tight, depth, tail }: makes one lock a braid of three strands. Give it one long wide lock and take the others there away.
- `bend` { of, by: [x, y, z], out?, from? }: the tips go there and the roots stay, everything between follows. A fringe swept to her left: { "do": "bend", "of": "Fringe", "by": [4, 0, 0] }. `out` brings hair away from the head, for volume.

New hair:

- `grow` { group, around, down, count, length, width, end?, as?, lift?, vary? }: a row of locks that hang from the head, over the shoulders where they reach them. `around`: [from, to]. `vary` 0.3 to 0.5 makes them uneven, as hair is. `as`: "sheet" makes one closed curtain, for a blunt fringe or a smooth bob. `lift` lays a row over another one.
- `draw` { group, points, width, end? }: one lock through places in the air: a ponytail, an antenna, a loop.
- `add` { piece }: a ready-made piece: Fringe, Side locks, Back, Ringlet, Upturned strand, Flat lock, Bun.
- `scalp` { front, sides, back }: a cover in the color of the hair that lies under the locks, so that no skin shows between them. The numbers are the hairline, in degrees from the top: 50, 85 and 105 when you don't say.
- `ornament` { ornament, lock, at | around, down, size?, color?, pair? }: a bow, a pin, a tie, a small crown. On a lock it moves with it.

Order:

- `group` { of, name }: puts locks into that group, a new one when it isn't there. `rename` { of, name }, `mirror` { of }: draws a group's locks on the other side as well; then grow them on one side only.
- `remove` { of }: locks, groups, an ornament by its id, or the group of the scalp cover.
- `eyes`: moves hair that is in the eyes out to the side.
- `undo` alone in a call: takes back your own last call, never the person's.

## Whole hairstyles

Work from below: the scalp cover, then the back, a top layer over it with some `lift`, the sides, the fringe last. A top layer and a fringe that begin close to the top of the head (`down` 5 to 12) leave no hole there. Hair that hangs in front of the shoulders grows at `around` 45 to 65; from about 70 on it falls behind them.

A bob to the chin:

```json
[{"do": "scalp"},
 {"do": "grow", "group": "Back", "around": [70, 290], "down": 45, "count": 13, "length": 28, "width": 4.5, "end": "blunt"},
 {"do": "grow", "group": "Top", "around": [62, 298], "down": 5, "count": 15, "length": 36, "width": 5, "lift": 1.4, "end": "blunt"},
 {"do": "cut", "of": ["Back", "Top"], "height": -1, "back": 6},
 {"do": "grow", "group": "Fringe", "around": [-55, 55], "down": 10, "count": 9, "length": 20, "width": 3.6, "lift": 1.6, "vary": 0.2},
 {"do": "color", "color": "#7a4a2b"}]
```

Short hair with points, a boy's or a girl's:

```json
[{"do": "scalp"},
 {"do": "grow", "group": "Nape", "around": [100, 260], "down": 70, "count": 10, "length": 12, "width": 3.8, "lift": 0.2, "vary": 0.4},
 {"do": "grow", "group": "Back", "around": [72, 288], "down": 28, "count": 13, "length": 20, "width": 4.8, "lift": 0.9, "vary": 0.35},
 {"do": "grow", "group": "Top", "around": [58, 302], "down": 4, "count": 13, "length": 20, "width": 4.8, "lift": 1.8, "vary": 0.5},
 {"do": "grow", "group": "Fringe", "around": [-64, 64], "down": 7, "count": 9, "length": 23, "width": 4, "lift": 1.8, "vary": 0.35},
 {"do": "bend", "of": "Fringe", "by": [3, 0, 0.5]},
 {"do": "color", "color": "#4a3024"}]
```

Messier: more `vary`, and a few single locks of the Top bent out by 0.8. Short hair is long locks from the crown, not many short rows, which look like scales. Without the scalp cover the back is bald.

Long hair is the bob without the cut: `length` 52 for the back and 66 for the top, pointed ends, `vary` 0.3, and a strand on each side in front of the ears. Such hair ends a little below the chest.

Twin tails: a cap of short hair (`length` 24 from `down` 6), a fringe, and two wide locks on each side:

```json
[{"do": "draw", "group": "Tails", "points": [[8, 15, -5], [12, 17, -6], [17, 10, -7], [18.5, -5, -8], [16, -28, -7]], "width": 7},
 {"do": "draw", "group": "Tails", "points": [[8, 15, -5], [12, 16.5, -7], [15.5, 8, -10], [16.5, -6, -12], [13.5, -24, -11]], "width": 6},
 {"do": "mirror", "of": "Tails"}]
```

A braid down the back: { "do": "draw", "group": "Braid", "points": [[0, 14, -13], [0, 6, -14.5], [0, -10, -13], [0, -32, -12.5]], "width": 4 }, then `braid` it, and cut the hair around it to shoulder length or shorter.

## What looks right

- Fewer, wider locks look like drawn hair: 25 to 55 in all, 2.5 to 5 wide. Thin ones are for single strands.
- Neighbors overlap by about a third, or skin shows between them: 13 to 15 locks of 5 go from one ear round the back to the other.
- A fringe from `down` 10 is 20 long to the eyebrows and 25 long to the eyes. Between the brows and the eyes is where most fringes end.
- Not all alike: lengths that differ a little, tips that turn in or out, one or two loose strands in front of the ears.
- Waves lift the hair where it starts, too. On hair that begins near the top keep them under 0.6 deep; deeper ones belong on lower layers and on tails.
- Natural colors are never quite black or yellow: #2b211e, #4a3024, #7a4a2b, #b98a55, #e3c592, #8c3b22. Pale and bright hair looks well with darker roots: #e3c592 with #7a4a2b.

## What is the person's

You work in what they have open. While they draw a lock, try the hair on or have a window open there, you wait. A hairstyle with changes that aren't saved stays open until they save it or you save it with `studio_save` under a new name. You save over none that is there. A hair that was generated from a picture and isn't made into locks yet is theirs to work on.
