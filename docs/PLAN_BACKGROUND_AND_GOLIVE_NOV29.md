# Two plans for the morning (Nov 29)

Written the night of Nov 28 for Arthur and dad. Nothing here touches how animations are made or edited with H3, Sonnet
and the editing system.

## Status, Nov 29 morning (what changed since this plan was written)

**Built in the app copy (`diamond-review/hand-editor`), not committed, not live:**
- **The background maker (plan 1).** Way A, FLUX schnell on fal, 1 credit a picture. A **Background** step in the new
  row over the canvas: type the words, press "Make it · 1 credit". The picture goes on its own layer at the very back
  as ONE long held picture. "Every frame" or "Only frame N to the end" (a new camera view). "Make it again" and "Take
  it away". Credits are checked before and only taken when the picture is there. Tried for real twice: a clean flat
  cartoon beach (proof: `docs/background-beach-in-app-nov29.jpg`).
- **Decided with Arthur on Nov 29:** H3 does NOT make backgrounds (that would change making and editing). The
  background never moves and nothing touches it; what moves or is touched is typed into Animate. The AI Animator is
  never shown the background layer.
- **The flow, always on the screen:** a thin row over the canvas whose steps are the buttons: 1 Animate with AI,
  2 Change it (ask AI / by hand), 3 Background, 4 Make it longer, 5 Export, "or just draw". The next step is lit.
  One line on Home says the same. The pop-up Multi-Frame step card no longer comes by itself.
- **Multi-Frame works on what you SEE.** The AI's pictures keep light colours as see-through ink; Multi-Frame now
  reads and changes them as they look. A thing is found by its own pixels on every frame, also when it turns, bends,
  breaks into pieces or goes under smoke. A rubbed-out part goes on every frame and the hole is closed when it lay on
  something. Proofs: `docs/multiframe-tank-building-red-in-app-nov29.jpg`.

**Done after Arthur said "keep working" (08:39):**
- **Light parts are solid over a background.** While a project has a background, the AI's layers are SHOWN with their
  light ink solid, exactly as they look on the white page (paused, playing, and the frame being worked on). Nothing is
  rewritten: the pictures, the saved project and what the AI Animator keeps are unchanged. Before / after:
  `docs/background-see-through-now-vs-fix-nov29.jpg`; in the app: `docs/background-solid-smoke-in-app-nov29.jpg`.
- **A frame nobody touched is never "changed".** Paused on a dusty frame, Multi-Frame had said "Frame 276 changed".
  Frames are now compared by how each pixel LOOKS, which also notices paint on a light wall.
- **Seen on the screen:** the blue box's label ("Wrong spot? Drag me onto it") and "Which frames get it?" with
  "Every frame (1-354)" / "Only frame 276 to the end" (`docs/multiframe-frame-choice-in-app-nov29.jpg`).
- Multi-Frame now says why when a change is too big to use (the Fill tool poured along every dark line), and forgets
  an undone change also when you are on another frame. Code and tests only, not seen on the screen.

**Still not right (honest list):**
- Pure WHITE inside an AI drawing (a white shirt, a frisbee) is empty page, so a background shows through it.
- Under thick dust (about frames 285-320 of the tank) a recoloured grey thing is only partly coloured.
- The speed-up of big changes (the building took 82 s) was measured per picture offline (about half); not re-timed in
  the app, to spare the Mac's memory.
- The Fill tool at its normal tolerance pours along dark outlines when started on a dark part (the old tool's own
  behaviour). Multi-Frame now explains it instead of staying silent.
- Export draws the AI's layers solid over a background too (its own drawing code got the same rule), but no video was
  exported and looked at yet. The flow row is on the computer layout only, not on phones.
- The image AI once drew a person and once a made-up word; the style words were changed twice. It can still happen:
  "Make it again" is the answer.

## Status, Nov 29 10:05 (after Arthur's test as a beta user)

- **Backgrounds are made in the AI box**, part of step 1: "a beach at sunset as the background" -> the AI answers, a card
  under the answer shows the place and the price (1 credit a picture) -> Make it. Proof: `docs/background-card-in-ai-box-nov29.jpg`.
- **One background per camera shot.** The app finds the cuts in the pictures itself. On the phone animation: the street
  before the cut, a closer view of the street after it (`docs/background-shot1-street-nov29.jpg`, `...-shot2-after-cut-nov29.jpg`).
- **Only the white page lets the background through**, like the Fill tool: a white phone screen stays white, smoke and
  walls are solid (`docs/background-tank-smoke-solid-nov29.jpg`). Pictures are never changed: only how they are drawn.
- **Sharper pictures** (2 megapixels instead of 1).
- **Workflow row**: closed by default, opens by itself once per account, new name and icon, 4 steps, blue step is a real button.
- **One teacher on a computer**: the after-first-animation guide no longer pops up there; the "It's yours" card is one line.
- **Multi-Frame**: off by default, no frame-count choice, learns from the blue box, rub-out takes the thing's own pixels.
- Not done / not proven: the export with a background was not exported and watched; the phone layout has no Workflow row;
  Multi-Frame "learning" was tested in code, not re-tried by hand on a real animation after this change.

---

## Plan 1: the background maker (dad's wish)

**What the user gets, in one sentence:** type what the background should be ("a beach at sunset"), and one picture
appears behind the whole animation.

### How it works for the user
1. In the AI box there is a small **Background** button next to Animate. Type "a beach at sunset", press it.
2. The app shows the price in credits first, like it does for animations.
3. A few seconds later the picture is behind everything, on its own layer at the bottom, called "Background".
4. The animation plays on top of it. The AI's drawings already have a see-through page, so nothing else has to change.
5. Don't like it? Press Background again for a new one, or delete the layer. It is a normal layer, so you can also draw on it.

### The one rule (the limitation dad named)
The background is only scenery. Characters can't touch it, pick it up or stand behind it. Anything a character touches
(a cactus he kicks, a door he opens) is still made by the animator, in front. The app says this in one line on the
button's card, so nobody is surprised.

### How the picture is made (it is just one image)
Two ways. Both are one call, no new system.

| | A. An image AI (recommended) | B. Sonnet draws it |
|---|---|---|
| Looks like | A real illustrated background, like ChatGPT makes | Simple flat shapes (sky, sea, sand, sun) |
| Cost per picture | about 1 to 8 cents, depending on the model (see below) | about 1 cent |
| New company or key | No. It runs on fal, the account the app already uses for H3 | No |
| Style | We add "flat 2D cartoon, clean outlines, no people, no text" to every request | Always flat 2D |
| Risk | Sometimes looks too 3D or adds text: the user presses again | Looks too simple for detailed scenes |

Prices I looked up tonight (third-party lists, to be confirmed on fal's own model page before building):
FLUX schnell about $0.003 per megapixel (under 1 cent for a full-page picture), Nano Banana about 4 cents,
Nano Banana 2 about 8 cents, Nano Banana Pro about 15 cents.

**My recommendation:** A, starting with the cheapest model that looks good in a 10-picture test. It is what dad
described ("like ChatGPT"), and it adds no new provider.

### What I need before I build it
- **Dad's OK to spend about 50 cents on test pictures** (the rule is no paid AI calls without an OK).
- **Which way:** A or B.
- **The price in credits** for one background.

### Build steps (about half a day once the three answers are in)
1. The Background button and its price card in the AI box.
2. One server step: take credits, ask for the picture, give the credits back if it fails. Same rules as animations.
3. Put the picture on a "Background" layer at the bottom, sized to the page, on every frame.
4. One teaching card: "Backgrounds are scenery. Things your character touches are made by the animator."
5. Test: 10 backgrounds, on a computer and on a phone, with an animation playing on top, saved and reopened, exported.

### What can go wrong, and the answer
- The picture has people or text in it: the request forbids both; the user can press again.
- The user wants the character to use something in the background: the card explains it, and the app suggests typing
  it into Animate instead.
- Export: the background has to be in the exported video. That is part of the test in step 5.

---

## Plan 2: how we get to go-live

### Where we are tonight
- Making and editing animations with the AI: passed and frozen (Nov 21). Not touched.
- Money, sign-up, emails, website: done earlier (see the go-live list of Nov 26).
- Multi-Frame: rebuilt tonight in the app copy. It is simpler, and it now draws the change itself on every frame.
  Tested in the real app on the boxer (both gloves red on 115 of 116 frames, the bag solid black on all 116), the
  backflip figure (feet rubbed out) and the dog (recoloured in two passes). Its limits are listed below.

### The steps, in order
1. **Arthur reviews the app copy** (10 minutes, list in the morning report).
2. **Dad does the new-user test:** a new account, no help from us, 10 minutes. Does he understand the flow
   (AI makes it, you change it, you export it) without asking a question? Every question he asks is a thing to fix.
3. **Fix only what steps 1 and 2 find.** No new features in this step.
4. **Arthur says "commit":** the app copy's changes go into the main app (one commit, nothing pushed without the OK).
5. **Dad says "deploy":** the main app goes to the server.
6. **Live check with real money, small:** one sign-up, one animation, one Multi-Frame change, one export, one payment.
7. **Tell the first users.**

### What is not in this go-live (so nobody expects it)
- The background maker (plan 1): right after go-live, or before if dad wants it in.
- Multi-Frame on a phone works the older, simpler way.
- What Multi-Frame still cannot do by itself (it says so on the screen each time, it never guesses):
  - a frame so blurred that two things smear into one (1 of the boxer's 116 frames);
  - ONE of two things that look the same (one glove only): it follows it until it can no longer be sure which is which,
    then the user shows it once and it goes on;
  - a tiny thing whose colour is all over the drawing (the dog's 4-pixel collar: found on about a third of the frames);
  - a shaded character recoloured in one go: the shading it only gets on later frames keeps its old colour, so it
    takes a second pass (paint what is left, press again; about 7 seconds each);
  - a thing that looks nothing like itself on some frames (feet in mid-air): the user drags the box onto it there.

### What would stop go-live
- Anything that loses a user's work, takes money wrongly, or shows a broken screen in the first 10 minutes.
  Everything else can be fixed after.
