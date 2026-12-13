# Deploying GridMind to one VM

The backend, Postgres and Caddy (HTTPS) run together under Docker Compose on
one Oracle Cloud Always Free Arm VM. The frontend stays on Vercel. Nightly
database dumps go to Cloudflare R2, off Oracle.

```
Vercel ──HTTPS──> Caddy :443 ──> api :8000 ──> postgres :5432
                  └──────────── one VM, docker compose ────────────┘
```

Everything below runs once, in order. Commands after step 3 run on the VM.

## 1. Create the VM (Oracle console)

1. Sign up at cloud.oracle.com. Choose the **home region** with care: Always
   Free Arm capacity is per region, and the home region can't be changed.
2. **Upgrade the account to Pay As You Go** (Billing → Upgrade), then add a
   budget alert at $1. Usage inside the Always Free limits still costs nothing,
   but Oracle stops reclaiming free VMs that look idle (CPU, network and memory
   all under 20% for 7 days, which a hobby API will be).
3. Compute → Instances → Create:
   - Image: **Ubuntu 24.04** (the aarch64 build is picked automatically).
   - Shape: **VM.Standard.A1.Flex**, 4 OCPU, 24 GB. That is the whole free allowance.
   - Boot volume: 150 GB (the free total is 200 GB).
   - Upload your SSH public key.
   - "Out of host capacity" is common. Retry later, or pick another availability domain.
4. Networking → the instance's subnet → Security List → add ingress rules for
   TCP **80** and **443** from `0.0.0.0/0`. Port 22 is there already; limit it
   to your own IP if it's stable.
5. Instance → attached VNIC → IPv4 addresses → make the public IP
   **reserved**, so it survives a stop/start.

## 2. Hostname

HTTPS needs a hostname. Free option: create a subdomain at duckdns.org (for
example `gridmind-api.duckdns.org`) and point it at the reserved IP. Use it as
`API_DOMAIN` below.

## 3. Prepare the VM

```bash
ssh ubuntu@<ip>

sudo apt update && sudo apt -y upgrade
sudo apt -y install unattended-upgrades rclone iptables-persistent

# Oracle's Ubuntu images REJECT everything but SSH in iptables, even when the
# security list allows it. Open 80 and 443 above that rule, and persist them.
sudo iptables -L INPUT --line-numbers      # the REJECT rule is usually line 6
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p udp --dport 443 -j ACCEPT
sudo netfilter-persistent save
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu && exit     # log in again for the group to apply
```

## 4. Configure and start

```bash
sudo mkdir -p /opt/gridmind && sudo chown ubuntu: /opt/gridmind
git clone https://github.com/<you>/GridMind.git /opt/gridmind
cd /opt/gridmind/deploy
cp .env.example .env && cp api.env.example api.env
openssl rand -hex 24      # run three times; one per password in .env
nano .env                 # API_DOMAIN + the three passwords
nano api.env              # CORS_ORIGINS, LLM keys, LLM_CHAIN
chmod 600 .env api.env
docker compose up -d --build
```

The first build takes a few minutes, since it builds natively on Arm. It uses
the same `backend/requirements.lock`, which resolves to Arm wheels unchanged. On
first boot Postgres runs `postgres/init/01-gridmind.sh` (schema plus the two
roles), then the API runs `alembic upgrade head`.

Check it:

```bash
docker compose ps                       # all three healthy / running
docker compose logs -f api              # "no usable LLM" means a key is missing
curl https://$API_DOMAIN/health
curl https://$API_DOMAIN/health/db
```

The init script only runs on an **empty** volume. To change the roles later,
use `psql`; don't expect a restart to re-run it.

## 5. Move the data from Neon (optional)

What's worth keeping is small (drivers, constructors, circuits, seasons,
standings, reports), and the caches refill anyway. To carry it over, run on
the VM, with Neon's **direct** URL:

```bash
docker compose exec -T postgres pg_dump "<neon direct url>" \
    --schema gridmind --data-only --no-owner --no-privileges \
    --exclude-table gridmind.alembic_version --format custom > /tmp/neon.dump
docker compose exec -T postgres pg_restore --username postgres --dbname gridmind \
    --data-only --disable-triggers < /tmp/neon.dump
docker compose exec postgres psql -U postgres -d gridmind \
    -c "GRANT SELECT ON ALL TABLES IN SCHEMA gridmind TO gridmind_readonly;"
```

Then reset the ID sequences, since `--data-only` doesn't advance them:

```bash
docker compose exec -T postgres psql -U postgres -d gridmind <<'SQL'
SELECT format('SELECT setval(%L, COALESCE(MAX(%I), 1)) FROM %I.%I',
              pg_get_serial_sequence(format('%I.%I', n.nspname, c.relname), a.attname),
              a.attname, n.nspname, c.relname)
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
JOIN pg_attribute a ON a.attrelid = c.oid
WHERE n.nspname = 'gridmind' AND c.relkind = 'r' AND a.attnum > 0
  AND pg_get_serial_sequence(format('%I.%I', n.nspname, c.relname), a.attname) IS NOT NULL
\gexec
SQL
```

## 6. Backups

```bash
rclone config        # new remote "r2", type s3, provider Cloudflare, with an R2
                     # API token; create a bucket named gridmind-backups first
sudo mkdir -p /var/backups/gridmind && sudo chown ubuntu: /var/backups/gridmind
sh backup/gridmind-backup.sh                      # prints "backup ok: ..."
sudo cp backup/gridmind-backup.service backup/gridmind-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now gridmind-backup.timer
systemctl list-timers gridmind-backup.timer
```

**Test a restore once**, into a scratch database:

```bash
rclone copyto r2:gridmind-backups/daily/gridmind-<date>.dump /tmp/r.dump
docker compose exec postgres createdb -U postgres restore_test
docker compose exec -T postgres pg_restore -U postgres -d restore_test --no-owner < /tmp/r.dump
docker compose exec postgres psql -U postgres -d restore_test -c "SELECT count(*) FROM gridmind.meetings"
docker compose exec postgres dropdb -U postgres restore_test
```

## 7. Point the frontend at it

1. Vercel → project → Settings → Environment Variables:
   `NEXT_PUBLIC_API_BASE_URL=https://<API_DOMAIN>` (no trailing slash).
2. Redeploy. The value is baked in at build time, so the redeploy is required.
3. Load the site. Check a race page, a fetch through the Loading Pit, a chat
   question and a report.
4. `docker compose logs caddy api` should show visitors' real IPs, not
   172.x addresses. If every request shows the same 172.x address, the rate
   limiter is lumping everyone into one bucket.
5. Shut down the Railway service. Keep the Neon project a couple of weeks as
   a fallback, then delete it.

## Everyday

| Task | Command (in `/opt/gridmind/deploy`) |
|---|---|
| Deploy new code | `git pull && docker compose up -d --build` |
| Logs | `docker compose logs -f api` |
| psql | `docker compose exec postgres psql -U postgres -d gridmind` |
| psql from your PC | `ssh -L 5432:127.0.0.1:5432 ubuntu@<ip>`, then connect to localhost:5432 |
| Disk | `df -h /` and `docker system df` |

Uptime monitoring: a free UptimeRobot check on `https://<API_DOMAIN>/health`.
Never point it at `/health/db`.
