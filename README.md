<p align="center">
  <img src="resources/hydrogen/app_icon.png" width="96" height="96" alt="Hydrogen browser logo">
</p>

<h1 align="center">Hydrogen Browser</h1>

<p align="center">
  <b>A fast, private Chromium browser for Windows. It keeps you signed in to Google, turns your favourite sites into mini apps in the sidebar, and leaves AI alone until you ask for it.</b>
</p>

<p align="center">
  <a href="https://hydrogen.surf"><b>hydrogen.surf</b></a> ·
  <a href="https://github.com/realCmdData/hydrogen/releases/latest">Download</a> ·
  <a href="https://github.com/realCmdData/hydrogen/issues/new?template=bug-report.yml">Report a bug</a>
</p>

<p align="center">
  <a href="https://hydrogen.surf"><img src="https://img.shields.io/badge/website-hydrogen.surf-06B6D4" alt="Website: hydrogen.surf"></a>
  <a href="https://github.com/realCmdData/hydrogen/releases/latest"><img src="https://img.shields.io/github/v/release/realCmdData/hydrogen?label=download&color=06B6D4" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/platform-Windows%2011%20x64-1E3A8A" alt="Windows 11 x64">
  <img src="https://img.shields.io/badge/engine-Chromium%20158-1E3A8A" alt="Chromium 158">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-1E3A8A" alt="GPL-3.0 license"></a>
</p>

![Hydrogen's New Tab page: Essentials tiles and tabs in the sidebar, a glass clock and search tile, assistant buttons, a Tasks tile and a daily answer from Claude](docs/home.webp)

Hydrogen is a desktop browser for Windows 11, built on [Helium](https://github.com/imputnet/helium) and [ungoogled-chromium](https://github.com/ungoogled-software/ungoogled-chromium). You get Chromium's speed and site compatibility without Google's background services, with uBlock Origin already installed. On top of that it adds the sidebar workflow people liked in Arc: vertical tabs, pinned site tiles, workspaces, automatic tab groups and a floating command bar. The interface is native Chromium code (Views and Skia) rather than a web layer drawn over the browser, so it stays light on CPU and memory.

**The website, [hydrogen.surf](https://hydrogen.surf), has the tour, a comparison with Arc, Dia, Helium, Firefox and Brave, and the download.** This repository holds the source, the releases and the issue tracker.

> Hydrogen is an independent open-source project. It is not affiliated with The Browser Company (Arc, Dia), Google or imput.

## Contents

- [Why Hydrogen](#why-hydrogen)
- [Features](#features)
- [Download and install](#download-and-install)
- [Automatic updates](#automatic-updates)
- [Performance](#performance)
- [Privacy](#privacy)
- [Code signing policy](#code-signing-policy)
- [FAQ](#faq)
- [Building from source](#building-from-source)
- [Credits and license](#credits-and-license)

## Why Hydrogen

### You stay signed in to Google

In most privacy-focused Chromium browsers, Gmail, YouTube and Drive sign you out every day or two, sometimes after every restart or sleep. Hydrogen fixes the two causes:

- Chromium asks Google for device-bound sign-in cookies that expire within minutes and renew in the background. ungoogled-chromium strips Google's services, and with them the code that waits for the renewal, so after a restart Google sees an expired cookie and ends the session. Hydrogen turns device-bound cookies off, and Google hands out the ordinary long-lived cookies it gives Firefox.
- Google passes each renewed sign-in between google.com, youtube.com and accounts.google.com in hidden frames. With third-party cookies blocked, one of them keeps a stale cookie and later signs you out. Hydrogen allows third-party cookies for `google.com` and `youtube.com` only, as a normal entry in Settings → Privacy that you can see and remove. Every other site stays blocked.

The browser itself has no Google account. You sign in to Google's websites, and Google gets nothing beyond what those sites ask for.

### Your sites as mini apps

![The Hydrogen sidebar: a large Google tile beside smaller Google, GitHub, YouTube, WhatsApp, Notion and Spotify tiles above the tab list](docs/essentials.webp)

Essentials are the tiles at the top of the sidebar. They behave like small desktop apps inside the browser:

- A tile stays on its own site. A link from Gmail to another site opens in a normal tab, and Gmail stays where you left it. Each Google service is its own app, so Calendar, Gmail and Tasks never take each other's tile.
- Sign-ins come back home. Redirects through Google, Microsoft, Apple, Okta and other sign-in pages finish in the tile, and pop-up sign-in windows work.
- A second click on a tile returns it to its start page, and a dot shows when it has wandered off. The tile on screen gets a ring in its favicon's colours.
- Unread counts show on the tile, read from the page title ("(3) Inbox") or the web Badging API.
- A tile can keep its own cookies, so a second work account doesn't need a second browser profile.
- Drag a tile's corner to make it 2×2 or 3×3.
- Tiles survive restarts and are never closed automatically. They sleep when memory runs short and keep playing in picture-in-picture when you switch away.

### AI that waits for a comma

![The Hydrogen command bar over a page with "claude, explain HTTP/3 in two short paragraphs" typed and an "Ask Claude" row](docs/command-bar.webp)

Hydrogen has no assistant panel, no AI reading your tabs and no AI service of its own. The assistants you already use are one comma away:

- Type `claude, your question` in the command bar or the address bar. `chatgpt,`, `gemini,`, `copilot,`, `perplexity,`, `grok,`, `mistral,` and `deepseek,` work too. The assistant's own site opens with your own login and the question is sent for you. There are no API keys and no Hydrogen subscription, and nothing sits in between.
- Enter opens the answer in a new tab and Alt+Enter opens it beside the page in split view. An assistant you keep as an Essential answers in its tile.
- You choose the default assistant during setup. If you never type a keyword, Hydrogen never talks to an AI.
- Daily answers are opt-in. Write `08:00 claude+gemini, summarise today's tech news` in Settings, and at eight each assistant is asked in a background tab. The answers wait on your New Tab page as cards, with a link to carry on the conversation.

### Work, home, laptop: one browser

![Settings, Sync page: Google Drive and OneDrive folders offered for sync, with switches for bookmarks, history, workspaces and open tabs, and settings](docs/sync.webp)

Workspaces keep separate sets of tabs, each with its own Essentials, and sync carries all of it to your other PCs through the cloud drive you already use. Hydrogen has no account and no server. It writes an encrypted "Hydrogen Sync" folder into Google Drive, OneDrive, Proton Drive, Dropbox or iCloud Drive, and the drive only stores what it can't read.

## Features

### Sidebar and tabs

![The vertical tab list with an automatic "Github" group of three GitHub tabs](docs/tabs.webp)

- A vertical tab sidebar with Chromium's tab groups, split view and drag and drop. Middle-click the empty strip for a new tab.
- Essentials, the site tiles described above.
- A pinned list of tabs that survive restarts and are never closed automatically, with a button to go back to the pinned page.
- Automatic tab groups by site, coloured after their favicons, plus your own rules (`Work: github.com/myorg, jira.example.com, title:stand*up`).
- Optional tab cleanup: a slider closes tabs you haven't used for anywhere from an hour to 7 days. Pinned, playing and unsaved tabs stay open, and use on any of your synced PCs counts.
- Hovering over an unloaded tab starts loading it before you click.
- Closing the last tab asks first, or goes back to your last used pinned tab.

### Workspaces

![A workspace's menu: Rename, Emoji, Sync Essentials, Sync pinned tabs, and Remove "Work", keeping its tabs](docs/workspace-menu.webp)

- Workspaces sit at the bottom of the sidebar, each with an emoji and its own tabs and Essentials. Alt+1 to Alt+9 switch between them.
- Tabs of a hidden workspace are frozen unless they play sound, and the whole workspace unloads after a time you set. When memory runs short, the workspace you left longest ago unloads first, never one you left less than 2 minutes ago.
- Tab groups come back with their names and colours when you switch.
- Each workspace's menu chooses whether its Essentials and pinned tabs sync.

### Sync

- Bookmarks, history, workspaces with their tabs and groups, and Hydrogen's and the browser's settings sync through a cloud drive folder. You can leave any of them out.
- Everything is encrypted with AES-256-GCM, using a key from a password, a PIN or a security key or passkey (WebAuthn PRF).
- The computer that changed something last wins. The others open its tabs (unloaded) and close the ones it closed.
- The Sync page finds the drive folders on your PC, with each service's logo.

### Command bar and assistants

- Ctrl+T opens a floating command bar over the page: addresses, search, open tabs, history and browser commands in one box.
- `claude, ...` and the other assistant keywords work in the command bar and the address bar, as described above.
- Daily answers from one or more assistants, as cards on the New Tab page.

### New Tab page

- Glass tiles over slowly moving lights, in light and dark: clock and search, assistants, shortcuts, weather with an 8-day forecast, a Tasks tile with a quick note, and your daily answers.
- The Tasks tile shows a task list from Obsidian, Todoist, Notion or Google Tasks and syncs it every 5 minutes while it's on screen.
- The search box stays pinned at the top while the page scrolls, and the greeting follows the time, the day, the weather and what's open.
- The pencil button lets you move, resize or hide any tile. Backgrounds can be your own pictures, a folder or a web address, as a slideshow.

### Look and feel

- The window frame tints itself after the site's theme colour or favicon, cross-fades when you switch tabs and keeps text readable.
- Palettes: Hydrogen's own, your Windows accent colour, your wallpaper, or three colours of your choice (also picked from an image).
- Windows 11 acrylic glass behind the frame, which follows Windows' transparency, contrast and reduced-motion settings.
- On slow PCs (2 cores or fewer, 4 GB or less, or no graphics acceleration) the browser's own animations are skipped.

### Also included

- uBlock Origin, in its full Manifest V2 version, kept working by Helium.
- Technical windows (Ctrl+Shift+Y): each window gets its own off-the-record profile, so cookies and sign-ins stay separate and are forgotten on close, while visits still reach your normal history. That gives you one Microsoft login per window, and password saving is off there.
- A Security key panel lists the one-time codes on a YubiKey or similar OATH key and fills one into the page with a click. It opens by itself when a code field gets focus.
- Automatic picture-in-picture when you switch away from a playing video, Essentials included.
- After a crash, your last session comes back without a "Restore pages?" bubble.
- Report a bug from Settings: it opens a short GitHub form with your version and system details filled in.
- Ctrl+Shift+C copies the page address.
- Crash reports stay on your PC.

## Download and install

1. Download the installer from [hydrogen.surf](https://hydrogen.surf), or `hydrogen_<version>_x64-mini-installer.exe` from the [latest release](https://github.com/realCmdData/hydrogen/releases/latest).
2. Run it. It installs for your Windows user only, without administrator rights, and starts Hydrogen when it's done. If the per-user install fails, the installer runs again as administrator and installs for all users.

Notes:
- Hydrogen needs Windows 11, 64-bit (x64). The glass effect needs 22H2 or later with "Transparency effects" on.
- Releases are unsigned while code signing is being set up (see [Code signing policy](#code-signing-policy)), so Windows SmartScreen may ask you to confirm ("More info" → "Run anyway"). Updates are checked against Hydrogen's own signing key.
- Current releases are development builds, so the download (about 550 MB) and the install (about 1.3 GB) are larger than an optimized build would be.
- Hydrogen's own interface text (the New Tab page and Hydrogen's settings) is English only for now.

## Automatic updates

Hydrogen checks this repository's [GitHub releases](https://github.com/realCmdData/hydrogen/releases) once an hour. A new version downloads in the background, is checked against Hydrogen's Ed25519 signing key and installs itself; a small pop-up then offers to relaunch. You can turn updates off in Settings ("Check for updates").

Releases before `0.22.5.6` have no updater: install `0.22.5.6` or later once by hand.

## Performance

Arc and Dia users often report high CPU, heat and lag on heavy web apps. Hydrogen draws its interface with Chromium's own native code, and a benchmark ([`scripts/uitest/bench.mjs`](scripts/uitest/bench.mjs)) runs with every regression test, so a slowdown fails the tests.

Development build on a Ryzen 9 9900X3D, 10 tabs of a 2,000-row page:

| Measure | Result |
|---|---|
| Start-up to first window paint | 497 ms |
| Start-up to first page content | 557 ms |
| Tab switch, until the frame shows | 15 ms |
| CPU while idle, all processes | 0.3 to 0.9% of one core |
| Memory, 10 tabs | about 1.1 GB |

Hydrogen also turns off Chromium's stack-sampling profiler, which non-Google builds otherwise run in the background for usage metrics that are never sent. Memory Saver and tab freezing are on by default, and the bundled uBlock Origin no longer holds a new site's page request until its own DNS lookup finishes.

## Privacy

- Built on ungoogled-chromium, so Google's background services, field trials and usage reporting are gone. You can't sign in to the browser with a Google account, but you can sign in to Google's websites as usual.
- No telemetry, and crash reports stay on your PC.
- Sync goes through a folder on your own cloud drive, encrypted before it leaves the browser. There is no Hydrogen account or server.
- imput's optional Helium services (filter list updates and an extension download proxy) are used only if you accept them during setup.
- The updater contacts github.com once an hour. The AI assistants, the weather (Open-Meteo) and your task apps are contacted only when you turn them on or use them.

The full policy is at [hydrogen.surf/privacy.html](https://hydrogen.surf/privacy.html).

## Code signing policy

Free code signing provided by SignPath.io, certificate by SignPath Foundation.

### Team roles

- Committers and reviewers: [@realCmdData](https://github.com/realCmdData). All changes are developed in this public GitHub repository, checked by the repository's patch-series lint and UI regression tests, and built from source in public GitHub Actions workflows.
- Approvers: [@realCmdData](https://github.com/realCmdData). Release signing requests require explicit manual approval in SignPath and are approved only for tagged release builds produced by this repository's GitHub Actions pipeline.

### Privacy policy

Hydrogen does not collect, store, or transmit personal data, usage analytics, or telemetry. Crash reports stay locally on your device and are never uploaded. Network connections are made only to websites you visit, to GitHub Releases for optional automatic update checks (which can be turned off in Settings), and to optional features only when you enable or invoke them (Helium services during setup, Open-Meteo weather on the New Tab page, task services such as Google Tasks if connected, and AI assistant websites when you ask a question).

## FAQ

**Is Hydrogen an Arc alternative for Windows?**
It brings Arc's sidebar ideas to a Chromium browser on Windows: vertical tabs, pinned site tiles, workspaces, a command bar and cleanup of old tabs. It has no folders or tab archive. [hydrogen.surf](https://hydrogen.surf/#compare) compares it with Arc, Dia, Helium, Firefox and Brave.

**Is it based on Chrome?**
It is based on Chromium, the open-source project behind Chrome, by way of ungoogled-chromium and Helium. Extensions from the Chrome Web Store work.

**Does it block ads?**
Yes. uBlock Origin is built in, in its full Manifest V2 version.

**Does it play Netflix and other DRM video?**
No. Hydrogen ships without Widevine DRM, so protected streaming services don't play.

**Is there a macOS or Linux version?**
No, Windows only. Helium itself runs on [macOS and Linux](https://github.com/imputnet/helium).

**Is it free?**
Yes, free and open source under the GPL-3.0 license.

## Building from source

Hydrogen builds on Windows 11. You need Visual Studio, Python 3.14, 7-Zip and quilt (`q`), listed in [`.config/configuration.winget`](.config/configuration.winget), and Node 22+ with Pillow for the tests. Put the checkout on a [Dev Drive](https://learn.microsoft.com/en-us/windows/dev-drive/), at a path without spaces. A first development build takes about two and a half hours on a 12-core PC.

```powershell
git clone --recurse-submodules https://github.com/realCmdData/hydrogen.git
cd hydrogen
. .\dev.ps1
he setup          # downloads Chromium's source and applies all patches
he build          # development build; `he build mini_installer` also makes the installer
he run
```

For a release build, run `python build.py` and then `python package.py`; the installers and a ZIP end up in `build`.

- Hydrogen's changes are in [`patches/hydrogen/`](patches/hydrogen), listed at the end of [`patches/series`](patches/series), with its own code in `chrome/browser/hydrogen/`. Edit them with `q` in `build\src` (see ungoogled-chromium's [developing guide](https://github.com/ungoogled-software/ungoogled-chromium/blob/master/docs/developing.md#updating-patches)), and run `he unmerge` before committing.
- Google Tasks needs an OAuth client. `scripts/gn.py` reads it from `~/.hydrogen/google_oauth.json`; without that file the build has no Google Tasks.
- Tests: `python scripts/test_color_math.py`, and `sh scripts/uitest/regress.sh` in Git Bash for the behaviour tests and the benchmark (about an hour; it opens browser windows).
- Plan and design notes are in [`PLAN.md`](PLAN.md).

## Credits and license

Hydrogen stands on [Helium](https://github.com/imputnet/helium) and [helium-windows](https://github.com/imputnet/helium-windows) by imput, on [ungoogled-chromium](https://github.com/ungoogled-software/ungoogled-chromium) and [ungoogled-chromium-windows](https://github.com/ungoogled-software/ungoogled-chromium-windows), and on [Chromium](https://www.chromium.org/). Assistant logos are from [LobeHub Icons](https://github.com/lobehub/lobe-icons) (MIT).

Code, patches and other content unique to Helium or Hydrogen are licensed under [GPL-3.0](LICENSE). Content imported from other projects keeps its original license; for example, unmodified code from ungoogled-chromium stays under its [BSD 3-Clause license](LICENSE.ungoogled_chromium).
