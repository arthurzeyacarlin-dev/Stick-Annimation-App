# How the app teaches a new user: the full rebuild plan (Dec 4, 2026)

**Status (Dec 4, 14:35): BUILT in the app copy, steps 1-5 and 7-10. Step 6 (Multi-Frame's bar) waits for the PM's OK.**
Arthur said go (via the PM). The code was written in `hand-editor-mf` and only the changed files were installed into
`hand-editor`, with a backup and UNDO.sh per step (`diamond-review/backups/TEACH-DEC4-STEP<N>/`). Nothing is committed.
What was tested and Arthur's numbered test: `docs/TEACHING_TEST_FOR_ARTHUR_DEC4.md`. (The plan below is as written at 12:50.)

---

## 0. The simple answer

**Today** the app has **six different teachers**: a welcome pop-up, a 7-step tour that locks the screen, the Workflow row
with its tips, a tip strip outside the editor, the "Nice, you made your animation!" card, and the Multi-Frame step card.
Each one has its own timers and its own memory, and they keep checking whether the others are showing. A new user can get
3 or 4 of them, plus the email card, the beta banner and the help bubble, in the first few minutes. Some teach things the
user doesn't need yet. Some never come at all: for example, the Multi-Frame steps only show if the user pressed a button on
another card first.

**The new way** has **one small brain and one tip at a time**:

- The brain knows where you are and what you just did, so it can guess the ONE thing you most likely want next.
- It shows one short sentence (18 words at most) right next to the real button, with a soft blue ring around that button.
- **The tip disappears the moment you do the thing.** Then the brain stays quiet until you need the next one.
  That is the snap: stuck → tip → done → gone.
- If you already found something yourself, you never get that tip. It only fills the gaps in what you know.
- Nothing is locked, nothing covers the screen, there is no "step 3 of 7", and nothing pushes you to make an animation.
- Only **3 moments** in the whole first session are "must-read" (the blue glow). For those, the buttons that DO something
  work at once, and only "Got it" waits 5 seconds.
- When you are stuck and you know it, one button gives you the next step right away: the **Workflow** button in the editor,
  and **"What do I do now?"** at the top of the help bubble everywhere else.
- It is only for new accounts. After about 10 animations (or 30 days) it only helps when you are clearly stuck.

There is also a consistency list (one look for every blue button, grey button, hover, "switched off" and tip card), a list
of what to delete, and 10 build steps of 30 to 60 minutes each (about 11 to 12 hours in total).

---

## 1. What teaching exists today, and what is wrong with it

All paths below are in `/Users/arthurcarlin/Projects/diamond-review/hand-editor/`.

### 1.1 The six teachers

| # | Teacher | Where | What it does | Memory of "seen" |
|---|---|---|---|---|
| 1 | Welcome pop-up | `src/components/learn/LearnMode.tsx:95-104, 167-184` | Covers Home on the first visit: "Make my first animation" / "Show me around" | browser only, `da-learn-v1:{user}` (:49-53) |
| 2 | Guided tour (7 steps) | `LearnMode.tsx:37-46, 117-153, 186-252` | Outlines one control per step; blocks every click (:212); goes to the right page and **clicks New project for you** (:129-134); must-read steps lock Next/Stop for 5 s | same |
| 3 | Workflow row + its tips | `src/components/workspace/ai/FlowStrip.tsx` | The 4-step row over the canvas (Animate › Change it › Longer › Export) opens by itself once (:100-118); tips show under it (:168-177); its own "looking around" watcher (:77-97) | account pref `workflow-row` + `guidance` |
| 4 | QuickTip | `src/components/learn/QuickTip.tsx`, mounted in `app/layout.tsx:94` | The same tips, as a strip at the bottom, outside the editor | `guidance` |
| 5 | After-first-animation card | `src/components/learn/FirstAnimationGuide.tsx`, `firstAnimationGuideRules.ts:41-50` | "Nice, you made your animation!" with **With the AI** / **By hand (Multi-Frame)**; Esc is blocked (:126), no skip | account pref `first-animation-guide` |
| 6 | Multi-Frame steps | `src/components/workspace/ai/v1/V1FixBar.tsx:1359-1365, 1465-1472` | "Multi-Frame · step 1/2/3 of 3" | browser flag `da-mf-coach-ok` + `guidance` |

Behind them: the stuck watcher (`src/lib/learn/stuckWatch.ts`, `stuckSigns.ts`) and the guidance level
(`src/lib/learn/guidance.ts`: Guide me / Only when stuck / Off). **These two parts are good and are kept** (see 4).

### 1.2 What is wrong (each one is a reason for the rebuild)

1. **Too many teachers, and they talk over each other.** Three teachers plus the "It's yours" card, the email-confirm card
   (`app/layout.tsx:101`), the beta banner and trial cards (`src/components/account/TrialNudge.tsx`), the status banner and
   the help bubble (`app/layout.tsx:87-101`) can all show to a new account. They avoid each other by looking for each other's
   CSS class names (`FlowStrip.tsx:31`, `stuckWatch.ts:46`, `V1FixBar.tsx:492`, `FirstAnimationGuide.tsx:50`). That breaks
   whenever one is renamed, and it is why fixes keep turning into patches on patches (ARTHUR_RULES 2i).
2. **"Tutorial first".** The welcome pop-up blocks Home before the user can do anything, and the tour blocks every click
   (`LearnMode.tsx:212`). Arthur's rule (Nov 29) is that the screen itself shows the flow, not a tour.
3. **It teaches in a fixed order, not what the user wants next.** The tour shows "Your AI credits" and "Play and Export"
   before anything exists (`LearnMode.tsx:40, 45`). It also clicks New project by itself to show the editor (`:131-134`),
   which makes an empty project the user never asked for.
4. **It doesn't notice what the user already knows.** A tip shows even if the user already did that thing. Nothing
   counts as "learned by doing".
5. **Some teaching never comes.** The Multi-Frame steps only show if `da-mf-coach-ok` was set, and only the
   after-first-animation card or Settings sets it (`V1FixBar.tsx:1363`, `FirstAnimationGuide.tsx:57`). Anyone who found
   Multi-Frame another way gets no help with it.
6. **"Seen" is kept in two places that disagree.** The tour, the landing count, the Multi-Frame flag and the greeting live
   in the browser. The Workflow row, the tips, the after-first-animation card and the trial cards live on the account.
   On a new device the tour can come back while the Workflow row doesn't, and an old user can see "It's yours" again.
7. **The user's words are lost in two cases.**
   - On a phone (≤ 640 px), the words typed on Home are never handed to the AI window. The code only runs in the computer
     layout: `aiDock.tsx:42` and `:228-237`.
   - The words are also thrown away when the tour bar is up (`aiDock.tsx:233-234`).
8. **Money dead ends.**
   - Pressing **Animate · 86 credits** with 50 credits left shows plain red text with no button (`src/lib/account/plans.ts:345-347`).
   - The out-of-credits card, which does have buttons, only appears below 15 credits (`V1OutOfCreditsCard.tsx:34`).
   - An unconfirmed email gives red text with no button on every AI turn (`plans.ts:314`).
9. **The screen and the AI say different things.** The empty AI chat says "Anything except backgrounds and effects"
   (`V1AnimatorChat.tsx:240-254`). Sonnet's rule book now makes places, and never refuses effects or several figures
   (`src/lib/ai/v1Animator/v1LunaBook.ts:405-407`). A user who believes the screen never tries what the app can do.
10. **Explanations that only show on hover or right-click.**
    - Switched-off buttons give their reason only in a hover title (`FlowStrip.tsx:156-162`).
    - The Multi-Frame toggle is switched off with no reason when there is no animation (`DrawingToolBar.tsx:76-92`).
    - The frame menu opens only by right-click (`DrawingTimelineRow.tsx:646`).
    - The keyboard shortcuts are only in Help → Keyboard Shortcuts (`DrawingWorkspace.tsx:11234-11250`).
11. **Hard words.**
    - "Insert Keyframe / Blank Keyframe", "Onion skin" and "Library vs Assets" (`DrawingWorkspace.tsx:11093-11128`).
    - The "Effort" pill (`ChatComposerParts.tsx:15-19`).
    - Plan names that don't match their ids: id `creator` is shown as "Pro" (`src/lib/account/plans.ts:31-33`).
12. **Phones get less help.**
    - There is no Workflow row on phones (`aiDock.tsx:289`, computer layout only).
    - The "It's yours" card on a phone has no **Watch it** button (`aiDock.tsx:264-281`).
    - The help bubble is hidden in the editor on every device (`HelpBubble.module.css:89`).
13. **The plan card is heavy for a first-timer.** It takes three steps (plan → first picture → Animate) and has long money
    paragraphs (`V1AnimatorThread.tsx:451-486`, `v1GatePrice.ts:12-33`). Its "Change it" button only puts the cursor in
    the box and doesn't say "type here" (`V1AnimatorChat.tsx:265`).
14. **Dead teaching code.**
    - A 5-second countdown still runs for a card that no longer opens (`V1FixBar.tsx:1353-1358, 1366-1369`).
    - Unused keys `diamond.fix.coach.v1` and `diamond.fix.told.v1` (`src/lib/ai/v1Animator/v1FixEvent.ts:13-17`).
    - A `.ai-cmd` selector that nothing draws (`LearnMode.tsx:33`).
    - An unused `AccountEntry.tsx`.
15. **Looks don't match.** There are 6 tip-card designs. Only 2 of them glow blue, and the tip-strip buttons have no hover
    and no keyboard ring (`QuickTip.tsx:43-48`). Two blue buttons turn grey when you point at them. All of this is in 3.

---

## 2. The new design: one small brain, one tip at a time

### 2.1 The parts (only two new files)

- **`src/lib/learn/brain.ts`:** the rulebook. It is plain logic with no screen code. Facts go in; out comes ONE tip, or
  nothing. It is tested on its own with `brain.test.ts`, where every story in 2.9 is a test.
- **`src/components/learn/NextTip.tsx`:** the one tip card and the blue ring, mounted once in `app/layout.tsx` (where
  LearnMode and QuickTip are today). It shows whatever the brain picked and nothing else.
- **Screens send one-line notes:** `brainSay("played")`, `brainSay("ai-window-open")`, and so on. A note never changes
  anything on the screen; it only tells the brain. The brain never reads the canvas, and never touches drawing, AI, Sonnet,
  H3, saving, money or login code.

### 2.2 The three kinds of tip (the only teaching looks in the whole app)

| Kind | When | Look | How it goes away |
|---|---|---|---|
| **Next tip** | the normal kind: what to do next, here | small dark card with a thin blue border, plus a soft blue ring on the button it means | **by itself the moment he does it**; a small X; "Not now" |
| **Must-read** | only 3 moments in the first session (below) | the same card with the glowing blue outline | action buttons work at once; X / "Got it" unlock after 5 s (counted on the button) |
| **Stuck help** | the brain sees a clear struggle | the same card as a Next tip, starting with "Looks like…" | when he does it, or X |

**Why must-reads work this way:** Arthur wants important things to be really read (Nov 28: blue outline + 5 seconds). On
Dec 4 he also said the two-way card must never be irritating and must have no waiting seconds. Both can be true: the
buttons that DO something work at once, because doing it is the best way to learn it, and only skipping waits 5 seconds.

**Word limits:** a Next tip or Stuck help has 18 words at most; a must-read has 25 at most.

**The only 3 must-reads:**
1. **The first plan card with a price:** "This is the plan and its price in credits. Nothing is made, and no credits
   are used, until you press Animate."
2. **The first animation has landed and been watched:** "Change it or make it longer: ask the same AI. Change one frame by
   hand and it does every frame: Multi-Frame." Buttons: **Ask the AI** / **Try Multi-Frame**. These are Arthur's Dec 4
   words, now coming through the brain.
3. **Multi-Frame turned on for the first time:** "Change ONE thing on ONE frame: fill it, rub it out or draw. Then press
   the blue button."

### 2.3 What the brain knows (its senses)

- **Where:** Home, AI Dashboard, Plans, Settings, Export, an editor with no animation, an editor with an animation, the AI
  window open, a plan card showing, the AI making something, the "It's yours" card, Multi-Frame on, phone or computer.
- **What he did:**
  - in the AI: typed, sent, pressed Animate, closed the AI window without typing;
  - with the clip: played it, clicked a frame;
  - drawing: picked a tool, drew a stroke, filled, undid, added a frame, picked a layer (the existing `noteEditorAction`
    already sends strokes, fills and undo);
  - Multi-Frame: turned it on, pressed its blue button, dragged the blue box;
  - opened Export.
- **What went wrong:**
  - not enough credits, the email is not confirmed, or the AI failed;
  - the AI said it can't do that, or can't change a look;
  - Fill spilled or did nothing;
  - he pressed a switched-off button 3 times;
  - he did the same fix by hand on 6 frames;
  - he is wandering (5 or more buttons pointed at, nothing pressed).
- **What he already knows:** every tip has a name. When he DOES what a tip teaches, even without ever seeing it, that tip
  is marked learned and never shows again. This is saved on the account (preferences key `teach`, schema `teach/v1`),
  so every device knows.

### 2.4 When the brain stays quiet (these always win)

- The account isn't new (2.6), or the level is "Only when stuck" (then only Stuck help shows), or "Off" (nothing shows).
- He is typing or dictating, or typed in the last 10 seconds. This is today's rule, `stuckWatch.ts:22-41`.
- **He is busy with something else:**
  - a clip is playing (until one full play, or he pauses it);
  - the AI is making something with its window open;
  - a menu or dialog is open;
  - the pointer is down (drawing or dragging).
- **Another card is up:** the "It's yours" card, the email card, a trial card or the testimonial stars. There are never
  two cards at once. These cards tell the brain with `brainSay("card-up")` / `("card-down")`, instead of the brain
  guessing from CSS names.
- **Timing:**
  - he has been on a new screen for less than 3 seconds (let him look first);
  - a tip was closed less than 20 seconds ago;
  - this tip was closed with X or "Not now" during this visit (it may come back next visit, and after 2 closes it
    never comes back);
  - a Next tip showed less than 45 seconds ago. Stuck help and "What do I do now?" answers can come sooner.
- The button the tip is about isn't on the screen. It never talks about something he can't see.

### 2.5 "What do I do now?": snap help when he asks

- **In the editor:** the **Workflow** button (Arthur's Nov 29 row, same name and icon) opens the row AND shows the brain's
  next tip under it at once. This works even for a tip he already learned.
- **Everywhere else:** the help bubble (`src/components/support/HelpBubble.tsx`, bottom right on every page) gets one new
  line at the top of its panel: **"What do I do now?"**. Pressing it closes the bubble and shows the next tip with its ring
  on the real button. The AI help and "Talk to a person" stay below it, unchanged.
- **Help menu in the editor:** a new first item, "What do I do now?", does the same.
- **On a phone:** the Help tab of the bottom bar opens the bubble, and "What do I do now?" is its first line.

No new button is added anywhere: the help people already look for becomes the snap.

### 2.6 Who counts as new, and when it fades

- **New** = the account has no `teach/v1` record AND no projects. On that first visit the brain writes
  `teach/v1 { startedAt, level: "full", learned: [], made: 0 }`.
- **An older account** (it has projects but no record) quietly gets `{ level: "less", learned: ["all-basics"] }`. It only
  ever sees Stuck help.
- **No sign-up or account code changes** (CLAUDE.md safety rule). The old `guidance/v1` level is read once, so anyone who
  chose "Off" stays off.
- **It fades by itself:** after **10 animations** or **30 days**, Next tips stop and only Stuck help stays.
- Settings → Help → **"Teach me again"** clears `learned` and sets the level back to "full".

### 2.7 The rulebook (first version)

Each tip: name · when it shows · the words (18 words at most) · what gets the ring · what makes it "learned".

**Home and the other pages**
- `home-animate` · on Home, nothing made yet, 6 s of looking around with no press (or he asks "What do I do now?") ·
  "Type what you want to see here, then press Animate. Nothing is made until you say yes." · the Home animate box ·
  learned: pressed Animate anywhere.
- `home-open` · on Home, 1 or more projects, a later visit, 6 s · "Your animations are saved here. Click one to keep
  working on it." · the recent-project card · learned: opened a project.
- `credits-first` · first visit to the AI Dashboard · "These are your credits. The AI uses them; drawing by hand is always
  free." · the credits number · learned: seen once.
- `plans-first` · first visit to Plans · "Credits refill every month. A bigger plan gives more each month." · no ring ·
  learned: seen once.
- `confirm-email` · email not confirmed and he tries the AI · "Confirm your email first: the 6-number code is in your
  inbox." · the email card's code box · learned: confirmed. (He can still look around and draw.)

**AI window**
- `ai-type` · AI window open, empty box, 8 s, nothing typed · "Say what happens, like 'a robot does a funny dance, then
  bows'. Then press Enter." · the message box · learned: sent a message.
- The AI asks a question back: no tip. The AI's own words are the tip.
- `gate-price` · **Must-read #1** · the first plan card · see 2.2 · the plan card's button · learned: pressed Animate or
  Change.
- `gate-change` · he pressed "Change it" on the plan card · "Type what to change here, then press Enter." · the message
  box · learned: sent a message.
- `ai-making` · the first time the AI is making something and he closes the window · "It keeps making while you look
  around. It shows up here when it's ready." · the AI field in the top bar · learned: seen once.
- `ai-cant` (stuck) · the AI said it can't make what he asked · "The AI can't make that part. It offered something it can
  make: say yes to try it." · the AI's last answer · shows at most once per visit.
- `ai-failed` (stuck) · a red failure line in the chat · "That didn't work and no credits were used. Try again, or say it a
  bit differently." · the message box · shows at most once per visit.

**After the first animation**
- The "It's yours" card is up: no tip. Its own **Watch it** button is the tip.
- `two-ways` · **Must-read #2** · the first animation has landed, been watched once (or 20 s have passed), and the card is
  gone · see 2.2 · rings on the AI field and the Multi-Frame button · learned: pressed either button, or used either way
  on his own.
- `play` · there is an animation, never played, 10 s with nothing happening · "Press Play to watch it. Space works too." ·
  Play · learned: played.
- `timeline` · after the first play, he has never clicked a frame · "Click any frame down here to see it or draw on it." ·
  the timeline · learned: clicked a frame.
- `export` · played 2 or more times, made a change, never exported, 20 s with nothing happening · "Happy with it? Export
  turns it into a video you can share." · Export · learned: opened Export.
- `longer` · only when he asks "What do I do now?", after his first change · "Want more? Tell the AI 'then he…' and it adds
  the next part." · the AI field · learned: made it longer.

**Drawing by hand**
- `tools` · an editor with no animation, he closed the AI window without typing (that means "I want to draw"), 8 s ·
  "Pick the Pencil on the left and draw. Each frame is one picture." · the Pencil · learned: drew a stroke.
- `new-frame` · drew on frame 1, never added a frame · "Add a frame, then draw the next picture." · the add-frame button
  in the timeline · learned: added a frame.
- `own-layer` · drew on the AI's layer 3 times without Multi-Frame · "Draw on your own layer so the AI never paints over
  it." · "Add layer" in the timeline · learned: made or picked another layer.
- `undo` · the first erase or fill on an AI animation · "Oops? Undo is up here (or Cmd+Z)." · Undo in the top bar ·
  learned: used Undo.
- `phone-tools` (phone only) · tapped the canvas 3 times with no tool picked · "Your tools are in Tools at the bottom." ·
  the Tools tab · learned: picked a tool.

**Multi-Frame** (these replace its step card)
- `mf-step1` · **Must-read #3** · Multi-Frame turned on for the first time · see 2.2 · the canvas edge · learned: made a
  change with Multi-Frame on.
- `mf-step2` · a change is waiting · "Now press the blue button. It does the same change on every frame." · the blue
  button · learned: pressed it.
- `mf-check` · the first Multi-Frame change is finished · "Slide through the frames to check. One frame wrong? Fix just
  that frame by hand." · the timeline · learned: clicked a frame after it.
- `mf-box` · the first time the blue box sits on a frame Multi-Frame isn't sure about · "Box in the wrong place? Drag it
  onto the thing. It learns from that." · the box · learned: dragged a box.

**Stuck help** (today's stuck signs and Arthur's Dec 4 numbers are kept exactly, `stuckSigns.ts`)
- **The same fix by hand on 6 frames:** "Looks like you're fixing frame by frame. Multi-Frame does every frame at once."
  Button: **Turn on Multi-Frame**.
- **Fill + Undo 3 times in 90 s:** "Fill spilling out? Close the gap with the Pencil first, then fill."
- **Fill did nothing twice:** "That shape has a gap, so Fill can't pour. Close it with the Pencil."
- **A switched-off button pressed 3 times in 6 s:** "That's off right now: {the button's own reason}."
- **The AI can't change a look** (today's `V1AnimatorChat.tsx:177`): "The AI can't change looks after animating.
  Multi-Frame can, for free." Button: **Show me**.
- **New: not enough credits.** He presses Animate and the price is more than he has. This shows at once, not after 3
  presses: money is never a puzzle. "You need {n} more credits. Drawing and Multi-Frame are always free." The
  out-of-credits card sits under it with its own buttons (see 5, step 4).
- **New: lost in an editor that has an animation** (5 or more buttons pointed at, no press, 20 s). The tip depends on what
  he touched last:
  - a drawing tool → "To change something on every frame, turn on Multi-Frame and change it once."
  - the AI → "Say what to change, like 'make his hat bigger'."
- **Lost in an empty editor** (today's 90-s rule): the `tools` tip or the `home-animate` idea, whichever he is closer to.
- **On phones** there is no pointing-without-pressing, so the brain uses switched-off taps and long idle instead: 20 s with
  an animation, 90 s without.

**Only promise what works.** A tip never promises an edit that `docs/V1_EDITING_LIST.md` marks NO or NOT TESTED. Example:
changing a pose on many frames is NO, so no tip offers it.

### 2.8 Where the tip sits

- Next to the button it means, on the side with room. Today's `placeGuideCard` (`firstAnimationGuideRules.ts:69-82`) is
  good and tested: move it to `src/lib/learn/place.ts` and reuse it.
- Never over the middle of the canvas, never over the current frame on the timeline, and it never moves or resizes the
  canvas (Arthur's rule).
- **On phones:** always a full-width strip just above the bottom bar. The ring still goes around the real tab or button.
- It fades in and out in 120 ms, with no bounce, and it doesn't jump from place to place.

### 2.9 The first 10 minutes, as stories

"Quiet" means no tip is showing.

**Story A: "I came to animate, right now" (most people)**
- **0:00** Signs up, confirms the email, lands on Home. No pop-up. Home says "What story will you animate today?" above the
  big box. Quiet.
- **0:05** Types "a ninja does a backflip" in the Home box and presses Animate. `home-animate` is now learned without ever
  showing.
- **0:10** The editor opens with the AI window and his words already in it. The AI may ask one question; he answers.
  Quiet, because the AI is talking.
- **0:40** The plan card appears. **Must-read #1** glows on it. Its buttons work at once; the X waits 5 s.
- **0:45** He presses Animate. If he closes the window while it makes the clip: `ai-making`, once.
- **~2:30** The animation lands. The "It's yours" card shows **Watch it**, and he watches. Quiet.
- **~3:00** The card is gone and he has watched: **Must-read #2**. He presses **Try Multi-Frame**.
- **~3:05** **Must-read #3**. He fills the ninja's head red. `mf-step2` rings the blue button, and he presses it.
- **~3:40** It's done: `mf-check`. He slides through the frames and sees red on every one. The tip is gone because he did it.
- **~5:00** He plays it twice, then sits still for 20 s: `export`. He exports.
  **He now knows how to make, change with the AI, change by hand and export.**
- **5:00-10:00** He types "then he bows" by himself, so `longer` is learned without the tip. If he doesn't know what to do
  next, he presses Workflow and gets it at once.

**Story B: "Let me look around first"**
- **0:00** Lands on Home. Quiet. He opens the AI Dashboard: after 3 s, `credits-first`. He opens Plans: `plans-first`.
  He opens Settings: quiet.
- **1:30** Back on Home, he moves the pointer around for 6 s without pressing anything: `home-animate` rings the box.
  Nothing pushes him. It is a small card, X closes it, and after 2 closes it is gone for good.
- **2:00** He presses **New project**. For an account with no animation yet, the AI window still opens by itself, as it
  does today (`MainScreen.tsx:105`). **Keep this:** it is the fastest way in, and Esc closes it. The card's small line
  changes from "Start with a blank canvas" to "The AI helps you start, or draw it yourself", so the words don't promise
  something else.
- **2:10** He closes the AI window without typing, which means "I want to draw". 8 s later: `tools`. He draws, then gets
  `new-frame`. The AI isn't mentioned again unless he asks "What do I do now?".

**Story C: "Stuck in the editor"**
- He has an animation and wants the hat bigger. He points at 6 tools and presses nothing for 20 s.
- The brain looks at what he touched last (a drawing tool) and shows Stuck help: "To change something on every frame, turn
  on Multi-Frame and change it once."
- If he presses Workflow first, he gets the same answer at once.
- If he tries Fill, it spills, and he presses Undo three times, he gets "Fill spilling out? Close the gap…".

**Story D: "I made my first clip and want to change it"**
- At Must-read #2 he presses **Ask the AI**. The AI window opens with the box ready. Quiet.
- He types "make his shirt blue" and the AI says it can't change looks. Stuck help: "Multi-Frame can, for free."
  **Show me** turns on Multi-Frame, and Must-read #3 shows.
- He types "then he does a cartwheel". A plan card comes, with no must-read this time because he already learned it.
  He presses Animate.

**Story E: "Out of credits"**
- He has 50 credits and the plan costs 86. He presses Animate. Stuck help comes at once: "You need 36 more credits.
  Drawing and Multi-Frame are always free."
- Under it is the existing out-of-credits card, with **See my usage** / **Choose a plan** (trial) or **Buy a pack**.
  Today he only gets red text there with no button; build step 4 fixes that.
- Everything is shown in credits only: never cents, never Stripe.
- On Home, when credits are lower than one animation, the credits ring in the top bar turns amber. No tip is needed; the
  screen says it.

**Story F: "On a phone"**
- The same brain and the same tips. The card is a strip above the bottom bar, and the ring goes around the real tab
  (AI, Tools, Play).
- His Home words now reach the AI window (build step 4 fixes the phone bug).
- "It's yours" gets **Watch it** on the phone too.
- Phone-only tips: `phone-tools`, and the first time the panel is pulled all the way up, "Drag the panel down to see more
  canvas."
- "What do I do now?" lives in the Help tab.

**Story G: "Hasn't confirmed the email yet"**
- He chose "Look around first" on the email step. He can look around and draw freely.
- The first time he sends something to the AI: `confirm-email`, with the ring on the email card's code box, instead of red
  text. Once he confirms, the AI just works.

**Story H: "My little sister" (Arthur's test)**
- She doesn't read long words. Every tip is one short sentence plus a ring on the real button.
- She taps the ringed thing, the tip is gone, and the next one comes when she needs it.
- When she is lost she presses Workflow (or "What do I do now?") and gets one sentence.
- She never sees a wall of text, a step counter or a locked screen.

---

## 3. Consistency: one look for every button, hover and card

**Simple answer:** today the app has:
- about 25 kinds of blue button, with 5 different corner sizes (8, 9, 10, 11, 12);
- 6 kinds of grey button;
- 6 tip-card designs;
- 8 different "switched off" looks;
- 2 blue buttons that turn **grey** when you point at them (that looks broken; Arthur said so on Nov 29).

The fix is a small set of rules, then one pass screen by screen. The colour names (`--da-...`) already exist in
`app/globals.css:5-61`. There is no light mode (the app is always dark), so there is only one set of colours to fix.

### 3.1 The rules (taken from what most of the app already does)

| Thing | Rule |
|---|---|
| **Blue button** (the one main action) | blue `--da-accent` fill and border, white words, weight 600, height 40 (44 for a page's main action and on phones), corners `--da-radius-control` (10). Pointer over it: lighter blue `--da-accent-hover` + `--da-glow-primary-hover`. **Never grey.** No fade. |
| **Grey button** (everything else) | `--da-panel` fill, 1 px `--da-border`, words `--da-text-2`. Pointer over it: `--da-hover` fill and border, white words, `--da-glow-hover`. Same size and corners as the blue one. |
| **Icon button** | 32 × 32 (44 on phones), corners 8, see-through. Pointer over it: `--da-hover` fill + white icon. Close (X) and Back (arrow) keep today's no-box glow (Arthur, Oct 11: "every close is a plain X"). |
| **Switched off** | `opacity: .5`, `cursor: default`, and a `data-why` that says WHY in plain words. The brain reads it for Stuck help. One look everywhere. |
| **Keyboard focus** | `outline: 2px solid var(--da-focus); outline-offset: 2px` on every button, tip cards included. |
| **Danger** | the one 2-px red block at `app/globals.css:756-762`. Delete the other copies (`:280-287`, `:316-322`, `:545`, `:705-707`). |
| **Tip card** | `--da-panel`, 1 px `--da-accent` border, corners 12, Geist font, the blue and grey buttons above. A must-read adds a new token `--da-glow-must` = `0 0 0 2px accent, 0 0 26px rgba(0,102,255,.45)`. Non-teaching cards ("It's yours", trial, beta) use the same card with a grey border. |
| **Boxes** | only around things you can click, and around charts (Arthur, Oct 11). |

### 3.2 Exact places to change (paths in `diamond-review/hand-editor`, most visible first)

**Bugs a new user sees**
1. Trial-ended **Choose a plan** turns grey on hover: `src/components/account/TrialEndedScreen.module.css:11-13`
   (`.button:hover` beats `.primary`).
2. Blue buttons with a grey `#55555e` border:
   - My Projects: `src/components/project-library/projectLibrary.module.css:69-72, 115-118, 255`.
   - AI Dashboard: `src/components/ai-dashboard/AiDashboard.module.css:105`.
3. Export's blue button is grey on hover underneath and is only saved by `!important`:
   `src/components/export/animationExport.module.css:115` against `:729`. Fix the base rule and drop the `!important`.
4. QuickTip buttons have no hover and no focus ring (`src/components/learn/QuickTip.tsx:43-48`). This goes away with the
   new tip card.
5. The AI example chips are styled twice: a blue hover at `app/globals.css:596`, a grey hover at `:1019, :1026`. Keep the
   grey one, because they are not the main action.
6. A box that looks like a button but can't be clicked: `span.flw-step[data-now]` (`src/components/workspace/ai/FlowStrip.tsx:222`).
   Make step 2 two real buttons with no box around the label.

**Blue buttons to bring to the rule**
- `src/components/workspace/ai/aiDock.tsx:481-485`: the "It's yours" buttons (32 px, corners 9, glow switched off,
  wrong fallback `#1a75ff`).
- `src/components/workspace/ai/v1/V1FixBar.tsx:1786, 1793-1794`: its own glow `rgba(0,110,255,.55)`. Change only after
  the PM is done with this file.
- `FlowStrip.tsx:218-220, 248-249`: corners 8, `#1f7aff` typed by hand.
- `app/globals.css:700, 715`: hero buttons (corners 9 and 8). `:611-614` + `:962`: Export is 8, then overridden to 10;
  keep 10 and delete the 8.
- `app/globals.css:775-778`: the not-found page's Home button (corners 12, weight 700).
- `projectLibrary.module.css` and `AiDashboard.module.css:105` (weight 700).
- `src/components/account/PlansScreen.module.css:68, 121` and `Billing.module.css:43-44`: an always-on 26-px glow on one
  plan or pack. Decision for Arthur (6.3).
- Tiles such as Home's **New project** (`src/components/main/MainScreen.module.css:45-46`) keep corners 12 as cards.

**Grey buttons: 6 looks become 1**
- The Plans page alone has 3:
  - `PlansScreen.module.css:32, 35, 102`: page-coloured fill.
  - `:116` `.chooseOutline`: `#55555e` border.
  - `:117` `.chooseGray`: `#2c2c32` fill.
- Others:
  - `src/components/auth/AuthScreen.module.css:118` `.secondary` (no glow).
  - `src/components/account/PaymentDialog.module.css:29` `.plain`.
  - `Billing.module.css:8`.
  - `TrialEndedScreen.module.css:11`.
  - `app/globals.css:752-754` `.da-btn-outline` (`#3a3a41` typed by hand).
- Off-palette greys: `FlowStrip.tsx:215, 230, 236, 246-247` (`#2a2a31`, `#3a3a44`, `#24242a`, `#2e2e36`).

**Switched-off looks** (opacities from .35 to .7 today, and two different cursors)
- Add one rule in `app/globals.css`: `button:disabled { opacity: .5; cursor: default }`. Remove each local copy when its
  screen is touched.
- The grey-fill switched-off looks on `AuthScreen.module.css:115`, `PaymentDialog.module.css:33` and
  `src/components/ui/chatComposer.module.css:46` become opacity .5 too.
- Give a plain `data-why` to switched-off buttons that have none:
  - the Multi-Frame toggle (`src/components/workspace/DrawingToolBar.tsx:76-92`): "Make an animation first";
  - the Workflow steps (`FlowStrip.tsx:156-162`).

**Focus rings**
- Add them to `FlowStrip.tsx`, `DrawingToolBar.tsx` and `DrawingTopBar.tsx`.
- `src/components/workspace/workspaceTheme.module.css:32-35` skips every card marked `data-workspace-theme-exempt`,
  which covers every teaching card. Teaching cards must get the ring too.
- Text boxes get one look (accent border + 3 px ring, as Plans and Payment already have). Change
  `AuthScreen.module.css:102`, `app/studio.css:12` and `chatComposer.module.css:4`.

**Colours**
- `#0066ff` is typed by hand 105 times in 26 files. The worst are `V1FixBar.tsx` (31), `FlowStrip.tsx` (8),
  `DrawingToolBar.tsx:15-21`, `DrawingTimelineRow.tsx:2261` and `AuthDemo.module.css`. Replace with `var(--da-accent)`
  as each file is touched.
- Wrong fallbacks:
  - `aiDock.tsx:485` and `app/phone-editor.css:83` (`#1a75ff`);
  - `V1AnimatorThread.tsx:136` (`#2563eb`);
  - `PlansScreen.module.css:107` (`#c2414c`);
  - the old navy set in `src/components/workspace/workspaceTheme.ts:5-25`.
- `AuthScreen.module.css:3-14` keeps its own private colour copies. Point them at the `--da-` tokens.
- Delete the duplicate token block at `app/globals.css:55-58`. Set `--da-radius-card` to 12, which is what cards really use.
- No purples or pinks were found anywhere (Arthur's Nov 28 rule is kept).

**Boxes around things you can't click** (fix only when that screen is touched; not urgent)
- Save-status pill: `DrawingTopBar.tsx:422-438`.
- AI status pill: `aiDock.tsx:377`.
- Price pill: `V1AnimatorThread.tsx:147`. Also `.v1-handfix-way` (`:133`) and the progress card with no buttons (`:68`).
- Home's "No animations yet" box: `MainScreen.module.css:40`.
- Settings section cards: `SettingsScreen.module.css:52`.
- Export's settings column: `animationExport.module.css:732`.
- AI Dashboard: `AiDashboard.module.css:3` (`.hero`, `.summaryCard`, `.previewCard`). Its charts keep their cards.

---

## 4. What to delete from the old teaching

| Delete | File:line | Why |
|---|---|---|
| The welcome pop-up | `LearnMode.tsx:95-104, 167-184` | A pop-up before he can do anything means "tutorial first". Home already says what to do. |
| The 7-step tour: click-blocker, "Step x of 7" bar, Stop / Next, "Opening a new project so we can show you this" | `LearnMode.tsx:37-46, 117-153, 186-252` | Forced, blocks every click (:212), makes projects by itself (:131-134), and teaches things he may not need yet. |
| `da-learn-v1:{user}` in the browser | `LearnMode.tsx:49-53` | Replaced by `teach/v1` on the account. |
| FirstAnimationGuide as its own component, with its own timers, server key and Esc block | `FirstAnimationGuide.tsx` (whole), `firstAnimationGuideRules.ts:19-58, 84-98` | It becomes Must-read #2. Keep only `placeGuideCard` (`:61-82`) and its test, moved to `src/lib/learn/place.ts`. |
| QuickTip | `QuickTip.tsx` (whole), `app/layout.tsx:94` | The one tip card shows everywhere. |
| The Workflow row's tip box, its queue, its own "looking around" watcher, and "I know my way: hide this" | `FlowStrip.tsx:53-73, 77-97, 168-186` | Tips go through the brain, and the looking-around sign becomes one of its senses. **The row itself stays** as the map Arthur designed on Nov 29, and the Workflow button becomes the editor's "What do I do now?". Hiding moves to Settings (Off). |
| The Multi-Frame step card and `da-mf-coach-ok` | `V1FixBar.tsx:1352-1365, 1465-1472`; CSS `:1738-1745, 1845` | Its words become Must-read #3, `mf-step2` and `mf-check`. V1FixBar only sends 3 notes. **Only after the PM is finished with this file.** |
| The dead teaching-card countdown and comment in V1FixBar | `V1FixBar.tsx:1353-1358, 1366-1369` | Dead code. |
| `FIX_COACH_KEY` / `FIX_TOLD_KEY` / `showFixGuideAgain` | `src/lib/ai/v1Animator/v1FixEvent.ts:13-17` | Old keys nothing reads. |
| The `.ai-cmd` selector and the unused `AccountEntry.tsx` (+ its CSS with the grey-hover bug) | `LearnMode.tsx:33`; `src/components/account/AccountEntry.tsx` | Dead. |
| Settings' **Start guided tour**, which sets 4 keys and starts the tour | `SettingsScreen.tsx:84-91` | Becomes one button, **Teach me again**. The **Guide me / Only when stuck / Off** row (`:92-99`) stays, now reading `teach/v1`. |
| The `guidance/v1` record | `src/lib/learn/guidance.ts` | Folded into `teach/v1`. The old level is read once. |
| The help assistant's words about "the guided tour" | `src/lib/assistant/assistantKnowledge.ts:11` | New words: "The app shows one tip when you need it. Press Workflow in the editor, or 'What do I do now?' in Help, for the next step. Settings → Help → Teach me again." |

**Kept as they are:**
- the stuck-sign rules and their tested numbers (`stuckSigns.ts` + its test);
- "writing is never struggling" (`stuckWatch.ts:22-41`);
- the "It's yours" card (`aiDock.tsx:314-330`), which now tells the brain when it is up;
- the out-of-credits card (`V1OutOfCreditsCard.tsx`);
- Home's title, its animate box and its "How it goes" line (`MainScreen.tsx:118-137`);
- New project opening the AI window for a first project (`MainScreen.tsx:105`);
- the Workflow row's buttons (`FlowStrip.tsx:148-166`).

---

## 5. Build steps (30 to 60 minutes each)

**Before step 1:** Arthur's clear "program", and the PM has finished Multi-Frame in `diamond-review/hand-editor`. One
step at a time, each tested in Chrome before the next (AGENTS.md, "How we operate now"). Never edit with a test tab
reloading, and never run the dev server, type check and long tests at the same time (8 GB Mac).

**How to test on a NEW account in the app copy (every step):**
1. The PM's one app-copy server: launch config `hand-editor-copy`, http://127.0.0.1:58696. Never start a second one.
2. In Chrome, sign up with a made-up address like `teach-test-<step>@example.test`. Get the 6-number code from the copy's
   local inbox, `/dev/mail`, and confirm.
3. If the step needs credits, use the dev-only `/api/dev/plan` (actions such as `plus_100`, `low_credits`, `no_credits`).
   This works only in the copy and charges nothing.
4. For Multi-Frame steps, **duplicate an existing animation** (Open project → ... → Duplicate, name it "CLAUDE TEST
   teach…"). Never make a new paid video (ARTHUR_RULES 2m). Never work in Arthur's own projects.
5. Test at 1280 × 800 and at phone size (375 × 812). Write down what showed and when.

| # | Step | Size | Test in Chrome (new account) |
|---|---|---|---|
| 1 | **The rulebook, no screen.** `src/lib/learn/brain.ts`: facts, the tip list (2.7), the quiet rules (2.4), "learned by doing", pick one tip or none. `brain.test.ts`: each story in 2.9 as a test (feed the notes, check which tip comes and when). | 60 min | No browser. `node --test src/lib/learn/brain.test.ts` only, never the whole suite. |
| 2 | **The record.** `teach/v1` on the account: new vs older account (2.6), read the old `guidance/v1` once, fade after 10 animations or 30 days. | 30 min | New account → record with "full". A test account that already has projects → "less", no Next tips. |
| 3 | **The one tip card and ring.** `src/components/learn/NextTip.tsx`: the 3 looks (2.2 + 3.1), placement via `place.ts`, phone strip, 5-s "Got it" on must-reads only, 120-ms fade. Mounted in `app/layout.tsx` where LearnMode and QuickTip were (both unmounted, not yet deleted). | 60 min | Make a tip appear with a dev-only test note: the card is next to the right button with the ring on it; the phone strip at 375 px; must-read glow with the 5-s count; action buttons work at once; the keyboard ring shows. |
| 4 | **Senses part 1, and the dead ends:** Home, AI window, plan card, AI failure, "can't", landed, email, credits. One-line notes in MainScreen, aiDock, V1AnimatorChat, the email card and the trial cards. **Dead-end fixes (screen only, nothing in Sonnet, H3 or money):** (a) phone: Home's words reach the AI window (`aiDock.tsx:228-237` also runs in the phone layout); (b) the "not enough credits" refusal shows the existing out-of-credits card under the red line; (c) "Watch it" on the phone's "It's yours" card. | 60 min | Story A to ~3:00, Story B to 2:10, Stories E and G, Story F (phone) to the first plan card. Nothing shows while typing; each tip is gone the moment it is done. |
| 5 | **Senses part 2: the editor.** Play, frame click, tool pick, stroke / fill / undo (the existing `noteEditorAction`), add frame, layers, Export, looking around (moved from FlowStrip), phone taps. | 45 min | Story C and the drawing part of Story B. Story H check: one sentence per tip, never two cards at once. |
| 6 | **Multi-Frame moves into the brain** (only after the PM is done with V1FixBar). V1FixBar sends 3 notes; its step card is deleted. Must-read #3, `mf-step2`, `mf-check`, `mf-box`. | 45 min | Story A ~3:00 to 4:00 and Story D on a duplicated clip. |
| 7 | **"What do I do now?"** The Workflow button shows the next tip under the row; a new first line in the help bubble; a new first item in the editor's Help menu; the phone Help tab. Delete FlowStrip's tip box and "hide this". | 45 min | On each screen (Home, Dashboard, Plans, editor empty, editor with a clip, Multi-Frame on, phone) ask for help: the right tip comes at once, even one already learned. |
| 8 | **Delete the old teaching** (section 4). Settings: **Teach me again**. Fix the assistant's words. Change the New project tile's small line (Story B). | 45 min | New account: no welcome pop-up, no tour, never a second card. Settings → Teach me again → tips come back. An older account sees only Stuck help. |
| 9 | **Consistency pass** (section 3): (a) blue and grey buttons, switched-off look, focus rings; (b) the 6 bugs in 3.2, colours, boxes. | 2 × 60 min | Each changed screen, before and after: hover every button on Home, AI window, editor top bar, timeline, Export, Plans, Settings, help bubble, and tab through with the keyboard. |
| 10 | **The full first 10 minutes**, every story (A to H) on a computer and at phone size, timed with a clock, on a fresh account each time. Any confusing moment becomes a new rulebook row or a fix, then run that story again. Then write Arthur's test as numbered steps (AGENTS.md rule 10). | 60 min | The whole thing. |

**Total:** about 11 to 12 hours, in 11 pieces (step 9 is two).

**What does NOT change:** AI making, Sonnet, H3, the plan card's logic and prices, saving, credits and usage recording,
login, sign-up and age checks, and Multi-Frame's own logic. The brain only listens and shows words. Step 4's three
dead-end fixes are screen-only. They are named here so Arthur can OK them with the rest.

---

## 6. Decisions only Arthur (or Oliver) can make

Everything else in this plan is decided. These five things are theirs:

1. **The words on the empty AI chat** (`V1AnimatorChat.tsx:240-254`): today they say "Anything except backgrounds and
   effects", but the AI now makes places and doesn't refuse effects or several figures. The teaching must match the AI.
   Which is true for version 1? (The plan changes only the screen words, never Sonnet.)
2. **Plan names:** the code id `creator` is shown as "Pro", and id `studio` is shown as "Creator"
   (`src/lib/account/plans.ts:31-33`). This is a money/website question for Oliver. Teaching only needs the names to be the
   same everywhere.
3. **Always-on glow on one plan and one pack** (`PlansScreen.module.css:68, 121`, `Billing.module.css:43-44`): keep it
   (the "best" choice shines) or make them normal blue buttons?
4. **The under-13 card** locks the screen for 24 hours and doesn't say why (`src/components/auth/AuthScreen.tsx:257-270`).
   This is age/login code, so it is outside this plan: Oliver's call.
5. **Hard words in the editor menus** ("Insert Keyframe / Blank Keyframe", "Onion skin", "Library / Assets"): rename them
   to plain words ("Copy frame", "Empty frame", "See the frame before", …) in the consistency pass, or leave them for
   people who know Flash?
