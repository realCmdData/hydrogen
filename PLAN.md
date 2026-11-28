# Hydrogen — browser plan

A personal, Windows-only Chromium browser: Helium's minimal look, an Arc/Dia-style vertical sidebar, liquid-glass theming.

Status: phase 0 is done. Large parts of phases 1–4 work in the development build (158.0.8127.88) and pass the tests in `scripts/uitest`; section 4 lists what is left. The work up to this date is committed locally on branch `hydrogen-sidebar-pins`; nothing is pushed. Last updated 2026-11-28.

## 1. Base

- **Start from `imputnet/helium-windows`**, release tag `0.22.5.1` (Chromium 158.0.8127.88, `helium-chromium` at `8998435`). It already layers ungoogled-chromium + Helium patches. Releases build with `build.py` → `package.py`; development uses `dev.ps1` (`he setup`, `he build`, `he run`) and the `q` patch tool.
- **Already in Helium, so reuse it:** a WinSparkle auto-updater (`patches/helium/windows/updater/`), an installer (`installer/helium.nsi`), and vertical, compact and zen-mode layouts (`helium/ui/layout/` in `imputnet/helium`).
- **Our changes = one more patch series on top**, with our code in its own folder (`//chrome/browser/hydrogen/`) and as few edits to upstream files as possible. Rebasing onto each Chromium release (every 4 weeks) and shipping security fixes (about weekly) is the biggest ongoing cost.
- **Repo:** `H:\src\hydrogen`, private on GitHub (`realCmdData/hydrogen`); this file's main copy lives there. `upstream` = `imputnet/helium-windows`. Our patches go in `patches/hydrogen/`, listed at the end of `patches/series`. Update by merging an upstream release tag. Don't run `he pull`: it rebases both checkouts onto their `origin/main`.
- **Line endings:** `core.autocrlf` is `false` in the repo and the submodule (patches break otherwise).
- **Patches:** `hydrogen/branding.patch`, then `core.patch` (all new code, in `chrome/browser/hydrogen/`), `surface.patch`, `sidebar.patch`, `pins.patch`, `features.patch` and `settings.patch`, which hold the edits to upstream files, and `badges.patch`. All but the last were written by diffing against the release tarball plus Helium's series, and applying them reproduced the tree byte for byte. To change one, use `q push`/`q pop` to bring it to the top, then `q add`, edit, `q refresh`.
- **Tests:** `python scripts/test_color_math.py` (colour maths) and `sh scripts/uitest/regress.sh` in Git Bash (pins, grouping, auto-close, separate login; about 6 minutes, opens windows). The latter needs Pillow and Node 22+.
- **Build shell:** Python 3.14 must come first on PATH (GN calls `python3`; a `python3.exe` copy sits in the Python 3.14 folder):
  `$env:PATH = "$env:LOCALAPPDATA\Programs\Python\Python314;$env:PATH"; cd H:\src\hydrogen; . .\dev.ps1; he build`
- **Development build:** about 2 h 20 min in total from scratch on this PC (first run with 12 jobs, resumed with 16). `scripts/gn.py` sets `enable_precompiled_headers=false` for dev builds: with it on, every precompiled-header step fails (`missing 'export module' declaration`). `args.gn` is only written by `he setup`.
- **Merged patches:** after `he setup`, `patches/` is in its merged state. Run `he unmerge` before committing patch changes, `he merge` to continue.
- **Branding:** name, data folder (`%LOCALAPPDATA%\Hydrogen`), registry keys and Windows IDs are in `patches/hydrogen/branding.patch`. Artwork is in `resources/hydrogen/` (mark "Orbital 1" from the brand guide), copied after Helium's so it wins. `scripts/branding.py` renames "Helium" to "Hydrogen" in UI strings. The `helium://` scheme stays.
- **Names in a development build:** run `he namesub` before building, and `he nameunsub` before refreshing a patch that touches string files. `he resources` copies artwork; GN doesn't watch the setup page's logo, so after changing it, touch `components/helium_onboarding/index.html`.
- **uBlock Origin:** Helium bundles full uBO (Manifest V2) as a built-in component extension and keeps MV2 support alive in its patches. Hydrogen inherits both for free as long as it tracks Helium.
- **License:** Helium's own patches are GPL-3.0; code imported from ungoogled-chromium stays BSD-3. Private use carries no obligation. If Hydrogen is ever given to anyone else, its source must be published under GPL-3.0.
- **Rust** only where it is self-contained: the tab-grouping rules engine, colour extraction. Chromium builds Rust via `rust_static_library` + `cxx`.

## 2. Look and feel

**Sidebar, top to bottom:**
1. Window controls and a compact URL pill.
2. Essentials tile grid.
3. Pinned tabs.
4. Today's tabs, auto-grouped.
5. New tab and downloads.

No space header, no folders. The page uses the full window height; no toolbar. A compact mode auto-hides the sidebar until you hover the left edge.

**As built (2026-11-28):**
- Defaults: Helium's vertical layout in zen mode with the sidebar pinned.
- `chrome/browser/hydrogen/sidebar_header.cc` adds window controls, back/forward/reload and the URL pill while the toolbar is hidden. The pill opens the address bar. No Windows 11 snap flyout on the maximize button.
- `frame_surface.cc` paints one surface behind all browser chrome: brand neutrals, the cobalt/pink/orange wash and the page tint. It plugs into Helium's "native frame materials" setting (Settings → Appearance), which also turns it off. Pop-ups, web apps, extension themes and high contrast keep their own colours.
- Glass is the Windows acrylic backdrop (Windows 11 22H2+, "Transparency effects" on). Don't extend the DWM frame into the window: DWM then draws its own caption buttons under the glass.
- Not built: the Skia refraction shader and edge highlights.

**UI technology:** native Views/Skia for the sidebar. Chrome's native vertical tabs reached stable in April 2026, and Helium already restyles them and adds a zen mode that reveals the sidebar on hover. Try both in a Helium build before designing, and extend them instead of writing a tab strip. Web UI only for on-demand pages (settings, theme editor).

**Glass:** a Mica/Acrylic window backdrop (`DwmSetWindowAttribute(DWMWA_SYSTEMBACKDROP_TYPE)`), a translucent gradient on top, and a Skia shader (`SkRuntimeEffect`) for refraction and edge highlights on browser UI only. It animates only while something changes, and turns off when Windows "Transparency effects" is off, in battery saver, or with reduced motion.

**Colours that follow the page:**
- Tint sources, in order: page `theme-color` → favicon dominant colour (k-means in Oklab) → page background colour.
- 300 ms cross-fade on tab switch.
- Saturation clamped so it stays soft; text colour picked automatically for readable contrast.

**Palette sources:** Windows accent colour, wallpaper (re-read on change), gradient editor, or an uploaded image. A slider sets how strongly site colours tint the base palette.

**As built:** page tint with the three sources in order, 300 ms cross-fade and a contrast limit (`color_math.cc`, `tint_controller.cc`). Settings have tint strength (Off/Subtle/Medium/Strong, in place of a slider) and a Hydrogen or Windows-accent palette. Wallpaper, gradient editor and image upload are not built.

## 3. Features

### Essentials (Arc-style tiles)

Ordinary pages (amazon.com, gmail.com) pinned as tiles. Arc locks pinned tabs and Favorites to the domain they started on; links to other domains open in a Peek pop-over, or in a new tab with Peek turned off. Hydrogen does the new-tab version.

| What happens inside an Essential | Result |
|---|---|
| Normal browsing, forms, redirects on the same site | Stays in the Essential |
| A same-site link that would open a new tab (`target=_blank`, `window.open`) | Loads in the Essential instead |
| **Ctrl+click or middle-click** | Opens a background tab as usual |
| A link the user clicks to a **different site** | Opens a normal tab; the Essential stays put |
| Server redirects to other sites (login, SSO, checkout) | Stay in the Essential |
| Sign-in pop-ups that need `window.opener` | Real pop-up that closes back into the Essential |

- "Same site" = registrable domain of the page the Essential is showing (`smile.amazon.com` = `amazon.com`).
- Built from two hooks:
  1. In `OpenURLFromTab`/`AddNewContents`, a same-site new-tab open (not Ctrl/middle-click) becomes a current-tab navigation.
  2. A `NavigationThrottle` cancels a user-clicked cross-site navigation and opens it as a new tab. Redirects without a user click pass through.
- Clicking the tile shows it; clicking again while it's showing returns to its home URL. A marker shows when it has drifted from home.
- Never auto-closed; Chromium may unload it under memory pressure.
- Badges from titles like "(3) …" and from the web Badging API.
- **Separate login (toggle per Essential):** its own cookie/storage partition inside the same profile, the same mechanism Isolated Web Apps use (`SiteInstance::CreateForFixedStoragePartition`). Tabs that split off to another site use the normal logins.
  - **Risk, test in phase 0:** check that uBO and other extensions still apply inside that partition. Fallback is a hidden profile per Essential, which is harder because one window's tab list holds one profile.

**As built:** Essentials are Helium's persistent pinned tabs, which already show as tiles, sync across windows, hibernate on close and split cross-site clicks into new tabs. Hydrogen changed "same site" from origin to registrable domain of the page shown, loads same-site new-tab opens in the tile (not forms, pop-ups, Ctrl or middle clicks), returns home on a second click, and marks a drifted tile with a dot. A count at the start of the title, as in "(3) Inbox", shows as a badge on the tile (`title_badge.h`). Not built: badges from the web Badging API and the separate-login toggle.

**Separate login, phase 0 result:** it works. In a fixed storage partition, uBlock Origin, content scripts and declarativeNetRequest all apply, logins stay apart, hold across sites and survive a restart; no hidden profile is needed. `--hydrogen-separate-login=<url>` opens such a tab for testing. Left for the toggle: save the partition name with the pin so that session restore and hibernation recreate it. The web app storage cleanup is told to keep these partitions.

### Pinned tabs
Normal tabs that are never auto-closed and survive restarts. They can navigate anywhere, with a "back to pinned page" button.

**Not built:** there is one kind of pin (the Essential above). A second, list-style tier would need a new tab collection.

### Auto-grouping (Rust rules engine)
- Ordered rules, first match wins. Match fields: registrable domain, subdomain, path prefix, title pattern, favicon fingerprint, opener tab.
- Default: group by domain once there are 3+ tabs. Names and colours from site name and favicon.
- Tabs you moved by hand are never regrouped.

**As built:** the default rule only, in C++ (`tab_housekeeper.cc`), on by default with a setting. The Rust rules engine and custom rules are not built. Chromium saves every group, so emptied auto groups stay in its saved-groups list.

### Auto-close
1. Unload after N minutes inactive: Chromium's Memory Saver, tuned.
2. Close after 12 h / 24 h / 7 days / never. History and Ctrl+Shift+T cover recovery; no archive.

Never auto-closed: pinned tabs, Essentials, tabs playing audio or in picture-in-picture, active downloads/uploads, unsaved form input, camera/mic/screen share, DevTools open.

**As built:** off ("Never") until chosen in Settings → Appearance → Behavior. It follows Memory Saver's protection rules plus the list above, and leaves split tabs alone. Uploads started by a script in a loaded page are not detected.

### Smart preloading
- Typing: Chromium already prerenders the top address-bar suggestion. Tune it.
- Hover: prefetch same-site links after about 150 ms, built on speculation rules.
- Budget: 1 prerender, about 5 prefetches. Off in battery saver and on metered connections.
- Hovering an unloaded tab in the sidebar starts reloading it.

### Command bar (Ctrl+T)
Floating glass box over the page. Searches URLs, open tabs, history and commands, and takes AI prompts. Built on Chromium's address-bar engine; only the floating view is new.

### AI from the command bar
- `claude, question`: a small patch lets search keywords trigger on a comma as well as a space. Providers and aliases are configurable.
- **Enter** = your default destination, **Alt+Enter** = the other one (Alt+Enter already means "new tab" in Chromium). Destinations: right-hand side panel, or a full tab. If the AI site is an Essential, full tab opens it in the tile.
- Prompt filled via URL parameter where supported (`claude.ai/new?q=`, `chatgpt.com/?q=`, `copilot.microsoft.com/?q=`). Gemini needs a small script that fills its text box; keep its selectors in a config file that can be updated without a release.
- Uses your normal web logins; no API keys.

**As built:** `claude`, `chatgpt` and `copilot` are added once as site searches, and a comma triggers any search keyword. Not built: Gemini script (Chromium has its own `@gemini`), the side panel destination and Alt+Enter.

### Split view
Upstream since Chrome 145. Style it only.

### Auto picture-in-picture
Upstream: site-initiated since Chrome 134, browser-initiated for any video since Chrome 142 behind `#browser-initiated-automatic-picture-in-picture`. Turn that flag on by default in Hydrogen; nothing to build.

**As built:** the feature is enabled in `chrome_browser_field_trials.cc`. Not tried with a real video.

### Copy URL (Ctrl+Shift+C)
Page focused → copy URL and show a "Copied" toast. DevTools focused → its usual element picker.

**Helium already has this shortcut** (a setting, on by default). Copying checked 2026-11-28; the toast was not looked at.

### Installer, updates, crash reports
- **Installer:** Helium's, rebranded: Chromium's `mini_installer`/`setup.exe` (handles in-use updates, shortcuts, default-browser setup) plus the NSIS wrapper.
- **Updater:** Helium's WinSparkle integration, pointed at our GitHub Releases and signed with our own Ed25519 key (`enable_winsparkle`, `winsparkle_ed_key`; off in a default build). Check every 5 h, "Update ready, restart" in the sidebar, prereleases = beta channel.
  - The repo stays private, so the updater needs a fine-grained read-only GitHub token for that one repo, stored in Windows Credential Manager.
  - Open, check in phase 5: sending that token with the feed and download requests, and how to update unsigned builds. The build script only enables the updater when both the key and a code-signing organisation (`winsparkle_authenticode_org`) are set.
- **Code signing:** optional while it's personal. Expect a SmartScreen prompt on first install; the Ed25519 check still protects updates.
- **Crash reports:** Crashpad with uploading off; dumps stay local and are listed at `chrome://crashes`. Checked 2026-11-28 with a crashed tab: one local dump, shown as "Not yet uploaded"; the only outside request was the Google Drive extension check above. The page's "Send now" button would upload.
- **Not yet renamed:** installer archive names (`helium.7z`, `Helium-bin`), the installer log, `installer/helium.nsi` and the WinSparkle app name. Do these in phase 5.
- **Build machine:** the development PC (Ryzen 9 9900X3D, 12 cores, 31 GB RAM), source on a 200 GB Dev Drive (`G:\devdrive.vhdx`). Below the 64 GB Chromium suggests for fast builds. Start with a development build (`he build`); release builds set `is_official_build=true` and are the memory-heavy case, not yet tried here. The checkout path must not contain spaces.

### Network services (checked 2026-11-27, fresh profiles, a few minutes each)

| When | Contacted |
|---|---|
| First start, before the setup page is accepted | `clients2.google.com`: extension update check for "Application Launcher for Drive", which Google Drive registers in the Windows registry for Chrome. Helium services are off (requests go to a dummy host). |
| Services accepted (set through preferences) | Also `services.helium.imput.net`: `bangs.json` and uBlock Origin filter lists. |

Referenced in patches but not seen in these runs: Helium's extension, component and spellcheck download proxy (same host), `push.helium.computer` (web push), `updates.helium.computer` (updater, off) and `crash.helium.computer` (upload, off). Open: keep using imput's services, and whether to ignore extensions registered for Chrome.

## 4. Roadmap (rough, one developer)

| Phase | Scope | Estimate |
|---|---|---|
| 0 | Done. | 3–4 weeks |
| 1 | Done: sidebar header, URL pill, glass window. Left: refraction shader, snap flyout. | 4–7 weeks |
| 2 | Done: page tint, accent palette, settings. Left: wallpaper, gradient editor, image palette. | 3–4 weeks |
| 3 | Done: Essentials behaviour, title badges, auto-grouping by site, auto-close. Left: separate-login toggle, second pin tier, rules engine. | 5–7 weeks |
| 4 | Done: AI keywords, auto-PiP flag. Copy URL comes with Helium. Left: command bar, AI side panel, preloading, check split view. | 3–4 weeks |
| 5 | Done: local crash reports. Not started: installer and updater wiring. | 1–2 weeks |
| Later | Sync (for example self-hosting Brave's open-source `go-sync`) | — |
| Ongoing | Rebase on each Helium/Chromium release, ship security fixes | about 2–4 days a month |

## 5. Decisions log

- Base: ungoogled-chromium + Helium patches via helium-windows, uBO included.
- Windows only. Personal use only for now.
- No Spaces, no folders, no archive, no DRM/Widevine.
- Essentials: same-site spawns stay in the tile; Ctrl/middle-click still open background tabs; cross-site clicks split to a new tab.
- Separate-login Essentials are a per-tile toggle; split-off tabs use normal logins.
- AI destination: Enter = default, Alt+Enter = the other.
- Sync: later. Crash reports: local only.
- 2026-11-26: reuse Helium's updater and installer instead of a Rust updater and WiX MSI.
- 2026-11-26: private GitHub repo `hydrogen`; build on this PC, Dev Drive on G:.
- 2026-11-27: icon is "Orbital 1", the brand guide's default. The Dev Drive came back as `H:` after a restart.
- 2026-11-28: Essentials build on Helium's persistent pins. Separate logins use storage partitions.
- 2026-11-28 (chosen while building, change if wanted): acrylic rather than Mica; auto-close starts at "Never"; auto-grouping starts on; Windows caption glyphs, not the brand mock-up's coloured dots.

## Sources

- Arc pinned tabs and Peek: https://allthings.how/how-do-pinned-tabs-work-in-arc-browser/, https://resources.arc.net/hc/en-us/articles/19335302900887-Peek-Preview-Sites-From-Pinned-Tabs
- Helium license and repo: https://github.com/imputnet/helium
- Helium uBO: https://www.mintlify.com/imputnet/helium/features/ublock-origin
- helium-windows: https://github.com/imputnet/helium-windows
- Auto-PiP: https://developer.chrome.com/blog/automatic-picture-in-picture-media-playback, https://developer.chrome.com/blog/automatic-picture-in-picture-initiated-by-the-browser
- Split view: https://developer.chrome.com/blog/split-view-api-extensions
- Vertical tabs: https://blog.google/products-and-platforms/products/chrome/new-chrome-productivity-features/
