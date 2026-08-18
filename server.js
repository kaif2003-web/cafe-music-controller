/**
 * server.js
 * ---------
 * Entry point for Cafe Music Controller.
 *
 * Responsibilities:
 *  - Serve the two static frontends: /display (the TV) and /control (the phone).
 *  - Hold a single piece of in-memory state: the currently playing video.
 *    (No database — by design. State resets on server restart, which is fine
 *    for a cafe TV that just needs "whatever was last sent".)
 *  - Bridge /control submissions to /display in real time via Socket.IO.
 */

const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { extractYouTubeId } = require('./utils/youtube');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  // Generous ping settings so phones on flaky cafe wifi don't get
  // marked "disconnected" the moment their screen locks.
  pingTimeout: 20000,
  pingInterval: 25000,
});

const PORT = process.env.PORT || 3000;

// ---------------------------------------------------------------------------
// In-memory state
// ---------------------------------------------------------------------------
// The "now playing" video. Sent to any /display client that connects (or
// reconnects, e.g. after the TV browser is refreshed) so the screen never
// shows a blank player when a song was already queued.
let currentVideo = null; // { videoId, url, timestamp }

// ---------------------------------------------------------------------------
// Static files & routes
// ---------------------------------------------------------------------------
app.use(express.json());

// IMPORTANT: these exact-path routes are registered BEFORE express.static
// below. Since public/display and public/control are also directory names,
// express.static would otherwise 301-redirect "/display" -> "/display/"
// before these handlers ever ran. Registering them first makes the exact
// paths resolve directly, while static still serves the nested assets
// (display.css, display.js, control.css, control.js) normally.
app.get('/', (req, res) => res.redirect('/control'));

app.get('/display', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'display', 'index.html'));
});

app.get('/control', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'control', 'index.html'));
});

app.use(express.static(path.join(__dirname, 'public')));

// Simple health check endpoint, useful for Render/Railway health probes.
app.get('/health', (req, res) => {
  res.json({ status: 'ok', currentVideo });
});

// ---------------------------------------------------------------------------
// Socket.IO real-time layer
// ---------------------------------------------------------------------------
io.on('connection', (socket) => {
  console.log(`[socket] client connected: ${socket.id}`);

  // A client just connected — if this is the /display page (or /control
  // reconnecting), hand it the current state so the UI isn't blank/stale.
  if (currentVideo) {
    socket.emit('play-video', currentVideo);
  }

  /**
   * Fired by /control when someone submits a YouTube URL.
   * Uses a Socket.IO acknowledgement callback so the phone gets an
   * immediate success/error response without needing a separate event.
   */
  socket.on('submit-video', (payload, callback) => {
    const ack = typeof callback === 'function' ? callback : () => {};
    const url = payload && typeof payload.url === 'string' ? payload.url : '';

    const videoId = extractYouTubeId(url);

    if (!videoId) {
      ack({
        success: false,
        message: "That doesn't look like a valid YouTube link. Please check and try again.",
      });
      return;
    }

    currentVideo = {
      videoId,
      url,
      timestamp: Date.now(),
    };

    // Broadcast to EVERY connected client (the TV, and any other phones)
    // so the TV switches instantly.
    io.emit('play-video', currentVideo);

    console.log(`[video] now playing: ${videoId} (submitted by ${socket.id})`);

    ack({ success: true, videoId });
  });

  socket.on('disconnect', (reason) => {
    console.log(`[socket] client disconnected: ${socket.id} (${reason})`);
  });
});

// ---------------------------------------------------------------------------
// Start server
// ---------------------------------------------------------------------------
server.listen(PORT, () => {
  console.log(`🎵 Cafe Music Controller running on port ${PORT}`);
  console.log(`   TV display: http://localhost:${PORT}/display`);
  console.log(`   Customer control: http://localhost:${PORT}/control`);
});
