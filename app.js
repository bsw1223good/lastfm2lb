import { count, statsAllowed, setStatsAllowed, onStatsChange } from "./count.js";
import { scan } from "./core.js";
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const LABEL = { direct: "Direct", partial: "Differs", gap: "No equivalent", ambiguous: "Ambiguous", endpoint: "API URL", unknown: "Unknown" };
const NOTE_LABEL = { danger: "Critical", warn: "Review", info: "Info" };
const EX = `# Example only — variables such as ts are placeholders
import os, requests, pylast

API = "https://ws.audioscrobbler.com/2.0/"
LASTFM_API_KEY = os.environ["LASTFM_API_KEY"]

def now_playing(artist, title):
    requests.post(API, data={"method": "track.updateNowPlaying", "artist": artist, "track": title, "api_key": LASTFM_API_KEY})

def recent(user):
    return requests.get(API, params={"method": "user.getRecentTracks", "user": user, "api_key": LASTFM_API_KEY, "format": "json"})

network = pylast.LastFMNetwork(api_key=LASTFM_API_KEY)
network.scrobble(artist="Radiohead", title="Reckoner", timestamp=ts)
similar = network.get_artist("Radiohead").get_similar()
top = requests.get(API, params={"method": "user.getTopArtists", "period": "7day", "user": "me", "api_key": LASTFM_API_KEY})`;
let has = false;
function run() {
  let r;
  try { r = scan($("src").value); } catch (e) { r = { ok: false, error: "Unexpected error while checking: " + (e && e.message) }; }
  $("stale").hidden = true;
  if (!r.ok) { $("out").hidden = true; has = false; $("status").innerHTML = `<div class="${r.empty ? "empty" : "error"}" role="${r.empty ? "status" : "alert"}">${esc(r.error)}</div>`; $("live").textContent = r.error; return; }
  $("status").innerHTML = "";
  count("lastfm2lb", $("src").value === EX ? "run-example" : "run-ok");
  const s = r.stats;
  $("sum").innerHTML = `<div><b>${s.total}</b>findings</div><div${s.gap ? ' class="crit"' : ""}><b>${s.gap}</b>no equivalent</div><div><b>${s.partial}</b>differs</div><div><b>${s.direct}</b>direct</div><div><b>${s.ambiguous}</b>ambiguous</div><div><b>${s.endpoint}</b>API URLs</div><div><b>${s.unknown}</b>unknown</div>`;
  const order = { danger: 0, warn: 1, info: 2 };
  $("notes").innerHTML = [...r.notes].sort((a, b) => order[a.level] - order[b.level]).map(n => `<div class="note ${n.level}"><span class="tag ${n.level}">${NOTE_LABEL[n.level]}</span>${esc(n.text)}${n.links ? " Sources: " + n.links.map(([t, u]) => `<a href="${esc(u)}" rel="noopener">${esc(t)}</a>`).join(", ") + "." : ""}</div>`).join("");
  $("find").innerHTML = r.findings.length ? r.findings.map(f => `<div class="f ${f.sev}"><span class="tag ${f.sev}">${LABEL[f.status]}</span><span class="ln">line ${f.line}:${f.col} · ${esc(f.via)}${f.comment ? " · possible comment line" : ""}</span> <b>${esc(f.method)}</b><div class="src">${esc(f.text)}</div><div class="fix">→ ${esc(f.to)}</div>${f.note ? `<div class="imp">${esc(f.note)}</div>` : ""}</div>`).join("") : `<div class="empty">No recognized Last.fm API patterns found.</div>`;
  $("out").hidden = false; has = true;
  $("live").textContent = `Checked: ${s.total} findings, ${s.gap} without an equivalent.`;
}
$("go").addEventListener("click", run);
$("ex").addEventListener("click", () => { if ($("src").value.trim() && !confirm("Replace the box with the example?")) return; $("src").value = EX; run(); });
$("src").addEventListener("input", () => { if (has) $("stale").hidden = false; });

const statsBox = document.getElementById("stats");
if (statsBox) {
  statsBox.checked = statsAllowed();
  onStatsChange((v) => { statsBox.checked = v; });
  statsBox.addEventListener("change", () => { setStatsAllowed(statsBox.checked); if (statsBox.checked) count("lastfm2lb", "view"); });
}
count("lastfm2lb", "view");
