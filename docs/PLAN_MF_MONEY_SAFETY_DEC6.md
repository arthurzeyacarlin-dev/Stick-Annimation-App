# Multi-Frame money safety - the plan (Fable, Dec 6)

Plan only. Nothing was programmed, deployed, changed or spent to write this.
Arthur's words this answers: Dec 6 13:16 and 13:19 in `GOAL_MULTIFRAME_ARTHUR_DEC6.md`
("I can't be losing money off of my app", "if someone starts making infinite free trials").

## The simple answer

**Keep Multi-Frame free. No credits. Give every account a free allowance that is counted in what really costs
money (seconds on the rented card), sized so that even someone who uses every last bit of it costs less than
10% of what they pay. Put two walls behind it: a budget switch in the app and a hard limit in Modal.**

With this, the most Multi-Frame can ever cost you:

| Who | They pay | Most Multi-Frame can cost you | 
|---|---|---|
| Free trial | $0 | **35 cents, once**, for the whole trial |
| Basic | $9.99 a month | **$1.05 a month** |
| Pro | $24.99 a month | **$2.61 a month** |
| Creator | $49.99 a month | **$5.23 a month** |
| Everyone together | | **never more than your budget number** (I suggest $25 to start) |
| If the app itself had a bug | | **never more than the limit you set in Modal** |

Today none of this exists. Right now Multi-Frame has no limit at all (details below). That is the real danger,
and it is bigger than infinite trials.

## What it costs today (measured)

- The card is a Modal L4. Modal's price list: $0.000206 a second for the card, plus 1 processor and 6 GB of
  memory. Together **0.0232 cent a second**, or 84 cents an hour while it is awake.
- One change on a normal clip (118 to 209 pictures) keeps the card awake 10 to 17 seconds: **about 0.35 cent**.
  This matches the measured bill in the `cost` folder.
- A long clip (467 pictures) took 33 to 59 seconds: up to **1.4 cents**.
- A job can never run longer than 150 seconds (the card's own setting): **3.5 cents is the most one job can cost**.
- The card sleeps 4 seconds after a job. Keep-awake is off.

## 1. What already stops trial abuse (app copy `hand-editor`)

| Protection | Where | What it does |
|---|---|---|
| Email must be confirmed before the trial starts | `src/lib/account/emailConfirm.ts:111` (send), `:175` and `:192` (confirm) | Code or link; 6 sends a day, 5 tries a code (`:26-28`) |
| One trial per real inbox | `emailConfirm.ts:83`, `:97`, `:155` (table `trial_inbox_v1`, `:46`) | anna+x@ counts as anna@, Gmail dots don't count; a second account gets "no_trial" |
| Deleting the account does not give a new trial | `emailConfirm.ts:230`, `auth.ts:103` | The inbox's fingerprint is kept |
| Throwaway email sites refused | `emailConfirm.ts:70`, `disposableEmailDomains.ts`, `inbox.ts:25` | A fixed list of temp-mail sites |
| Same internet address | `emailConfirm.ts:137-141`, `:164-169`, `:30` | **Only an alert to the owner** at 5 trials in 24 hours. Nothing is blocked (a school shares one address) |
| Trial fuse | `src/lib/account/aiCredits.ts:310`, `:328-335` | All trials together: at most 4,000 credits ($40) an hour |
| Daily limit per account | `plans.ts:160`, `:352`, `aiCredits.ts:312`, `:326` | 1,500 credits in 24 hours |
| Spending alarm | `aiCredits.ts:339`, `:367-376` | Owner is told once a day when all credit spending passes 2,500 credits ($25) |
| Trial ended = AI locked | `plans.ts:280`, `:320-326` | No more AI that costs credits |
| The $305 cap | `diamond-review/backups/start-hand-editor.sh:10` (`CLAUDE_TEST_BUDGET_USD=305`) | It is the app copy's **Claude test budget**. Not touched by this plan, never raised |

### The gaps

1. **Multi-Frame has no check at all.** The fix path (`app/api/ai-animator/v1/route.ts:124-170` into
   `v1AnimatorCore.ts:1905`) only asks "is this person logged in and is it their project". It never looks at
   the plan. So one account can use the card all day, every day, **even after its trial has ended**. Nobody
   needs a second trial to cost you money.
2. **Card spending is written down nowhere.** The daily limit, the trial fuse and the spending alarm only
   look at credits. Multi-Frame uses none, so all three are blind to it. So is the fal money watch.
3. **Nothing in Modal stops the bill**, except that at most 2 cards run and a job ends after 150 seconds.
   Two cards awake all month would be about **$1,200**. That is today's true worst case.
4. Infinite trials are slowed, not stopped. There is no device check and no block by address; a person with
   many real Gmail inboxes gets many trials. Each one must confirm an email and spend trial credits on an
   animation before Multi-Frame has anything to work on, which is slow, but it is possible.
5. The $305 cap and the fal watch do not cover the card.

## 2. Where a Multi-Frame change starts, and where to count it

The path: page -> `route.ts:124` (`action: "fix"`) -> `v1AnimatorCore.ts:1905` `fix(ownerId, ...)` ->
`v1FixVersion.ts:883-889` (`followFixOps`) -> `trackServer.ts:469`, `:476`, `:821` -> the Meta door
`samTrack.ts:42` `samRun`, which sends the job at `samTrack.ts:66`. Every card job goes through that one line.
`fix()` is the last place that knows who the person is.

What would change (4 small places, nothing else):

1. **A new file, `src/lib/multiFrame/mfMeter.ts`,** with its own small table (its own store, the way
   `emailConfirm.ts:24` has its own). One row per card job: account, job, time, card seconds. It answers
   "may this account start a Multi-Frame change now?" and "how much has everyone used this month?".
   It only **reads** the plan (`getAccountPlanStatus`, `aiCredits.ts:267`).
2. **`v1AnimatorCore.ts`, inside `fix()`, just before line 1939** (only when Meta will be asked, that is the
   `follow` branch at 1937, and the save step at about 1958 that can ask Meta again): ask the meter. If the
   answer is no, return the friendly message and change nothing. It also tells the meter "this clip folder
   belongs to this account".
3. **`samTrack.ts`, in `samRun`**: two lines. Note the time when the job is sent (line 66) and tell the meter
   the seconds when it ends. A repeated question that is answered from memory (line 47) costs nothing and is
   not counted. A job that already started is always allowed to finish, so a change is never cut in half.
4. **`V1FixBar.tsx`**: show the message where it already shows other messages.

What is **not** touched: login, saving, AI replies, search, dictation, the animator's credit charging
(`aiCredits.ts` is not edited), the credits table, the credits bar and dashboard, and the tracker itself
(`trackServer.ts` and the card are not edited, so tracking stays exactly as it is). Changes made with the
normal drawing tools never ask Meta and stay free and unlimited.

Honest note on "usage recording is protected": this plan adds **a new, separate record** for card seconds.
It does not change, move or read-modify any existing usage record. That one new table is the whole change.

How seconds are counted: from the moment the job is sent until its last line, plus the 4 seconds the card
stays awake after. That is a little more than Modal bills, never less.

## 3. The options, with the worst case in dollars

Per account per month. Stripe is taken as 2.9% + 30 cents (the usual card fee; I did not open your Stripe
account). "AI in the plan" is the plan's credits all used (1 credit = 1 cent).

**Before Multi-Frame (today's plans):**

| Plan | Pays | Stripe | AI in the plan | Left for you |
|---|---|---|---|---|
| Basic monthly | $9.99 | $0.59 | $4.70 | $4.70 |
| Basic yearly ($99) | $8.25 | $0.26 | $4.70 | $3.29 |
| Pro monthly | $24.99 | $1.02 | $12.00 | $11.97 |
| Pro yearly ($249) | $20.75 | $0.63 | $12.00 | $8.12 |
| Creator monthly | $49.99 | $1.75 | $24.00 | $24.24 |
| Creator yearly ($499) | $41.58 | $1.23 | $24.00 | $16.35 |
| Free trial | $0 | $0 | up to $3.00 | minus $3.00 (already accepted) |

**Worst case Multi-Frame adds, per option:**

| Option | Trial | Basic | Pro | Creator | Verdict |
|---|---|---|---|---|---|
| Today (no limit) | up to $600 (one card all month) | same | same | same | Dangerous |
| (a) Free, a daily number of changes (say 60 a day) | $6 to $63 | $6 to $63 | more | more | **Not safe.** A "change" costs 0.35 to 3.5 cents, so counting changes does not cap the money |
| (b) 1 credit per change | $0 extra | $0 extra | $0 extra | $0 extra | Safe, but a bad deal for users: the smallest credit is 1 cent, **3 times the real cost**, and 71 changes eat a whole animation. It makes people afraid to edit, and it means editing the protected charging code |
| (c) Free up to N a month, then credits | small | small | small | small | Safe, but it is (d) plus the charging code of (b). More to build and to break, for people who may never need it |
| **(d) Free allowance counted in card seconds, per day and per month, by plan** | **$0.35 once** | **$1.05** | **$2.61** | **$5.23** | **Recommended** |

**After Multi-Frame with (d), worst case, left for you:** Basic monthly $3.65, Basic yearly $2.24,
Pro monthly $9.36, Pro yearly $5.51, Creator monthly $19.01, Creator yearly $11.12. Always above zero.

One honest thing: where a discount code lowers the price (the first-50 beta price), what is left is smaller.
The rule "at most 10% of what they really pay" still holds if the allowance follows the price paid; the
builder should check the beta price before the numbers are final.

## 4. The recommendation: (d)

**Free. No credits. An allowance in card time.**

| Who | Each day | Each month | That is about | Worst cost |
|---|---|---|---|---|
| Free trial | 450 s | 1,500 s for the whole trial | 30 changes a day, 100 in the trial | $0.35 once |
| Basic | 900 s | 4,500 s | 60 a day, 300 a month | $1.05 |
| Pro | 2,250 s | 11,250 s | 150 a day, 750 a month | $2.61 |
| Creator | 4,500 s | 22,500 s | 300 a day, 1,500 a month | $5.23 |
| Trial ended / plan ended / email not confirmed | 0 | 0 | none | $0 |

("About" = normal clips at 15 seconds a change. A long clip uses more of the allowance, a short one less.
That is fair, and it is why the money is truly capped.)

Why this one:
- **It is the only free option that really caps the money**, because it counts the thing that costs money.
- **You said you'd rather not charge credits.** There is no need to. The smallest credit would overcharge 3x.
- **Infinite trials stop paying off.** Each fake account needs a new real inbox, a confirmed email and an
  animation first, and then gets 35 cents of card at most. All trials together are also held to a share of
  the budget (below), so paying members are never blocked by a flood of trials.
- **It closes the real hole**: an ended trial gets nothing.
- The month follows the account's own refill day, like credits. The day is the last 24 hours, like the
  existing daily limit.
- When would credits become right? Only if paying members often hit the monthly allowance and ask for more.
  Then "more Multi-Frame with credits" can be added on top. Not now.

What the person sees (never a charge, never a surprise):
- "You've used today's free Multi-Frame changes. More tomorrow. Nothing was changed, and your drawing tools still work."
- "You've used this month's free Multi-Frame changes. They come back on (refill day)."
- Trial: "You've used your free trial's Multi-Frame changes. Choose a plan for more."
- A small line in Multi-Frame: "Free changes left today: about 12."

The numbers live in one place (next to the plans), so you or dad can change them in one edit.

## 5. The two walls behind it

**Wall 1, in the app: the Meta budget switch.** One number, `MF_META_BUDGET_USD`, I suggest **$25** to start.
The meter adds up everyone's card seconds this month and turns them into dollars (plus 15% to be safe).
- At 70%: you get an owner alert (the same alert system as the spending alarm).
- All trial accounts together may use at most 40% of the budget. After that trials see "busy", members don't.
- At 100%: Multi-Frame says **"Multi-Frame is busy right now. Please try again later. Nothing was changed."**
  for everyone, until next month or until you raise the number.
- Rule for raising it: $25 + $1 for each Basic member + $2.60 for each Pro + $5.20 for each Creator. That is
  the most they could use, and their plans already pay for it.

**Wall 2, in Modal: the hard limit. Only the workspace owner can set it. I cannot and did not.**
What Modal's own pages say (read today):
- Pricing page (modal.com/pricing): the **Starter plan is $0 a month and includes $30 of free credits every
  month**. L4 = $0.000206 a second. Its FAQ says: "If you want to limit your monthly spend, you can set a
  Workspace budget."
- Budgets guide (modal.com/docs/guide/budgets): there are two settings on the **Usage & Billing** page
  (Settings -> Usage). The **workspace budget** caps total use in the billing month, before credits. The
  **spend limit** is "a monthly cap on net charges", meaning real money after the free credits; when it is
  reached "Modal stops workloads that would incur additional out-of-pocket charges". Only owners and
  managers can set them.
- **Not sure:** the guide says budgets for single environments need the Team plan, but does not say in so
  many words that the Starter plan can set the workspace budget and spend limit (the pricing FAQ suggests
  yes). It also does not say how fast the stop happens. You will see it on the page. If the setting is not
  there on Starter, tell me and Wall 1 gets a lower number instead.

With $30 free each month and a $25 app budget, **Multi-Frame costs you $0 of real money** until you choose
to raise the budget because members are paying for it.

## What Arthur must do himself

1. **In Modal** (you or dad, whoever owns the workspace): Settings -> Usage & Billing. Set the **spend limit
   to $10** (the most real money a month can ever cost; choose $0 if you want it to be impossible to pay
   anything, but then tests stop too once the $30 is used). Set the **workspace budget to $40**.
2. **Say OK (or change) the allowance numbers** in section 4 and the **$25** budget.
3. **Say "program"** when you want it built. Until then nothing changes.

## How it gets tested (no paid tests needed)

- The meter is plain arithmetic: tested with a fake clock and fake jobs, $0.
- In the app copy in Chrome with a tiny test allowance: use it up, see the message, see that a change in
  progress still finishes, see that the drawing tools still work, see it come back the next day.
- An ended-trial test account: Multi-Frame says no, nothing reaches the card.
- Budget switch: set the test budget to 1 cent, see "busy", see the owner alert.
- Tracking results before and after must be the same pictures (the tracker files are not edited).

## Sources

- Modal pricing: https://modal.com/pricing
- Modal budgets and spend limit: https://modal.com/docs/guide/budgets
- Measured card runs: `scratchpad/cost/runs.jsonl` (L4, Dec 6)
- Plans and credits: `diamond-review/hand-editor/src/lib/account/plans.ts:28-33`, `:160`

## Final numbers, Dec 6 13:33

Arthur's words (13:33): a limit on how many CHANGES, one pool shared with the motion editor tool to come, and
"choose the very accurate numbers ... I can't go in debt". Built in the app copy `hand-editor` (not live).
(Numbers as decided by the PM at 13:57 after the first real run; Arthur can change them.)

**What a person sees:** a count of changes ("27 changes left today"). Never seconds, never credits. Multi-Frame stays free.

**What a change is, so the money is truly capped:** 1 change = up to 30 seconds of the rented card.
A run that keeps the card longer counts more: seconds / 30, rounded up. A normal clip is 1 change (the real
run of Dec 6: 208 pictures, 18.0 s with the card waking up, + 4 s = 22 s = 1 change). A 467-picture clip is 2.
Card seconds = the run's time as the app saw it (waiting in line and waking up included) + the 4 s the card
stays awake after. A loop (teaching it again) is a card run too and counts the same way. A run that failed or was
stopped still used the card, so it counts.
**Worst cost of one change = 30 s x 0.0232 cent = 0.70 cent.** The app's time holds waiting that is not all
billed, so the real cost is below this.

**One pool, two tools.** Every row has a `tool` ("mf" or "motion"). Both draw on the same number.

### The final table (shared pool, per account)

| Plan id | Name | Per 24 hours | Per month (refill cycle) | Worst cost a month |
|---|---|---|---|---|
| trial | Free trial | 30 | 100 for the whole trial | 75 cents, once |
| starter | Basic | 40 | 100 | 75 cents |
| creator | Pro | 80 | 250 | $1.80 |
| studio | Creator | 150 | 600 | $4.23 |
| trial ended / plan ended / email not confirmed / month not paid / payment disputed | | 0 | 0 | $0 |

Worst cost = (the month's number + 8) x 0.70 cent. The "+ 8" is room for the last run: a run that starts
with 1 change left may still finish, and the longest run the card allows (150 s) counts 6, so a month can go
over by 5 changes at most (8 is counted, to be safe). Two runs at the same time cannot both use the last
change (a running run holds one).

### The worst-case math (all checked against plans.ts and offerDisplay.ts)

The floor: with ALL credits used, Stripe's 2.9% + 30 cents, and the whole pool used at its worst cost, at
least **$2 a month** is left on the normal prices and at least **50 cents** on the cheapest real price. The
cheapest real price is the first-50 beta price paid by the year (25% off the first year; FIRST50_PERCENT = 25).

"Left for you" each month = price - Stripe - all credits, before -> after Multi-Frame:

| Plan | Number | Monthly | Monthly, beta | Yearly (normal) | Yearly, beta (cheapest) |
|---|---|---|---|---|---|
| Basic (470 credits) | 100 | $4.70 -> $3.95 | $2.28 -> $1.52 | $3.29 -> **$2.53** | $1.28 -> **$0.53** |
| Pro (1,200 credits) | 250 | $11.97 -> $10.17 | $5.90 -> $4.10 | $8.12 -> **$6.33** | $3.09 -> **$1.29** |
| Creator (2,400 credits) | 600 | $24.24 -> $20.01 | $12.11 -> $7.87 | $16.35 -> **$12.12** | $6.26 -> **$2.03** |

- Every row keeps the floor. No number had to be lowered.
- Basic is the tight one: 100 is almost the most it can have (103 would still keep 50 cents on the beta
  yearly price). A beta Basic paid by the year leaves only $1.28 a month before Multi-Frame, because its 470
  credits ($4.70) are 76% of the $6.19 it pays. That is a price / credits matter, not a Multi-Frame one.
- One case goes under 50 cents: a beta Basic paid by the year who ALSO took the "do both" extra 5% back
  (about 41 cents a month, first year only): 12 cents left in the very worst case. Still not a loss.
- These are worst cases: someone who uses every credit AND every change, each one a full 30 seconds.
- Free trial: pays $0, so its 75 cents is a cost, once per real inbox (on top of the up to $3.00 of trial
  credits that was already accepted). All trials together are held to 40% of the budget below.

The numbers are one line each in `src/lib/multiFrame/mfPool.ts` (`MF_POOL`, `MF_CHANGE_SECONDS`).

### Before Arthur's review (the list)

1. **Remove the TEST-ALLOWANCE -1000 row** from the meter's store (the command is right below), so the test
   account shows its real numbers (free trial: 30 a day, 100 in the trial).
2. Tell Arthur which account he reviews on and what its limit is, so "No changes left today" is no surprise.

### TEST-ONLY: the shared test account has extra changes - REMOVE BEFORE ARTHUR'S REVIEW

So the builders do not hit "30 a day" while testing, the shared test account ("MF") has one test row in the
meter's own store that gives it 1,000 extra changes (a row with job `TEST-ALLOWANCE`, changes -1000).
Its line shows "1028 changes left ..." meanwhile. To remove it (the app copy keeps running), in
`diamond-review/hand-editor`:

    node -e 'const D=require("better-sqlite3");const db=new D(".local/spec0015-phase3/mf-meter.sqlite");db.pragma("busy_timeout = 5000");console.log(db.prepare("DELETE FROM mf_use_v1 WHERE job = ?").run("TEST-ALLOWANCE").changes)'

It prints 1 when the row is gone. No code has to change.

### The walls behind it (as in section 5)

- `MF_META_BUDGET_USD` = **25** (server setting; the default is in `mfPool.ts`). All card seconds of the
  calendar month, in dollars, counted 15% high.
- Owner alert at 70%. All free trials together stop at 40% ("busy"); members are not affected.
  At 100% everyone sees "Multi-Frame is busy right now. Please try again later. Nothing was changed."
  The owner is told once a month at each line (the same inbox as the spending alarm).
- Modal's own spend limit is still Arthur's or dad's to set (section "What Arthur must do himself").

### Where it is in the code

- `src/lib/multiFrame/mfPool.ts` - the numbers and the words (new).
- `src/lib/multiFrame/mfMeter.ts` - counts, checks, records; its own small store
  `.local/spec0015-phase3/mf-meter.sqlite`, so it survives restarts (new). It only reads the plan.
- `src/lib/multiFrame/samTrack.ts` `samRun` - asks the meter before the card is called, tells it the seconds
  when the card answered, failed or was stopped. Nothing of the tracking is changed.
- `src/lib/ai/v1Animator/v1AnimatorCore.ts` `fix()` - says whose animation it is, refuses with the plain
  words before anything can reach the card, answers "how many changes are left".
- `src/components/workspace/ai/v1/V1FixBar.tsx` - the small line under "Multi-Frame" in its panel.
- `src/lib/multiFrame/mfMeter.test.ts` - the simulation (8 cases, $0).

### What it does not see (honest)

- Reading the pictures ahead (`/prepare`) only uploads them; the card is not used, so it is not counted.
  If `SAM_WAKE=1` or `SAM_AWAKE=1` were ever switched on at the door, the card would be kept awake outside
  any run and the meter would not see those seconds. Both are off. Keep them off, or count them first.
- Runs on pictures no account owns (the exam tools) are not counted: they are not the app.
