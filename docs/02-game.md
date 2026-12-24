# Game design · BHED

**Player promise** — Within one minute make a prediction, see it fail or succeed, and understand the reason. Over time recognise your own shortcuts when they return as traps. Teach reasoning through play. Never claim to measure IQ or diagnose ability.

## First round

A mountain valley at dusk. Three small original spirits crowd gate 5. Six lantern gates are numbered 0–5. A trail reads 2, 3, 5, 2, □, □. Place two different digits from 0–5, in order. Each spirit uses its own rule on the resulting sequence. Get three distinct gate numbers. The last digit can repeat a digit in the original trail. Only the two new picks must differ.

| Spirit | Visual identity | Computation | Start | After 4,3 | After 1,0 |
|---|---|---|---:|---:|---:|
| Neel | Sky blue, round, single curl | Largest in entire trail | 5 | 5 | 5 |
| Tara | Amber, triangular ears | Largest among last three | 5 | 4 | 2 |
| Pip | Mint, square goggles | Largest among last two | 5 | 4 | 1 |

After 4,3 let the player scrub to where the old 5 leaves Tara's window. Highlight the overlap. Keep the original board visible. Ask which older number still matters. After 1,0 or 0,1, celebrate, reveal the three windows, offer an optional explanation of sliding-window maximum, and show a single Next action. A tutorial can suggest the first tap without spoiling both digits.

## Long-term structure

The first level of every world is open from the start (owner decision, 25 December 2026). Each solved level unlocks the next within its world. Earlier puzzles remain playable for practice and better stars. No energy, streak punishment, surprise paywalls, ads or forced social sharing. Each world has an original character, palette and motion language. See the campaign spec for mechanic boundaries.

First clear gives 10 XP. A first clear of a boss gives 30 XP instead. A first clear without a requested hint gives 5 bonus XP. A clean first attempt adds 5 more. Stars record best quality at any time, one for clearing, one extra without a hint, one extra when also completed within the authored move budget. A failed attempt and a retry count separately. A hint applies to that attempt. Never remove earned stars. A replay can improve stars without repeating XP. Store XP as event rows and derive the total. Ranks by minimum XP are Rookie 0, Thinker 100, Analyst 350, Strategist 800, Mastermind 1600, Genius 3000, Transcendent 4500. Rank is cosmetic.

## Modes

| Mode | Entry and session | Fairness and completion |
|---|---|---|
| Campaign | Seven sequential worlds. Resume last open puzzle or inspect the map | Server checks prerequisites, attempt, reward key and version. Boss has checkpoints |
| Endless | Select a learned mechanic or mixed practice. Generate a verified puzzle from a fresh seed | Avoid last 20 fingerprints per user when possible. Show best solve runs. No campaign XP |
| Daily | Five puzzles per India calendar day. Same published set for everyone. Show remaining time and 0–5 progress | Server date in Asia/Kolkata, persist manifest before first play. Finish all five for 15 XP once per day. Past-day attempts become practice. Never erase a draft at midnight |
| Shadow | After a first attempt, offer a personalized rematch. Sunday adds a three-puzzle boss. After all seven world bosses unlock mixed-world sequences | Explain selection with a concrete prior event. 10 XP once per weekly boss. Normal practice is repeatable |
| Blitz | Visible 3–2–1, 60 seconds of short verified puzzles, skip allowed, personal best | Correct +1, wrong +0. No hint or time penalty. Server clock for ranked records. Untimed alternative for practice |
| Duel | Private room code, two signed-in humans, three common rounds, ready check and rematch | Same puzzles, 90 seconds per round. Highest correct count wins, fewer misses break ties, otherwise draw. No campaign XP. No chat or public matchmaking |
| Mystery | Reveal a small hypothesis set through experiments. State rules and prediction remain hidden until the player commits | Accept any equivalent rule on the specified domain. Require a distinguishing experiment and an unseen prediction. Explain ambiguity when evidence is insufficient |

Account progress shows solves, first-try rate, personal best, hints, most common miss and history by world. Exclude demos and abandoned drafts from denominators. Give raw counts and date range. Never fabricate comparison data. No sharing by default. Optional spoiler-free share text contains a puzzle ID and result only.
