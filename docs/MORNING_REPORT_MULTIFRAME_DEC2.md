# Multi-Frame: what changed overnight (Dec 1, 21:50 - 22:20)

App copy: http://localhost:58696 (running). Undo for everything below:
`/Users/arthurcarlin/Projects/diamond-review/backups/HAND-EDITOR-DEC1-2207-TEACH-MARKS/UNDO.sh`
(Not committed.)

## What is new: you TEACH it on any frame

When the blue boxes are out, go to any frame:
- **Paint over a part it missed** in your colour. That means "this too".
- **Rub off a part it took that isn't it.** That means "not this".

That frame becomes exactly what you showed. The thing is followed again from there both ways, and the boxes on every frame update.
- What you rubbed off is followed too and taken away on every frame. That's how it never makes the same mistake again.
- Your teaching is saved next to the animation, so it survives a restart.
- Where your frames disagree, the frame is grey and left alone. It never guesses from one side.
- The inside of the blue box now lets your brush and eraser through. You move the box by its tag ("Wrong spot? Drag me onto it").

## Proof (looked at by eye)
- **Dragon, paint mark on frame 80 (far wing):** the far wing is right on 80 and 100, and the near wing is fuller on 60, 76 and 140. No frame got worse. Picture: `docs/multiframe-teach-paint-mark-dragon-dec1.jpg` (top = no teaching, bottom = one paint).
- **Dragon, rub on frame 80 (near wing):** the near wing is out on 80 and the frames next to it, with no holes punched in the body. Picture: `docs/multiframe-teach-rub-mark-dragon-dec1.jpg`.
- **Real app copy (beach, red head):** I rubbed on frame 46. The panel said "Got it, I learned from frame 46: that part isn't it... changed 14 frames", then "Colour it on 89 frames" ran.
- **Exam:** all 10 test animations give exactly the same results as before (nothing got worse).
- **Also fixed:** if you drew first and turned Multi-Frame on after, it used to sit on "Finding it on every frame..." forever. Now it starts.

## Honest limits (not done)
- **Teaching only works on things with a colour of their own** (dragon, horse head, a red head, clothes, cars, balls). Black or grey line things (a black sun, a stick figure's limbs) still use the old way: drag the box by its tag. For those the panel doesn't offer painting or rubbing.
- **A rub takes about 10-17 s on a big thing** (it follows the wrong bit over the whole animation). A paint takes about 8 s.
- **On a part (tail, head), a rub only counts when it takes the whole part off on that frame.**
- **"Longer" and "extra limb" are not built.**
- **A thin part the same colour as its body that flaps and hides** (the dragon's far wing) still needs a few marks.
