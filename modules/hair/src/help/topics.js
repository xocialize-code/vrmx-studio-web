// Learning the tool (PRD H2-30): the Help tab's topics and the first walkthrough's steps, in our own words. A topic or
// step can point at a control by its id (`show`), which must be one App.vue gives an element (tests/help.test.js checks
// every one); `key` names a tool whose key is read from the tool list, so it is never typed twice.

/**
 * @typedef {{ id: string, title: string, words: string, body: string[], show?: string, tool?: string, tab?: string }} Topic
 * @typedef {{ title: string, text: string, show?: string, tab?: string }} Step
 */

/** @type {Topic[]} */
export const HELP_TOPICS = [
  {
    id: 'start', title: 'Getting started', words: 'begin new first hairstyle start empty sample block out preset',
    body: [
      'A hairstyle is made of locks drawn on the head. Each lock is a curve of anchors; the editor turns the curves into the hair mesh you see in Mesh mode and export as a worn item.',
      'Start from File › New Hairstyle…: a block-out, the sample, an empty head, or one of the presets. Or draw from nothing with the Draw tool.',
    ],
    show: 'fileMenuToggle',
  },
  {
    id: 'draw', title: 'Drawing locks', words: 'draw curve lock anchor click stroke pen tip carry on keep outside body', tool: 'draw',
    body: [
      'With Draw, click on the head to place anchors, or drag a stroke; Enter or Esc finishes the curve. Start on a lock\'s tip to carry that lock on.',
      'Keep curves outside the body (in the options bar) slides points that would go inside the head or shoulders back out over them.',
      'New curves go into the layer chosen in the options bar: Bottom, Mid, Top or Accent.',
    ],
    show: 'slot-draw',
  },
  {
    id: 'select', title: 'Selecting and moving', words: 'select move drag anchor gizmo proportional falloff reach', tool: 'select',
    body: [
      'Select picks anchors, curves and walls; Shift adds to the selection. Drag an anchor to move it over the head.',
      'Move shows a gizmo for the selected anchors. Proportional editing (O) drags the anchors near the ones you move, less the farther they are.',
    ],
    show: 'slot-select',
  },
  {
    id: 'walls', title: 'Walls between curves', words: 'wall sheet between curves weld zip split bulge',
    body: [
      'Select two or more curves and press W (Curves › Wall Between Selected): a sheet of hair is made between them. A wall\'s panel sets its bulge and how finely it is split.',
      'J welds the selected anchors into one; the selection bar at the bottom of the viewport has the same commands.',
    ],
    show: 'curvesMenuToggle',
  },
  {
    id: 'profiles', title: 'Profile locks, flat locks and braids', words: 'profile round lock flat ribbon braid plait drill ringlet tube card',
    body: [
      'A curve on its own can become a lock with a cross-section that runs along it: Add Profile for a round or shaped lock, Make Flat Lock for a ribbon, Drill ringlet for a twisted coil, Braid for three plaited strands.',
      'Each kind has its own panel on the Main tab when the curve is selected: width, depth, twist, tips and more.',
    ],
    show: 'attribute-main',
  },
  {
    id: 'shape', title: 'Waves, curls and twist', words: 'wave curl coil twist turns along graph width depth shape',
    body: [
      'A profile lock can wave from side to side, coil into curls, or twist about itself. Each is added from the lock\'s panel and has its own sliders.',
      'Along the lock draws its width, depth and twist as graphs from root to tip; start from a named shape and change it.',
    ],
  },
  {
    id: 'groups', title: 'Groups, layers and mirroring', words: 'group outliner layer mirror symmetric both sides colour',
    body: [
      'The outliner lists the hairstyle\'s groups. Each group has a colour, a layer for each of its curves, and can be mirrored across the head, so a lock drawn on one side appears on the other.',
      'New group makes another; a selected curve can be moved to another group from its panel.',
    ],
    show: 'outliner', tab: 'locks',
  },
  {
    id: 'hem', title: 'A straight hem', words: 'cut ends straight blunt fringe bangs bob hem trim even ragged tips line height slope',
    body: [
      'A fringe or a bob often ends on one clean line. Select its group in the outliner and turn on Cut the ends straight: every lock in it that reaches the line ends there, with its end closed.',
      'Height moves the line; Higher at the back and Higher at the sides slope it. The locks stay whole underneath, so you can go on shaping them, and turning the cut off brings their own tips back.',
      'A fringe, the sides and the back usually want lines of their own: keep each in its own group. Mesh mode shows the hair as it is cut.',
    ],
    show: 'outliner', tab: 'locks',
  },
  {
    id: 'crown', title: 'The crown', words: 'crown parting top of head part line connector',
    body: [
      'Crown adds the top of the head as a surface: a parting line and curves from it down to a lower connector. Locks drawn from any of its anchors root there.',
    ],
    show: 'add-crown', tab: 'locks',
  },
  {
    id: 'scalp', title: 'The scalp cover and hairline', words: 'scalp cover hairline outline points front sides behind gap bald show through',
    body: [
      'Scalp adds a cover over the head under the locks, so no bare head shows between them. Its hairline is set in degrees from the top of the head: in front, at the sides and behind.',
      'Shape the outline point by point turns the hairline into 12 points you drag on the head with Select, for a widow\'s peak or drawn-back temples. Back to the sliders undoes that.',
    ],
    show: 'add-scalp', tab: 'locks',
  },
  {
    id: 'roots', title: 'Where hair roots', words: 'root area paint roots brush hairline rooted outside rub out', tool: 'roots',
    body: [
      'Paint Roots paints the parts of the head where hair may grow; Ctrl/⌘ or Rub out takes paint away. From the hairline paints everything above the scalp cover\'s hairline in one step.',
      'Drawing a lock that starts outside the painted area says so, and Rooted outside selects every such lock. The area only guides you: nothing the locks make changes.',
    ],
    show: 'slot-brush',
  },
  {
    id: 'brushes', title: 'Brushes', words: 'brush move smooth inflate sculpt size strength twist paint', tool: 'sculpt',
    body: [
      'Brush shapes many locks at once with Move, Smooth and Inflate; [ and ] change its size, and the roots stay put unless you turn that off.',
      'Twist paints twist along the selected profile lock.',
    ],
    show: 'slot-brush',
  },
  {
    id: 'lines', title: 'Loop guides and scissors', words: 'guide loop line scissors cut wall', tool: 'guide',
    body: [
      'Guide: drag a line across curves and a loop of the mesh follows it. Scissors: draw a line on a wall to cut it in two along it.',
    ],
    show: 'slot-line',
  },
  {
    id: 'lattice', title: 'Lattice', words: 'lattice cage bend deform many locks together',
    body: [
      'Lattice puts a cage round the selected locks (the selection bar\'s Lattice, or Curves › Lattice Around Selection). Drag its points to bend everything inside together; each drag is one undo step. Done or Esc ends it.',
    ],
    show: 'curvesMenuToggle',
  },
  {
    id: 'sheet', title: 'Hair sheet', words: 'sheet blank cage lattice new sheet of hair panel',
    body: [
      'Curves › New Hair Sheet hangs a sheet of hair from the head on the side you are looking at, with a flat cage on it. Drag the cage\'s points to shape the whole sheet; each drag is one undo step.',
      'The cage has fewer points than the sheet has anchors, so a few points shape it smoothly. Change Across and Down to use more. Done leaves it as ordinary walled locks.',
    ],
    show: 'curvesMenuToggle',
  },
  {
    id: 'accessories', title: 'Hair accessories', words: 'accessory accessories ribbon bow ball bun pin hairpin clip band tie scrunchie crown ornament library pair',
    body: [
      'Accessories, under the outliner on the Locks tab, holds a small library: balls, ribbon bows, hair pins, bands and a crown. Click one, then click on the hair where it goes; it sits on the surface, facing out.',
      'Drag a placed accessory to slide it over the hair. Its panel sets size, the detail its kind has (a bow\'s tails, a crown\'s points), spin, tilt, lift and colour; Pair across the head adds its mirror image. On a lock, the copy follows a lock of its own: the mirrored lock in a mirrored group, else the lock nearest the copy.',
      'One put on the hair follows the lock under it: it moves when you edit the lock (on a curled or waved lock, along the coil), stays put when the lock is cut or carried on, and swings with it once worn, so it goes out in the hair item (File › Export Hair Item…). Click on a lock, not the head between two: there it follows the head. Follow the lock in its panel turns that off; one put on the head, or with nothing near, follows the head and goes out as an item of its own (File › Export Accessories Item…).',
    ],
    show: 'accessories', tab: 'locks',
  },
  {
    id: 'references', title: 'Reference pictures', words: 'reference picture image front side back drop opacity ref',
    body: [
      'Drop pictures on the outliner\'s Ref tab: front, back, left and right. Each shows behind the head from its own side, with opacity, size and height.',
      'Hair-only picture redraws the front picture\'s hair alone, to trace more easily.',
    ],
    show: 'outliner-ref',
  },
  {
    id: 'sketch', title: 'Sketching a plan', words: 'sketch plan stroke pen eraser trace into locks', tool: 'sketch',
    body: [
      'Sketch draws freehand lines over the pictures and the head to plan a hairstyle. Each stroke belongs to the side you drew it from and shows from that side.',
      'Trace into locks makes a lock on the head of every stroke seen from here, in one step. Sketches are kept with the project, never in the hairstyle.',
    ],
    show: 'slot-draw',
  },
  {
    id: 'generated', title: 'A generated hair as a guide', words: 'generated hair glb guide fit to head scalp spring chains locks example meshes',
    body: [
      'File › Open Generated Hair shows a hair made elsewhere as a 3D guide to draw over. Fit to head sizes and places it; Fit to scalp pushes it out where it sits inside the head.',
      'Make locks from its spring chains turns its chains into editable profile locks.',
    ],
    show: 'outliner-meshes',
  },
  {
    id: 'mesh', title: 'Walls and Mesh modes', words: 'mesh walls mode view converted preview c',
    body: [
      'C switches between Walls, where you edit the curves and walls, and Mesh, where you see the hair as it will be exported.',
      'The status bar shows the mesh\'s vertices and triangles, for the selection and the whole hairstyle.',
    ],
    show: 'display-mode',
  },
  {
    id: 'look', title: 'Colour and look', words: 'colour color material toon highlight outline shade rim strand lines',
    body: [
      'The Materials tab sets each group\'s colours, the highlight band, the outline, the shade and the strand lines. Try on shows them under the game\'s light.',
    ],
    show: 'attribute-materials',
  },
  {
    id: 'tryon', title: 'Trying it on', words: 'try on springs physics sway shake colliders stiffness gravity drag',
    body: [
      'Try on (Y) puts the hair on a moving figure with its springs, so you see how it sways. Shake and Turn head test it; Materials › Springs sets stiffness, gravity and drag.',
    ],
    show: 'try-on',
  },
  {
    id: 'meshlock', title: 'A lock as an editable mesh', words: 'mesh editable vertices vertex lock to mesh back to the lock brush shape freeze',
    body: [
      'A profile or flat lock can become a mesh you shape vertex by vertex: Editable mesh in its panel, or Curves › Make Editable Mesh. The Brush tool\'s Move, Smooth and Inflate then act on its vertices; its root row stays on the head, and it goes into the item as shaped.',
      'Back to the lock puts the lock back as it was before; the brushing on the mesh is lost (Undo brings it back). Walled locks, loops, braids and locks that share anchors with others can\'t be made into a mesh yet.',
    ],
    show: 'curvesMenuToggle',
  },
  {
    id: 'bones', title: 'Bones: how each lock swings', words: 'bones swing stiff fixed free hold root physics chain spring per lock',
    body: [
      'Select a lock (or several) and open Bones on the Main tab. Free swings with the hairstyle\'s springs; Stiff swings less and comes back sooner; Fixed has no spring chain and moves with the head.',
      'Own root hold sets how much of the lock, from the root, moves with the head only; the rest swings. Without it the head holds half the lock, at most 20 cm.',
    ],
  },
  {
    id: 'save', title: 'Saving and exporting', words: 'save project zip export item vrmxw hairstyle json open',
    body: [
      'Your work is kept in this browser between visits. Save Project (⌘S) writes everything as one ZIP; Open brings it back. In VRMX Studio on the Mac, Save (⌘S) keeps the project in your Library, and File › Open Hair Design opens it again.',
      'File › Export Hair Item… writes a .vrmxw that VRMX characters can wear.',
    ],
    show: 'fileMenuToggle',
  },
  {
    id: 'keys', title: 'Keys and quick menus', words: 'keys keyboard shortcuts hold radial menu q e pointer settings',
    body: [
      'Every tool has a key. Hold a tool\'s key to see its settings at the pointer; let go over them to keep them open while you change them.',
      'Hold Q for the tools in a ring round the pointer, or E for the views; move towards one and let go to pick it. Help › Keyboard Shortcuts lists every key.',
    ],
    show: 'keys',
  },
];

/** The first walkthrough: each step points at one control (by id) and may bring a tab forward first. @type {Step[]} */
export const WALKTHROUGH = [
  { title: 'Welcome', text: 'A short look round the editor: eight steps. Next goes on, Esc ends it at any time; Help › Walkthrough brings it back.' },
  { title: 'Menus', text: 'File starts a new hairstyle, opens and saves your work and exports the hair item.', show: 'fileMenuToggle' },
  { title: 'Tools', text: 'The tool rail. Draw makes locks on the head; Select moves them. Hold a slot for the other tools in it, or hold a tool\'s key for its settings at the pointer.', show: 'slot-draw' },
  { title: 'Tool settings', text: 'The settings of the tool in use are in this bar.', show: 'tool-options' },
  { title: 'The outliner', text: 'The hairstyle\'s groups and their locks. Crown and Scalp add the top of the head and a cover under the hair.', show: 'outliner', tab: 'locks' },
  { title: 'Properties', text: 'What is selected is set up here: Main for its shape, Display for the view, Materials for colour and springs. Help has a guide you can search.', show: 'attribute-main' },
  { title: 'Walls and Mesh', text: 'C switches between the curves you edit and the hair as it will be exported.', show: 'display-mode' },
  { title: 'Try it on', text: 'Try on puts the hair on a moving figure to see it sway. That\'s all: draw a first lock with D.', show: 'try-on' },
];
