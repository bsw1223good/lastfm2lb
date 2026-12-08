// Run: node test.mjs
import { scan, METHODS, LIB, POLICY_TEXT } from "./core.js";
import assert from "node:assert/strict";
let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error("FAIL:", name); throw e; } };
const policy = (r) => r.notes.find(x => x.text === POLICY_TEXT);
const f1 = (code, pred = () => true) => scan(code).findings.find(pred);

// basics
t("empty → empty state", () => { const r = scan("  "); assert.equal(r.ok, false); assert.equal(r.empty, true); });
t("oversize rejected", () => assert.equal(scan("x".repeat(500001)).ok, false));
t("python requests style", () => { const r = scan('params = {"method": "track.scrobble", "api_key": KEY}\nrequests.post("https://ws.audioscrobbler.com/2.0/", data=params)'); assert.ok(r.findings.some(f => f.method === "track.scrobble" && f.status === "direct")); assert.ok(r.findings.some(f => f.status === "endpoint")); assert.ok(policy(r)); });
t("js url param ranges note", () => assert.match(f1('fetch(`${API}?method=user.getTopArtists&period=7day`)').note, /Ranges differ/));
t("gap method is danger", () => assert.equal(scan("track.getSimilar").findings[0].sev, "danger"));
t("unknown method flagged", () => assert.equal(scan('"method": "geo.getTopTracks"').findings[0].status, "unknown"));
t("no duplicate per line", () => assert.equal(scan('track.scrobble; track.scrobble').findings.length, 1));
t("not matched inside identifiers", () => assert.equal(scan('mytrack.scrobbler = 1; obj.track.scrobble2').findings.length, 0));
t("line/col with CRLF", () => { const f = scan('a\r\n  track.love').findings[0]; assert.equal(f.line, 2); assert.equal(f.col, 3); });
t("no matches note", () => assert.ok(scan("console.log(1)").notes.some(x => /No recognized Last.fm API patterns/.test(x.text))));
t("every table entry valid", () => { for (const [k, v] of Object.entries(METHODS)) assert.ok(v.to && ["direct", "partial", "gap"].includes(v.status), k); });
t("pylast example", () => { const r = scan('network.scrobble(artist=a, title=t, timestamp=ts)\nuser.get_recent_tracks(limit=10)\ntrack.love()'); assert.equal(r.findings.length, 3); });

// REG-01..26
t("REG-01 unrelated api_key → no policy warning", () => assert.equal(policy(scan('api_key = os.environ["STRIPE_KEY"]')), undefined));
t("REG-02 unrelated apiKey → no policy warning", () => assert.equal(policy(scan('const apiKey = "example";')), undefined));
t("REG-03 Last.fm env var → attributed conditional warning", () => { const p = policy(scan('key = os.environ["LASTFM_API_KEY"]')); assert.ok(p); assert.match(p.text, /^According to a Last\.fm notice/); assert.match(p.text, /Check Last\.fm for current requirements/); assert.equal(p.links.length, 3); });
t("REG-04 real endpoint → candidate", () => assert.equal(f1('u = "https://ws.audioscrobbler.com/2.0/?method=x"', f => f.status === "endpoint").method, "ws.audioscrobbler.com"));
t("REG-05 lookalike host not matched", () => assert.equal(scan('u = "https://ws.audioscrobbler.com.example.org/x"').findings.length, 0));
t("REG-06 docs URL not an endpoint", () => assert.equal(scan('see https://www.last.fm/api/show/track.getInfo').findings.filter(f => f.status === "endpoint").length, 0));
t("REG-07 artist .get_similar() → ambiguous", () => assert.equal(f1('network.get_artist("x").get_similar()').status, "ambiguous"));
t("REG-08 track .get_similar() not silently artist", () => { const f = f1('network.get_track(a, b).get_similar()'); assert.equal(f.status, "ambiguous"); assert.match(f.to, /track\.getSimilar/); });
t("REG-09 network .get_top_tracks() not silently user", () => { const f = f1('network.get_top_tracks()'); assert.equal(f.status, "ambiguous"); assert.match(f.to, /chart\.getTopTracks/); });
t("REG-10 artist .get_top_tracks() includes artist", () => assert.match(f1('artist.get_top_tracks()').to, /artist\.getTopTracks/));
t("REG-11 track .get_top_tags() not silently artist", () => { const f = f1('track.get_top_tags()'); assert.equal(f.status, "ambiguous"); assert.match(f.to, /track\.getTopTags/); });
t("REG-12 .get_session_key() → mobile session candidate", () => assert.match(f1('sg.get_session_key(user, pw_hash)').to, /auth\.getMobileSession/));
t("REG-13 unrelated .get_session_key() is only a possible match", () => assert.equal(f1('database.get_session_key()').via, "possible library call"));
t("REG-14 getRecentTracks forbids min_ts+max_ts", () => assert.match(METHODS["user.getRecentTracks"].to, /min_ts OR max_ts — do not send both/));
t("REG-15 full history needs user's token", () => assert.match(METHODS["user.getRecentTracks"].note, /needs that user's own token/));
t("REG-16 love: endpoint, valid JSON, score 1, token", () => { const d = METHODS["track.love"]; assert.match(d.to, /recording-feedback/); assert.match(d.to, /Authorization: Token/); assert.deepEqual(JSON.parse(d.to.slice(d.to.indexOf("{"))), { recording_mbid: "<recording UUID>", score: 1 }); });
t("REG-17 unlove: score 0, id, token", () => { const d = METHODS["track.unlove"]; const json = JSON.parse(d.to.slice(d.to.indexOf("{"))); assert.equal(json.score, 0); assert.ok("recording_mbid" in json); assert.match(d.to, /Token/); });
t("REG-18 now playing: token, no listened_at", () => { const d = METHODS["track.updateNowPlaying"]; assert.match(d.to, /user token/); assert.match(d.to, /Omit listened_at/); assert.match(d.note, /authenticated POST \/1\/playing-now\/delete/); });
t("REG-19 metadata lookup keeps token requirement", () => assert.match(METHODS["track.search"].to, /lookup\/.*user token required/));
t("REG-20 ordinary listen: MBID not required", () => assert.match(METHODS["track.scrobble"].note, /MusicBrainz IDs are optional/));
t("REG-21 every MusicBrainz mapping carries the shared note", () => { for (const [k, v] of Object.entries(METHODS)) if (/musicbrainz\.org\/ws\/2|MusicBrainz with/.test(v.to)) assert.match(v.note, /one request per second.*User-Agent/, k); });
t("REG-22 unknown counter", () => assert.equal(scan("geo.getTopTracks").stats.unknown, 1));
t("REG-23 counts sum to total", () => { const s = scan('track.scrobble\ntrack.getSimilar\nuser.getTopArtists\ngeo.getTopTracks\nx.get_similar()\n"https://ws.audioscrobbler.com/2.0/"').stats; assert.equal(s.direct + s.partial + s.gap + s.ambiguous + s.endpoint + s.unknown, s.total); assert.equal(s.total, 6); });
t("REG-24 comment line marked as possible", () => { const r = scan('# old: track.scrobble'); assert.equal(r.findings[0].comment, true); assert.ok(r.notes.some(x => /possible comment lines/.test(x.text))); });
t("REG-25 no availability guarantee", () => { assert.doesNotMatch(POLICY_TEXT, /keep working|keeps working|only while/i); for (const v of Object.values(METHODS)) assert.doesNotMatch(v.note + v.to, /keep working|only while/i); });
t("REG-26 HTML payload kept as data (escaped by UI)", () => assert.equal(f1('<img src=x onerror=alert(1)> track.scrobble').text, '<img src=x onerror=alert(1)> track.scrobble'));
t("REG-R2-01 submit mappings: payload array, one listen, Content-Type", () => { for (const k of ["track.scrobble", "track.updateNowPlaying"]) { const d = METHODS[k].to; assert.match(d, /payload array containing exactly one/, k); assert.match(d, /Content-Type: application\/json/, k); } assert.match(METHODS["track.updateNowPlaying"].to, /Omit listened_at/); });
t("REG-R2-02 userinfo disguise → 0", () => assert.equal(scan('u = "https://ws.audioscrobbler.com@evil.example/2.0/"').findings.filter(f => f.status === "endpoint").length, 0));
t("REG-R2-03 host inside another URL path → 0", () => assert.equal(scan('u = "https://evil.example//ws.audioscrobbler.com/"').findings.filter(f => f.status === "endpoint").length, 0));
t("REG-R2-04 real endpoint with port → 1", () => assert.equal(scan('u = "https://ws.audioscrobbler.com:443/2.0/"').findings.filter(f => f.status === "endpoint").length, 1));
t("protocol-relative endpoint still found", () => assert.equal(scan('u = "//ws.audioscrobbler.com/2.0/"').findings.filter(f => f.status === "endpoint").length, 1));
t("Last.fm-compatible proxy mentioned for submissions only", () => { for (const k of ["track.scrobble", "track.updateNowPlaying"]) assert.match(METHODS[k].note, /compatibility proxy for Last\.fm and AudioScrobbler clients/); assert.doesNotMatch(METHODS["user.getRecentTracks"].note, /compatibility proxy/); });
t("library table candidates present", () => { for (const v of Object.values(LIB)) assert.ok(v.methods.length >= 1); });
t("disclaimer note always present", () => assert.ok(scan("x").notes.some(x => /Pattern search on plain text/.test(x.text))));

console.log(`ALL OK (${n} tests)`);
