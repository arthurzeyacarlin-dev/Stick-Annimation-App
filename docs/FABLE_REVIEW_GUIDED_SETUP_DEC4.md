# The guided tutorial: design review (Dec 4, 2026, 20:20)

Design review after teaching failed 3 times in one day (Oliver's rule). **Plan only: no app file was changed.**
All code paths are in the app copy `/Users/arthurcarlin/Projects/diamond-review/hand-editor/`.
Goal it must reach: `docs/GOAL_PERMANENT_MULTIFRAME_AND_TEACHING.md` part 2, plus Arthur's words of 20:14 and 20:16.

---

## The simple answer (for Arthur)

**Why it kept failing:** the app needs two different things, and every rebuild built only one of them.

1. **A teacher.** It shows a new person the whole way once: tell the AI, see the plan and price, Animate, watch,
   change it, make it longer, export. This is the guided setup you liked.
2. **A lifeguard.** It stays quiet and only helps when someone is really stuck.

At noon the helper deleted the teacher and tried to teach with pop-up tips (30 cards). At 17:00 I built only the
lifeguard (the app went silent: "only a blue dot"). At 18:57 I made the lifeguard talk more (a "Looking for
something?" card, a Help chat). None of that is a tutorial. You never asked for the guided setup to go away. You asked
for it to be better.

**What I recommend building:** one real tutorial, plus the lifeguard that already exists.

- **Every new account gets it by itself.** A welcome card opens on Home: "Welcome to Diamond Animator. Let's make
  your first animation together." One big blue button: **Start the tutorial**.
- **You do the real thing, on the real buttons.** 7 steps. Each step lights up the one real button, says one short
  sentence, and moves on **the moment you press that button**. At the end you have made, changed and exported your
  own first animation. That is how you learn the workflow in about 10 minutes.
- **Nothing is locked.** The old tour blocked every click. This one never does. The rest of the screen is a bit
  darker so the next button stands out, but everything still works.
- **It is the priority, but you can leave.** A small "Leave tutorial" is always there. It asks once ("Leave? You can
  continue any time"), and Home then shows a "Continue tutorial: step 4 of 7" button until you finish or close it.
- **After the tutorial the app is quiet.** Help only when you are really stuck (the struggle detector, kept).
- **No Help me button in the editor.** The AI box there is where you talk. Help me stays on Home and the other pages.
- **Same on phone**, with the card at the bottom above your thumb.

**Time to build:** about 9 hours of work in 8 steps, then one test by you.

**Three things I could not check by reading code** are listed in "Not known yet" near the end.

---

## 1. Why the three rebuilds failed (root causes)

### Root cause 1: two jobs were treated as one
| Job | When | Shape | Who had it |
|---|---|---|---|
| **Teach the workflow** | once, at the start, in order | a guided walk | the old guided setup (`LearnMode.tsx`) |
| **Rescue when stuck** | rarely, any time | one small card | `stuckWatch.ts`, now `brain.ts` |

- **Rebuild 1 (noon, commit `b3f1f85`)** deleted the walk (`LearnMode.tsx`, 295 lines) and tried to teach with the
  rescue shape: 22 timed tips next to buttons. Teaching with a reactive tip engine means many cards: "30 times".
- **Rebuild 2 (17:00, commit `66ef21f`)** fixed the noise by building only the rescue job, well. It explicitly kept
  the walk deleted. Result: nothing teaches. "The app's not really doing anything."
- **Rebuild 3 (18:57, `6b3b72e`, `d1cb51e`, `fb23e8c`)** patched the rescue job to look like teaching (the "lost"
  card, an AI chat in Help me). Still no walk, and now a second place to talk to an AI inside the editor.

Each rebuild answered Arthur's last complaint and nothing else. Nobody held all his sentences at once.

### Root cause 2: both design documents decided against the thing he liked, and nobody asked him
- `docs/TEACHING_REBUILD_PLAN_DEC4.md` section 4, first two rows: "Delete: the welcome pop-up" ("a pop-up before he
  can do anything means tutorial first") and "Delete: the 7-step tour".
- `docs/TEACHING_STRUGGLE_DETECTOR_DESIGN_DEC4.md` section 5: "The 7-step tour that locks the screen: stay deleted."

"Never forced" was read as "no tutorial". Arthur's meaning was "do not trap me and do not nag me". The tour's real
faults were fixable, and they were used as reasons to delete it.

### Root cause 3: the old tour's real faults were never fixed
What the old guided setup did wrong (commit `528689b` and its last version before `b3f1f85`):
1. **It showed, it did not let you do.** A full-screen layer swallowed every click (`528689b` `LearnMode.tsx`, the
   `position: fixed; inset: 0` div with `preventDefault`). You pressed Next 6 to 12 times and had made nothing.
2. **It pointed at the wrong things.** The first version's 6 steps were New Project, Open Project, Help, AI
   Dashboard, the bell, Export. None of them is the workflow.
3. **It was easy to skip by accident.** From Nov 23 the welcome's main button was "Make my first animation", which
   closed the tour for good. Most new users never saw it.
4. **Its memory was in one browser** (`da-learn-v1:{user}` in localStorage). A phone and a computer disagreed.

What it did right, and Arthur remembers: it **opened by itself with a welcome**, it had **one outlined button and
one card at a time**, a **progress bar**, and a **restart in Settings**.

### Root cause 4: it was tested as code, never as a new person
Each rebuild passed unit tests and forced cards from the console. Nobody made a new account and asked "after 10
minutes, do I know the workflow?" That is the only test that matters, so it is written out in section 7.

---

## 2. The system (three parts, one at a time)

| Part | Job | Status |
|---|---|---|
| **A. The tutorial** | teaches the workflow once, by doing it | **new** (this document) |
| **B. The struggle detector** (`brain.ts`, `HelpCard.tsx`) | one card on a genuine struggle with a known cause | **keep**, 3 small cuts |
| **C. Help me** (`HelpBubble.tsx`) | answers on demand, outside the editor | **keep outside the editor**, gone inside it |

**The one rule that stops them fighting:** while the tutorial is active, B shows nothing and C's dot is off.
One teacher on the screen, ever.

---

## 3. The tutorial, step by step

### 3.1 How it looks (everything from the app's own look)
- **Coach card:** the existing help card (`.hcard` in `HelpCard.tsx`): `#111113`, 12 px corners, title 16 px bold,
  one sentence, blue primary button, grey outlined second button. No new colours, no new shapes.
  Buttons use `.hcard-main` (blue, `--da-accent`, hover `--da-accent-hover` with the glow) and `.hcard-plain`
  (outlined, hover `--da-hover`). Close uses the shared `CloseButton` (`src/components/ui/CloseButton.tsx`).
- **Where the card sits:** anchored, never jumping (Arthur, Nov 28: "I want it to just stay anchored"). Computer:
  bottom centre; top centre only when the lit button is underneath it (the rule already in `HelpCard.tsx`, `top`).
  Phone: full width at the bottom, above the tab bar or the tools tabs (the `strip` rule already there).
- **The lit button:** the existing blue ring (`.hcard-ring`, `ringFor` in `src/lib/learn/place.ts`) around the real
  button, kept on for the whole step and following the button if the page moves.
- **Priority without a lock:** a soft dark layer (`rgba(0,0,0,.45)`) over everything except the lit button, with
  `pointer-events: none`. It is a picture only. Every click goes through. Never over the canvas while the animation
  plays (steps 4 to 7 use the ring only, no dark layer, so he can see his animation).
- **Progress:** in the card's top line: "Tutorial · 3 of 7" with 7 small bars (the old bar's look, blue `#0066ff`).
- **Leave:** a quiet text button "Leave tutorial" in the card, on every step. One confirm card:
  "Leave the tutorial? You can continue any time from Home." Buttons: **Keep going** (blue) / **Leave** (outlined).
- **Skip one step:** "Skip this step" appears only on steps that cost credits or can fail (5, 6).
- **Reduced motion:** no pulsing when the system asks for less motion (the old CSS already did this).

### 3.2 Who gets it
- **Every new account, by itself.** New = no teach record and no projects (the test `startRecord` in `brain.ts`
  already makes). The welcome opens on the first time Home is really showing and the age question and email-confirm
  screen are not in the way.
- Older accounts never get it by itself. Settings → Help → **Start the tutorial** runs it for anyone.
- Saved **on the account** (preferences key `teach`, new schema `teach/v3`, field
  `tutorial: { state: "new" | "active" | "left" | "done", step: number, startedAt: number }`), written at once on
  every step change, with the browser copy `teach.ts` already keeps. So a reload, another tab or a phone continues
  at the same step.

### 3.3 The welcome (step 0)
A centred card over Home (the old welcome's place and size, 420 px wide, the diamond logo on top):

> **Welcome to Diamond Animator**
> Let's make your first animation together. It takes about 10 minutes, and at the end it is yours to keep.
> **[ Start the tutorial ]** (blue)   *I'll look around first* (quiet text button)

- **Start the tutorial** → step 1.
- **I'll look around first** → the card closes, state "left" at step 1, and Home shows the Continue button (3.6).
  No confirm here: he has not started anything.
- There is no X and no "Don't show again". Two clear choices are less confusing than three. Esc = "I'll look
  around first".
- Phone: the same card, full width with 16 px margins, buttons 44 px tall, one above the other.

### 3.4 The seven steps

Each step: **lit** = the real button with the ring, **ends** = what the user does that moves on (never a Next
button unless said), **phone** = what differs.

**Step 1 of 7 · Tell the AI what happens** (Home)
- Lit: the animate box, `[data-tour="animate-home"]` (`MainScreen.tsx:124`).
- Card: "**Tell the AI what happens.** Type anything, like 'a stick figure does a backflip', then press Animate.
  Nothing is made yet: you see a plan and its price first."
- Card button: **Give me an idea** (outlined). It fills the box with one of the app's own ideas (the 24 ideas the
  box already rotates). He can change the words.
- Ends: the form is sent (`brainSay({ kind: "animate", from: "home" })`, already there at `MainScreen.tsx:103`).
  A new project opens with the AI window. If he presses New project instead, the AI window opens too
  (`MainScreen.tsx:105`), and the step moves to the AI's message box (`form[aria-label="AI Animator message
  composer"]`) with the same words; it then ends on `ai-sent`.
- No credits yet (live app: the free trial starts when the email is confirmed): the card says "**First, confirm
  your email.** Your free trial starts the moment you type the 6-number code." and lights the confirm box
  (`input[aria-label="The 6-digit code"]`). It becomes step 1 again when credits arrive.
- Phone: the same box on Home. The keyboard hides the tab bar already; the card sits above the keyboard.

**Step 2 of 7 · The plan and its price** (editor, AI window)
- Lit: the plan card, the last `[data-v1-gate]` (`V1AnimatorThread.tsx:463`).
- While the AI thinks: card "**The AI is writing your plan…**", no ring.
- If the AI asks a question first: card "**The AI has a question.** Pick an answer and press Continue." Lit: the
  question card. Ends when the plan card shows.
- When the plan shows: "**This is the plan and its price.** Nothing is made and no credits are used until you
  say yes. Not right? Press Change it and say what should be different."
- If the plan card shows the first-picture button (`[data-v1-show-picture]`): the ring is on that button and the
  last sentence is "Press it to see the first picture." When the Animate button appears, the ring moves to it.
- Ends: he presses Animate on the plan (`brainSay({ kind: "animate", from: "plan" })`, `V1AnimatorChat.tsx:280`).
- This replaces must-read "gate-price" for tutorial users (marked seen).
- Phone: same, the plan card is in the AI sheet; the coach card goes to the top so it never covers Animate.

**Step 3 of 7 · It is being made** (waiting)
- No ring. Card: "**Your animation is being made.** This takes a minute or two. Here is the whole way, so you know
  what comes next:" then the map, 5 short words with the current one blue:
  **Animate → Watch → Change it → Make it longer → Export**.
- This uses the dead waiting time to teach the workflow in one line. Nothing to press.
- Ends: the animation lands (`brainSay({ kind: "landed" })`, `aiDock.tsx:93`).
- If it fails (`ai-failed`): "**That didn't work, and no credits were used.** Press Try again, or say it a bit
  differently." Back to step 2's waiting state on the next send.

**Step 4 of 7 · Watch it**
- Lit: **Watch it** on the "It's yours" card (`.ai-landed-primary`, `aiDock.tsx`), or Play
  (`[data-tour="play"]`, `DrawingTimelineRow.tsx:2196`) if that card is closed.
- Card: "**It's yours. Watch it.** These are real frames on your canvas. Press Play (or Space)."
- Ends: he watched it (`watched`: 10 s of play or he stopped it after 2 s; `HelpCard.tsx` already detects this).
- Phone: same buttons.

**Step 5 of 7 · Change it by hand with Multi-Frame** (three small moves, one card each, "5 of 7" stays)
- 5a. Lit: the Multi-Frame button (`[data-tour="fix-frames"]`, `DrawingToolBar.tsx:81`). Card: "**Now change
  something.** Multi-Frame is free: change one thing on ONE frame and it does the same on every frame. Turn it
  on." Ends: `mf-on`.
- 5b. Lit: the Fill tool (`[data-workspace-tool="fill"]`), then the canvas. Card: "**Change ONE thing on this
  frame.** For example: pick Fill, pick a colour, click the thing." Ends: `mf-change-waiting` (the blue button
  appeared).
- 5c. Lit: the blue button (`[data-v1-fix-range-go]`). Card: "**Now put it on every frame.** Check the blue box is
  on your thing, then press the blue button." Ends: `mf-done`. Then one line for 4 seconds: "Done on every frame.
  Slide through the frames to check."
- If Multi-Frame says it can't tell which thing he means (`mf-cant`): the card says the panel's own truth,
  "**Multi-Frame needs ONE change.** Press Undo and change just one thing." Twice in a row: the card adds
  **Skip this step** as the blue button. A tutorial must never end in a dead end.
- The second way is said once, not done (it costs credits): after 5c the card says for one screen, with a **Next**
  button: "**The other way: ask the AI.** Type 'make him jump higher' in the AI box. You see the price first."
  Lit: the AI field (`.ai-top-field`).
- **Skip this step** is on every card of step 5.
- This replaces must-read "two-ways" for tutorial users (marked seen).
- Phone: 5a lights the Tools tab first if the Multi-Frame button is not on the screen (`.pe-draw-tab`), then the
  button.

**Step 6 of 7 · Make it longer**
- Lit: the **Make it longer** step of the Workflow row (`FlowStrip.tsx:75`, needs the tag `data-tour="longer"`).
  If the row is closed, or on a phone (no row there): the AI field (`.ai-top-field` / `[data-pe-tab="ai"]`).
- Card: "**Make it longer.** Press here and say what happens next, like 'Then he bows'. You see the price before
  anything is made." Buttons: **Skip this step** (outlined) and nothing else.
- Ends: he sent it (`ai-sent`), or Skip. If he sends, the tutorial waits quietly through the plan and the making
  (the cards of steps 2 and 3, without counting up) and continues at step 7 when it lands.
- Why skippable: it costs credits. The tutorial must teach it, not make him pay twice.

**Step 7 of 7 · Export**
- 7a. Lit: Export in the top bar (`[data-tour="editor-export"]`, `DrawingTopBar.tsx:445`). Card: "**Last step:
  export.** Exporting is free. Press Export." Ends: the export screen is up (`place === "export"`).
- 7b. Lit: the export screen's own Export button (needs the tag `data-tour="export-go"` in
  `AnimationExportFlow.tsx`). Card: "**Pick Video, then press Export.** The file goes to your Downloads." Ends: the
  export finished (the place that sets "Downloaded … it's in your Downloads folder", `AnimationExportFlow.tsx:329`,
  sends a new note `exported`).
- Phone: 7a lights wherever Export is in the phone editor (see "Not known yet" 3).

**The end card** (centred, like the welcome)
> **You made your first animation.**
> You know the whole way now: Animate → Watch → Change it → Make it longer → Export.
> Stuck later? Ask the AI at the top of the editor. On every other page, press Help me.
> **[ Done ]**

State "done". The tutorial never opens by itself again on this account, on any device.

### 3.5 What "never forced, but the priority" means here (the decision)
Arthur said two things: "never forced, never irritating" (permanent goal, point 3) and "a tutorial always pops up…
it needs to be guided… the priority before they move on" (20:16). Both are met like this:

| Question | Decision | Why |
|---|---|---|
| Does it open by itself? | **Yes, on every new account.** | His 20:16 words. An offer nobody notices teaches nobody. |
| Can he leave? | **Yes, always, in two clicks** (Leave tutorial → Leave). | A tutorial he cannot leave is the "forced, irritating" thing he banned. An experienced animator must be able to go. |
| Why two clicks and not one X? | One accidental click must not throw the tutorial away. | That is how the Nov 23 welcome lost most users. |
| Does it block clicks? | **Never.** | He does the real thing on the real buttons, so they must work. |
| What if he clicks somewhere else? | The tutorial waits. The card shrinks to one line, "Tutorial · step 4 of 7 · **Back to it**", and the ring comes back when the lit button is on the screen again. | Exploring is allowed. It is never punished and never nagged. |
| What if he leaves? | Home shows one button, "Continue tutorial · step 4 of 7", until he finishes or closes it with its X. Closed = gone for good (Settings can restart). | The priority stays visible without popping up again. A closed card never comes back. |
| Does it come back after a reload? | An **active** tutorial continues at the same step. A **left** one stays left. | It is his choice both ways. |

### 3.6 The Continue button on Home
A row above the animate box, in the look of Home's own action buttons (`MainScreen.tsx` `styles.action`):
"**Continue tutorial** · step 4 of 7" with a `CloseButton`. Only when state is "left". Pressing it reopens the
tutorial at that step: steps 4 to 7 need his animation, so it opens his latest project first (the same call as
"Pick up where you left off"); if he has no animation yet it starts at step 1.

---

## 4. How it fits with the struggle detector and Help me

### B. The struggle detector (`brain.ts`, `HelpCard.tsx`, `stuckWatch.ts`): KEEP
It is the right design for the rescue job, and its rules are what Arthur asked for (quiet, closed = closed).
Three changes:

| Change | Why |
|---|---|
| **Silent while the tutorial is active** (`cardsOn()` also needs tutorial state not "active") | One teacher at a time. |
| **Drop the "Looking for something?" card and the wander/find dot** (`brain.ts`, the `lost` block in `tick`, `dot("wander")`, `dot("find")`, `dead-clicks`) | It was rebuild 3's patch for "the app does nothing". The tutorial now does that job. A card with no known cause is the "guides me when I'm not stuck" he banned. |
| **The two must-reads count as seen for anyone who did those tutorial steps** | They are steps 2 and 5. Never taught twice. They stay for a user who left the tutorial before them. |

Everything else stays: the 13 cause cards, one card per 3 minutes, closed once = never again, never while writing
or dictating, 3 closes in a row = off, Settings on/off.

### C. Help me (`HelpBubble.tsx`): KEEP outside the editor, GONE inside it
- **Inside the editor: no button** (already done today, uncommitted: `HelpBubble.tsx`, `{!corner && …}`). Finish
  it: also remove the editor-only code that placed it (`corner`, `data-in-editor`) and the "Not what you meant?
  Ask" link on help cards **when in the editor** (it opens the Help panel). In the editor that link becomes
  "Ask the AI" and opens the AI box (`openAi()` in `HelpCard.tsx`).
- **Outside the editor** (Home, AI Dashboard, Plans, Settings): keep the button, the instant next-step answer and
  the question box. That is goal point 4 ("one obvious place answers at once").
- **The quiet dot on Help me: drop.** "Only a blue dot" was his complaint, and with no button in the editor it has
  nowhere to show where struggles happen.
- Hidden while the tutorial's welcome or end card is up (never two things asking for attention).

### Other things that pop up for a new account (must be held back during the tutorial)
From `app/layout.tsx` and `aiDock.tsx`. Each already reports itself or is easy to check:
- **"It's yours" card:** kept, it is step 4's button.
- **Review ask on that card** (`TestimonialAsk`): not while the tutorial is active.
- **Trial cards** (`TrialNudge.tsx`): not while the tutorial is active.
- **Email-confirm float** (`EmailConfirmFloat`): stays (dad's rule), it is step 1's "first, confirm your email".
- **Workflow row** (`FlowStrip.tsx`): stays as the map; step 6 lights its third button.

---

## 5. Reuse from commit 528689b, and what is new

**Reuse (get it with `git show b3f1f85^:src/components/learn/LearnMode.tsx`, the last and best version):**
| Piece | From |
|---|---|
| The welcome card: layout, logo, scrim, sizes (`da-learn-scrim`, `da-learn-welcome`) | last `LearnMode.tsx` |
| `visible` / `firstVisible` / find by `data-tour` tag (never by a button's words) | last `LearnMode.tsx` |
| The loop that keeps the ring on a button that moves (120 ms, only updates on a change of 0.5 px) | `528689b` |
| The progress bar with filling segments | `528689b` |
| The anchored card position (bottom centre, top when it would cover the button) | last `LearnMode.tsx` (Nov 28) |
| "Leave?" confirm with Keep going as the blue button | `528689b` ("Stop learn mode?") |
| Settings restart row | `528689b`, now under Settings → Help |
| The `data-tour` tags already on the real buttons | still in the code today |

**Do not bring back:**
| Piece | Why |
|---|---|
| The click-blocking layer | the cause of "forced" |
| Next / Stop as the way forward | he learns by pressing the real button |
| Going to pages and clicking New project for him | the app must never act for him |
| `da-learn-v1` in localStorage | one browser only; use the account record |
| The steps about Open Project, the bell, the AI Dashboard | not the workflow |
| "Make my first animation" as a way out of the tour | it IS the tour now |
| "Got it" waiting 5 seconds | nothing in the tutorial waits on a clock |

**New:**
| File | What |
|---|---|
| `src/lib/learn/tutorial.ts` (+ `tutorial.test.ts`) | plain logic, no window: the 7 steps, which note ends which step, skip, leave, continue, away/back. Tested with `node --test` like `brain.ts`. |
| `src/components/learn/Tutorial.tsx` | the welcome, coach card, ring, soft dark layer, progress, leave confirm, end card, Home's Continue button |
| `teach/v3` in `brain.ts` / `teach.ts` | adds the `tutorial` field; `teach/v2` records are read as "done" (older accounts) |
| 2 tags + 1 note | `data-tour="longer"` (`FlowStrip.tsx:75`), `data-tour="export-go"` and `brainSay({ kind: "exported" })` (`AnimationExportFlow.tsx`) |

**Not touched** (safety rules): the AI animator and its replies, Sonnet, prices, saving, login, the drawing and
export engines, Multi-Frame's own logic. The tutorial only **listens** (the notes screens already send) and
**points**. The two tags and the one note are attributes and one line that change no behaviour.

---

## 6. Build order (about 9 hours)

One step at a time, each tested before the next. No code edit while a test tab is open on the dev server.

| # | Step | Hours | Done when |
|---|---|---|---|
| 1 | `tutorial.ts`: steps, endings, skip, leave, continue, away/back + tests | 1.0 | `node --test src/lib/learn/tutorial.test.ts` passes every path in 3.4 and 3.5 |
| 2 | Record `teach/v3` (new / active / left / done), new-account rule, saved at once, read on another device | 0.75 | tests: reload keeps the step; an older account is "done" |
| 3 | `Tutorial.tsx` on a computer: welcome, coach card, ring that follows, soft dark layer, progress, leave confirm, end card | 1.5 | every card seen in Chrome from the dev console helper, look compared side by side with a help card and Home's buttons |
| 4 | Wire steps 1 to 4 (Home → plan → making → watch), incl. the question card, first-picture button, failure, no-credits | 1.25 | steps 1 and 2 pass in Chrome up to the plan card (no paid call yet) |
| 5 | Wire steps 5 to 7 (Multi-Frame 5a-5c, the AI way, longer, export) + the 2 tags and the `exported` note | 1.25 | passes in Chrome on an existing saved AI animation (no paid call) |
| 6 | Phone: card place, 44 px buttons, Tools tab, AI sheet, export | 1.0 | passes with `?device=phone` at 390 px wide |
| 7 | Fit: brain silent during the tutorial, must-reads folded in, "lost" card and dots removed, Help me fully out of the editor, review ask and trial cards held back, Home's Continue button, Settings → Help → Start the tutorial, the assistant's words about the tutorial (`assistantKnowledge.ts`) | 1.0 | `brain.test.ts` updated and passing |
| 8 | The full Chrome test of section 7, computer then phone, fix what it finds | 1.25 | every line of section 7 passes |
| | **Total** | **about 9** | |

**Money:** the section 7 test needs real animations. Computer run: 1 short one (step 6 is skipped in one run and
done in none, to save a second video). Phone run: 1 short one. **2 paid videos in total, each needs Arthur's OK
first.** Steps 1 to 7 of the build use saved animations and cost nothing.

---

## 7. The Chrome test the PM passes before Arthur sees it

In the app copy, in Chrome, the PM clicking as a new person. Never restart the app copy. One heavy thing at a time.

### Run A: computer, a brand-new account
| # | Do | Must appear | Must NOT appear |
|---|---|---|---|
| 1 | Sign up with a new email, answer the age question | Home, then the welcome card by itself within 2 seconds | Help me dot, trial card, any help card, the card before the age question is answered |
| 2 | Look at the welcome | Logo, the two sentences, blue **Start the tutorial**, quiet "I'll look around first" | an X, a third button, a countdown |
| 3 | Press Start the tutorial | "Tutorial · 1 of 7", ring on the animate box, the rest slightly darker | anything locked: click the account menu, it must open |
| 4 | Press Give me an idea, then Animate | a new project, the AI window, card "The AI is writing your plan…" | a second card of any kind |
| 5 | Wait for the plan | "2 of 7", ring on the plan card, then on its button | the old "Nothing is made yet" must-read on top of it |
| 6 | Press Change it, type a small change, send | the tutorial waits, then the ring is back on the new plan | the step counting up |
| 7 | Press Animate (paid, OK'd) | "3 of 7" with the 5-word map, Animate in blue | a ring, a Next button |
| 8 | While it is made, click around the editor | everything works; card shrinks to the one line with **Back to it** | a card saying he is lost |
| 9 | It lands | "4 of 7", ring on **Watch it** | the review ask, the "Nice, you made your animation!" must-read |
| 10 | Press Watch it, let it play 10 s | "5 of 7", ring on the Multi-Frame button, no dark layer over the canvas | the card covering the canvas centre |
| 11 | Turn Multi-Frame on, Fill one thing, press the blue button | 5a → 5b → 5c each end by themselves; "Done on every frame"; then the "other way: ask the AI" card with Next | a step that only ends with a button in the card |
| 12 | Press Next | "6 of 7", ring on Make it longer in the Workflow row | |
| 13 | Press Skip this step | "7 of 7", ring on Export | credits used |
| 14 | Press Export, pick Video, press Export | 7a → 7b, the file in Downloads, then the end card | |
| 15 | Press Done | plain editor/Home, nothing else | the tutorial again, ever |
| 16 | Reload, sign out is NOT pressed, open Home | no welcome, no Continue button | |
| 17 | In the editor, look at every corner | **no Help me button** | a help button or dot of any kind |
| 18 | On Home, AI Dashboard, Settings | Help me button, bottom right | a dot on it |
| 19 | In a project with nothing drawn, press Export twice | the "Trying to export?" help card (the detector still works) | |
| 20 | Close that card with X, do it again | nothing | the card coming back |

### Run B: leaving and coming back (a second new account, no paid call)
| # | Do | Must appear | Must NOT appear |
|---|---|---|---|
| 1 | New account, on the welcome press "I'll look around first" | Home with "Continue tutorial · step 1 of 7" | the welcome again after a reload |
| 2 | Open Settings, AI Dashboard, a new blank project, draw | nothing from the tutorial | any card |
| 3 | Home → Continue tutorial | step 1 | |
| 4 | Send an idea, at the plan press Leave tutorial | the confirm, **Keep going** is the blue one | leaving with one click |
| 5 | Press Keep going, then Leave tutorial → Leave | tutorial gone; Home shows "Continue tutorial · step 2 of 7" | |
| 6 | Reload in the middle of an active step (press Continue first) | the same step after the reload | step 1 again |
| 7 | Close the Continue button with its X, reload | no button | the button back |
| 8 | Settings → Help → Start the tutorial | the tutorial from step 1 | |
| 9 | Sign in to an OLD account with projects | nothing by itself | the welcome |

### Run C: phone (`?device=phone`, 390 px wide; a third new account, 1 paid video OK'd)
The same as Run A, plus: the card is full width at the bottom and never under the keyboard, the tab bar or the
tools tabs; every button in it is at least 44 px tall; the ring is fully on the screen; step 5a lights the Tools
tab first when needed; nothing scrolls sideways.

### Look check (Arthur is strict about this)
For the welcome, coach card, confirm, end card and Continue button, on computer and phone: same background, border,
corner size, font and button heights as a help card and Home's buttons; hover on the blue button = brighter blue
with the glow; hover on the outlined button = grey fill; the close X is the shared `CloseButton`; a keyboard Tab
shows the app's blue focus outline.

### The last question (the PM answers it honestly, in writing)
"I never used this app. After Run A, can I say the workflow out loud and find every button of it with no video?"
If no, it is not ready for Arthur.

---

## Not known yet (checked by reading code only; nothing was run)

1. **Does the AI in the editor answer a how-to question** ("how do I change the colour?") and what does it cost?
   I found no code for it in `src/lib/ai/v1Animator`. Arthur's reason for no Help me in the editor is that "they
   can just talk to the animator". The PM must try it in Chrome. If the AI does not answer such questions well,
   that is a change to AI replies and needs Arthur's OK; it is outside this plan.
2. **Multi-Frame on a brand-new clip.** Step 5 depends on it working on whatever the new user animated. Its own
   goal (permanent goal part 1) is not fully met yet. The tutorial is safe either way (Skip this step, and the
   honest "needs ONE change" card), but if it fails often the first impression suffers. Run A step 11 shows it.
3. **Where Export is in the phone editor.** I did not find its tag. The PM finds it in step 6 of the build.
4. **An account with no free trial** (an inbox that already had one) has no credits for step 2. Decision in this
   plan: step 1 then says "You have no credits left" with **See plans** and the normal Leave. I did not build a
   free sample animation for them; say so if Arthur or Oliver want one.
5. The hours are estimates from the size of the old `LearnMode.tsx` (295 lines) and today's `HelpCard.tsx`.

## Decisions for Arthur (everything else is decided)
1. **OK to build this?** (about 9 hours, 8 steps.)
2. **OK for 2 short paid test animations** for the final test (one computer, one phone)?
3. The welcome's second button says "I'll look around first". OK, or other words?
