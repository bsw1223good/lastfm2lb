// lastfm2lb core — pure functions, no I/O, no network. Browser and Node (ESM).
// scan(code) → { ok, error, empty, findings, notes, stats }
// A plain-text pattern search (no language parsing) for recognized Last.fm API patterns.
export const VERSION = "0.2.0";
export const MAX_INPUT = 500_000;

const LB = "https://api.listenbrainz.org";
const MB = "https://musicbrainz.org/ws/2";
const MB_NOTE = "MusicBrainz clients must not exceed one request per second unless otherwise authorized, and must send a meaningful User-Agent with application name and maintainer contact information.";
const TOKEN_NOTE = "The ListenBrainz user token is a credential: never expose it in client-side code, logs or URLs.";

export const POLICY_TEXT = "According to a Last.fm notice reproduced in public developer discussions, API keys require an active Last.fm Pro subscription on the owning account from 1 December 2026. Check Last.fm for current requirements.";
export const POLICY_LINKS = [
  ["perminder-klair/subwave#2401", "https://github.com/perminder-klair/subwave/issues/2401"],
  ["beetbox/beets#7195", "https://github.com/beetbox/beets/issues/7195"],
  ["home-assistant/core#194071", "https://github.com/home-assistant/core/issues/194071"],
];

// status: "direct" = documented operation for the same purpose (not a drop-in replacement)
//         "partial" = documented operation, but data, parameters, IDs or behaviour differ
//         "gap" = no documented equivalent
export const METHODS = {
  "track.scrobble": { status: "direct", to: `POST ${LB}/1/submit-listens — send JSON with listen_type "single" and a payload array containing exactly one completed listen, including track_metadata and listened_at. Use "import" for historical listens (up to 1,000 per request). Headers: Authorization: Token <user token>; Content-Type: application/json.`, note: `Track and artist names are enough for an ordinary listen; MusicBrainz IDs are optional. ${TOKEN_NOTE} Alternative for submissions only: ListenBrainz provides a compatibility proxy for Last.fm and AudioScrobbler clients (proxy.listenbrainz.org). Check whether your client supports the required configuration, submission method and authentication procedure in the official setup guide at https://listenbrainz.org/lastfm-proxy. This is not full Last.fm API compatibility.` },
  "track.updateNowPlaying": { status: "direct", to: `POST ${LB}/1/submit-listens — send JSON with listen_type "playing_now" and a payload array containing exactly one listen with track_metadata. Omit listened_at. Headers: Authorization: Token <user token>; Content-Type: application/json.`, note: `Clear it with an authenticated POST /1/playing-now/delete; its optional client parameter avoids clearing another client's status. ${TOKEN_NOTE} Alternative for submissions only: ListenBrainz provides a compatibility proxy for Last.fm and AudioScrobbler clients (proxy.listenbrainz.org). Check whether your client supports the required configuration, submission method and authentication procedure in the official setup guide at https://listenbrainz.org/lastfm-proxy. This is not full Last.fm API compatibility.` },
  "track.love": { status: "partial", to: `POST ${LB}/1/feedback/recording-feedback with header Authorization: Token <user token> and JSON {"recording_mbid": "<recording UUID>", "score": 1}`, note: `A "recording_msid" can be sent instead of "recording_mbid" (get one by submitting playing_now with return_msid=true). Score 1 = love, 0 = remove feedback, -1 = hate. ${TOKEN_NOTE}` },
  "track.unlove": { status: "partial", to: `POST ${LB}/1/feedback/recording-feedback with header Authorization: Token <user token> and JSON {"recording_mbid": "<recording UUID>", "score": 0}`, note: `Score 0 removes existing feedback; a "recording_msid" can be used instead of "recording_mbid". ${TOKEN_NOTE}` },
  "user.getRecentTracks": { status: "partial", to: `GET ${LB}/1/user/{user}/listens?count= (up to 1,000) with min_ts OR max_ts — do not send both in one request.`, note: "Current playback is a separate call: GET /1/user/{user}/playing-now. For a user's complete history, the export API (POST /1/export/, GET /1/export/{id}, GET /1/export/{id}/download) needs that user's own token." },
  "user.getLovedTracks": { status: "direct", to: `GET ${LB}/1/feedback/user/{user}/get-feedback?score=1`, note: "Supports count and offset; metadata=true adds track metadata." },
  "user.getInfo": { status: "partial", to: `GET ${LB}/1/user/{user}/listen-count`, note: "Only the listen count has a direct equivalent; profile fields such as country, image and registration date do not." },
  "user.getTopArtists": { status: "partial", to: `GET ${LB}/1/stats/user/{user}/artists?range=`, note: "Ranges differ: this_week, this_month, this_year, week, month, quarter, year, half_yearly, all_time (no exact 7day/3month/6month/12month)." },
  "user.getTopTracks": { status: "partial", to: `GET ${LB}/1/stats/user/{user}/recordings?range=`, note: "Ranges differ from Last.fm periods." },
  "user.getTopAlbums": { status: "partial", to: `GET ${LB}/1/stats/user/{user}/releases (or /release-groups)?range=`, note: "Ranges differ from Last.fm periods." },
  "user.getFriends": { status: "gap", to: `No direct equivalent. ListenBrainz has follows and GET ${LB}/1/user/{user}/similar-users`, note: "" },
  "artist.getInfo": { status: "partial", to: `GET ${LB}/1/metadata/artist/?artist_mbids= or MusicBrainz ${MB}/artist/{mbid}`, note: `No biography text. Last.fm listener and play counts cannot be reproduced; ListenBrainz has its own popularity endpoints. ${MB_NOTE}` },
  "album.getInfo": { status: "partial", to: `GET ${LB}/1/metadata/release_group/?release_group_mbids= or MusicBrainz ${MB}/release-group/{mbid}`, note: `No wiki text; Last.fm play counts cannot be reproduced. ${MB_NOTE}` },
  "track.getInfo": { status: "partial", to: `GET ${LB}/1/metadata/recording/?recording_mbids= or MusicBrainz ${MB}/recording/{mbid}`, note: `Last.fm play counts cannot be reproduced; a user's loved status comes from the feedback API. ${MB_NOTE}` },
  "artist.getTopTags": { status: "partial", to: "ListenBrainz metadata with inc=tag, or MusicBrainz with inc=tags+genres", note: `MusicBrainz tags/genres are a different vocabulary from Last.fm user tags. ${MB_NOTE}` },
  "track.getTopTags": { status: "partial", to: "ListenBrainz metadata with inc=tag, or MusicBrainz with inc=tags+genres", note: `Different tag vocabulary. ${MB_NOTE}` },
  "album.getTopTags": { status: "partial", to: "ListenBrainz metadata with inc=tag, or MusicBrainz with inc=tags+genres", note: `Different tag vocabulary. ${MB_NOTE}` },
  "artist.getSimilar": { status: "partial", to: "ListenBrainz Labs similar-artists viewer/service (labs.api.listenbrainz.org/similar-artists)", note: "Labs service: response format and stability are not documented — treat it as experimental, not a drop-in endpoint." },
  "track.getSimilar": { status: "gap", to: "No documented ListenBrainz or MusicBrainz equivalent", note: "" },
  "artist.search": { status: "partial", to: `MusicBrainz ${MB}/artist?query=`, note: MB_NOTE },
  "track.search": { status: "partial", to: `MusicBrainz ${MB}/recording?query=, or ${LB}/1/metadata/lookup/?artist_name=&recording_name= (user token required)`, note: `The ListenBrainz lookup matches one recording by name; a successful response does not guarantee a match. ${MB_NOTE}` },
  "album.search": { status: "partial", to: `MusicBrainz ${MB}/release-group?query=`, note: MB_NOTE },
  "chart.getTopArtists": { status: "partial", to: `GET ${LB}/1/stats/sitewide/artists`, note: "Sitewide ListenBrainz statistics, not Last.fm charts." },
  "chart.getTopTracks": { status: "partial", to: `GET ${LB}/1/stats/sitewide/recordings`, note: "Sitewide ListenBrainz statistics." },
  "auth.getToken": { status: "partial", to: "Users paste their ListenBrainz user token (from listenbrainz.org/settings/)", note: `The core API documents token authentication, not a Last.fm-style web authentication flow — plan a different login UX. ${TOKEN_NOTE}` },
  "auth.getSession": { status: "partial", to: "Users paste their ListenBrainz user token; check it with GET /1/validate-token", note: `Different login UX. ${TOKEN_NOTE}` },
  "auth.getMobileSession": { status: "partial", to: "Users paste their ListenBrainz user token; check it with GET /1/validate-token", note: `Different login UX; no username/password exchange. ${TOKEN_NOTE}` },
};

// Library-style method names (pylast style). Matches are only *possible* Last.fm calls: the receiver is not checked.
export const LIB = {
  scrobble: { methods: ["track.scrobble"] },
  update_now_playing: { methods: ["track.updateNowPlaying"] },
  get_recent_tracks: { methods: ["user.getRecentTracks"] },
  get_loved_tracks: { methods: ["user.getLovedTracks"] },
  get_friends: { methods: ["user.getFriends"] },
  get_similar: { methods: ["artist.getSimilar", "track.getSimilar"] },
  get_top_artists: { methods: ["user.getTopArtists", "chart.getTopArtists"] },
  get_top_tracks: { methods: ["user.getTopTracks", "chart.getTopTracks", "artist.getTopTracks"] },
  get_top_albums: { methods: ["user.getTopAlbums", "artist.getTopAlbums"] },
  get_top_tags: { methods: ["artist.getTopTags", "track.getTopTags", "album.getTopTags", "user.getTopTags"] },
  get_session_key: { methods: ["auth.getMobileSession", "auth.getSession"] },
};

const SEV = { direct: "info", partial: "warn", gap: "danger", ambiguous: "warn", endpoint: "warn", unknown: "warn" };
const URL_CANDIDATE = /(?:https?:)?\/\/[^\s"'<>()`\\]+/gi;
export function isLastfmEndpoint(candidate) {
  try {
    const url = new URL(candidate.startsWith("//") ? "https:" + candidate : candidate);
    return (url.protocol === "https:" || url.protocol === "http:") && url.hostname === "ws.audioscrobbler.com" && !url.username && !url.password;
  } catch { return false; }
}
const LASTFM_EVIDENCE = /\b(?:LASTFM|LAST_FM)[A-Z_]*\b|\bpylast\b|\blastfm(?:[-_.]?node|[-_]api)?\b/i;

function lineStarts(s) { const a = [0]; for (let i = 0; i < s.length; i++) if (s[i] === "\n") a.push(i + 1); return a; }

export function scan(code = "") {
  const r = { ok: false, error: null, empty: false, findings: [], notes: [], stats: {} };
  if (!String(code).trim()) { r.error = "Paste some source code first."; r.empty = true; return r; }
  if (code.length > MAX_INPUT) { r.error = `Input too large (limit ${MAX_INPUT.toLocaleString("en-US")} characters).`; return r; }
  code = code.replace(/\r\n?/g, "\n");
  const lines = code.split("\n");
  const starts = lineStarts(code);
  const lineOf = (off) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= off) lo = m; else hi = m - 1; } return lo; };
  const possibleComment = (t) => /^\s*(\/\/|#|\/\*|--|\*\s)/.test(t);
  const seen = new Set();
  const add = (off, f) => {
    const li = lineOf(off), key = `${li}:${f.method}`;
    if (seen.has(key)) return;
    seen.add(key);
    r.findings.push({ line: li + 1, col: off - starts[li] + 1, text: lines[li].trim(), comment: possibleComment(lines[li]), ...f });
  };

  // 1) Last.fm Web Service method names (e.g. method=track.scrobble)
  const RE = /(?<![\w.])(track|user|artist|album|tag|chart|geo|library|auth)\.(get[A-Za-z]+|scrobble|updateNowPlaying|love|unlove|search|addTags|removeTag)(?![\w])/g;
  let m, methodHits = 0;
  while ((m = RE.exec(code))) {
    const name = `${m[1]}.${m[2]}`, d = METHODS[name];
    methodHits++;
    add(m.index, d ? { method: name, via: "method name", status: d.status, sev: SEV[d.status], to: d.to, note: d.note }
                   : { method: name, via: "method name", status: "unknown", sev: SEV.unknown, to: "Not in this checker's table — check the ListenBrainz and MusicBrainz documentation.", note: "" });
  }
  // 2) library-style calls — possible matches only
  const LIBRE = new RegExp(`\\.(${Object.keys(LIB).join("|")})\\s*\\(`, "g");
  while ((m = LIBRE.exec(code))) {
    const lib = LIB[m[1]], cands = lib.methods;
    if (cands.length === 1 && METHODS[cands[0]]) {
      const d = METHODS[cands[0]];
      add(m.index + 1, { method: `.${m[1]}() → possibly ${cands[0]}`, via: "possible library call", status: d.status, sev: SEV[d.status], to: d.to, note: `Check that the object is a Last.fm client (e.g. pylast) — any library can have a method with this name. ${d.note}`.trim() });
    } else {
      add(m.index + 1, { method: `.${m[1]}()`, via: "possible library call", status: "ambiguous", sev: SEV.ambiguous, to: `Depends on the object it is called on: ${cands.join(", ")}. Look up the matching row for that Last.fm method.`, note: "Check that the object is a Last.fm client (e.g. pylast) and which Last.fm object it is." });
    }
  }
  // 3) Last.fm API endpoint host (documentation links such as last.fm/api are not matched)
  let endpointHits = 0;
  URL_CANDIDATE.lastIndex = 0;
  while ((m = URL_CANDIDATE.exec(code))) {
    if (!isLastfmEndpoint(m[0].replace(/[.,;:!?]+$/, ""))) continue;
    endpointHits++;
    add(m.index, { method: "ws.audioscrobbler.com", via: "API endpoint URL", status: "endpoint", sev: SEV.endpoint, to: `${LB} (ListenBrainz) or ${MB} (MusicBrainz), depending on the method`, note: "Requests to this endpoint use a Last.fm API key." });
  }
  r.findings.sort((a, b) => a.line - b.line || a.col - b.col);

  const lastfmEvidence = endpointHits > 0 || methodHits > 0 || LASTFM_EVIDENCE.test(code);
  if (lastfmEvidence) r.notes.push({ level: "warn", text: POLICY_TEXT, links: POLICY_LINKS });
  if (r.findings.some(f => f.via === "possible library call")) r.notes.push({ level: "info", text: "Library method matches are possible Last.fm calls only: the checker does not know which object a method is called on." });
  if (r.findings.some(f => f.comment)) r.notes.push({ level: "info", text: "Some matches are on possible comment lines — they may not be live code." });
  if (r.findings.some(f => f.method.includes("track.love") || f.method.includes("track.unlove"))) r.notes.push({ level: "info", text: "Love/unlove feedback needs a MusicBrainz recording ID (look it up with GET /1/metadata/lookup/, user token required) or a ListenBrainz MSID. Ordinary listen submissions do not need IDs." });
  r.notes.push({ level: "info", text: "Pattern search on plain text, not a parser: matches may occur in comments, strings or unrelated libraries, and some API calls may be missed. Only recognized patterns are reported; findings are merged per line and method. Review the suggested replacements against the official documentation." });
  if (!r.findings.length) r.notes.push({ level: "info", text: "No recognized Last.fm API patterns found." });

  const c = (s) => r.findings.filter(f => f.status === s).length;
  r.stats = { total: r.findings.length, direct: c("direct"), partial: c("partial"), gap: c("gap"), ambiguous: c("ambiguous"), endpoint: c("endpoint"), unknown: c("unknown") };
  r.ok = true;
  return r;
}
