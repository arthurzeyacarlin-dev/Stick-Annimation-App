# Arthur's briefing: everything Dad's session did today (Nov 26, 2026)

Hi Arthur! This is what your dad and his Claude session ("Diamond Animator live app setup") did today, and what still needs your OK.
**Talk to the Website pm session about all of this, not your dad's session.** Your dad's session is only for him.

---

## 1. What is LIVE now

**The app (app.diamondanimator.com)**
- **It moved off your Mac this morning.** It now runs on a DigitalOcean server (45.55.215.235, $57.60/month with weekly backups).
  There's also a nightly backup to a second place (DO Spaces, $5/month), kept for 30 days.
- **Real money works and was tested by your dad:** a real $9.99 payment, the credits arrived, a refund took the credits back,
  and cancelling worked. The Stripe webhook is on.
- **Discount codes:** FIRSTDIAMOND (25% off the first year, first 50 people, only during the free trial) and DIAMOND10
  (10% off the first month).
- **Help bubble:** "Talk to a person" tickets go to your email and to support@diamondanimator.com.
  There's also a status page (/status).
- **Reviews:** after someone's first animations, the app asks for stars and a short review, and can use their photo.
  **New:** anyone who leaves a review gets **30 free credits**, whatever they rate (that keeps it legal). Every review we
  show says "Got 30 free credits for leaving a review".
- **Under-13 rule (a US law called COPPA):** sign-up asks for the birth year. Under 13 means a parent's account.
  Only people 13+ (or parents) get emails.
- **Checkout:** a mini sales page, trial-ending reminders, and a bold "lock in your beta price" bar on Home and Plans.

**Fixes from your dad's first-time walkthrough. LIVE since 15:56, commit 895d8f0, and you OK'd them in Website pm.**
- **Email confirmation:** new people confirm their email (a link or a 6-digit code) before the free trial starts.
  Only **one free trial per real inbox**: Gmail dots and +tags count as the same inbox, and throwaway email sites are blocked.
  Your own addresses are exempt as the owner.
- **The free trial is now 300 credits** (it was 150). Your dad's first animation plus one plan change used 146 of the old 150.
- **Planning is part of the Animate price.** The first plan plus 3 changes to the plan text are free. A first picture that
  gets thrown away by a plan change costs its real price, and the card says so first.
- **The rulebook-loading cost is never charged to a user any more.** Sonnet's big rulebook has to load from scratch after
  an hour with no use (about 33¢), and your dad's first plan cost 44 credits mostly because of that. Now a tiny "keep it
  loaded" check runs about once an hour (about $12/month), and only one load can happen at a time.
- **4 money leaks closed:**
  1. switching plans no longer refunds credits people already used
  2. thrown-away pictures count toward the limits
  3. stopped runs count toward the limits
  4. repeat free trials are blocked
- **The out-of-credits card** now says "Your animation will finish" and shows the beta price. Before, it popped up at 95%
  and your dad thought his animation had failed.
- **The change card** has a new line: "Small fix? Erase or draw it yourself: it's free."
- **A new after-first-animation guide** (3 steps: watch it / change it or make it longer / small fixes are free).
- **The timeline line** now follows the animation while it plays and stays on the frame where you paused. Before, it
  vanished when you paused.

**The website (diamondanimator.com). LIVE.**
- **New pages:** a blog with 10 articles written for Google searches, an About us page, and the legal pages updated to
  match the app.
- **Every page checked against what the app really does.** For example, it said "one stick figure per animation", but your
  dad made Bruce Lee fight 3 people. There are no fixed credit numbers any more.
- **A free cheat-sheet pop-up from Dec 1.** Emails go to Klaviyo, and you switched that email on at 15:42.
- **Business name and address** on About and Contact: Diamond Animator LLC, Lewisville, TX.

**Emails (Klaviyo)**
- **Plan and list:** the paid plan ($25/month). Your website sign-ups were imported.
- **Sequences:** 9 new follow-up sequences are live, with "Hi {first name}" and the beta-price words. The day-12 reminder
  "Your beta price disappears in 2 days" is live.
- **The Dec 1 launch email** is a draft. Your dad says "send" on Dec 1.

---

## 1b. Done since the first version of this briefing (16:00-16:10)

- **The trial email in Klaviyo** ("Your first animation in 3 minutes") now says **300 credits**. Dad OK'd it, and his session
  made the change and checked it.
- **Your dad's test email** (and its +test versions) and yours are on the server's test list, so each test sign-up gets its own
  trial and a real confirmation email.
- **Your dad and you decided how editing works in Version 1.** You tested it: editing only a few frames with the AI doesn't
  match the rest. So:
  - **Fix it yourself, free:** when someone asks for a change, the AI explains exactly how to do it by hand. Which frames (or
    which seconds, if frames can't be worked out reliably), which tool, and what to do. A **"Take me there"** button jumps to
    that frame and picks the tool.
  - **Remake the whole animation with this change: N credits.** The full price is shown first.
  - The AI says which one it recommends: small fixes = by hand, new moves = remake.
  - "What happens next" (adding to the end) still only pays for the new seconds.
  - **Dad has already approved this to go live.** It's being built right after the new plan order.

## 1c. LIVE at 16:30: the new plan order + editing flow (commit 71b976d, deployed by your dad's session)

- **New plan order:** text plan first (price shown, **4 free changes**), then "Looks right: show me the first picture", then
  "Animate". You can't animate before the picture exists. Changing the plan after the picture costs the picture (it says so first).
- **Planning** is now 30 credits inside the Animate price (a 10-second animation = 86 credits). That keeps even heavy planners
  profitable at the beta price.
- **Edits of moves:** "Two ways to make this change": **Fix it yourself, free** (frames, Take me there, Eraser + Onion skin) or
  **Remake: N credits** (it says exactly what gets made again). Adding at the end is unchanged.
- **How animations and edits are made is unchanged.** Only WHEN the picture is drawn changed.
- **Safety:** backup `/srv/diamond/backups/pre-planorder-0924`, rollback image `diamond-animator:before-planorder`; health 200.
- **Next:** your dad tests making it longer and editing.

## 2. Waiting for YOUR OK (in Website pm)

1. **The new plan order: text plan, then picture, then video.** Your dad decided this with you. It's being built on a copy now.
   - **Step 1:** the text plan only. Change it as much as you like; the first changes are free.
   - **Step 2:** "Looks right: show me the first picture". The picture is the real start of the video (same AI), and its
     cost is already inside the Animate price.
   - **Step 3:** Animate from that picture.
   - The session building it will **first prove that animations come out exactly the same** as today.
   - **Your dad approved it, and it no longer waits for you** (dad, 16:10: "Nothing's waiting on Arthur's approval anymore").
     Your dad's session puts it live itself, together with the new editing flow (section 1b), as soon as the tests pass.
     It uses Website pm's safety checklist: a backup, a rollback image, and a restart only when no animation is running.
2. **AI questions: mostly answered now** (frame picking = no, see 1b). Still yours to decide: Read `docs/FOR_ARTHUR_DAD_WALKTHROUGH_NOV26.md` in the app folder:
   - The nunchucks started with 2 handles and ended with 3.
   - A tiny fix (about 5 frames) was priced like a whole remake (60 credits), because the plan rewrote step 1. Should Sonnet
     rewrite only the steps that really need fixing?
   - Your dad's idea: pick the frames to fix, so only that part is made again. **Your dad's worry:** the fixed frames might not
     match the rest. He knows you've tested this a lot, so it's your call.
   - Should the AI suggest the free hand fix (eraser) when a change is tiny?
   - Please commit that note file, or keep it wherever you like.
3. ~~The trial email still says 150 credits~~: **DONE** (now 300).
4. **Your dad still has to test two things** once the new plan order and editing flow are live: **making it longer** and
   **editing**. He'll test them after Website pm tells him they're live.

## 3. Things for your dad (not you)

**Go-live list (19:20). Everything else is done and tested live:**
- (a) Look at the live app and say OK.
- (b) **Check the AI money before Dec 1:** turn on **auto top-up in fal** (fal ran empty on Nov 25), and check the
  **Anthropic (Sonnet) credit** has enough left. The app can't warn about fal yet, because the fal admin key
  (FAL_ADMIN_KEY) isn't on the server. Checked 19:20: it's missing.
- (c) Arthur sets the website up tomorrow.
- (d) Dec 1: press "send" on the launch email, choosing **"Send now"** (the draft still has an old date in it).
  Checked live: it reaches all 14 early sign-ups and the 3 on the email list.
- ~~Answer the age question on your owner account~~: done (Arthur's account answers as parent).
- ~~Testimonial ask + 30 credits~~: tested live at 19:20, passed.
- Before ads: a lawyer checks the privacy and children's pages, the ad account IDs get added, and the site is submitted to
  Google Search Console.
- ~~His test email address~~: done.

## 4. Who's building what now

- **"Fix the 4 money leaks + email confirm" session:** building the new plan order and the editing flow as one update.
  **Your dad's session deploys it** and tells Website pm the commit. Website pm won't deploy anything to the app server
  until then.
- **After that,** your dad finishes his walkthrough: making it longer and editing.
- Everything else from today is finished and live.
