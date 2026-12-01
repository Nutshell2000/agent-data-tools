## Your "0 jobs, 0 Studio clicks, 0 transcriptions, 0 downloads" is a measurement black hole, not a conversion problem — and the fix is one line

Measured on the live site with a real browser, walking exactly the path your dashboard describes:

| Step | Measured |
| --- | --- |
| front page loads | **4.0 s**, 0 console errors, 0 exceptions, 0 failed requests |
| press a voice sample | **plays** — `af_heart.mp3`, HTTP 206 |
| click into Studio | opens (`voice.glyphcall.com/studio#tts`) |
| the free tool's text entry | appears — "Your text 109 characters" |
| press **Speak** | **an `<audio>` element appears in 0 s** |
| download the result | Export / Export controls present |

**The product works.** What doesn't is the counting.

### The defect

The Studio app (`voice.glyphcall.com/studio-app.js`, 693 KB) names **41** `ws_*` events — `ws_studio_speech`
(a job), `ws_transcript_save_ok`, `ws_result_save_ok`, `ws_files_backup_ok`, `ws_limit_buy_pack`,
`ws_purchase_claimed`, and the rest — and hands every one to a function called `count5`. That function is:

```js
count5 = (ev) => window.dispatchEvent(new CustomEvent("gc-ev", { detail: ev }));
```

A `CustomEvent` into **that visitor's own window**. Nothing listens for it and nothing sends it. Measured
across the whole 693 KB: `sendBeacon` **0**, `XMLHttpRequest` **0**, `new Image` **0**, 15 `fetch` calls
(none of them measurement), 0 glyphcall URLs referenced. Every Studio click, job, transcript and download
dies in the browser tab.

### What this PR does (the half that lives in this repo)

`FUNNEL_BEACON_EVENTS` gains the names the dashboard reports — `ws_open`, `ws_studio_speech`,
`ws_transcript_save_ok`, `ws_result_save_ok`, `ws_project_save_ok`, `ws_files_backup_ok`, the three
director successes, `ws_limit_shown`, `ws_limit_buy_pack`, `ws_limit_buy_monthly`, the unlock-shown
names, `ws_buy_pack`, `ws_buy_monthly`, `ws_checkout_return`, `ws_purchase_claimed`. Bounded; every name
passes the existing `safeSource` validation and the site label still comes from our own hosts only.

A test walks eight of them through the real `/e` handler and asserts all eight appear in `/revenue`.

### The half that is not mine — one line, handed to the Studio lane

The allowlist alone counts nothing. The app must send. In the voice Pages tree
(`glyphcall-voice-tools/public/studio-app.js`), `count5` needs one line:

```js
count5 = (ev) => { try { navigator.sendBeacon("/e?ev=" + ev + "&p=" + location.pathname + location.hash); } catch {} };
```

`/e` already answers 204 to every method including POST (`navigator.sendBeacon` sends POST), already
stores no cookie, and already counts only allowlisted names, so this cannot leak anything and cannot
break the app. It is one line in a shared tree I do not own, so I am handing it rather than editing it.

**When both halves land, the four zero columns become real numbers within a day** — and the real number
will tell us whether we have a conversion problem at all, which today nobody can know.

### Also measured, and worth knowing

**The Studio's free tool is an iframe** of `/text-to-speech` inside the `/studio` shell. Any probe that
queries only the top document reports "no textarea" on a page that plainly shows one — that is how a
funnel measurement can go blind without anyone noticing, and it is why my first attempt at this harness
reported a false failure. The harnesses added here drive the frame.

Gates: `tsc` 0; measurement + beacon + i18n + home-copy **27/27**.