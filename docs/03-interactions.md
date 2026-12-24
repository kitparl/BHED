# Interaction contract · the board is the main character

Aim for a tactile puzzle toy. On the first screen devote the most space to an illustrated, animated playable scene. Avoid a marketing hero, dashboard tiles, stock images and modal onboarding. Original art direction combines a Kumaon night sky, terraced silhouettes, tiny fireflies and warm lanterns. Use vector layers or pixel art drawn for this project. Give each spirit a recognizable silhouette, expression and pattern. Use texture sparingly. No copyrighted assets or audio required.

## Layout

- Desktop at 1280×800. Compact header with wordmark, world progress, language switch and account. Left two thirds hold the valley, six gates and interactive ghosts. Right third holds a single mission, inspectable rule rows, the trail and the move controls. Keep the puzzle visible while opening hints. No always-open sidebar.
- Portrait at 390×844 and 360×740. Header → mission → scene → rules → trail → reachable tile dock. At 320×568 collapse secondary text, allow a compact inspect drawer or graceful vertical scrolling instead of clipping. Use dynamic viewport height, safe-area insets, minimum 44×44 CSS pixel controls, no horizontal scroll. Center landscape tablet layout. Keep the selected tile visible above software keyboards.
- Suggested tokens: midnight #10162A, deep surface #1A2541, primary text #F4F7FF, secondary #BAC7DD, mint #95F6CE, blue #77CFFF, amber #FFC36D. Dark ink on mint. Test contrast. A single family of readable system fonts with tabular numerals. Use a frosted overlay only for temporary inspection. No remote font dependency.
- Main navigation opens Play, Map, Challenges and Profile. Settings include language, reduced motion, high contrast, optional haptics where supported and reset tutorial. Keep the main action reachable with one hand. No auto-start on a timer.

## Round state machine

| State | Input | Immediate response | Durable effect |
|---|---|---|---|
| Ready | Tap a spirit, gate or rule | Outline relevant tiles, move a focus ribbon, show how the output was calculated | None |
| Draft | Tap tile, use digit keys or drag to slot | Snap within 120 ms. First pick moves ghosts to provisional gates. Second shows proposed paths, keeps final gates for commit. Mark draft clearly | Save draft locally, coalesce account saves |
| Draft | Tap selected tile, swap slots, Backspace or Undo | Reverse the last edit, animate paths back. Keep focus | Only draft revision changes |
| Ready or draft | Hint | Progress from question to highlighted clue to worked sub-step. No unsolicited full answer | Record deepest hint, announce any effect on stars |
| Ready to test | Split or Enter | Freeze input for this attempt. Animate spirits in sequence. Reduced motion switches instantly | One immutable action ID, validate once |
| Collision | Tap a pair or Replay | Cluster without hiding an avatar. Tint only conflicting gates, show conflicting rules and overlap | Save miss signature once. No XP |
| Replay | Scrub 0 → 1 → 2, play/pause, step or change speed | Recompute each rule's input, output and rationale. No changes to the stored attempt | None |
| Retry | Edit one tile or clear | Return to the same seed and retain previous trace as an optional overlay | New attempt on submit |
| Success | See Why, retry for stars, Next | Brief coordinated celebration and clear exit. One tap skips it | Save highest stars, award once |
| Offline or conflict | Inspect save status, retry sync, choose draft | Distinguish local draft, queued result and server confirmation | Never overwrite another user's data |

Give each ghost its own hit region, even when all three occupy one gate. Draw arcs behind avatars. Keep active numeric rule windows on the trail and a textual equivalent. Use 100–160 ms feedback, 250–450 ms travel, skippable success under a second, no flashing. Animate transforms and opacity. Stop idle loops when hidden and respect prefers-reduced-motion. Preserve state on resize, rotation, language changes and route return. Never tie a solve to animation completion.

## Other interaction families

- Numberverse uses a draggable balance pan, reversible counters and a live equation preview. Every drag also works as select-then-place.
- Mutation uses rotatable pattern tiles and an onion-skin overlay. Long press is optional. Add explicit rotate and compare controls.
- Detective uses a pinboard with clue links, contradiction highlights and a text-based deduction grid. Reveal only entailed conclusions.
- Butterfly Effect uses a forkable timeline. Scrub, insert a cause and compare two outcomes at the same turn.
- Mirror uses a visible study phase, concealment, recall with tap-back, and side-by-side review. Provide text/grid cues and untimed learning mode.
- Unknown uses a small experimental workbench. Tap to submit a probe, compare two hypotheses and see a counterexample at review.
- Shadow replays a real past shortcut as a translucent rival. Never pretend to be another person. A duel always states who joined, connection state and tie result.

## Interaction verification

A novice can try the first move in under ten seconds without a login. First failed split explains which two rules coincided. One tap returns to editing. The player can inspect every action without waiting for an animation. Keyboard arrows, Enter, Escape and Backspace work outside text fields. Use pointer capture and pointercancel cleanup for drags. Avoid global touch blocking. Visible focus, descriptive labels and a single polite live result are mandatory. Confirm 200% zoom reflow and non-color signals. Verification must include slow devices, offline transitions and duplicate taps.
