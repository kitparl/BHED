# BHED  /  Outsmart your own mind

Ek bilingual puzzle game: 7 worlds, 350 levels, 35 bosses, aur Daily, Endless, Shadow, Blitz, Duel, Mystery. English aur Hinglish. Phone aur desktop browser mein chalta hai, offline bhi.

**Abhi khelna hai?** Node.js 24 aur Docker Desktop chahiye.

```bash
npm ci
npm run dev
```

Terminal mein purana Node ho to ye command nvm wala Node 24 khud chun leta hai. Node 24 install nahi hai to pehle `nvm install 24` chalao.

Browser mein http://localhost:5173 kholo. Terminal ek invitation code dikhata hai, usse local account ban jaata hai. Bina account ke bhi khel sakte ho. Dev database command band karte hi mit jaata hai.

| Kaam | Command |
|---|---|
| Apne VPS par live karna | [DEPLOYMENT.md](DEPLOYMENT.md) |
| Koi badlav karwana | `bash update.sh "Shadow ke replay mein slow motion option add karo"` |
| Sab checks ek saath | `npm run verify` |
| Kya bana hai, kya baaki hai | [STATUS.md](STATUS.md) |
| Development wapas shuru karna | `bash start.sh` |

Pehli baar browser tests ke liye: `npx playwright install chromium firefox webkit`.

Database dumps, `config.env` ya koi secret kabhi chat mein mat bhejo. BHED ka LifeOS se koi connection nahi hai. Accounts, database, port aur backups sab alag hain.

## Project map

| Need | Authoritative file |
|---|---|
| Operating rules and next action | [CLAUDE.md](CLAUDE.md) · [implementation sequence](docs/01-build.md) |
| Product, modes, rewards | [game design](docs/02-game.md) |
| Input, animation, responsive design | [interaction spec](docs/03-interactions.md) |
| Campaign and puzzle authoring | [level specification](docs/04-campaign.md) · [350 mission briefs](design/campaign.csv) · [70 mechanics](design/arcs.json) |
| Reusable technical structure | [architecture](docs/05-architecture.md) · [data and API](docs/06-data.md) |
| Learning, scoring and fairness | [Shadow](docs/07-shadow.md) |
| English + Roman Hinglish | [language rules](docs/08-language.md) · [starter copy](design/copy.json) |
| Review, reliability and testing | [quality gates](docs/09-quality.md) · [safety and operations](docs/10-production.md) |
| Updating and shipping | [maintenance](docs/11-maintenance.md) · [deployment](DEPLOYMENT.md) |
| Auditable handoff | [work ledger](tracking/work.md) · [decisions](tracking/decisions.md) · [evidence](tracking/evidence.md) · [release notes](CHANGELOG.md) |
