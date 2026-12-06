# stage-effects

Effects for VRMX Studio's 3D stage, shared by its modules. Plain JavaScript over `three` (0.187 or later), with no
other dependency. three.js itself is never changed.

**Where it came from:** VRMXA Avatar Studio's `packages/stage-effects` (`vrmxa-avatar-studio`, at `ad3ac56`), brought
over unchanged on 2026-12-06 for the Avatar Editor (phase 1 plan, decision 15). Its demo stayed behind: it served
characters from where they live on one Mac. The idea was seen on a product page (shapecast.io) on 2026-11-16 and asked
for by the owner. The technique, a clipped model under a wireframe twin, is common; this code was written from scratch
for the old studio.

## The appear animation (the build-up reveal)

When a model or an item appears on the stage, a glowing wireframe climbs up from the floor and the real model follows
it, with a bright band and a ring where the two meet. It plays on a whole character, or on only the item put on.

```js
import { reveal } from '@xocialize/stage-effects';

scene.add(vrm.scene);
const r = reveal(vrm.scene, { renderer });          // before the first frame that shows it
await r.finished;

scene.add(hairItem);
reveal(hairItem, { renderer, kind: 'item' });       // only the item builds

// taking it off: the same reveal played backwards, then remove it
await reveal(hairItem, { renderer, kind: 'item', direction: 'out' }).finished;
hairItem.removeFromParent();
```

**On node materials** (three's `WebGPURenderer` and its WebGL2 fallback, which is what the VRMXG engine's stage
draws with), pass TSL in, so the package never imports `three/webgpu` itself:

```js
const nodes = { ...(await import('three/tsl')), MeshBasicNodeMaterial: (await import('three/webgpu')).MeshBasicNodeMaterial };
reveal(vrm.scene, { renderer, nodes });
```

| Option | Default | |
|---|---|---|
| `renderer` | | needed once, to turn on three's local clipping |
| `nodes` | | TSL, for node materials (above) |
| `kind` | `'model'` | `'model'` lasts 1.6 s, `'item'` 0.9 s |
| `direction` | `'in'` | `'in'` builds it up; `'out'` takes it apart and hides it |
| `duration` | from `kind` | seconds |
| `wireColor`, `bandColor` | light blues | the wireframe, and the band where it meets the model |
| `blending` | `'additive'` | additive glows on a dark stage; `'normal'` on a light one, where additive washes out |
| `ring` | `true` | a ring that rides up with the band |
| `autoplay` | `true` | `false` waits for `seek(t)` or `play()`, for tests, scrubbing, and starting after the shaders compile |
| `respectReducedMotion` | `true` | shows the model at once when the person asked for less motion |
| `onFrame` | | called each step, for apps that render only on demand |

The handle has `finished` (a promise), `seek(t)` with `t` from 0 to 1, `play()`, `cancel()` (jumps to the end: whole
for `'in'`, hidden for `'out'`) and `done`. A second reveal on the same object replaces the first.

The timing is in `src/timeline.js` as plain numbers: the wire climbs over the first half, the model follows from 0.2 to
0.92, and the wire left above it fades over the last fifth. When it finishes, every wire twin and the ring are removed
and each material gets its own clipping (or mask) back.

**A cost to know about:** turning the cut on and off makes three compile each material's program again. A caller that
must not hitch compiles once while the object is hidden, before `play()` (the Avatar Editor does).

## Tests

```bash
npm test -w packages/stage-effects
```

Node's own runner: the timing (`test/timeline.test.js`) and the cut on plain and node materials, its removal at the end, and `play()`
(`test/reveal.test.js`). The drawing itself is checked in a browser.
