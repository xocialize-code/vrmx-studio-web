---
name: dressing-characters
description: Make and dress characters in VRMX Studio. Choose a figure, shape the body and the face, color skin and eyes, put on hair and clothes, change a garment's pattern, color and length, set expressions, look at her from all sides and check that nothing comes through her clothes. Use it whenever somebody wants a character made, dressed or changed in VRMX Studio, also when they only say give her a school uniform, make him taller, blue eyes, a red hoodie, take off the hat, or I need her as a VRM, and before the first use of avatar_do. New hair is designed in Hair and hats or glasses in the 3D Builder; studio_send brings the finished thing.
---

# Characters

A character is one file: a body made from one base figure, a face, eyes, hair, a closet of clothes and seven expressions. You work on the character that is open in VRMX Studio, beside the person, who sees every change as you make it. Each call of `avatar_do` is one step of their undo.

"Her" stands for any character here. Left is always the character's own left.

## How to work

1. `avatar_read` says who is open and how she looks. `studio_open` with `module`: "avatar" and `new`: true begins a new character; `start` is the figure. `studio_list` with `module`: "avatar" has the characters that were sent from here to another place lately, such as one that you made earlier: `studio_open` opens one by its `name`. All others are files of the person's: `studio_import` asks them to open one.
2. Read what there is before you choose: `avatar_read` with `of`: "wardrobe" lists all clothes and outfits with their cuts, "hair" the hairstyles, "eyes" the eye designs. Names count, so take them from there.
3. `avatar_do` with several steps in one call: first the figure, then face and colors, then hair and eyes, then clothes, then what you change about them.
4. `avatar_look` after each call. Numbers don't tell whether it looks good. Look at the whole of her first, then near at what you changed: { "near": "Shirt" }, "face", "eyes".
5. `avatar_check` when you are done: hair in her head, skin through her clothes, what was left off, and whether her file is in order.
6. `studio_export` asks the person where to keep her: `format` "character" (.vrmxa) has everything and can be changed later, "vrm" is for other apps. You never save by yourself. While a character has changes that aren't saved, no other one can be opened.

## The steps

Everything that takes `set` leaves alone what it doesn't name, and null puts a thing back to how the base figure has it.

Her body and face:

- `name` { to }: what she is called, when `studio_open` had no `name` or the person thinks of another. Her file is named after it.
- `figure` { to }: "Spec-F" is a woman's figure and "Spec-M" a man's, both of an adult's proportions; "Slender", "Tall" and "Petite" are variations. "Spec" is an android. It sets every slider of the body, so it comes before `body`.
- `body` { set }: { "height": 0.3, "legLength": 0.2, "shoulderWidth": -0.2 }. Most sliders go from -1 to 1 with 0 in the middle, and 0.2 to 0.5 is a clear change. `avatar_read` with `of`: "body" lists all 20.
- `face` { set }: `head` is a shape by name ("spec", "egg", "round", "oval", "heart", "square"), then sliders such as `noseSize`, `chinSlim`, `iris` (the size of the irises, 1 being usual), and how the face rests, such as "BRW_Angry": 0.3 for stern brows. Small numbers do: the face is an anime character's, and 0.3 is much.
- `color` { set }: `skin`, `blush` with `blushStrength`, `eyebrows`, `eyeline`, `mouth`. A color tints what is drawn there: "#ffffff" is as drawn, "#ffe9d8" a little warmer, "#c98f6b" brown skin, "#8a5a3c" dark skin. Take light colors for light changes. For eyebrows that go with the hair take the hair's color.

Eyes and hair:

- `eyes` { design, side?, color?, shading?, highlight? }: a design by name for both eyes, or for one `side`. `color` is the iris; the base figure's own eyes have none to change, so give her a design first.
- `hair` { wear, color?, fit?, clear? }: a hairstyle by name, null for none. `color` colors all of it, so choose by the cut and not by the color in its name. `clear`: true brings hair out of her head after the head or the hair has changed. To cut, curl or grow hair, work in Hair (the guide designing-hair) and bring it with `studio_send`.

Clothes:

- `wear` { what, cut? }: a garment or a whole outfit by name. An outfit takes the place of everything she wears; a garment takes the place of what can't be worn with it, and the answer names that. Of several cuts the first is taken when you don't say.
- `off` { what }: one thing she wears, or "all". Hair is taken off with `hair`.
- `change` { what, sleeves?, pattern?, cloth?, color?, length?, size?, part? }: only what she wears. Sewn tops and dresses take other `sleeves`, by the names `avatar_read` with `of`: "clothes" gives, such as "Long" or "Kimono". Under a jacket or a cardigan choose short or long ones: wide ones come through. Lengths and sizes are in percent or in centimeters, as it says there. For something sewn, name the place where its hem is to end as its `length`, such as "knee", "mid-calf" or "ankle": it stays there when you change the cloth or the size. `avatar_read` lists the places, patterns, cloths and colors of each thing. `color` is the cloth, or { "Trim": "#ffffff", "Print": "#d64545" } for its other colors.

Expressions:

- `expression` { of, face?, mouth?, blush? }: how she looks when she is happy, angry, sad, confused, in love or scared. `face` mixes the faces "happy", "angry", "sad", "relaxed", "surprised" with shapes of her own such as "BRW_Surprised". Look at one with { "view": "face", "expression": "happy" }.

And:

- `reset` { what }: body, face, skin, mouth, eyes, hair fit or expressions, back to the base figure's.
- `undo` alone in a call: takes back your own last call, never the person's.

## An example

A young wizard, in one call:

```json
{ "steps": [
  { "do": "figure", "to": "Spec-F" },
  { "do": "body", "set": { "height": -0.2 } },
  { "do": "face", "set": { "head": "heart", "iris": 1.08 } },
  { "do": "color", "set": { "skin": "#ffeadb", "blush": "#ffb3b3", "blushStrength": 0.4, "eyebrows": "#5b3724" } },
  { "do": "eyes", "design": "Preset 2", "color": "#3f7a5a" },
  { "do": "hair", "wear": "Long, with bangs", "color": "#6b4030" },
  { "do": "wear", "what": "Long robe" },
  { "do": "wear", "what": "Witch hat" },
  { "do": "change", "what": "Long robe", "color": "#3b3454" },
  { "do": "expression", "of": "happy", "face": { "happy": 0.7, "relaxed": 0.2 }, "blush": 0.5 }
] }
```

Then `avatar_look` with `views`: ["front", "back", { "view": "face", "expression": "happy" }].

## What makes it good

- Two or three colors for a whole outfit, one of them quiet (cream, gray, navy), one that is seen again in a small thing: a ribbon the color of the shoes' trim.
- Change little about the figure. Two or three sliders make somebody of their own; ten make somebody odd.
- Look from the side and the back as well: a skirt that is too short, or hair that goes through a collar, isn't seen from the front.
- Clothes are made for her as she is now, so set the figure first. After a change to the body look at them again.
- When skin comes through a garment, give that garment more `size`, or take another cut. When hair goes through a hood or a high collar, choose another cut or shorter hair. Hair goes under a hat by itself: it is pressed down there, and what hangs below the brim stays as it is. The hairstyle is whole again when the hat comes off.

## What you can't do here

- Sew new garments. Where VRMX Studio has a place for that, `studio_status` names it, and what you sew there comes here with `studio_send`.
- Paint on clothes, move a hat on her head, or write who may use the character. The person does that in Clothes and in the Character panel.
- Pose her or make her move. That is the Animation Studio's: `studio_send` with `from`: "avatar" and `to`: "animation" puts her on the stage there, with what she holds. It needs no file, and she needn't be saved.
- Change anything of the person's that is only in their Library: you put on copies.
