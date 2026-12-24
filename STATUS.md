# Owner handoff · version 1.0.0

**The game is finished and tested on this computer. It is not live yet.**

**Next action:** play it with `npm run dev`. If you like it, commit, push to a private repository and follow [DEPLOYMENT.md](DEPLOYMENT.md).

| Item | State |
|---|---|
| 7 worlds, 350 levels, 35 bosses | Playable. Every level is proven solvable by a solver |
| Daily, Endless, Shadow, Blitz, Duel, Mystery | Playable |
| Accounts, sync, offline, English and Hinglish | Working, tested on a real PostgreSQL |
| Install, update, rollback, backup, restore | Rehearsed in an isolated Docker |
| Your VPS | Nothing was changed |

## Known gaps

- **Difficulty has not been judged by people.** A program chose the 350 boards from hand-written rules and checked them. Some levels may feel too easy or too hard.
- **No real phone or Windows PC was used.** Phones were emulated.
- **HTTPS, DNS and off-server backups** can only be checked on your server.
- **Hints taken offline are reported by the browser.** Someone determined could hide them and earn 5 to 10 extra XP per level. Solutions themselves are always checked by the server.

## For the next session

All gates: `npm run verify`. Results are in [tracking/evidence.md](tracking/evidence.md), open items in [tracking/work.md](tracking/work.md).
