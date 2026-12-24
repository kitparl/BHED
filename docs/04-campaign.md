# Campaign production and proof

The CSV lists 350 **design briefs**, including boss encounters. The 70 mechanics are specified in arcs.json. These are work orders, not runtime data or proof of completion. IDs are permanent. G, N, P, D, T, M and U map to the seven worlds in CSV order. Within each world 01–10 are beginner, 11–20 intermediate, 21–30 advanced, 31–40 expert, 41–49 master and 50 the master finale. Bosses 10, 20, 30, 40 and 50 replace ordinary levels. There are 315 ordinary encounters and 35 bosses, including seven finales.

Each five-level arc teaches one idea, reverses it, introduces an honest trap, tests efficient play and combines ideas. Tune each level by playtesting. Use different board geometry, available choices, information or constraints. Recoloring or changing a random seed alone does not count. For a mechanic without a meaningful inverse use reconstruction from a final observation. For an unknown rule teach the probe controls without revealing the rule.

## Production schema

For every ID create a reviewed, immutable record in packages/content. Validate at build and on load. Public fields include id, contentVersion, engineVersion, mechanicId, world, arc, prerequisite, type, localized keys for title/brief/goal/tutorial/three hints/why/wrong answer, accessible labels, board, actions, budget, star thresholds, policy for ties, phase boundaries and tags. Use discriminated payloads per mechanic. Private fixtures include solution witnesses, alternate accepted answers, failure trace, optimum or lower bound, equivalence groups and adversarial traps. Never ship private solutions to competitive clients. Content hash covers canonicalized rules, initial state and acceptance criteria. Pin old engine and content versions while attempts or replays depend on them.

## One concrete starting puzzle per world

| ID | Board and task | Checkable answer | Near miss and lesson |
|---|---|---|---|
| G01 | See game design. Two different fresh picks | 1 then 0 or 0 then 1. Other pairs fail | 4 then 3 collides on 4 |
| N01 | Left pan 9. Right pan 2. Add exactly two of 1, 3, 4, 6 without replacement | 1+6 and 3+4 both work | 3+6 forgets the initial 2 |
| P01 | Arrow points north. Match west by clockwise quarter-turns only | Three turns | One reaches east |
| D01 | Exactly one person holds the key. Exactly one statement is false. A says “B has it”. B says “A does not have it”. C says “C has it”. A receipt rules out C as the holder | B. With C ruled out the true counts for A and B are 0 and 2 | Ignoring the receipt makes C possible too |
| T01 | Start with ponds [4,1,1]. Transfer two units from the first to one other pond, then one unit flows from the second to the third. Goal [2,2,2] | Send both units to the second. Trace [2,3,1] then [2,2,2] | Sending to the third ends [2,0,4] |
| M01 | Study moves Right, Down, Left, Up on a 2×2 grid from top left. Hide the path and replay | All four moves in order, ending at start | The destination alone is insufficient |
| U01 | Choose among even, greater than 2, and exactly 3 on domain 0–5. Hidden rule even. Positive example 4. Probe then predict 5 | Probe 2 returns yes and isolates even. Predict no | Probe 4 again adds nothing |

## Verification gates

1. Define legal transitions independently from UI and language. Invalid moves leave state unchanged. Require stable canonical equality, permutations for equivalent answers and explicit tie behavior.
2. Solve small state spaces exhaustively, use a bounded search with a witness for larger spaces and verify an independent lower bound for optimality claims. For the detective enumerate suspects and check every statement. For deduction, an optimal probe must distinguish the remaining candidate classes. For memory test the exact action sequence. Never accept only one witness when several work.
3. Record at least one valid path, one failure, one invalid input, hint recovery, undo, replay and localized explanation per level. Check the solution from the displayed initial state in both locales. Boss checkpoints restore the correct phase, charge XP only once and allow replay without repeating grants.
4. Generate a machine-readable report covering all IDs, statuses, hashes, solver witnesses, content size and runtime. Detect duplicated mechanics with identical boards after symmetry normalization. Gate the full release on 350 verified rows, 35 bosses, seven finales, no missing references, no ambiguous required-unique puzzles and no unfinished copy.
5. For generated modes use an explicit engine version and seeded PRNG. Bound generation by attempts and time. Verify candidates with the solver before display. Fall back to a curated valid board if exhausted. Exclude recent encounters, preserve seed and selected board on resume. Daily manifests are frozen separately.
