# bro-gym server deploy

Runs the gym tracker on one Linux server, at your own domain, with HTTPS.
Four containers: the database (Postgres), the app server, the web page, and
Caddy, which gets the HTTPS certificate from Let's Encrypt by itself.

You need: an Ubuntu or Debian server with ports 80 and 443 open, at least
2 GB of RAM (4 GB is better; building the app is the heavy part), about
10 GB of free disk, and a domain or subdomain you control.

Every command below runs **on the server**, in a normal terminal (SSH).

## 1. Point your domain at the server

At your DNS provider, add an **A record**: name `gym` (for `gym.broboard.app`),
value = the server's public IP address. If the server has IPv6, add an
**AAAA** record too, otherwise skip it. Do this first; it can take a few
minutes to start working. Check with `ping gym.broboard.app`: it should show
your server's IP.

## 2. Install Docker and open the firewall

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
```

Log out and back in (so `docker` works without `sudo`), then check:
`docker compose version` should print a version.

If the server uses `ufw` as its firewall:

```bash
sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw allow 443/udp
```

Only 2 GB of RAM? Add swap so the build does not run out of memory:

```bash
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 3. Get the code

```bash
cd ~
git clone https://github.com/matixacik-cell/bro-gym.git
cd bro-gym/bro-deploy
```

## 4. Make the settings file

Put your own domain, your email and your time zone:

```bash
./make-env.sh gym.broboard.app you@example.com Europe/Prague
```

This writes `.env` with strong random passwords and keys (only the start of
each is shown). **Save a copy of `.env` in a password manager**: a backup
can not be restored without it. Never put `.env` on GitHub.

## 5. Start it

```bash
docker compose up -d --build
```

The first build takes 10 to 20 minutes. When it ends, check that all four
are `Up` (the app ones say `healthy`):

```bash
docker compose ps
```

Open `https://gym.broboard.app`. You should see the sign-in page with a
padlock in the address bar. No padlock or an error? See Problems below.

## 6. Make the two accounts

On the website, click sign up and make your account, then your friend makes
theirs. **The first account to sign up becomes the admin.**

Then close sign-up so strangers can not make accounts: open `.env`
(`nano .env`), change `SPARKY_FITNESS_DISABLE_SIGNUP=false` to `true`, save,
and run:

```bash
docker compose up -d
```

## 7. Load the workout split (optional)

This adds the 4-day Upper/Lower split (exercises, 4 workouts, the plan) to
one account, and lets the partner see that account's reports. Each person
runs it once for their own account. It runs inside a throwaway Node
container, so you do not install anything:

```bash
read -rs -p "Your gym password: " BRO_GYM_PASSWORD; echo; export BRO_GYM_PASSWORD
docker run --rm -e BRO_GYM_PASSWORD -v "$PWD/..:/repo:ro" node:26-alpine \
  node /repo/scripts/bro-gym/seed-split.mjs \
  --url https://gym.broboard.app --email you@example.com --partner-email friend@example.com
unset BRO_GYM_PASSWORD
```

It is safe to run again; it never makes duplicates. If it says `429`, wait a
minute (sign-in is rate limited) and run it again.

## 8. Nightly backups

`./backup.sh` saves the database and uploaded pictures into
`bro-deploy/backups/` and deletes backups older than 14 days. Test it once:

```bash
./backup.sh
```

Then make it run every night at 03:15. Run `crontab -e` and add this one line
(change `/home/YOU` to your home folder, see it with `echo ~`):

```
15 3 * * * /home/YOU/bro-gym/bro-deploy/backup.sh >> /home/YOU/bro-gym/bro-deploy/backups/backup.log 2>&1
```

Backups on the same server die with the server. Now and then copy the
`backups/` folder somewhere else, for example from your own computer:
`scp -r YOU@SERVER:bro-gym/bro-deploy/backups ./gym-backups`.

## 9. Restore a backup

This **replaces all current data** with the backup (it asks you to type `yes`):

```bash
./restore.sh backups/brogym-20261201-031500.dump
```

On a brand new server: do steps 1 to 5 with the **same `.env`** as the old
server (copy it into `bro-deploy/`, skip `make-env.sh`), copy the backup
files into `bro-deploy/backups/`, then run `./restore.sh` as above.

## 10. Update to the newest version

```bash
cd ~/bro-gym/bro-deploy && ./update.sh
```

It backs up first, pulls the newest code from GitHub, builds while the old
version keeps running, then swaps over (a few seconds of downtime). Database
changes (migrations) apply by themselves when the new server starts.

## Everyday commands

Run them in `~/bro-gym/bro-deploy`.

- Status: `docker compose ps`
- Logs: `docker compose logs -f --tail 100 sparkyfitness-server` (or `caddy`)
- Restart: `docker compose restart`
- Stop: `docker compose down` (data stays in `data/`; never delete that folder)

## Problems

- **No padlock or "connection refused"**: check `docker compose logs caddy`.
  Usually the DNS record does not point at this server yet, or port 80/443
  is blocked by the firewall or by your hosting provider's firewall panel.
  Caddy retries on its own; once fixed, wait a minute and reload.
- **Build killed or "out of memory"**: add the swap from step 2 and run
  `docker compose up -d --build` again.
- **Changed the domain**: edit `BRO_DOMAIN` in `.env` and point the new DNS
  name here, then `docker compose up -d`.
- **Never change** the database name, user or password in `.env` after the
  first start. The database keeps the first ones and the app then can not log in.
