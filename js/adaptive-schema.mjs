// Only the single-file, byte-range fMP4 format emitted by the Studio preparer.
// Reject unknown HLS tags before substituting a temporary, server-resolved URI.
const shape = (obj, keys) => obj && typeof obj === 'object' && !Array.isArray(obj) &&
  Object.keys(obj).every(k => keys.includes(k));

function diskMP4(value) {
  if (typeof value !== 'string' || value.length >= 2000 || /[\x00-\x20\x7f]/.test(value)) return false;
  const match = value.match(/^https:\/\/(?:yadi\.sk|disk\.yandex\.(?:ru|com|az|com\.tr)|disk\.360\.yandex\.ru)\/([id])\/[A-Za-z0-9_-]{6,128}\/?(?:\?path=([^#&]+))?$/i);
  if (!match) return false;
  if (!match[2]) return true;
  try {
    const path = decodeURIComponent(match[2].replace(/\+/g, ' '));
    return match[1] === 'd' && path.startsWith('/') && /\.mp4$/i.test(path) &&
      !/[\x00-\x1f\x7f\\]/.test(path) &&
      path.slice(1).split('/').every(part => part && part !== '.' && part !== '..');
  } catch { return false; }
}

function timeline(text) {
  if (typeof text !== 'string' || text.length > 32000) return null;
  const lines = text.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
  const count = (lines.length - 8) / 3;
  if (!Number.isInteger(count) || count < 1 || count > 300 ||
      lines[0] !== '#EXTM3U' || lines[1] !== '#EXT-X-VERSION:7' ||
      !/^#EXT-X-TARGETDURATION:[1-3]$/.test(lines[2]) ||
      lines[3] !== '#EXT-X-MEDIA-SEQUENCE:0' || lines[4] !== '#EXT-X-PLAYLIST-TYPE:VOD' ||
      lines[5] !== '#EXT-X-INDEPENDENT-SEGMENTS' || lines.at(-1) !== '#EXT-X-ENDLIST') return null;
  const map = lines[6].match(/^#EXT-X-MAP:URI="([\w.-]+\.mp4)",BYTERANGE="([1-9]\d{0,9})@0"$/);
  if (!map) return null;
  const times = [];
  let offset = Number(map[2]), time = 0;
  for (let i = 7; i < lines.length - 1; i += 3) {
    const duration = lines[i].match(/^#EXTINF:(\d(?:\.\d{1,9})?),$/);
    const range = lines[i+1].match(/^#EXT-X-BYTERANGE:([1-9]\d{0,9})@(\d{1,13})$/);
    if (!duration || !range || lines[i+2] !== map[1] || Number(range[2]) !== offset) return null;
    const seconds = Number(duration[1]);
    if (seconds <= 0 || seconds > 2.001 || Math.round(seconds) > Number(lines[2].at(-1)) ||
        Math.abs(time - times.length * 2) >= 0.001) return null;
    offset += Number(range[1]);
    time += seconds;
    times.push(time);
  }
  return times;
}

function validTrack(track, width, height) {
  if (!shape(track,['url','playlist','bandwidth','average','codecs','width','height','frameRate']) ||
      !diskMP4(track.url) || typeof track.codecs !== 'string' ||
      !/^avc1\.[a-f0-9]{6},mp4a\.40\.2$/i.test(track.codecs) ||
      !Number.isSafeInteger(track.bandwidth) || !Number.isSafeInteger(track.average) ||
      track.average <= 0 || track.bandwidth < track.average || track.bandwidth > 1e9 ||
      (track.frameRate !== undefined && track.frameRate !== 30)) return false;
  const {width:w, height:h} = track;
  return (w === width && h === height) || (w === height && h === width);
}

export function validateAdaptive(pair) {
  if (!shape(pair,['hd','uhd']) || !validTrack(pair.hd,1920,1080) ||
      !validTrack(pair.uhd,3840,2160) || pair.hd.url === pair.uhd.url ||
      pair.hd.width * 2 !== pair.uhd.width) return false;
  const hd = timeline(pair.hd.playlist), uhd = timeline(pair.uhd.playlist);
  return !!(hd && uhd && hd.length === uhd.length &&
    hd.every((t,i) => Math.abs(t - uhd[i]) < 0.001));
}
