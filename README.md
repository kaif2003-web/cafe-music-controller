# 🎵 Cafe Music Controller

Turn any cafe TV into a crowd-sourced jukebox. Customers scan a QR code on
the TV, paste a YouTube link on their phone, and the video starts playing
on the TV **instantly** — no app, no login, no queue.

```
Phone (/control) --submit link--> Server (Socket.IO) --broadcast--> TV (/display)
```

---

## How it works

- **`/display`** is opened once, on the cafe's TV/PC browser, and left running.
  It shows the YouTube player, a "now playing" title, a live connection
  indicator, and a QR code that always points at `https://<your-domain>/control`.
- **`/control`** is what customers open on their own phones (by scanning the
  QR code). They paste a YouTube link and tap **Play it on the TV**.
- The server holds **one piece of state**: the current video. When a valid
  link is submitted, the server broadcasts it over Socket.IO to every
  connected client, and the TV swaps videos immediately — no polling, no
  page refresh, no database.

---

## Project structure

```
cafe-music-controller/
├── server.js                 # Express + Socket.IO server (entry point)
├── package.json               # Dependencies & npm scripts
├── .env.example                # Optional env vars (PORT)
├── .gitignore
├── utils/
│   └── youtube.js             # Authoritative YouTube URL → video ID extractor
└── public/
    ├── display/                # The TV page
    │   ├── index.html
    │   ├── display.css         # Ambient glow, rotating QR ring, steam animation
    │   └── display.js           # YouTube Player API + Socket.IO + QR code + fullscreen
    └── control/                 # The customer page
        ├── index.html
        ├── control.css
        └── control.js            # Validation + Socket.IO submit + toast/loading UI
```

### File-by-file

| File | Purpose |
|---|---|
| `server.js` | Boots Express, serves `/display` and `/control`, wires up Socket.IO: receives `submit-video`, validates it, stores it as `currentVideo`, and broadcasts `play-video` to everyone. |
| `utils/youtube.js` | Single source of truth for turning any YouTube URL (watch, `youtu.be`, `/live/`, `/shorts/`, `/embed/`) into an 11-character video ID. Used only on the server, where validation actually matters. |
| `public/display/*` | The TV screen: YouTube IFrame Player, connection status dot, now-playing title (fetched from YouTube's oEmbed endpoint), fullscreen toggle, and a QR code generated client-side from `window.location.origin`. |
| `public/control/*` | The phone page: URL input with live inline validation (a lightweight mirror of `utils/youtube.js`, for instant feedback only), paste-from-clipboard button, loading spinner, and a success/error toast. |

---

## Requirements

- Node.js **18+**
- npm

No database, no auth, no build step required.

---

## Local installation

```bash
git clone <your-repo-url> cafe-music-controller
cd cafe-music-controller
npm install
npm start
```

The server starts on **http://localhost:3000** by default:

- TV screen → `http://localhost:3000/display`
- Customer page → `http://localhost:3000/control`

Open `/display` on your laptop, then open `/control` on your phone (on the
same network, or over the public URL once deployed) and paste a YouTube
link — it should appear on `/display` within a second.

> **Note on the QR code:** it's generated client-side from
> `window.location.origin`, so it automatically points at whatever domain
> `/display` is loaded from — `localhost` in dev, your real domain in
> production. No configuration needed.

---

## Environment variables

Only one, and it's optional:

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `3000` | Render/Railway set this automatically — you don't need to configure it on those platforms. |

Copy `.env.example` to `.env` if you want to set it locally (requires a
package like `dotenv` if you want it auto-loaded — the app itself just
reads `process.env.PORT`, so exporting the variable in your shell also
works: `PORT=4000 npm start`).

---

## Deployment

### Deploy to Render

1. Push this repo to GitHub.
2. In Render, click **New → Web Service** and connect the repo.
3. Settings:
   - **Build command:** `npm install`
   - **Start command:** `npm start`
   - **Environment:** Node
4. Deploy. Render assigns a public URL like `https://your-app.onrender.com`.
5. On the cafe's TV browser, open `https://your-app.onrender.com/display`
   and put it in fullscreen. The QR code will automatically point to
   `https://your-app.onrender.com/control`.

### Deploy to Railway

1. Push this repo to GitHub.
2. In Railway, click **New Project → Deploy from GitHub repo**.
3. Railway auto-detects Node.js and runs `npm install` + `npm start`
   (confirm the start command is `npm start` under **Settings → Deploy**).
4. Railway assigns a public domain (or generate one under **Settings →
   Networking → Generate Domain**).
5. Open `/display` on the TV and `/control` on customer phones.

### Deploy to a VPS (Ubuntu/Debian example)

```bash
# On the server
sudo apt update && sudo apt install -y nodejs npm
git clone <your-repo-url> cafe-music-controller
cd cafe-music-controller
npm install --production

# Run it persistently with pm2 (recommended)
sudo npm install -g pm2
pm2 start server.js --name cafe-music-controller
pm2 save
pm2 startup   # follow the printed instructions to survive reboots
```

Put it behind Nginx for a real domain + HTTPS (recommended, since some
browsers restrict clipboard/fullscreen APIs on non-HTTPS origins):

```nginx
server {
    listen 80;
    server_name music.yourcafe.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
    }
}
```

Then run `sudo certbot --nginx -d music.yourcafe.com` for a free TLS
certificate. On the TV, open `https://music.yourcafe.com/display`.

---

## Setting up the TV

1. Open `/display` in the TV's browser.
2. Click the fullscreen icon (top right) to hide the browser chrome.
3. Leave it running — it reconnects automatically if wifi drops
   (the connection indicator shows "Live" / "Reconnecting…" / "Offline"),
   and it re-syncs to the last submitted video on reconnect.

## Using it as a customer

1. Scan the QR code on the TV.
2. Paste any YouTube link (regular videos, Shorts, live streams, or
   `youtu.be` short links all work).
3. Tap **Play it on the TV**.

---

## Design notes

- **No database, no auth, no accounts, by design.** The only state is
  "what's currently playing," held in memory on the server. Restarting the
  server simply clears it — the TV shows its idle state again until the
  next request.
- **Last request wins.** There's intentionally no queue — this keeps the
  experience simple and instant, matching the brief.
- **Server-side validation is authoritative.** The client does a light
  regex check for instant feedback, but `utils/youtube.js` on the server
  is what actually decides whether a link is accepted and broadcast.
