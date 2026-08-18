/**
 * display.js
 * ----------
 * Runs on the TV. Responsibilities:
 *  1. Boot the YouTube IFrame Player.
 *  2. Listen for 'play-video' events from the server and switch tracks
 *     instantly, no page reload.
 *  3. Render a QR code that always points at THIS domain's /control page.
 *  4. Reflect live Socket.IO connection status.
 *  5. Provide a fullscreen toggle for the TV browser.
 */

// ---------------------------------------------------------------------------
// YouTube IFrame Player
// ---------------------------------------------------------------------------
let player = null;
let ytApiReady = false;
let pendingVideoId = null; // set if a video arrives before the player is ready

const els = {
  idleOverlay: document.getElementById('idle-overlay'),
  title: document.getElementById('video-title'),
  statusDot: document.getElementById('status-dot'),
  statusText: document.getElementById('status-text'),
};

// Called automatically by the YouTube IFrame API script once it has loaded.
// (Must be a global function — this is the API's contract, not ours.)
window.onYouTubeIframeAPIReady = function onYouTubeIframeAPIReady() {
  player = new YT.Player('player', {
    width: '100%',
    height: '100%',
    playerVars: {
      autoplay: 1,
      controls: 1,
      rel: 0,
      modestbranding: 1,
      playsinline: 1,
    },
    events: {
      onReady: () => {
        ytApiReady = true;
        if (pendingVideoId) {
          playVideo(pendingVideoId);
          pendingVideoId = null;
        }
      },
      onStateChange: (event) => {
        if (event.data === YT.PlayerState.PLAYING) {
          reflectTitleFromPlayer();
        }
      },
    },
  });
};

/**
 * Load and immediately play a new video ID, replacing whatever is playing.
 */
function playVideo(videoId) {
  if (!ytApiReady || !player || typeof player.loadVideoById !== 'function') {
    pendingVideoId = videoId;
    return;
  }
  els.idleOverlay.classList.add('hidden');
  player.loadVideoById(videoId);
}

/** Fallback title source: whatever the player itself reports. */
function reflectTitleFromPlayer() {
  try {
    const data = player.getVideoData && player.getVideoData();
    if (data && data.title) setTitle(data.title);
  } catch (err) {
    /* getVideoData is undocumented; fail silently if unavailable */
  }
}

/** Primary title source: YouTube's public oEmbed endpoint (fast, CORS-open). */
async function fetchTitleViaOEmbed(videoId) {
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${videoId}`
      )}&format=json`
    );
    if (res.ok) {
      const data = await res.json();
      if (data && data.title) setTitle(data.title);
    }
  } catch (err) {
    /* network hiccup — the player's own getVideoData() will likely catch up */
  }
}

function setTitle(title) {
  els.title.textContent = title;
}

// ---------------------------------------------------------------------------
// Socket.IO — real-time updates from /control
// ---------------------------------------------------------------------------
const socket = io();

socket.on('connect', () => setConnectionStatus(true));
socket.on('disconnect', () => setConnectionStatus(false));
socket.io.on('reconnect_attempt', () => setConnectionStatus(false, 'Reconnecting…'));

socket.on('play-video', (payload) => {
  if (!payload || !payload.videoId) return;
  setTitle('Loading…');
  playVideo(payload.videoId);
  fetchTitleViaOEmbed(payload.videoId);
});

function setConnectionStatus(isConnected, overrideText) {
  els.statusDot.classList.toggle('bg-amber-400', isConnected);
  els.statusDot.classList.toggle('shadow-[0_0_8px_2px_rgba(232,163,61,0.6)]', isConnected);
  els.statusDot.classList.toggle('bg-cream/30', !isConnected);
  els.statusText.textContent = overrideText || (isConnected ? 'Live' : 'Offline');
}

// ---------------------------------------------------------------------------
// QR code — always points at this exact domain's /control page
// ---------------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  const controlUrl = `${window.location.origin}/control`;
  const qrUrlEl = document.getElementById('qr-url');
  if (qrUrlEl) qrUrlEl.textContent = controlUrl;

  const qrContainer = document.getElementById('qr-code');
  if (qrContainer && window.QRCode) {
    new QRCode(qrContainer, {
      text: controlUrl,
      width: 176,
      height: 176,
      colorDark: '#17110d',
      colorLight: '#f3e9da',
      correctLevel: QRCode.CorrectLevel.M,
    });
  }
});

// ---------------------------------------------------------------------------
// Fullscreen toggle
// ---------------------------------------------------------------------------
const fsBtn = document.getElementById('fullscreen-btn');
const expandIcon = document.getElementById('fs-expand-icon');
const collapseIcon = document.getElementById('fs-collapse-icon');

fsBtn.addEventListener('click', () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {
      /* some kiosk browsers restrict this — fail silently */
    });
  } else {
    document.exitFullscreen();
  }
});

document.addEventListener('fullscreenchange', () => {
  const isFs = !!document.fullscreenElement;
  expandIcon.classList.toggle('hidden', isFs);
  collapseIcon.classList.toggle('hidden', !isFs);
});
