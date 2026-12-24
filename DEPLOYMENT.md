# Running BHED on your server

This guide is for version 1.0.0. Every deploy, update, rollback, backup and restore command below was rehearsed on 25 December 2026 in an isolated Docker environment. **It has not been run on your VPS yet.** The steps that could not be rehearsed are DNS, HTTPS through Caddy, and copying backups off the server.

## What you need

| Item | Requirement |
|---|---|
| Server | Linux with Bash, Git, curl, OpenSSL and `flock` |
| Docker | Docker Engine with Compose v2 that supports `--wait-timeout`. `doctor` checks this |
| Memory | About 100 MB while running. **Keep 2 GB free during a release**, because the checks run on the server |
| Disk | About 5 GB for images and the build cache |
| Address | A hostname of its own, for example `game.example.com`, pointing at the server |
| Port | 4197 on the server itself. It is not open to the internet |

BHED does not touch LifeOS. It has its own containers, database, accounts, port and backups.

## First installation

**1. Put the code on the server.** On your computer, commit this folder and push it to a private repository of yours. Then on the server:

```bash
git clone YOUR_PRIVATE_REPOSITORY bhed
cd bhed
git status --porcelain
```

The last command must print nothing.

**2. Install.** Use your own hostname.

```bash
bash deploy.sh init https://game.example.com 4197
bash deploy.sh doctor
bash deploy.sh release
```

`init` creates the passwords in `~/.config/bhed-vps/config.env`. Keep an encrypted copy of that file somewhere else. It holds the only copy of the database password.

`release` runs every check, builds the image, creates the database and starts the game. It took 1 to 3 minutes on a laptop. Expect longer on a small server. If it stops halfway, run it again. That was rehearsed.

**3. Add the address to Caddy.** Copy the block from `ops/Caddyfile.example` into your existing Caddy configuration and change the hostname. Leave the other sites as they are. For Caddy installed as a system service:

```bash
sudo cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.before-bhed
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Reload only if `validate` succeeds. If Caddy runs in a container, `127.0.0.1` means that container, so it needs a shared Docker network instead.

**4. Check it and create your account.**

```bash
curl -fsS https://game.example.com/health/ready
bash deploy.sh invite
```

The first command prints `{"ok":true,"version":"1.0.0"}`. The second prints a code that works once within 72 hours. Open the site, go to Profile and use it. Make one code for each friend.

Then open LifeOS once to see that it still works.

## Updating

On your computer, ask for the change, look at the summary, commit and push:

```bash
bash update.sh "Describe the change"
```

On the server, from the `bhed` folder:

```bash
git pull --ff-only && bash deploy.sh update
```

The update command:

1. Refuses to start if files were edited on the server.
2. Runs all checks in throwaway containers. It also proves that the release now running still works on the new database layout.
3. Takes a backup.
4. Changes the database and switches to the new version.
5. Returns to the previous version by itself if the new one does not become healthy.

Players may see a few seconds of interruption. Browsers offer the new version with a button, so nobody loses a puzzle in progress.

## Going back

```bash
bash deploy.sh rollback
```

This returns to the previous version in a few seconds and keeps all data. The code folder still holds the newer version, so `update` would install that one again. Get a fix first, then update.

## Backups

Each update makes a backup. For daily ones, run `crontab -e` as the same user and add these two lines with your real folder. The second removes backups older than 14 days.

```cron
15 3 * * * cd /home/you/bhed && bash deploy.sh backup >> /home/you/bhed-backup.log 2>&1
45 3 * * * find /home/you/.config/bhed-vps/backups -name '*.dump' -mtime +14 -delete
```

**Nothing is copied off the server until you set that up.** From your computer, for example weekly:

```bash
scp 'you@server:.config/bhed-vps/backups/*.dump' ~/bhed-backups/
```

A dump contains usernames, password hashes and progress. Keep it on an encrypted disk. Not on GitHub, not in a chat.

Check a backup once a month. Use the path that `backup` printed.

```bash
bash scripts/restore.sh check /absolute/path/to/file.dump
```

This restores into a throwaway database, starts the game on it and prints the number of accounts. Live data is not touched.

## Restoring after data loss

```bash
bash scripts/restore.sh cutover /absolute/path/to/file.dump
```

It shows what is live now and waits until you type `RESTORE`. Everything played after that backup leaves the game. The earlier database is kept beside the new one as `bhed_old_` plus the time. If the restored data does not start, the earlier data goes live again.

## Everyday commands

| Task | Command |
|---|---|
| Is it running? | `bash deploy.sh status` |
| Invite someone | `bash deploy.sh invite` |
| Someone forgot their password | `docker exec bhed-app-1 node dist/admin.js reset-password THEIR_NAME` |
| Read the log | `docker logs --tail 100 bhed-app-1` |
| Free old build files | `docker image ls bhed-app`, then `docker image rm bhed-app:OLD_REVISION` |

A password reset prints a temporary password and signs that person out everywhere. Never remove the image of the current or the previous version. Their revisions are in `~/.config/bhed-vps/current` and `previous`.

## If something is wrong

| What you see | What to do |
|---|---|
| "Use a clean release checkout" | Run `git status`. Move your edits to the development copy |
| Checks fail with "heap out of memory" or "Killed" | Free some memory or add swap, then run the command again. The live game is not affected |
| `unused` fails with "Array buffer allocation failed" | Update to a revision whose `tools/verify.sh` sets `KNIP_DISABLE_RAW_TRANSFER=1`. Without it the unused-code check reserves 6 GB of address space at once, which many small servers refuse. Adding a little memory does not help. Do not remove the check |
| "Existing data volume" | The database exists but its settings are gone. Restore `~/.config/bhed-vps` from your copy. Do not run `init` again |
| The app is not healthy | `docker logs --tail 100 bhed-app-1` and `docker logs --tail 100 bhed-db-1` |
| HTTPS works but Duel does not connect | Another proxy or CDN is blocking WebSockets for this hostname |
| "You cannot open this yet" on sign-in | The address in the browser differs from `PUBLIC_ORIGIN` in `config.env` |
| A phone shows the old version | Open it online once and press the update button |

Set up a free uptime monitor on `https://game.example.com/health/ready` if you want an alert when it goes down. None is included.

## What is stored

| Data | Kept for |
|---|---|
| Account, progress, rewards, results | Until the account is deleted in Profile |
| The exact moves of each round | 90 days |
| The boards of finished rounds | 45 days |
| Sessions | 30 days |
| Server log | At most 50 MB per container. No names, addresses, cookies or answers |

A deleted account stays in old backups until those are removed.

## Never do this

- `docker compose down -v` or any `prune` command. Both can delete data, including that of LifeOS.
- Edit `config.env` or run `init` on a working installation.
- Replace the whole Caddyfile.
- Move PostgreSQL to version 18 by changing the image. It cannot read the old data.
