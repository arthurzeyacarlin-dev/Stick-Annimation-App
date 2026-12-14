# Teaching: the struggle detector (design review, Dec 4)

A design only. No app file was changed. Nothing here is built or tested yet.
Code read: the app copy `diamond-review/hand-editor/src` and the old teaching in `diamond-review/backups/TEACH-DEC4-STEP*/`.
I did not run the app for this review. The causes below come from reading the code, not from a recording of Arthur's test.

## The simple answer

**Why it annoys you.** Today's teacher is a **timer**, not a struggle detector. It has 22 small tips, and most of them fire because
*some seconds went by* or because *you are on a certain page*. Closing a tip only closes **that one tip**, so about 20 seconds
later the next one comes. That is your "30 times". And a closed tip is only remembered until the page reloads.

**What to build instead.** Three things, and nothing else:

1. **Silence while you work.** No tip ever fires because of time or because of where you are.
2. **A struggle score (the math).** The app counts only real signs of trouble: something you tried **could not work**, or you
   **repeated the same thing with no result**. Looking around scores zero. When the score is high enough *and* the app knows the
   exact cause, it says one thing: "It looks like you're trying to X. Do this, this and this."
3. **One Help button, the same on every screen.** Press it and it answers at once from what is on your screen. Under the answer
   you can type any question and a cheap AI answers, knowing what you were just doing.

**Two hard rules, checked by tests:** a card you closed never comes back by itself, ever. And a person who is just exploring
gets zero cards.

---

## 1. Why today's version annoys him (root causes in the code)

All paths are inside `diamond-review/hand-editor/src/`.

### Cause A: tips fire on a timer or a page, not on a struggle (the main cause)

`lib/learn/brain.ts:303-331` (`wants`) decides when each tip "fits". Almost none of the rules is a struggle:

| Tip | When it fires | Line |
|---|---|---|
| credits tip | you are on the AI Dashboard. That is all. | 320 |
| plans tip | you are on the Plans page. That is all. | 321 |
| "Type what you want…" | 6 s on Home without a click | 318 |
| "Say what happens…" | AI window open 8 s without typing | 315 |
| "Pick the Pencil…" | 8 s after closing the AI window empty | 325 |
| "Press F7…" | 6 s after you drew one line | 326 |
| "Press Play…" | 10 s without a click | 322 |
| "Click any frame…" | 8 s after you pressed Play | 323 |
| "Export…" | 20 s without a click after 2 plays | 324 |
| "Undo is up here" | the first time you draw on the AI's animation, at once | 199, 317, 406 |
| "Draw on your own layer" | after 3 lines on the AI's animation | 327 |

Stopping to think for 8 seconds is not being stuck. Drawing a line is not being stuck. So it teaches while you work fine.
This was the plan on purpose ("teach the next step"), so it is a design fault, not a small bug.

### Cause B: closing a tip only silences that one tip

`brain.ts:278-289` walks the list of 22 tips (`ORDER`, line 403) and shows the first one that fits. A close blocks only that
tip's id (`closedVisit`, line 220). The only pause is 20 s after a close and 45 s between tips (`brain.ts:136`, used at 283).
Must-reads and "follow" tips skip even that pause (`brain.ts:282`, `FOLLOW` at 406).
There is no rule "he closed two tips, so stop". Close one, get the next. That is "it's still popping up every time".

### Cause C: "closed" is forgotten when the page reloads

- `brain.ts:143`: `closedVisit` lives only in memory. A new `Brain` is made on every page load (`lib/learn/teach.ts:88`).
- `brain.ts:222`: a tip is only saved as "learned" after it was closed **twice**. So every tip is allowed to come back at least once.
- `brain.ts:218`: a closed **stuck** tip returns before anything is saved. It is never counted as closed at all, so it can come
  again on every visit. (The line reads `this.current === null && …` right after `this.current = null`, so that half is always true.)
- `brain.ts:145` and `lib/learn/stuckWatch.ts:45`: "said once" for stuck tips is also memory only.
- `teach.ts:50`: the record is saved 0.8 s later. A reload inside that time loses the close.
- The app copy's dev build reloads the page by itself after edits, so in testing "one visit" can be a few minutes.

### Cause D: the "you look lost" rule mistakes exploring for being stuck

`brain.ts:389-399` (`checkLost`):
- Computer: the mouse passed over 5 different buttons in 30 s and there was no click for 20 s (`brain.ts:393`). Every button the
  mouse crosses counts (`components/learn/NextTip.tsx:131-136`). That is exactly what looking around is.
- Phone: no tap for 20 s with an animation open. Time alone (`brain.ts:393`, the `v.phone ?` half).
- Then it **guesses** what you want: "turn on Multi-Frame" or "ask the AI" (`brain.ts:396-398`), with no sign that you want either.
- This runs for older accounts too (level "less"), so Arthur's own account gets it.

### Cause E: some cards cannot be closed for 5 seconds

`NextTip.tsx:255`: on a must-read the X is switched off while the 5-second count runs. "I try to remove them" and nothing happens.
There are three must-reads (`brain.ts:337-339`), and the Multi-Frame one repeats what the Multi-Frame panel already says itself.

### Cause F: help on demand is hard to find and cannot answer a question

- In the editor the round help button is hidden. Help is the **Workflow** button or the menu Help → "What do I do now?"
  (`components/workspace/ai/FlowStrip.tsx:60-67`, `components/workspace/DrawingWorkspace.tsx:11125`). "Workflow" does not say "help".
- The answer is one fixed sentence per page (`brain.ts:367-386`). On Settings or Export it says "Everything here saves by itself"
  (`brain.ts:376`), whatever your problem is.
- An asked tip never times out and follows you to other pages (`brain.ts:235`, `264`).
- The Help assistant (the AI) does not know what is on your screen: its request holds only your words and the chat
  (`lib/assistant/assistantContracts.ts:213`). So it cannot say "you are in Multi-Frame, step 2".

### Cause G: the card looks at the clock four times a second

`NextTip.tsx:220`: every 250 ms it asks "any tip now?". A design built on a ticking clock will always find a moment to speak.
The good stuck signs already in the code are **events** (something happened), not clock ticks.

### What is already good (keep it)

`lib/learn/stuckSigns.ts` has four real signs with tested numbers: the same fix by hand on 6 frames (line 30), Fill then Undo
3 times (42), Fill that leaks twice (52), pressing a switched-off button 3 times and saying **why** it is off (61-63).
"Never while writing or dictating" (`stuckWatch.ts:22-41`) is also right. One rule there is dead code: `noteLookingAround`
(`stuckWatch.ts:65`) is never called.

---

## 2. What was better about the old card

Old files: `backups/TEACH-DEC4-STEP8/files/src/components/learn/QuickTip.tsx`, `FirstAnimationGuide.tsx`, `LearnMode.tsx`, and
`backups/TEACH-DEC4-STEP6/files/src/lib/learn/guidance.ts`.

1. **Shown once, remembered when shown.** The first-animation card was saved as "seen" on the account *before* it appeared
   ("never twice", `FirstAnimationGuide.tsx`, the `writeAccountJson` call before `setStep(0)`). Old lessons were marked seen the
   moment they showed (`QuickTip.tsx:26`). Today a tip must be closed twice.
2. **It only spoke on an event.** `QuickTip` showed only when a stuck sign fired (`QuickTip.tsx:20-29`). No clock.
3. **It left by itself** after 14 seconds (`QuickTip.tsx:27`). Today a tip waits until you obey or close it.
4. **One calm place.** Bottom centre, always the same spot. Today the card jumps next to a different button each time, with a
   blue ring, so the eye is pulled around the screen.
5. **"Got it" always worked** on the small card. No wait.
6. **Few cards.** One tour (once), one card after the first animation (once), stuck tips. Today: 22 tips plus stuck tips.
7. **A title and a full, clear sentence** on the first-animation card, with two real buttons (Ask the AI / Try Multi-Frame).

What the old one did badly (do not bring back): the 7-step tour that locked the screen (`LearnMode.tsx`), and no way to ask.

---

## 3. The new design

### 3.1 The three parts

| Part | What it is | When it shows |
|---|---|---|
| **Quiet** | Nothing. | Always, while he works or explores. |
| **Struggle card** | The old card: bottom centre, one title, 1-3 short steps, one button that does step 1, and "Not now". | Only when the struggle score passes the line **and** the cause is known. |
| **Help me** | One button, same corner on every screen, the editor too. | Only when he presses it. |

Plus the **must-read cards with the 5-second blue glow**, for two things only (3.7).

### 3.2 The struggle score (the math)

The app keeps a short list of what just happened (the last 3 minutes, in memory, nothing sent anywhere). Every **sign** adds
points to one **topic** (what he seems to be trying: export, Multi-Frame, fill, drawing, the AI, credits, finding a tool).

- **Hard sign = 3 points.** He did something that cannot work. This is a fact, not a guess.
- **Soft sign = 1 point.** He repeated something with no result.
- Points **fade**: each point is worth half after 45 seconds.
- **Any success sets every topic to 0**: a line that stays, a Multi-Frame change he keeps, a message sent to the AI, Play, a
  finished export, opening a project.
- The card shows when **one topic reaches 3 points**. So: one hard sign, or three soft signs about the same thing close together.
- Time alone is worth **0**. Moving the mouse is worth **0**. Hovering is worth **0**. Visiting a page is worth **0**.

### 3.3 The signs and their numbers

Hard signs (3 points, answer at once, because his action just failed):

| # | Sign (measured how) | Topic | It says |
|---|---|---|---|
| H1 | Export opened or pressed with no frames that have a drawing | export | "There is nothing to export yet. Make an animation first: type it for the AI, or draw." [Ask the AI] |
| H2 | A switched-off button pressed 2 times in 10 s (today: 3 in 6 s) | that button | "That is off because: (the button's own reason). Do this first: …" |
| H3 | Fill that cannot pour (a gap), 2 times in 60 s (kept) | fill | "That shape has a gap, so Fill runs out. Close the gap with the Pencil, then fill." |
| H4 | Animate pressed without enough credits | credits | "You need N more credits. Drawing and Multi-Frame are free." [See my usage] |
| H5 | The AI answered "I can't change that" (the `ai-cant` note, kept) | AI | "The AI can't change looks after animating. Multi-Frame can: change it on one frame." [Show me] |
| H6 | Multi-Frame's blue button pressed with no change made, or Multi-Frame said "I can't tell which thing you mean" | Multi-Frame | "Multi-Frame needs ONE change on ONE frame first. 1. Pick a frame. 2. Change one thing. 3. Press the blue button." |
| H7 | Drawing on a locked or hidden layer, 2 strokes that leave nothing | drawing | "This layer is locked (or hidden), so nothing shows. Click the lock in Layers." |
| H8 | Phone: 3 taps on the canvas with no drawing tool picked (kept) | tools | "Your tools are in Tools at the bottom." |
| H9 | Play pressed 2 times on a project with one frame | play | "There is only one picture, so nothing moves. Add frames (F7) or ask the AI." |
| H10 | Something needs a confirmed email and he tries it | account | "Confirm your email first: the 6-number code is in your inbox." |

Soft signs (1 point each; 3 on one topic within about a minute = a card):

| # | Sign (measured how) | Topic |
|---|---|---|
| S1 | Undo right after the same kind of action, 3 times in 60 s (do, undo, do, undo…) | that tool |
| S2 | The same panel or menu opened and closed with nothing chosen inside, 3 times in 40 s | finding a tool |
| S3 | Screen ping-pong: 4 switches between the same two screens in 60 s with no success between | where he keeps going |
| S4 | Multi-Frame change put on, then undone, 2 times in 3 minutes | Multi-Frame result wrong |
| S5 | Multi-Frame box dragged on 5 frames in a row | Multi-Frame box |
| S6 | The same request to the AI sent again in other words after a "can't" or a failure, 2 times | AI |
| S7 | The same fix by hand on 6 frames of the AI's animation in 3 minutes (kept) | Multi-Frame |
| S8 | No action for 25 s **right after** an error message or a failed action (the only place time counts) | that error's topic |
| S9 | 6 different tools picked in 20 s with no stroke at all | finding a tool |
| S10 | 4 fast clicks on the same spot that is not a button (within 2 s) | what is under the click |

These numbers are first guesses. Step 2 of the build proves them with the scenario tests before any card is shown.

### 3.4 Genuine struggle or just exploring?

| Exploring | Struggling |
|---|---|
| Many **different** things, each once | The **same** thing again and again |
| Nothing fails | Something failed, or gave nothing |
| Opens a panel, looks, **uses** it or moves on | Opens and closes the same panel 3 times |
| Stops to think | Stops **right after an error** |

Three safety locks on top of the score:

1. **No known cause, no card.** If the score is high but the app cannot name the cause and the fix, it shows no card. The Help
   button gets a small dot instead. A vague "need help?" card is fake guidance.
2. **Never while he is busy:** writing or dictating (kept), a clip playing, the AI making, a menu open, the pointer down.
   A struggle card waits up to 30 s for a free moment, then is dropped.
3. **Rate limit:** at most one struggle card in 3 minutes.

### 3.5 What a card says

Always this shape, in the app's real words for the real buttons:

> **Trying to export?**
> There is no animation in this project yet.
> 1. Type what you want in the AI box at the top. 2. Press Animate. 3. Then Export.
> [Ask the AI]  [Not now]  ·  *Not what you meant? Ask*

- The title names what he is **trying to do**. The steps are things he can do right now. One button does step 1 for him.
- It fills in real facts: "frame 12", "you need 40 more credits", the off button's own reason.
- "Not what you meant? Ask" opens Help me with the question box, so he can talk back.
- At most 3 steps. If it needs more, the button opens Help me with the full answer.
- It leaves by itself after 20 seconds, or the moment he does step 1.
- Only promise what works (`docs/V1_EDITING_LIST.md`), as today.

### 3.6 The hard rules about coming back

1. **Closed once = never again by itself.** X, "Not now" or the button: that card's id is saved on the account **at once**
   (and in the browser's own storage in the same moment, so a reload cannot lose it). Not after two closes.
2. **Left by itself, never touched:** it may show one more time ever, then it also counts as closed.
3. **If the same trouble happens again after a close:** no card. The Help button shows a dot, and pressing it gives that answer.
4. **Two cards closed within 10 minutes = silent for the rest of the visit.** He is telling us he does not want it.
5. **Three cards closed in a row over any time, with no card's button ever pressed = automatic cards stop for this account.**
   Help me still works. Settings can turn them back on.
6. The exception is a plain fact about money or a dead end that is part of the screen itself, not a card: see 3.8.

### 3.7 Must-read cards (5-second blue glow)

Keep the look and the 5 seconds. Only two, each **once per account, saved as seen before it shows** (the old rule):

1. **The first plan card with its price:** "Nothing is made and no credits are used until you press Animate." (money)
2. **After the first animation, once he watched it:** the two ways on (ask the same AI / Multi-Frame). This is the old card he liked.

The Multi-Frame must-read is removed: the Multi-Frame panel already shows its own steps, so today he gets the same thing twice.

### 3.8 Dead ends say so on the screen itself

Where an action can never work, the screen says it in place, always, with no card. These are not tips, so they cannot be
"closed" and cannot nag:

- Export with nothing to export: the export screen shows "Nothing to export yet" and a button to make an animation.
- A switched-off button: its own reason shows when pressed (today it only speaks after 3 presses).
- An empty AI chat and an empty project already have their words.

To check in the build: what the export screen shows today for an empty project. I did not open it.

### 3.9 Help on demand: "Help me"

**One button, one name, the same corner on every screen**, the editor too. Today the round button hides in the editor and
help is called "Workflow". The Workflow row can stay as the map, but it is not the help.

Pressing it opens a small panel (it floats, the canvas never resizes):

1. **The instant answer (free, no AI).** Made from what is on the screen: "You have an animation and you have not changed it yet.
   Next: ask the AI for a change, or turn on Multi-Frame and change one frame." It uses the same cause table as the struggle
   cards plus today's `answer()` sentences. If the struggle score has a topic, that answer comes first.
2. **"Show me"** puts the blue ring on the real button for a few seconds. The ring is used only here, when he asked.
3. **"Ask anything…"** a text box. His question goes to a cheap AI **together with a short note of the app's state**:
   which screen, phone or computer, animation or not, how many frames, the tool, Multi-Frame on and which step, the last
   error message, the last 10 things he did, credits left. The AI answers in at most 3 short steps, using the real button names.
4. "Talk to a person" stays below, as today.

About the AI:
- It is **never called by itself**. Only when he types a question. So exploring costs nothing.
- The app already has a Help assistant (`lib/assistant/`, model `gpt-5.6-luna`) with a knowledge list of the app
  (`assistantKnowledge.ts`). It is missing the state note. Adding the note is the whole change.
- Cost: must be under 1 cent per answer (Oliver's rule). Keep the request small: the state note (about 300 tokens), only the
  2-3 knowledge entries that match the screen, an answer of at most 150 tokens. **The real cost is not measured yet.** Measuring
  it needs a few paid calls, so it needs Arthur's OK first.
- The knowledge entry "help" (`assistantKnowledge.ts:11`) describes today's tips and must be rewritten with the build.
- Two decisions for Arthur and dad: (a) are Help answers free up to a daily number, or do they use credits as today?
  (b) OK to change what is sent to the Help assistant? (The safety rules say AI replies are not touched without an OK.)

---

## 4. Scenarios: what the system does

"Nothing" means no card, no ring, no sound. The Help me button is always there.

| # | Who / what happens | What the system does |
|---|---|---|
| 1 | New user, never used an animation app, lands on Home and reads | Nothing. Home's own words say "type what you want". |
| 2 | Same user, 60 s on Home, no click | Nothing. Time is worth 0. |
| 3 | Same user presses Help me on Home | Instant answer: "Type what you want to see in the box, then press Animate. Nothing is made until you say yes." Show me rings the box. |
| 4 | Explorer: opens every menu and every page once, clicks nothing wrong | Nothing. All different, nothing failed: score 0. |
| 5 | Explorer hovers over 20 buttons | Nothing. Hover is worth 0. |
| 6 | Impatient: clicks Animate, cancels, clicks around fast | Nothing unless something fails or repeats 3 times. |
| 7 | Impatient: presses a switched-off button twice | Card: "That is off because … Do this first …". |
| 8 | Kid: presses Export first, project is empty | The export screen says "Nothing to export yet" with [Ask the AI]. Second try: the card of H1. |
| 9 | Kid: taps the canvas with no tool, 3 times (phone) | Card: "Your tools are in Tools at the bottom." |
| 10 | Kid: Fill floods, Undo, Fill, Undo, Fill, Undo | Card: "Fill spilling out? Close the gap with the Pencil first." |
| 11 | First plan card with a price appears | Must-read glow, once ever: nothing is made until Animate. |
| 12 | First animation lands, he watches it | Must-read glow, once ever: the two ways on. |
| 13 | He closes that card with X | It never comes again. Help me can still say it. |
| 14 | Out of credits, presses Animate | The out-of-credits card under the red line (already there) + one line: "You need N more. Drawing and Multi-Frame are free." |
| 15 | Out of credits, presses Animate again after closing | No card. The red line stays (it is the screen). Dot on Help me. |
| 16 | Asks the AI to change a colour, AI says it can't | Card: "The AI can't change looks after animating. Multi-Frame can." [Show me] |
| 17 | Says the same thing to the AI again in other words | No second card (closed or shown). Dot on Help me; pressing it gives the Multi-Frame steps. |
| 18 | Turns on Multi-Frame, looks at the panel for a minute | Nothing. The panel shows its own steps. |
| 19 | Multi-Frame: presses the blue button with no change made | Card: the 3 Multi-Frame steps. |
| 20 | Multi-Frame result wrong: puts it on, Undo, again, Undo | Card: "Not the result you wanted? Change ONE thing only, on a frame where it is easy to see. If one frame is wrong after, fix just that frame by hand." |
| 21 | Multi-Frame box in the wrong place, he drags it on 5 frames | Card: "Drag the box onto the thing on 1 or 2 frames, then press the blue button again. It learns from that." (Only if that is true in the build: check `V1_EDITING_LIST.md`.) |
| 22 | Fixes the same thing by hand on 6 frames | Card: "Looks like you're fixing frame by frame. Multi-Frame does every frame at once." [Turn on Multi-Frame] |
| 23 | Wants to change the **motion** (make him jump higher): tries tools, nothing fits | No sign fires by itself. Help me, typed: "how do I make him jump higher" → "Ask the AI at the top: 'make him jump higher'. It remakes only that part. Multi-Frame changes looks, not motion." |
| 24 | Opens and closes Layers 3 times without choosing | Dot on Help me (cause not known, so no card). Pressing it: what Layers is for, in 2 lines. |
| 25 | Goes Home → editor → Home → editor → Export → editor quickly | 4+ switches, no success: if the project is empty, card "Not sure where to start? Tell the AI what happens, or pick the Pencil and draw." Otherwise only the dot. |
| 26 | Draws on a locked layer twice | Card: "This layer is locked. Click the lock in Layers." |
| 27 | Closes everything: X on two cards within 10 minutes | Silent for the rest of the visit. |
| 28 | Closes every card on three visits, never presses a card's button | Automatic cards stop for this account. Help me stays. Settings turns them back on. |
| 29 | Phone: watches his clip for 2 minutes, no tap | Nothing. (Today: a "stuck" tip after 20 s.) |
| 30 | Phone: narrow screen, struggle card needed | The same card as a strip above the bottom bar. Never over the tools. |
| 31 | Is writing or dictating to the AI | Nothing, ever (kept). |
| 32 | A year-long user, new device | Nothing by itself: must-reads are saved on the account. Struggle cards only on hard signs. |
| 33 | Reloads the page right after closing a card | It stays closed (saved at once, also in the browser). |
| 34 | Arthur's test: acts confused on purpose, "going here and here" | Wandering alone: only the dot on Help me. As soon as he does one thing that can't work (export empty, off button, blue button with no change) the exact card comes. |
| 35 | Idle 25 s right after "That didn't work" from the AI | Card: "That didn't work and no credits were used. Try again, or say it a bit differently." |
| 36 | Presses Help me in Settings | "This page is your account and how the app looks. To animate, go Home." Plus the question box. |
| 37 | Types a question the AI can't answer from the app's knowledge | It says so and offers "Talk to a person". It never invents a button. |
| 38 | Turns help off in Settings | No cards, no dot. Help me still answers. |

Scenario 34 needs a decision from Arthur: when someone only wanders (nothing fails), should the app stay silent with a dot, as
designed here, or speak? I recommend the dot. Wandering looks the same as exploring, and he said exploring must never be taught.

---

## 5. What to delete, what to keep

**From today's build**

| Thing | Keep or delete |
|---|---|
| The 22 timed "Next" tips firing by themselves (`brain.ts` `wants`, `ORDER`, `FOLLOW`, `ONCE`) | **Delete** the firing. Keep the sentences (`WORDS`) as Help me answers. |
| `checkLost` (hover + idle = "lost") | **Delete.** |
| Hover and mouse-move tracking (`NextTip.tsx:131-137`) | **Delete.** |
| The 250 ms "any tip now?" loop (`NextTip.tsx:220`) | **Delete** for picking tips. A card is shown by an event. |
| "Learned after 2 closes", `closedVisit`, the `brain.ts:218` early return | **Delete.** One close, saved at once. |
| Fade after 10 animations or 30 days | **Delete.** Nothing timed is left to fade. |
| Blue ring that appears by itself | **Delete.** Ring only on "Show me". |
| Multi-Frame must-read and the `mf-step2` / `mf-check` tips | **Delete.** The panel teaches itself. |
| X switched off for 5 s on must-reads | **Keep** (his rule), but only on the two must-reads. |
| `stuckSigns.ts` (4 signs, tested numbers) | **Keep**, it becomes the start of the sign table. Lower "off button" to 2 presses. |
| "Never while writing or dictating" (`stuckWatch.ts`) | **Keep.** |
| `place.ts` (where a card sits) | **Keep** for the ring on "Show me". |
| `teach.ts` (the record on the account, `brainSay`) | **Keep**, with a simpler record: `closed` ids, `seen` must-reads, level. |
| The notes screens already send (`brainSay({kind: …})`) | **Keep.** They are the events the score needs. |
| Settings → Help: level + "Teach me again" | **Keep**, renamed: "Help cards: on / off" and "Show the first cards again". |
| Workflow row (`FlowStrip.tsx`) | **Keep as the map.** It stops being the help button. |
| Dev helpers `__diamondTip`, `__diamondBrain` | **Keep** (development only), useful for the tests. |

**From the old build**

| Thing | Keep or delete |
|---|---|
| The `QuickTip` card look: bottom centre, calm, leaves by itself | **Bring back** as the struggle card. |
| The first-animation card (title, two buttons, saved before it shows) | **Bring back** as must-read 2. |
| "Seen is saved when shown" | **Bring back.** |
| The 7-step tour that locks the screen (`LearnMode.tsx`) | **Stay deleted.** |
| Lessons shown inside the Workflow row | **Stay deleted** (one place for cards). |

---

## 6. Build steps (30-60 minutes each)

For the builder, in order. Arthur tests once, at the end (step 8), after the PM has passed every Chrome test.
Each step: a backup first, one fix at a time, no dev server start or restart (it already runs at `http://127.0.0.1:58696`),
no code edit while a test tab is open, only light commands (single test files, no whole type check with the server running hot).
Chrome tests use a **new test account** with a made-up email in the app copy.

**Step 1: silence (45 min).** Turn off every self-firing tip, `checkLost`, hover tracking and the ring. Must-reads and the old
stuck signs still work.
- Unit test: a script of an explorer (50 mixed events, nothing failing) gives 0 tips.
- Chrome: new account. 3 minutes of looking around Home, Dashboard, Plans, Settings, the editor, hovering everything, waiting
  30 s on each. **Pass = zero cards.**

**Step 2: the struggle score, pure logic (60 min).** One new plain file (no screen code): events in, "topic + cause" or nothing
out. Points, fading, reset on success, the three safety locks.
- Unit tests: **every row of the table in part 4 as a test**, written as a list of events. Explorer rows must give nothing.
  This is the proof of the numbers, like the Multi-Frame replays.
- No Chrome test (nothing on screen yet).

**Step 3: closed means closed (45 min).** New record: one close saves at once (account + browser). Auto-left twice = closed.
Two closes in 10 minutes = silent. Three in a row = cards off.
- Unit tests for each rule.
- Chrome: trigger the Fill card, close it, reload, do the same thing 3 more times. **Pass = it never returns**, and Help me
  shows a dot.

**Step 4: the struggle card (45 min).** The old bottom-centre card with title, steps, one button, "Not now", "Not what you
meant? Ask". Wired to step 2. Phone strip.
- Chrome: (a) press a switched-off button twice → the card names the reason. (b) Fill, Undo three times → the Fill card.
  (c) phone width: the card is a strip and covers no tool.

**Step 5: the hard signs and dead ends (60 min).** Send the missing events: export with nothing to export, the blue button with
no change, Multi-Frame put on then undone, locked layer, Play on one frame. Add the "Nothing to export yet" words on the
export screen. Only notes are added; drawing, export and Multi-Frame code do not change what they do.
- Chrome: new account, empty project, press Export → the screen says it; press again → the card. Multi-Frame on, press the
  blue button with no change → the 3 steps.
- Needs care: these touch screens near the export and Multi-Frame code. Only add notes, and check Multi-Frame still works after.

**Step 6: Help me, the instant answer (60 min).** One button in the same corner on every screen, the editor too. Panel with the
instant answer from the screen's state, "Show me", and the dot.
- Chrome: press it on Home, Dashboard, Plans, Settings, an empty editor, an editor with an animation, Multi-Frame step 1 and
  step 2, the export screen. **Pass = each answer is true for that screen and names a real button.**

**Step 7: Help me, the question box with the cheap AI (60 min, needs Arthur's OK for paid calls).** Send the state note with the
question. Limit the size. Measure the cost of 5 real questions.
- Chrome: in Multi-Frame, type "it changed the wrong thing". Pass = the answer talks about Multi-Frame and his step, in at
  most 3 steps. Then "how do I make him jump higher" → it says ask the AI.
- **Pass = every answer under 1 cent**, read from the usage ledger. If not, cut the knowledge sent or pick a cheaper model.

**Step 8: the confused-on-purpose test (45 min), first by the PM in Chrome, then by Arthur.** New account, 10 minutes:

1. Look at everything, click nothing wrong, for 3 minutes. **Expect: zero cards.**
2. Go here and there: Home, editor, Export, back, Settings, back. **Expect: zero cards, at most a dot on Help me.**
3. Press Export in the empty project. **Expect: "Nothing to export yet".**
4. Press Help me. **Expect: the next real step for that screen.**
5. Make or open an animation. Turn on Multi-Frame, press the blue button without changing anything. **Expect: the 3 steps.**
6. Close that card. Do it again three times. **Expect: it never comes back.**
7. Put a Multi-Frame change on, Undo, again, Undo. **Expect: one card about a wrong result.** Close it.
8. Close one more card. **Expect: silence for the rest of the visit.**
9. Reload the page and repeat steps 5-7. **Expect: nothing returns.**
10. Type "I'm lost, what is this tool for" in Help me while in Multi-Frame. **Expect: an answer about Multi-Frame.**

Pass = the count of cards he did not need is **zero**, and every time he was really stuck he got the exact step.

Total: about 7 hours of building in 8 steps.

---

## Not known yet

- The sign numbers (2 presses, 3 undos, 45 s fade…) are first guesses until step 2's scenario tests pass.
- What the export screen shows today for an empty project (not opened in this review).
- Whether dragging the Multi-Frame box really teaches it in today's build (scenario 21): check before promising it.
- The real cost of one Help answer with the state note: not measured, needs paid calls and an OK.
- I read the code only. Arthur's "30 times" was not replayed; causes A-C explain it, but a recording would confirm the count.

## Decisions for Arthur

1. Wandering with nothing failing: a quiet dot on Help me (recommended), or a card?
2. Help me in the editor: one "Help me" button in the same corner as everywhere else (recommended), with Workflow kept as the map?
3. Must-reads cut to two (price before Animate; the two ways after the first animation). OK?
4. With dad: Help answers free up to a daily number, or credits as today? And OK to send the screen's state to the Help assistant?
