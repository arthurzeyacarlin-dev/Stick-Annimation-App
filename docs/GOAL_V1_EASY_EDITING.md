# THE GOAL FOR VERSION 1: EASY EDITING (Oliver, Arthur's dad, Dec 2, 2026)

**Every project manager and helper reads this first, so it never has to be said again.** Only Oliver or Arthur changes it.

## What already works and goes into version 1
- The app makes a 15-second animation clip with backgrounds. Oliver: really good, production ready.
- It can add a second 15-second clip that continues the first one.

## The one gap: editing
After the first clip, the user will want small changes. Letting the AI make the whole 15 seconds again costs too much and drains the user's credits, so people must be able to edit by hand.

## The goal
1. **As easy as possible for a human.** Someone who knows little about editing or animation comes in and makes a small change to a clip. Small things, not big things.
2. **The change is on every frame that needs it,** also when the object is being picked up or the character is moving and is never in the same place twice.
3. **The next 15-second clip knows the edits.** The AI sees them, so the user doesn't make the same edits again (if that is possible).
4. **Doable in about one week,** reliable and usable. Multi-Frame is one way to do it, not the goal itself. Ask: is there a simpler way?

5. **ANY ANIMATION (Arthur, Dec 4, 2026, permanent):** "Multi-frame needs to work for any animation, not just a trampoline animation. The whole point of multi-frame is you can make any animation, but afterwards you can edit it manually. That's the goal." Proof only counts on clips nobody tuned on (his own new clip failed on Dec 4 while the tuned clips passed). And: "Stop guessing on pixels... we gotta make our system able to review what we want changed, for any animation" - the system must UNDERSTAND what the user wants changed and check its own result, not guess from a few pixels.

The only question for the project manager: **how do we make this as easy as possible for the user?**

## Go-live (Oliver, Dec 3, 2026)
Version 1 goes live by the end of December. On that day people can edit **everything** in their clip: with Multi-Frame, or with a tested workaround where Multi-Frame can't do it. Every limit is named, has a plan and an estimate. The list is `docs/V1_EDITING_LIST.md`; every project manager keeps it up to date.

## How to work on it (Oliver's rules)
- **Use the tool yourself, in the Chrome browser, like Arthur would:** pick something on the page, edit it, look whether it changed on all the frames. Don't make Arthur find the errors.
- Write every error down, do a root cause analysis for each, then fix **one item at a time**.
- Look at everything already built (good and bad) before building something new, and at what AI is good at.
- **AI in editing is OK if it is cheap** (Oliver, Dec 2, 16:52): less than a penny per edit, and it must clearly help. 50 cents for a tiny edit is not OK. The old "no AI in Multi-Frame" rule was about cost. `ARTHUR_RULES.md` stays in force.
