/**
 * utils/youtube.js
 * -----------------
 * Pure utility functions for working with YouTube URLs.
 * This is the single source of truth for URL validation/ID extraction
 * on the server. The client (public/control/control.js) does a light
 * pre-check for instant UX feedback, but the server always re-validates
 * before broadcasting to the TV.
 */

/**
 * Extracts an 11-character YouTube video ID from any common YouTube URL format.
 *
 * Supported formats:
 *  - https://www.youtube.com/watch?v=VIDEO_ID
 *  - https://youtu.be/VIDEO_ID
 *  - https://www.youtube.com/live/VIDEO_ID
 *  - https://www.youtube.com/shorts/VIDEO_ID
 *  - https://www.youtube.com/embed/VIDEO_ID
 *  - Any of the above with extra query params (?si=, &t=, &list=, etc.)
 *  - URLs with or without "www.", with or without "https://"
 *
 * @param {string} rawUrl - The URL (or partial URL) typed/pasted by the user.
 * @returns {string|null} The 11-character video ID, or null if invalid.
 */
function extractYouTubeId(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;

  const url = rawUrl.trim();
  if (url.length === 0 || url.length > 2048) return null;

  // Video IDs are always exactly 11 characters of [A-Za-z0-9_-]
  const ID_PATTERN = '([a-zA-Z0-9_-]{11})';

  const patterns = [
    // youtube.com/watch?v=ID  (also m.youtube.com, music.youtube.com)
    new RegExp(`(?:https?:\\/\\/)?(?:www\\.|m\\.|music\\.)?youtube\\.com\\/watch\\?(?:.*&)?v=${ID_PATTERN}`, 'i'),
    // youtu.be/ID
    new RegExp(`(?:https?:\\/\\/)?(?:www\\.)?youtu\\.be\\/${ID_PATTERN}`, 'i'),
    // youtube.com/live/ID
    new RegExp(`(?:https?:\\/\\/)?(?:www\\.)?youtube\\.com\\/live\\/${ID_PATTERN}`, 'i'),
    // youtube.com/shorts/ID
    new RegExp(`(?:https?:\\/\\/)?(?:www\\.)?youtube\\.com\\/shorts\\/${ID_PATTERN}`, 'i'),
    // youtube.com/embed/ID
    new RegExp(`(?:https?:\\/\\/)?(?:www\\.)?youtube\\.com\\/embed\\/${ID_PATTERN}`, 'i'),
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match && match[1] && match[1].length === 11) {
      return match[1];
    }
  }

  return null;
}

/**
 * Quick boolean check for whether a string contains a valid, extractable
 * YouTube video ID.
 * @param {string} url
 * @returns {boolean}
 */
function isValidYouTubeUrl(url) {
  return extractYouTubeId(url) !== null;
}

module.exports = { extractYouTubeId, isValidYouTubeUrl };
