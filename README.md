# lastfm2lb — Last.fm API → ListenBrainz checker

**Use it in your browser:** https://bsw1223good.github.io/lastfm2lb/

According to a Last.fm notice reproduced in public developer discussions ([subwave#2401](https://github.com/perminder-klair/subwave/issues/2401), [beets#7195](https://github.com/beetbox/beets/issues/7195), [home-assistant#194071](https://github.com/home-assistant/core/issues/194071)), API keys require an active Last.fm Pro subscription on the owning account from 1 December 2026. Check Last.fm for current requirements. [ListenBrainz](https://listenbrainz.org/) and [MusicBrainz](https://musicbrainz.org/) offer open alternatives for many operations.

Paste source code. The checker searches the plain text (no language parsing) for recognized Last.fm API patterns and shows, for each one:

- the documented ListenBrainz or MusicBrainz replacement,
- its status: **Direct** (a documented operation for the same purpose — not a drop-in replacement), **Differs** (data, parameters, IDs or behaviour differ), **No equivalent**, **Ambiguous** (a library method whose Last.fm meaning depends on the object), **API URL** or **Unknown**,
- notes such as MusicBrainz rate limits and the need for MusicBrainz IDs.

Your input is processed in the page and is not sent to any server.

## Limits

- It is a pattern search, not a parser: it looks for Last.fm method names (`track.scrobble`), common library calls (`.scrobble(`, `.get_recent_tracks(`) and Last.fm API URLs. Check each finding in context.
- Only recognized patterns are reported: method names with common prefixes, a few pylast-style method names and the `ws.audioscrobbler.com` host. Other calls may be missed entirely; matches can come from comments, strings or unrelated libraries; findings are merged per line and method.
- Remove real API keys and tokens before pasting.
- Mappings were taken from the ListenBrainz and MusicBrainz documentation on 8 December 2026 and may change.

## Use as a library

```js
import { scan } from "./core.js";
const { findings, notes, stats } = scan(code);
```

Run the tests with `node test.mjs`.

Wrong or missing mapping? [Open an issue](https://github.com/bsw1223good/lastfm2lb/issues).

MIT License.
