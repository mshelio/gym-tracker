# Gym Tracker

A workout log that lives on your phone. Plan your week, log every set, and see what's improving. No account, no server, and it works offline.

**[Open the app](https://mshelio.github.io/gym-tracker/)** · [User guide (wiki)](https://github.com/mshelio/gym-tracker/wiki) · [Latest release](https://github.com/mshelio/gym-tracker/releases/latest) · [Changelog](CHANGELOG.md)

[![Browser smoke](https://github.com/mshelio/gym-tracker/actions/workflows/browser-smoke.yml/badge.svg)](https://github.com/mshelio/gym-tracker/actions/workflows/browser-smoke.yml)
[![Regression tests](https://github.com/mshelio/gym-tracker/actions/workflows/regression.yml/badge.svg)](https://github.com/mshelio/gym-tracker/actions/workflows/regression.yml)
[![Pages production smoke](https://github.com/mshelio/gym-tracker/actions/workflows/pages-production-smoke.yml/badge.svg)](https://github.com/mshelio/gym-tracker/actions/workflows/pages-production-smoke.yml)

The current release is **v1.5.0**.

## How it's organised

The app has three tabs, each answering one question.

- **Today**: what do I do now? This week at a glance (including workout days you missed), the next workout with one Start or Resume button, your body weight and your last session. On a rest day you can train anyway, and on a training day you can swap the workout or rest instead.
- **Plan**: how do I train? Your schedule (tap a day to edit it), your workouts and the exercise encyclopedia (over 200 exercises grouped by muscle, with photos).
- **Progress**: how am I doing? A summary in plain words, lift charts and personal records, a muscle map with recovery estimates, history as a list or a **Calendar**, and body weight. One date range menu at the top sets the period for everything below it, volume is shown in plain kilograms or pounds (the total weight you moved), and one "What these numbers mean" note defines hard sets, volume and estimated 1RM.

Settings, behind the gear in the header, holds appearance (auto, light or dark), the language (English, Français or العربية, with Arabic laid out right to left), metric or imperial units, the default rest time, progression suggestions, update checks with the version you're running, and Data & Backups.

In a wide window the tabs move to a sidebar, History becomes a table and a workout's exercises sit in two columns.

## The first time you open it

A new user gets a short welcome before anything else:

1. **Choose your language**: English, Français or العربية. The screen translates as soon as you tap one.
2. **Metric or imperial**: kilograms and meters, or pounds and yards, for your lifts, distances and body weight.
3. **A starting plan**: full body three days a week, upper and lower four days a week, Push / Pull / Legs, or set it up yourself. The plan starts on the day you set it up, so Today opens on a workout. You can also restore a backup here if you're moving from another phone.
4. **A five-step walkthrough**, about a minute, which you can skip. It covers Today, your plan, Progress, and Settings with backups, and ends on your first workout. Each step points at something on screen.

Every choice can be changed later, and the tour can be replayed from **Settings → Help → Take the tour**. If you already have workouts in the app, you never see the welcome.

## Training features

- **Sets checked as you log them**: a set that can't be logged says why under its own row, and a weight far heavier than anything you've lifted is questioned once.
- **Full-screen sessions** with a workout clock you can pause, a rest countdown after each set, and a review before saving (reachable from the bottom once every set is done).
- **Supersets** of two to four exercises, run round by round with a round counter.
- **Drop sets** with your own percentage (10–40%) and one to three drops, plus reverse drops.
- **Timed holds and distance sets** (seconds, meters or yards) for planks, carries and cardio. They are kept out of 1RM and volume maths.
- **PR attempts**: the weight that beats your best, a 50/70/85% warm-up ramp, a safety checklist and a celebration with your old best.
- **Progression suggestions** based on your last working sets, set types (warm-up, working, drop), RIR and to-failure.
- **Flexible schedules**: a repeating sequence or a weekly plan, with rest days you can swap for this week or permanently.

The [wiki](https://github.com/mshelio/gym-tracker/wiki) explains each of these step by step.

## Install it on your phone

Gym Tracker is a progressive web app, so you install it from the browser. Scan this code with your phone's camera to open it, then add it to your home screen:

<img src="assets/qr/gym-tracker-qr.svg" alt="QR code that opens Gym Tracker at mshelio.github.io/gym-tracker" width="200">

- **iPhone (Safari):** open the app, tap **Share**, then **Add to Home Screen**.
- **Android (Chrome):** open the app, tap the **⋮** menu, then **Install app** or **Add to Home screen**.

After the first visit it works offline. To get a new version, open **Settings → Check for updates**, then tap **Update now**. See [Installing and updating](https://github.com/mshelio/gym-tracker/wiki/Installing-and-updating).

## Your data stays on your device

Everything you log is saved in your browser's IndexedDB on this device. Nothing is sent to GitHub or anywhere else. That also means your log doesn't follow you to another phone or browser by itself, and clearing site data deletes it.

Export a backup regularly from **Settings → Data & Backups → Export app data (.json)**. Backups use the version 4 format, and backups from every earlier version (v1–v4) still import. Once you've logged three sessions, Today reminds you when it's been a while. See [Backups and your data](https://github.com/mshelio/gym-tracker/wiki/Backups-and-your-data).

## Run it yourself

There's no build step. Serve the folder over HTTP and open it:

```sh
node tests/serve.cjs          # serves http://127.0.0.1:8765/gym-tracker/
```

ES modules don't load from `file://`, so a local server is required. Any static host works, including GitHub Pages.

### Tests

```sh
npm ci
npm run test:regression       # Node unit suites, no browser needed
npx playwright install chromium
npm run test:browser          # Playwright: Chromium, Firefox, WebKit, mobile Chromium and mobile WebKit
node tests/pages-smoke.cjs    # checks the live GitHub Pages site
```

After changing any file the app caches offline, run `node tests/version-sw.cjs` to regenerate the service worker revision. CI rejects a stale revision. When you cut a release, set `APP_VERSION` in `js/config.js` to match the newest release in the changelog; `node tests/release-readiness.cjs` checks it.

### Project files

| Path | What it is |
| --- | --- |
| `index.html`, `css/`, `js/` | The app. `js/app.js` is the controller; the other modules handle storage, schedules, timers, records, analytics and the muscle map. |
| `sw.js`, `manifest.webmanifest` | Offline support and installation. |
| `ppl-default-workouts.json` | The starter workout library. |
| `ppl-tracker-data.json` | An empty version 4 app-data template. |
| `ppl-tracker-data.schema.json` | JSON Schema for version 4 backups. |
| `assets/` | Icons, exercise photos and vendored muscle artwork. |
| `tests/` | Node suites, Playwright specs in `tests/browser/`, and release scripts. |
| `docs/` | Design notes, roadmaps and release drafts. |

See [Development](https://github.com/mshelio/gym-tracker/wiki/Development) for the architecture, CI and the release process, and [Backup format](https://github.com/mshelio/gym-tracker/wiki/Backup-format) for the data model and compatibility rules.

## License

MIT © 2026 Elio El Hajj. See [LICENSE](LICENSE). Bundled exercise photos and muscle artwork keep their own licenses, listed there.
