/**
 * control.js
 * ----------
 * Runs on the customer's phone. Responsibilities:
 *  1. Validate the pasted YouTube URL client-side for instant feedback.
 *  2. Submit valid URLs to the server over Socket.IO and await an ack.
 *  3. Show loading / success / error states.
 *
 * NOTE: The regex below is a lightweight UX mirror of the authoritative
 * extractor in utils/youtube.js. The server always re-validates before
 * broadcasting to the TV — this client-side check only exists so the
 * customer gets instant feedback without a round trip.
 */

function extractYouTubeIdClientSide(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const url = rawUrl.trim();
  const ID = '([a-zA-Z0-9_-]{11})';
  const patterns = [
    new RegExp(`(?:https?:\\/\\/)?(?:www\\.|m\\.|music\\.)?youtube\\.com\\/watch\\?(?:.*&)?v=${ID}`, 'i'),
    new RegExp(`(?:https?:\\/\\/)?(?:www\\.)?youtu\\.be\\/${ID}`, 'i'),
    new RegExp(`(?:https?:\\/\\/)?(?:www\\.)?youtube\\.com\\/live\\/${ID}`, 'i'),
    new RegExp(`(?:https?:\\/\\/)?(?:www\\.)?youtube\\.com\\/shorts\\/${ID}`, 'i'),
    new RegExp(`(?:https?:\\/\\/)?(?:www\\.)?youtube\\.com\\/embed\\/${ID}`, 'i'),
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m && m[1]) return m[1];
  }
  return null;
}

// ---------------------------------------------------------------------------
// Element refs
// ---------------------------------------------------------------------------
const form = document.getElementById('song-form');
const input = document.getElementById('url-input');
const pasteBtn = document.getElementById('paste-btn');
const fieldMessage = document.getElementById('field-message');
const submitBtn = document.getElementById('submit-btn');
const submitIcon = document.getElementById('submit-icon');
const submitSpinner = document.getElementById('submit-spinner');
const submitLabel = document.getElementById('submit-label');
const toast = document.getElementById('toast');
const toastIcon = document.getElementById('toast-icon');
const toastMessage = document.getElementById('toast-message');
const connectionPill = document.getElementById('connection-pill');

const ICON_CHECK = '✅';
const ICON_WARN = '⚠️';

// ---------------------------------------------------------------------------
// Socket.IO
// ---------------------------------------------------------------------------
const socket = io();

socket.on('connect', () => {
  connectionPill.textContent = 'Connected to cafe TV';
  connectionPill.classList.remove('text-cream/40');
  connectionPill.classList.add('text-amber-300/80');
});

socket.on('disconnect', () => {
  connectionPill.textContent = 'Reconnecting…';
  connectionPill.classList.add('text-cream/40');
  connectionPill.classList.remove('text-amber-300/80');
});

// ---------------------------------------------------------------------------
// Inline field validation (as the customer types/pastes)
// ---------------------------------------------------------------------------
input.addEventListener('input', () => {
  const value = input.value.trim();
  hideToast();

  if (value.length === 0) {
    setFieldMessage('', null);
    input.classList.remove('border-red-400/60', 'border-emerald-400/60');
    return;
  }

  const videoId = extractYouTubeIdClientSide(value);
  if (videoId) {
    setFieldMessage('Looks good — ready to play', 'ok');
    input.classList.remove('border-red-400/60');
    input.classList.add('border-emerald-400/60');
  } else {
    setFieldMessage('Doesn\u2019t look like a YouTube link yet', 'error');
    input.classList.remove('border-emerald-400/60');
    input.classList.add('border-red-400/60');
  }
});

function setFieldMessage(text, kind) {
  fieldMessage.textContent = text;
  fieldMessage.classList.toggle('hidden', text.length === 0);
  fieldMessage.classList.remove('field-error', 'field-ok');
  if (kind === 'error') fieldMessage.classList.add('field-error');
  if (kind === 'ok') fieldMessage.classList.add('field-ok');
}

// ---------------------------------------------------------------------------
// Paste button (uses Clipboard API where available)
// ---------------------------------------------------------------------------
pasteBtn.addEventListener('click', async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (text) {
      input.value = text.trim();
      input.dispatchEvent(new Event('input'));
      input.focus();
    }
  } catch (err) {
    // Clipboard permission denied or unsupported — just focus the field.
    input.focus();
  }
});

// ---------------------------------------------------------------------------
// Submit
// ---------------------------------------------------------------------------
form.addEventListener('submit', (e) => {
  e.preventDefault();

  const value = input.value.trim();
  const videoId = extractYouTubeIdClientSide(value);

  if (!videoId) {
    setFieldMessage('Please paste a valid YouTube link before sending', 'error');
    input.classList.add('border-red-400/60');
    showToast('error', "That link doesn't look right. Double-check and try again.");
    return;
  }

  setLoading(true);

  socket.emit('submit-video', { url: value }, (response) => {
    setLoading(false);

    if (response && response.success) {
      showToast('success', 'Sent! Your song is playing on the TV now 🎶');
      form.reset();
      setFieldMessage('', null);
      input.classList.remove('border-emerald-400/60', 'border-red-400/60');
    } else {
      const msg = (response && response.message) || 'Something went wrong. Please try again.';
      showToast('error', msg);
    }
  });

  // Safety net: if the server never acks (e.g. dropped connection),
  // don't leave the button stuck in a loading state forever.
  setTimeout(() => {
    if (submitBtn.disabled) {
      setLoading(false);
      showToast('error', 'Connection timed out. Please check your wifi and try again.');
    }
  }, 8000);
});

function setLoading(isLoading) {
  submitBtn.disabled = isLoading;
  submitIcon.classList.toggle('hidden', isLoading);
  submitSpinner.classList.toggle('hidden', !isLoading);
  submitLabel.textContent = isLoading ? 'Sending…' : 'Play it on the TV';
}

// ---------------------------------------------------------------------------
// Toast
// ---------------------------------------------------------------------------
function showToast(kind, message) {
  toast.classList.remove('toast-success', 'toast-error');
  toast.classList.add(kind === 'success' ? 'toast-success' : 'toast-error');
  toastIcon.textContent = kind === 'success' ? ICON_CHECK : ICON_WARN;
  toastMessage.textContent = message;
  toast.classList.remove('pointer-events-none');
  toast.classList.add('toast-visible');

  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(hideToast, 5000);
}

function hideToast() {
  toast.classList.remove('toast-visible');
  toast.classList.add('pointer-events-none');
}
