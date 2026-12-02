<p align="center">
  <img src="resources/hydrogen/app_icon.png" width="96" height="96" alt="Hydrogen browser logo">
</p>

<h1 align="center">Hydrogen Browser</h1>

<p align="center">
  <b>A fast, private, Chromium-based web browser for Windows with vertical tabs, Arc-style pinned tiles and AI assistants built into the address bar.</b>
</p>

<p align="center">
  <a href="https://github.com/realCmdData/hydrogen/releases/latest"><img src="https://img.shields.io/github/v/release/realCmdData/hydrogen?label=download&color=06B6D4" alt="Latest release"></a>
  <img src="https://img.shields.io/badge/platform-Windows%2011%20x64-1E3A8A" alt="Windows 11 x64">
  <img src="https://img.shields.io/badge/engine-Chromium%20158-1E3A8A" alt="Chromium 158">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-1E3A8A" alt="GPL-3.0 license"></a>
</p>

![Hydrogen browser on Windows: vertical tab sidebar, home screen with clock, command box and AI assistant buttons](docs/screenshot.png)

Hydrogen is a desktop web browser for Windows built on [Helium](https://github.com/imputnet/helium) and [ungoogled-chromium](https://github.com/ungoogled-software/ungoogled-chromium). It keeps Chromium's speed and site compatibility, removes Google's background services, ships uBlock Origin, and adds the sidebar workflow people liked in the Arc browser: a vertical tab sidebar, pinned site tiles, automatic tab grouping and a floating command bar. The interface is native Chromium code (Views and Skia), not a web or Swift UI layer on top, so it stays light on CPU and memory.

> Hydrogen is an independent open-source project. It is not affiliated with The Browser Company (Arc, Dia), Google or imput.

## Contents

- [Features](#features)
- [Download and install](#download-and-install)
- [Automatic updates](#automatic-updates)
- [Performance](#performance)
- [Privacy](#privacy)
- [FAQ](#faq)
- [Building from source](#building-from-source)
- [Credits and license](#credits-and-license)

## Features

### Vertical tabs and the sidebar
- **Vertical tab sidebar** on the left, with Chromium's tab groups, split view and drag and drop.
- **Essentials:** sites pinned as tiles at the top of the sidebar (mail, calendar, chat). A tile stays on its own site: links to other sites open in a normal tab, sign-in redirects (Google, Microsoft, Apple, Okta and others) come back to the tile, and a second click returns it to its home page. Tiles can be 1×1, 2×2 or 3×3, and show unread counts from the page title or the web Badging API.
- **Separate logins per tile:** give an Essential its own cookies and storage, for example for a second work account, without a second profile.
- **Pinned list:** tabs that survive restarts and are never closed automatically, with a "back to pinned page" button.
- **Automatic tab grouping** by site, plus your own rules (`Work: github.com/myorg, jira.example.com, title:stand*up`).
- **Automatic tab cleanup:** close tabs you haven't used for 12 hours, a day or a week (off until you choose). Pinned, playing and unsaved tabs are never closed.
- **Hover to wake:** resting the pointer on an unloaded tab loads it before you click.

### Command bar and AI assistants
- **Ctrl+T opens a floating command bar** over the page: addresses, search, open tabs, history and browser commands in one box.
- **Ask an AI assistant from the address bar:** type `claude, your question` (or `chatgpt,`, `gemini,`, `perplexity,`, `copilot,`, `grok,`, `mistral,`, `deepseek,`). The assistant opens with your own web login (no API keys) and the question is sent for you. Alt+Enter opens the answer beside the page in split view.
- **Daily answers:** schedule questions such as `08:00 claude, summarise today's tech news` and read the answers on the New Tab page.

### Look and feel
- **Colours that follow the page:** the window frame tints itself after the site's theme colour or favicon, with a smooth cross-fade on tab switch and readable contrast.
- **Palettes:** Hydrogen's own, your Windows accent colour, your wallpaper, or three colours of your choice (also taken from an image).
- **Windows 11 glass** (acrylic) behind the browser frame, which follows Windows' transparency, contrast and reduced-motion settings.
- **Home screen:** clock, greeting, search box, assistant buttons, shortcuts, optional weather, and your own background picture.

### Also included
- **uBlock Origin** ad and tracker blocker, built in (the full Manifest V2 version, kept working by Helium).
- **Automatic picture-in-picture** when you switch away from a playing video.
- **Ctrl+Shift+C** copies the page address.
- **Local crash reports** only; nothing is uploaded.

## Download and install

1. Download `hydrogen_<version>_x64-mini-installer.exe` from the [latest release](https://github.com/realCmdData/hydrogen/releases/latest).
2. Run it. It installs for your Windows user only (no administrator rights) and starts Hydrogen when it's done.

Notes:
- **Windows 11, 64-bit (x64).** The glass effect needs Windows 11 22H2 or later with "Transparency effects" on.
- **The installer is not code-signed**, so Windows SmartScreen may ask you to confirm ("More info" → "Run anyway"). Updates are verified with Hydrogen's own signing key (see below).
- Current releases are development builds, so the download (about 550 MB) and the install (about 1.3 GB) are larger than an optimized release build would be.
- The new interface text (home screen, Hydrogen's settings) is English only for now.

## Automatic updates

Hydrogen checks this repository's [GitHub releases](https://github.com/realCmdData/hydrogen/releases) once an hour. A new version downloads in the background, is checked against Hydrogen's Ed25519 signing key, and installs itself; restart the browser to finish. You can turn this off in Settings ("Check for updates").

Releases before `0.22.5.6` have no updater: install `0.22.5.6` or later once by hand.

## Performance

Arc and Dia users often report high CPU, heat and lag on heavy web apps. Hydrogen draws its interface with Chromium's own native code, and a benchmark ([`scripts/uitest/bench.mjs`](scripts/uitest/bench.mjs)) runs with every regression test, so a slowdown fails the tests.

Development build on a Ryzen 9 9900X3D, 10 tabs of a 2,000-row page:

| Measure | Result |
|---|---|
| Start-up to first window paint | 497 ms |
| Start-up to first page content | 557 ms |
| Tab switch, until the frame shows | 15 ms |
| CPU while idle, all processes | 0.3–0.9% of one core |
| Memory, 10 tabs | about 1.1 GB |

Hydrogen also turns off Chromium's stack-sampling profiler, which non-Google builds of Chromium otherwise run in the background for usage metrics that are never sent. Memory Saver and tab freezing are on by default.

## Privacy

- Built on ungoogled-chromium: Google's background services, field trials and usage reporting are removed. There is no Google account sign-in to the browser itself, but you can sign in to Google websites as usual.
- No telemetry, and crash reports stay on your PC.
- imput's optional Helium services (filter list updates and an extension download proxy) are only used if you accept them during setup.
- The updater contacts github.com once an hour. The AI assistants, and the weather (Open-Meteo, only if you turn it on), are contacted only when you use them.

## FAQ

**Is Hydrogen an Arc browser alternative for Windows?**
It brings Arc's sidebar ideas (vertical tabs, pinned site tiles, a command bar, cleanup of old tabs) to a Chromium browser on Windows. It has no Spaces, folders or tab archive.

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

- **Patches:** Hydrogen's changes are in [`patches/hydrogen/`](patches/hydrogen), listed at the end of [`patches/series`](patches/series), with its own code in `chrome/browser/hydrogen/`. Edit them with `q` in `build\src` (see ungoogled-chromium's [developing guide](https://github.com/ungoogled-software/ungoogled-chromium/blob/master/docs/developing.md#updating-patches)), and run `he unmerge` before committing.
- **Tests:** `python scripts/test_color_math.py`, and `sh scripts/uitest/regress.sh` in Git Bash for the behaviour tests and the benchmark (about an hour; opens browser windows).
- **Plan and design notes:** [`PLAN.md`](PLAN.md).

## Credits and license

Hydrogen stands on [Helium](https://github.com/imputnet/helium) and [helium-windows](https://github.com/imputnet/helium-windows) by imput, on [ungoogled-chromium](https://github.com/ungoogled-software/ungoogled-chromium) and [ungoogled-chromium-windows](https://github.com/ungoogled-software/ungoogled-chromium-windows), and on [Chromium](https://www.chromium.org/). Assistant logos are from [LobeHub Icons](https://github.com/lobehub/lobe-icons) (MIT).

Code, patches and other content unique to Helium or Hydrogen are licensed under [GPL-3.0](LICENSE). Content imported from other projects keeps its original license; for example, unmodified code from ungoogled-chromium stays under its [BSD 3-Clause license](LICENSE.ungoogled_chromium).
