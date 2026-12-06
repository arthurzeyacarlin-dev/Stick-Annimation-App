# The new teaching: what changed, and Arthur's test (Dec 4, evening)

## The simple answer

The app no longer teaches you while you work. It stays **quiet** until you are **really stuck**, and then it says the exact next step.

- **No tips by time, hover or page.** Waiting, looking around, or hovering over buttons never brings a card.
- **A card only when something you did can't work** (for example Export on an empty project, twice), or when you keep trying the same thing with no result (Fill, Undo, three times). The card is the **old card you liked**: bottom centre, a title, up to 3 numbered steps, one button that does step 1, and "Not now".
- **Close a card once and it never comes back by itself.** It's saved on your account at once, so a reload can't bring it back. Close 2 cards within 10 minutes and the app stays silent for the rest of the visit. Close 3 in a row without ever pressing a card's button, and cards turn off for your account (Settings can turn them back on).
- **Wandering is never a card.** If you go here and there and nothing fails, the most you get is a small white dot on Help me.
- **Help me**, the same button in the bottom-right corner of every screen (in the editor: at the bottom right of the drawing area), answers at once:
  - your next step for that screen;
  - **Show me**, which rings the real button;
  - **Ask anything**, where a cheap AI answers knowing what is on your screen. It is free for 20 questions a day and measured at about **1/10 of a cent** per answer.
- **Only two "must-read" cards** with the 5-second blue glow, each **once per account**:
  1. the price before Animate;
  2. the two ways after your first animation ("Nice, you made your animation!", with **Ask the AI** and **Try Multi-Frame**).

Built in the app copy. Nothing is committed or pushed. Design: `docs/TEACHING_STRUGGLE_DETECTOR_DESIGN_DEC4.md`.

## Your test: "confused on purpose" (about 10 minutes, in the app copy)

Before starting, open **Settings → Help → Show the first cards again**. That gives the brain the same fresh state as a new account.

**Do these two parts on a brand-new account, in a private window.** Claude could not sign out to make one, because of your rule 2l.
- **A new account starts quiet**, and its first plan card shows the price card with the blue glow, once.
- **An account that already has projects** never gets the two first cards on a new device.

1. Look at everything for 3 minutes: Home, AI Dashboard, Plans, Settings, then open a project. Hover over everything, open the menus, pick a few tools, and wait.
   - **Expect:** zero cards.
2. Go here and there: Home → editor → Export → back → Settings → back.
   - **Expect:** zero cards. At most a small white dot on **Help me**.
3. In an **empty** project, press **Export**.
   - **Expect:** the Export screen says "Nothing to export yet…". No card.
   - Go back and press Export again. **Expect:** the card "Trying to export?" with 3 steps and **Ask the AI**. Ask the AI takes you back and opens the AI.
4. Press **Help me**.
   - **Expect:** the next real step for that screen. Show me rings the real button.
5. Open an animation and press Play.
   - **Expect:** after about 10 seconds of watching (even while it loops), "Nice, you made your animation!" with the blue glow. Got it waits 5 s; its two buttons work at once.
   - Press **Try Multi-Frame**. **Expect:** Multi-Frame turns on with its own steps, and no extra card.
6. In Multi-Frame, press **Help me** and type "it changed the wrong thing".
   - **Expect:** an answer about Multi-Frame (the blue box, the blue button, Undo) in 3 steps.
   - Then type "how do I make him jump higher". **Expect:** Multi-Frame changes looks, not motion: ask the AI at the top.
7. Make a Multi-Frame change and press the blue button. Undo it. Do it again and Undo again.
   - **Expect:** one card "Not the result you wanted?". Close it with X.
8. Close one more card if one comes.
   - **Expect:** silence for the rest of the visit.
9. Reload the page and repeat steps 3 and 7.
   - **Expect:** the cards you closed don't come back. Only the dot.
10. In **Settings → Help**, set **Help cards** to **Off**.
    - **Expect:** no cards and no dot. Help me still answers.

## What Claude checked

- **Unit tests:** 45 of 45.
  - Every one of Fable's 38 scenarios is a test, written as a list of events.
  - Plus the hard rules: close once, left alone twice, 3 minutes between cards, silent visit, cards off, the snap, the Dec 4 record, every card's words, 20 free questions a day.
  - Plus one case found in Chrome (below).
- **Type check:** clean for every changed file.
- **In the app copy (built-in browser), on my own test accounts and a test copy of a clip ("CLAUDE TEST teach struggle"):**
  - **Wandering:** Home, Dashboard, Plans, Settings, menus and tools gave zero cards and no dot.
  - **Empty project:**
    - Export the first time: the screen said "Nothing to export yet", with no card.
    - Export the second time: the card appeared, and **Ask the AI** took me back and opened the AI.
    - Closed card, same trouble again, a reload, then twice more: no card. The dot appeared, and Help me gave that answer first.
  - **Two ways:** the card came at about 10 s of a looping clip, nothing at 6 s. **Try Multi-Frame** turned Multi-Frame on, and its panel was the only teacher: 30 s with no card.
  - **Real Multi-Frame:** I rubbed out the ball, took it off 72 frames, pressed Undo, then did it again. That gave exactly one card, "Not the result you wanted?".
    - On the first try the card never came.
    - **Root cause:** each Multi-Frame try starts with a rub-out that stays on the frame, and that counted as a success, which wiped the count.
    - **Fixed:** a drawing that stays no longer wipes the Multi-Frame count. There is a test for exactly this.
  - **Close rules, live:** 2 closes within 10 minutes made the visit silent (only the dot). A 3rd close in a row turned cards Off. Settings showed it, and "Show again" put everything back.
  - **Phone:** the card is a full-width strip above the bottom bar, covering no tools.
  - **Help me:** correct answers on Home, the editor, Export and Multi-Frame. Show me rang the AI box.
  - **Three typed questions:** each answered in 3 steps, each knowing the screen, costing **$0.00092, $0.00075 and $0.00084**.
- **Screenshots:** `docs/teach-struggle-*.jpg`.

## Not finished yet / known limits

- **Locked layers:** this app has no lock, so Fable's "locked layer" card was not built.
- **Multi-Frame box dragged on 5 frames:** the panel sends no signal for this, and its code is the PM's to touch. Help me's step-2 answer says to drag the blue box onto the thing.
- **Multi-Frame's blue button with no change:** that button only appears after a change, so it can't be pressed empty. Instead, if Multi-Frame twice says "can't tell which thing you mean", you get the 3-step card.
