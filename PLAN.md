# Hydrogen — browser plan

A personal, Windows-only Chromium browser: Helium's minimal look, an Arc/Dia-style vertical sidebar, liquid-glass theming.

Status: phase 0 is done. Large parts of phases 1–4 work in the development build (158.0.8127.88) and pass the tests in `scripts/uitest`; section 4 lists what is left. All patches up to `steady.patch` are committed on branch `hydrogen-sidebar-pins` and pushed to `origin` (2026-12-02), and that development build's mini installer is on GitHub as the prerelease `hydrogen-0.22.5.1-5` (earlier: `-1` with `polish.patch`, `-2` with `cryo.patch`, `-3` with `sweep.patch`, `-4` with `craft.patch`). Last updated 2026-12-02. `steady.patch` (2026-12-02) passed the full regression; see its section. The last full regression ran with `steady.patch` (2026-12-02). Not yet installed on the PC: see "Installer, updates, crash reports".

## 1. Base

- **Start from `imputnet/helium-windows`**, release tag `0.22.5.1` (Chromium 158.0.8127.88, `helium-chromium` at `8998435`). It already layers ungoogled-chromium + Helium patches. Releases build with `build.py` → `package.py`; development uses `dev.ps1` (`he setup`, `he build`, `he run`) and the `q` patch tool.
- **Already in Helium, so reuse it:** a WinSparkle auto-updater (`patches/helium/windows/updater/`), an installer (here `installer/hydrogen.nsi`), and vertical, compact and zen-mode layouts (`helium/ui/layout/` in `imputnet/helium`).
- **Our changes = one more patch series on top**, with our code in its own folder (`//chrome/browser/hydrogen/`) and as few edits to upstream files as possible. Rebasing onto each Chromium release (every 4 weeks) and shipping security fixes (about weekly) is the biggest ongoing cost.
- **Repo:** `H:\src\hydrogen`, private on GitHub (`realCmdData/hydrogen`); this file's main copy lives there. `upstream` = `imputnet/helium-windows`. Our patches go in `patches/hydrogen/`, listed at the end of `patches/series`. Update by merging an upstream release tag. Don't run `he pull`: it rebases both checkouts onto their `origin/main`. On 2026-11-29 `0.22.5.1` was still the newest upstream release.
- **Line endings:** `core.autocrlf` is `false` in the repo and the submodule (patches break otherwise).
- **Patches:** `hydrogen/branding.patch`, then `core.patch` (all new code, in `chrome/browser/hydrogen/`), `surface.patch`, `sidebar.patch`, `pins.patch`, `features.patch` and `settings.patch`, which hold the edits to upstream files, then `badges.patch`, `logins.patch`, `commandbar.patch`, `palettes.patch`, `installer.patch`, `logindata.patch`, `snapflyout.patch`, `webbadge.patch`, `pinlist.patch`, `grouprules.patch` and `accessibility.patch`, one per later feature, and `barmotion.patch`, `pinlistdrag.patch`, `loginsettings.patch` and `logingroups.patch`, later fixes, and `redesign.patch` (see "New tab page, setup and toolbar"), then `toolbar.patch`, `home.patch` and `polish.patch`, then `refine.patch` (fixes), `cryo.patch` (Subzero Cherenkov colours) and `sweep.patch` (fixes from the user's list of 2026-12-01), then `craft.patch` (Google sign-in, Settings in the setup pages' style, the installer window), then `steady.patch` (Google's third-party cookies, typing right after a new tab, loading unloaded tabs on hover, tile size from the menu, link drops on the pinned list). The patches up to `settings.patch` were written by diffing against the release tarball plus Helium's series, and applying them reproduced the tree byte for byte. To change one, use `q push`/`q pop` to bring it to the top, then `q add`, edit, `q refresh`.
- **Tests:** `python scripts/test_color_math.py` (colour maths) and `sh scripts/uitest/regress.sh` in Git Bash (pins, the pinned list, grouping and its rules, auto-close, separate logins and their data, also in Settings, site information and saved tab groups, command bar and its motion, the New Tab page, badges, palettes, accessibility; about 50 minutes, opens windows). The latter needs Pillow and Node 22+.
- **Test browsers and the Windows account:** on every new profile Chromium signs in to the Windows account with an empty password to see whether it has one. Each try is a failed sign-in, and Windows locks the account after 10 in 10 minutes; the tests did that on 2026-11-28. `scripts/uitest/win.py` now stores the answer in each new test profile, stops if a profile ran the check anyway, and the regression ends with that check. Launch test browsers only through it. The browser itself is unchanged: a profile you create asks once, and again after a password change.
- **Build shell:** Python 3.14 must come first on PATH (GN calls `python3`; a `python3.exe` copy sits in the Python 3.14 folder):
  `$env:PATH = "$env:LOCALAPPDATA\Programs\Python\Python314;$env:PATH"; cd H:\src\hydrogen; . .\dev.ps1; he build`
- **Development build:** about 2 h 20 min in total from scratch on this PC (first run with 12 jobs, resumed with 16). `scripts/gn.py` sets `enable_precompiled_headers=false` for dev builds: with it on, every precompiled-header step fails (`missing 'export module' declaration`). `args.gn` is only written by `he setup`.
- **Merged patches:** after `he setup`, `patches/` is in its merged state. Run `he unmerge` before committing patch changes, `he merge` to continue.
- **Branding:** name, data folder (`%LOCALAPPDATA%\Hydrogen`), registry keys and Windows IDs are in `patches/hydrogen/branding.patch`. Artwork is in `resources/hydrogen/`, copied after Helium's so it wins. **Since 2026-11-30 it is the transparent "Orbital 1" in the "Subzero Cherenkov" palette** (Abyssal Navy `#1E3A8A`, Arc Cyan `#06B6D4`, Glacial Ice `#E0F2FE`) of `hydrogen_browser_cryo_balmer_hybrids_launch_animation_subzero_cherenkov.html` (kept outside the repo, in the Desktop folder). To redraw: start a browser with `python scripts/uitest/win.py start art '{}' about:blank`, then `node scripts/brand/render_mark.mjs <guide.html> <port> <dir>` (the guide's own `buildVolumetricSVG`, each PNG size drawn from the vector by the browser) and `python scripts/brand/compose_art.py <dir>` (icon, favicons, `app.ico` with 15 sizes, the mark inside the wordmarks and the file icon, the coloured vector icon's part colours), then `he resources` and touch `components/helium_onboarding/index.html`. The UI colours follow in `cryo.patch`: frame washes and dark surface `#10131C` (`frame_surface.cc`), the showing tab's gradient, command bar rows, New Tab page wash and accent (navy in light, cyan in dark), setup pages, and the "Your colours" default. The setup page's feature preview keeps three varied site colours on purpose. Before that, from 2026-11-29, it was the transparent "Orbital 1" of `hydrogen_browser_brand_color_design_guide_transparent.html` (guide v1.1, kept outside the repo), rendered with the guide's own code: the Windows icon (`app.ico`, 15 sizes from 16 to 256 px, each drawn from the vector; also the installer's and `setup.exe`'s), product logos and wordmarks, favicons, the setup page logo, the file-type icon and the vector icon in colour (flat colours per part: vector icons have no gradients). One-colour icons follow the new shapes; `product_logo_22_mono.png`, `app_list.ico` and the incognito icon are unchanged. `scripts/branding.py` renames "Helium" to "Hydrogen" in UI strings. The `helium://` scheme stays.
- **Names in a development build:** run `he namesub` before building, and `he nameunsub` before refreshing a patch that touches string files. `he resources` copies artwork; GN doesn't watch the setup page's logo, so after changing it, touch `components/helium_onboarding/index.html`.
- **uBlock Origin:** Helium bundles full uBO (Manifest V2) as a built-in component extension and keeps MV2 support alive in its patches. Hydrogen inherits both for free as long as it tracks Helium.
- **License:** Helium's own patches are GPL-3.0; code imported from ungoogled-chromium stays BSD-3. Private use carries no obligation. If Hydrogen is ever given to anyone else, its source must be published under GPL-3.0.
- **Rust** only where it is self-contained (Chromium builds it via `rust_static_library` + `cxx`). So far none: colour extraction and the grouping rules are C++.

## 2. Look and feel

**Sidebar, top to bottom:**
1. Essentials tile grid.
2. Pinned tabs.
3. Today's tabs, auto-grouped.
4. New tab and downloads.

No space header, no folders. The toolbar (address, navigation, extensions, window buttons) always shows above the page. Until 2026-11-29 the plan was no toolbar, with zen and compact modes; that was dropped because it kept showing two sets of buttons.

**As built (2026-11-28):**
- Defaults: Helium's vertical layout. Zen mode is off for every profile (`redesign.patch`).
- `frame_surface.cc` paints one surface behind all browser chrome: brand neutrals, the cobalt/pink/orange wash and the page tint. It plugs into Helium's "native frame materials" setting (Settings → Appearance), which also turns it off. Pop-ups, web apps, extension themes and high contrast keep their own colours.
- Glass is the Windows acrylic backdrop (Windows 11 22H2+, "Transparency effects" on). Don't extend the DWM frame into the window: DWM then draws its own caption buttons under the glass.
- The command bar blurs the page behind it and has a bright edge.
- **Not built:** the Skia refraction shader and edge highlights on the frame. Windows draws the glass (the acrylic backdrop) after the browser has painted, so browser code never has the pixels behind the window to bend. Refraction would need the browser to capture the desktop itself.

**UI technology:** native Views/Skia for the sidebar. Chrome's native vertical tabs reached stable in April 2026, and Helium already restyles them and adds a zen mode (not used). Try both in a Helium build before designing, and extend them instead of writing a tab strip. Web UI only for on-demand pages (settings, theme editor).

**Glass:** a Mica/Acrylic window backdrop (`DwmSetWindowAttribute(DWMWA_SYSTEMBACKDROP_TYPE)`), a translucent gradient on top, and a Skia shader (`SkRuntimeEffect`) for refraction and edge highlights on browser UI only. It animates only while something changes, and turns off when Windows "Transparency effects" is off, in battery saver, or with reduced motion.

**Colours that follow the page:**
- Tint sources, in order: page `theme-color` → favicon dominant colour (k-means in Oklab) → page background colour.
- 300 ms cross-fade on tab switch.
- Saturation clamped so it stays soft; text colour picked automatically for readable contrast.

**Palette sources:** Windows accent colour, wallpaper (re-read on change), gradient editor, or an uploaded image. A slider sets how strongly site colours tint the base palette.

**As built:** page tint with the three sources in order, 300 ms cross-fade and a contrast limit (`color_math.cc`, `tint_controller.cc`). Settings have tint strength (Off/Subtle/Medium/Strong, in place of a slider) and a Hydrogen or Windows-accent palette. Wallpaper, gradient editor and image upload came later (next paragraph).

**Palettes, as built (2026-11-28, `palettes.patch`):** Settings → Appearance → "Frame colours": Hydrogen, Windows accent, Wallpaper, or "Your colours". Every palette is three washes (top, middle, bottom), softened so text stays readable.
- Your colours: three colour wells, saved while picking; "From an image…" takes the three leading hues of a picture (read by the settings page, which stores only the colours), ordered as they appear from top to bottom.
- Wallpaper: Windows' cached copy of the picture, decoded in a sandboxed process, re-read when the desktop settings change. A wallpaper that is almost entirely grey (under 5% in any colour), or a plain background colour, gives the Hydrogen palette.
- Checked by `palettes.mjs`; the wallpaper through the `--hydrogen-wallpaper=<file>` test switch. Not checked: reacting to a wallpaper change (the test doesn't change the desktop).

**New tab page, setup and toolbar (`redesign.patch`, 2026-11-29, not committed; in the `Install Hydrogen.exe` put on the Desktop at 12:20, that install not yet checked):**
- No zen mode: `HeliumLayoutStateController::IsZenModeEnabled()` answers no whatever a profile stored, and its settings toggles and Ctrl+Shift+L shortcut are gone. The sidebar header (`sidebar_header.cc`, its snap-layout hit test and `snapflyout.py`) is deleted; Windows' own maximize button has the snap layouts.
- New Tab page: brand wash, clock, greeting, shortcuts and a search box. The address field has the typing, as usual. A click on the box, or Ctrl+T, opens the command bar in its place, without motion, and the page hides its box meanwhile (`Page.SetCommandBarOpen`), so only one shows. Not in incognito. The box's position is written twice: `CommandBar::Position()` and `#hydrogenSearch`.
- Tab menu: "Add to Essentials" / "Remove from Essentials" in place of "Pin" / "Unpin" ("Unpin" for a list row). Nothing was added to the page's own right-click menu.
- Setup pages: design guide colours, ambient wash in place of Helium's shimmer, centred welcome page, step dots, the Hydrogen mark among the browser icons.
- English only: clock block, greeting and the new menu items.
- Checked: `newtab.mjs` (17 checks, with a profile that asks for zen mode); the pinned tab, grouping, site information, command bar and its motion, pinned list, palette and accessibility tests (86 checks, one clipboard check skipped). The setup pages were checked by screenshot before zen mode was removed. The full regression was not run. Not checked: the finish page, the light New Tab page, the new settings page without the zen toggles.
- Testing needs the test windows left alone: on 2026-11-29 runs failed while they were being minimized and clicked at the PC.

**Toolbar, tabs and tiles (`toolbar.patch`, 2026-11-29, not committed):**
- Browser pages are `hydrogen://` (`content::kHeliumUIScheme` and its copy in `url_fixer.cc`); `scripts/branding.py` also renames `helium://` in UI strings. Addresses saved as `helium://…` by earlier builds no longer open.
- Address bar: Helium's "centred address bar" is on by default; at rest the address lies on the toolbar with no field around it (the field shows on hover and while typing, and always in high contrast); the site settings button is a pill of its own with a gap before the address.
- Each tab is shaded after its favicon's colour (k-means, as for the page tint; cached per icon): the showing tab more strongly with an outline, the others lightly. Tabs without a colourful favicon keep the brand gradient when showing. "Colour the browser after the page" is now a slider from 0 to 100 (`hydrogen.theme.tint_amount`, default 40 = the old Medium) and sets both the frame tint and the tab shading; the old four-step setting is ignored.
- Tab groups in the sidebar: the header is a light tint of the group colour with normal text, and the line beside the tabs is half as strong.
- Essentials tiles can be 1×1, 2×2 or 3×3 cells: drag a tile's bottom corner (the pointer turns into a resize arrow). The size is kept per pin in `hydrogen.tabs.tile_sizes` and applies in all windows. With any larger tile, tiles are packed into a grid as wide as the sidebar, each in the first place it fits; otherwise the layout is as before. Collapsed, all tiles are one cell. A tile's menu resizes it too (`steady.patch`). Not done: a larger tile still shows only the favicon in its middle.

**Home screen and assistants (`home.patch`, 2026-11-29, not committed):**
- Assistants (`ai_keywords.cc`): Claude, ChatGPT, Copilot, Gemini, Perplexity, Grok, Le Chat (`mistral`) and DeepSeek, each added once as a site search; `hydrogen.ai.keywords_count` adds assistants of later builds to existing profiles.
- Setup: a "What Hydrogen adds" page after the welcome (the features, and toggles for grouping by site, closing tabs unused for a day, sending questions right away, and the tint slider) and "Choose an AI assistant" after the search engine: pick the one offered first (`hydrogen.ai.default`), and "Sign in" opens the assistant's sign-in page in a pop-up. The page asks every 2 s whether the user is signed in, by the session cookie (Claude, ChatGPT, Gemini, Perplexity, Grok), and the pop-up closes itself once they are. Copilot, Le Chat and DeepSeek can't be told this way and show "Sign in on its page".
- Sending: after "claude, …" opens the assistant, `AutoSend` (`ai_services.cc`) waits for its message box, types the question in if the page didn't (Gemini, DeepSeek), and presses Enter as a real key; if the text is still there it clicks the send button. Off with Settings → Appearance → "Send questions to the assistant right away".
- New Tab page: typing goes to the command bar, which opens over the page's box as the page loads (before, the address bar had it). Under the box, a button per assistant opens the bar with "claude, " typed in; the box names the assistant offered first.
- Settings → Appearance → Home screen: font (system, serif, monospace, light clock), a message in place of the greeting, shortcuts on or off, weather (Open-Meteo, sent the place typed there; kept for 30 minutes), background (Hydrogen colours, plain, or a picture stored as a JPEG of at most 1920 px wide), and daily answers.
- Daily answers: lines such as `08:00 claude, summarise today's tech news` (`ParseSummaryLine`, checked by `test_color_math.py`). At that time, or the first minute after it that the profile has a window, the question is opened in a background tab and sent; the answer is read once it stops changing for 6 s (at most 4 minutes), kept in `hydrogen.home.summary_results` with the conversation's address, and the tab closes. The New Tab page shows each answer (8 lines) with "Continue the conversation". shortcut: the answer is found with selectors for each assistant's page as of 2026-11 (`kAnswerScript`); when a site changes, the card says the answer couldn't be read but still links to it.
- **Setup and home screen fixes (2026-11-29, afternoon, in `home.patch`):** "What Hydrogen adds" is a grid of small animated previews (tiles in order, an Essential growing to 2×2, a question typed into the bar, the frame taking a colour; only fading with reduced motion), with the four settings in one grouped list. "Choose an AI assistant" uses the search engine page's full-width cards, each with the assistant's logo, maker and sign-in state, and a "Sign in"/"Account" button of fixed width beside it; it looks again when the setup gets focus back. The session cookie also counts when split into `<name>.0`, `<name>.1` (NextAuth does that to long tokens, so a ChatGPT sign-in was never seen; not checked against the real sites). Logos from LobeHub Icons (MIT) in `ui/webui/resources/images/hydrogen/ai/`, in colour or black and white (`hydrogen.home.logos_mono`: on the setup page, and Settings → Appearance → Home screen); ChatGPT and Grok have only black and white. The New Tab page's assistant buttons show the logos, and a cog in its top corner opens Settings → Appearance (`OpenHomeSettings`). Daily questions: the background tab is rendered as if showing (`IncrementCapturerCount`, as tab capture does) until the answer is read, since assistant pages in a hidden tab didn't take the question (seen by the user with the real assistants; the cause is inferred, not traced). The setup pages run outside the browser with `vite` and the stand-ins in `chrome-send-polyfill.ts`.
- Normal New Tab pages no longer focus the address bar (`BrowserWebContentsDelegate::ShouldFocusLocationBarByDefault`): it took the focus back from the command bar after the page loaded. Incognito keeps the address bar, as its page has no bar.
- `home.mjs` checks this against a stand-in assistant page (`testsite.py /assistant`), so no question leaves the machine: the test switch `--hydrogen-assistant-url=…` gives the "claude" search a local address when the profile is new. (Editing the search in `Web Data` doesn't work: Chromium keeps a hash of each search's address and drops the edited one.) Passed 2026-11-29, 4 checks: a new tab opens the bar, "claude, hello there" is typed in and sent with Enter, the daily question is asked in a background tab, its answer shows on the New Tab page and the tab closes. Not tried against the real assistants. Not checked: the setup pages, the Settings section, weather, backgrounds, tile resizing, group colours.
- **Full regression, 2026-11-29, with `toolbar.patch` and `home.patch`:** 172 checks passed in the full run. Its failures were in the tests, and the failed sections were rerun and passed (89 checks): `logins.mjs`, `logindata.mjs` and `loginsettings.mjs` right-clicked the tile at y=103, where it was before the sidebar header was removed (now y=50); `newtab.mjs` expected a new tab without the command bar; `barmotion.py` found the box by the first changed pixel, which the bar's shadow and blur now reach, and now looks for strong differences only. The regression now includes `home.mjs`. No crash dumps, no Windows sign-ins.

- **Fixes from the user's checks (`polish.patch`, 2026-11-29, evening):**
  - Tab shading: a tab whose favicon changed (New Tab → Settings) repainted only its icon and title, leaving the new shading as a box inside the old one. The whole tab now repaints when its favicon changes.
  - Centred address bar (Helium's minimal location bar on): a short address takes only the width it needs and the site button and star sit beside it (`LocationBarView::Layout`); focused, the field is full width as before.
  - Weather: Chromium doesn't let WebUI pages load web resources, so the page's `fetch` to Open-Meteo always failed. The browser fetches it now (`PageHandler.FetchWeather`, which refuses any host but the two Open-Meteo services); the page's `connect-src` override is gone.
  - Picture and plain backgrounds: the wash rule `:host(:not([show-background-image_])) #rhsContent` outranked them; they are prefixed with `:host` now.
  - Clock: Settings → Appearance → Home screen → Clock, the language's format, 12 hours with AM/PM or 24 hours (`hydrogen.home.clock`); daily answers use it too.
  - Essentials box: dragging its bottom edge (4 px of extra padding below the tiles, north-south resize pointer) sets the height of a grid cell for the profile, from the default up to 4× (`hydrogen.tabs.tile_height`, 0 = default). Favicons in tiles grow with the tile, up to 3× (`TabIcon::OnPaint` scales the canvas, so they are upscaled 16 px icons; not in right-to-left).
  - Ctrl+T: Settings → Appearance → "Ctrl+T opens" the command bar (default) or the New Tab page (`hydrogen.commandbar.ctrl_t_ntp`).
  - Chrome Web Store: Helium's script renamed "Add to Chrome" to "Add to Helium"; it says "Add to Hydrogen" now.
  - Checked on the development build: `polish.mjs` (picture background, 12-hour clock, the weather fetch refusing other hosts; in `regress.sh`), and by hand: Berlin's weather shown, the Settings tab without the box, the icons beside a centred address, the box dragged from one cell high to about three with a larger favicon, "Add to Hydrogen" on a store page. Not checked: the Ctrl+T setting, the focused address bar after the change, the full regression.

- **Fixes from the user's list (`refine.patch`, 2026-11-30):**
  - Essentials: each Google service is a site of its own (`mail.google.com` and `calendar.google.com` split; `www.google.com` = `google.com`; `PinSiteKey` in `pin_site.h`). An Essential always takes back its own site, and follows a sign-in at a common identity provider (`IsSignInHost`: Google, Microsoft, Apple, Okta, Auth0, OneLogin, Azure B2C) there and back even when a step is a click, so `login.microsoftonline.com` and back stays in the tile. shortcut: a fixed list of providers. Checked by `test_color_math.py` only: google.com and microsoftonline.com are HSTS-preloaded, so the local test site can't stand in for them.
  - Black or white favicons: `NeutralTone()` gives their grey, which keeps more of its lightness than a colour does (`SoftenForTint`). The tab is shaded with it, and the frame tint uses it after a colourful theme colour, favicon or page background. Checked in the development build: a black favicon shades its showing tab neutral grey.
  - Separate logins keep session cookies across restarts like the normal login (`profile_network_context_service.cc`). Before, every other storage partition dropped them, so sites that sign in with session cookies were signed out at each start.
  - Not reproduced on the development build: the New Tab page's assistant buttons worked after focusing the address bar (posted and real clicks, with and without the command bar open, with history). fusion.sophos.com loaded its sign-in page in a fresh profile; what fails after signing in wasn't seen.

- **Fixes from the user's list (`sweep.patch`, 2026-12-01):**
  - fusion.sophos.com stuck on `/manage/loading`: the page opens that address with `window.open(url, name)` and then sets the new window's location. In an Essential, a same-site new window was loaded in the tile instead, so the page that would send it on was gone. Now only windows opened without an opener (`noopener`, and links with `target=_blank`, which have none by default) load in the tile (`render_frame_host_impl.cc`); a window the page keeps opens as a normal tab. Checked by `essentials.mjs` with a stand-in page; not tried against Sophos itself (it needs the user's sign-in).
  - New Tab page: the command bar's window reaches 56 px below its box and 40 px to each side, for the shadow, and that invisible margin took the pointer from the assistant buttons 16 px below the box. Only the box takes the pointer now (an `aura::WindowTargeter` inset by the shadow room). `newtab.mjs` clicks an assistant button with the bar open; it failed on a build without the change and passes with it.
  - Installer: setup shows a small window, "Installing Hydrogen… n%" with a bar, from the first install stage to the end (`hydrogen_progress_window.cc`, fed by `InstallerState::SetStage`), for per-user installs and updates; not for system-level ones, which the update service runs out of sight. No close button. Checked by compiling the window alone with a driver and taking a screenshot; not seen in a real install (installs can't be run from a Claude Code session).
  - Icon: the guide's highlight (near white) and shadow (navy) were drawn at half strength (`render_mark.mjs`), as at full strength the two ends clashed on a dark taskbar, where the navy disappears. All artwork was redrawn with `compose_art.py`. In `craft.patch`'s round the highlight went back to full strength at the user's request; only the shadow stays at half.
  - Slow first loads, "SSL" phase: not reproduced. A fresh profile of the development build on this PC loaded wikipedia.org, github.com, fusion.sophos.com and bbc.com with TLS handshakes of 11–200 ms and certificate checks of at most 16 ms (net-log, 2026-12-01). Needs a net-log from the user's own browser (`hydrogen://net-export`) while it is slow.

- **Second round from the user's list (`craft.patch`, 2026-12-01, evening):**
  - Google signing the user out (seen again with Helium's fingerprinting protection off): Chrome's "bound session credentials" are on by default on Windows. Google then gives the browser sign-in cookies that live minutes and are tied to a device key; Chrome renews them on a timer and holds Google requests back until a fresh one exists (`GoogleURLLoaderThrottle`). ungoogled-chromium's `disable-google-host-detection.patch` removed the holding back, so after a restart or sleep Google got an expired cookie and ended the session. `kEnableBoundSessionCredentials` is now off (`signin_switches.cc`), so Google keeps ordinary sign-in cookies, as for Firefox; the standard device-bound sessions stay off for google.com and youtube.com as before (`GetDeviceBoundSessionRestrictedSites`). Not checked against Google: that needs the user's sign-in. Already signed-in profiles may need one more sign-in.
  - Icon: the highlight is back as the guide draws it; the navy shadow stays at half strength.
  - Settings in the setup pages' style: `settings.html` sets the brand's tokens over Chromium's (`html:not(#z):not(#z)` outranks `html:not(#z)` of `chrome://theme/colors.css`): the dark surface with the ambient cyan and navy light, translucent cards with 18 px corners, the accent (cyan in dark, navy in light) on toggles, sliders, radios, checkboxes, links, focus rings, the selected menu row and the search field. Section titles are 22 px semibold with tight letters, and a section rises into place as it shows (`settings_section.css`); menu rows are rounded and press in (`settings_menu.css`); Hydrogen's own text fields match (`appearance_page.css`). High contrast drops the light and the translucency.
  - Explainers: `hydrogen-explainer` (`appearance_page/hydrogen_explainer.*`) heads each Hydrogen group with a small animation, a title and a line, as the setup's "What Hydrogen adds" tiles do: colours that follow the page (its strength follows the slider as it moves), the command bar, the home screen, grouping (tabs of one site gather under its name) and closing unused tabs (a tab's time runs out and it goes). Each plays once when it comes into view and again when the pointer comes onto it; with reduced motion it shows its end state.
  - Installer window (`hydrogen_progress_window.cc`): now Direct2D, a borderless card with rounded corners and the system shadow, the setup pages' ambient light, the mark drawn from `app_icon.svg`'s geometry and gradients with the ring and electron orbiting while it works (the light stays put), "Hydrogen" and the status, and a navy-cyan-ice bar that follows the progress with a critically damped spring. It fades in, can be dragged, and keeps still when Windows' animations are off. Checked by compiling it alone with a driver and screenshots; not seen in a real install.
  - Checked on the development build: screenshots of Settings (Appearance, Behavior, each explainer) in dark mode; `grouprules.mjs`, `loginsettings.mjs` and `palettes.mjs` pass. `palettes.mjs` failed first because it measured green against red only and the cyan brand palette (`cryo.patch`) is high in green too; it now measures green against red and blue. `scripts/uitest/some.sh` runs chosen sections of `regress.sh`. Not checked: Settings in light mode (DevTools' emulation changes the page's media query but not Chromium's colour sheet), reduced motion in Settings, the full regression.

- **Third round from the user's list (`steady.patch`, 2026-12-02):**
  - Google signing the user out, still seen with `craft.patch` installed: Hydrogen inherits "block third-party cookies" (`inox-patchset/modify-default-prefs.patch`), and Google spreads each renewal of its sign-in cookie to its other sites (youtube.com, accounts.google.com) through frames on the page. Blocked there, a site kept an outdated cookie, and presenting it later ended the session. Each profile now allows third-party cookies once on `[*.]google.com` and `[*.]youtube.com`, written as Settings → Privacy → "Sites allowed to use third-party cookies" writes them (`AllowGoogleCookies` in `window_features.cc`, `hydrogen.google_cookies_allowed`), so they can be removed there and stay removed. This is the workaround Helium's users confirmed (helium#1399); Helium's own fix (#2663) is about the domain substitution that the development build doesn't use. The cause is inferred from those reports, not traced against Google: that needs the user's sign-in. Checked: a new test profile has both exceptions. Other Google country sites (google.de) are not listed.
  - Typing right after opening a new tab lost the first keys: the New Tab page opened the command bar only once it had loaded, and keys before that went to the loading page. The bar now opens as soon as a New Tab page is added as the showing tab (`NewTabBarOpener`, posted after the window's own focus change); a New Tab page switched back to still shows its box. `fasttype.mjs` presses Ctrl+T (set to open the page) and types an address 30 ms a key at once, three times; passes. Not run against a build without the fix.
  - Hovering an unloaded tab (Memory Saver, discarded, or not yet restored) for 300 ms loads it (`LoadAfterHover` in `tab_view.cc`); passing over tabs loads none. This is the "reload on hover" of "Smart preloading".
  - An Essential's menu has "Make tile 2×2" / "3×3" / "1×1", going round the sizes (`CommandCycleTileSize`). The tab menu opens from the keyboard too, so this is the keyboard and menu way to resize.
  - Dropping a link on the pinned list in an expanded sidebar now picks the place by height, as collapsed pins do (`GetLinkDropIndexForExpanded`). Compiled only: a link drag follows the real pointer, so it can't be posted.
  - `tiles.mjs` checks the tile menu (in `regress.sh`); `node tiles.mjs <port> <pid> hover` also checks loading on hover, with a tab passed over as the control. That part is outside the regression: posted pointer moves don't hold a hover, as Windows reports the pointer leaving while the real one is elsewhere. It passed once (rested tab loaded) and failed twice on timing. `commandbar.mjs` waits 700 ms before its first check, as the window's first bar is made on first use.
  - **Full regression, 2026-12-02, with `steady.patch`:** 238 checks passed, two failed. `siteinfo.mjs` looked for the site data row by its full name, whose second line counts the sites with data and varies with timing; `menuitem.ps1` now takes a name ending in `*` as a prefix, and the section passed. The hover check failed on timing (above). The sections were rerun and passed. No crash dumps, no Windows sign-ins.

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

**As built:** Essentials are Helium's persistent pinned tabs, which already show as tiles, sync across windows, hibernate on close and split cross-site clicks into new tabs. Hydrogen changed "same site" from origin to registrable domain of the page shown, loads same-site new-tab opens in the tile (not forms, pop-ups, Ctrl or middle clicks), returns home on a second click, and marks a drifted tile with a dot. A count at the start of the title, as in "(3) Inbox", shows as a badge on the tile (`title_badge.h`).

**Web Badging API (`webbadge.patch`, `tile_badge.cc`):** `navigator.setAppBadge()` badges the tile without the site being installed as an app: a count ("99+" past 99) or a dot, which wins over a count from the title and goes with `clearAppBadge()` or when the tab leaves the origin. A page's call badges its own tab; frames of other origins are ignored. A service worker's call badges the pinned tabs of the same login whose address is in its scope, including unloaded ones. Badges aren't saved across restarts, and a copy of a pin in another window only gets the service worker's. Screen readers get "Badge: 3" or "New activity". Checked by `webbadge.mjs`, also with two Essentials of one address, one with a separate login: a page's or service worker's call badged only its own login's (not checked: unloaded pins, a screen reader).

**Separate login, as built (2026-11-28, `logins.patch`):** "Use separate login" / "Use normal login" in an Essential's tab menu (web pages only, persistent pins on). The tile's page is replaced in all windows, without its history, and loads the pinned URL; the login is a storage partition named after the pin, so switching back and on again finds it. The pin list saves it (`login` key), and so do saved sessions and closed tabs.

- It holds across: restart with and without session restore, new windows, Memory Saver unloading, Duplicate, Ctrl+Shift+T, `about:blank`, `chrome://` and error pages. uBlock Origin and extensions apply (phase 0).
- Links of the same site opened in a new tab (Ctrl or middle click, tab menu, `noopener`) keep the separate login. Links to other sites, and tabs that extensions or the browser open, use the normal one. A `window.open` that keeps its opener stays in the separate login whatever the site, so that sign-in windows work.
- Not prerendered: Chromium prerenders in the normal partition, so tabs with their own partition are excluded.
- Needed in `content/`: sites without a process of their own (`about:blank`) otherwise fell back to the normal partition.
- **Clearing and deleting (`logindata.patch`):** the profile lists the logins that have data. "Clear browsing data", and extensions' `browsingData` calls, remove the same time range, data types and sites from each of them. A login whose Essential was removed is deleted at the next start (cookies, site storage, HTTP cache; empty folders stay): one minute after the first window, unless a pin still names it or an open or restored tab uses it. Until then, unpinning can be undone. Nothing is deleted after a crash or with persistent pins turned off. A login that is only switched off is kept.
- **Switching with unsaved input:** if a page of the Essential has typed form input or an unload handler, "Switch login?" asks first; Cancel is the default.
- Checked by `logindata.mjs` and `logindisk.py` (removal through the extension API and the deletion at start).
- **Settings (`loginsettings.patch`, 2026-11-29):** seen in a build without the fix, a site's "Delete data" cleared only the normal login, and "All sites" didn't list a site that only a separate login had data for. Now "All sites" and a site's page list and count the separate logins' data too, and "Delete data" (there, on a site's page, and "Delete all") removes the chosen site from every login, leaving other sites alone. The "Delete browsing data" dialog already covered them. Checked by `loginsettings.mjs`, which clicks the settings pages with data in two separate logins and the normal one: cookies, local storage, IndexedDB and, for the dialog, the cache. Not clicked: "Delete all"; not checked: data a site stored while embedded in another site.
- **Site information** in the address bar needed no change: "Delete saved data" there removes the data of that tab's login only, normal or separate (`siteinfo.mjs`, 2026-11-29).
- **Saved tab groups (`logingroups.patch`, 2026-11-29):** a saved group stores only addresses, so the profile notes which saved tab had which login (`hydrogen.saved_tab_logins`). Opening the group, or one tab from its menu, uses that login again. If the login has been deleted meanwhile (its Essential removed and no tab open), the tab starts signed out in a partition of its own, never in the normal login; a saved group doesn't keep a login from being deleted. Checked by `logingroups.mjs` through the app menu: single tabs, the whole group, after a restart, and after the deletion. Not clicked: the group's menu on the bookmarks bar. Entries stay after their saved tab is deleted (a few dozen bytes each). Groups saved by an earlier build and not opened since have no note and open with the normal login.
- **Limits:** an extension that sends such a tab to `about:blank` or a `data:` URL moves it to the normal login, because Chromium runs those documents with the extension that made them. A tab reopened with Ctrl+Shift+T after its login was deleted starts signed out. With persistent pins turned off, separate-login pinned tabs only come back through session restore.

### Pinned tabs
Normal tabs that are never auto-closed and survive restarts. They can navigate anywhere, with a "back to pinned page" button.

**As built (`pinlist.patch`):** the pinned list is a second kind of Helium pin, so no new tab collection was needed: it syncs across windows, survives restarts with or without session restore, hibernates on close and is never auto-closed, like the Essentials. In the tab menu: "Pin to list" (from an ordinary tab), "Move to pinned list" and "Move to Essentials". Rows show below the tiles, in the same outline, always after them (a new Essential or a drag can't put a tile behind a row). A row goes anywhere: links to other sites don't split off, same-site new-tab links open tabs, and a second click does not go home. Once it has left its pinned page it shows a "Back to pinned page" button. Split tabs can't be moved to the list; in a horizontal tab strip list pins look like other pins. Checked by `pinlist.mjs`.

**Dragging, collapsed and horizontal (`pinlistdrag.patch`, 2026-11-29):** two bugs, both seen in the browser and fixed. Dragging a row down the list unpinned it: the dragged row kept no slot, so the list shrank from under the pointer and the drop landed among the ordinary tabs. In a collapsed sidebar the rows had no width and could not be seen. Now the list lays out after the tiles even in the middle of a drag, a dragged row keeps its slot, rows are targeted by height only, and collapsed rows take a slot like tiles (a badge sits in their corner; there is no room for the back button). In a horizontal strip list pins look like other pins. `pinlist.mjs` checks the collapsed and horizontal layouts.
- Dragging is tested by `pindrag.mjs`, with posted input, outside the regression: the test window comes to the front for each drag and a real pointer over it, even a resting one, ends the drag. On 2026-11-29 it passed in one run expanded, collapsed and horizontal: rows reordered, a row onto the tiles (it becomes the first row), a tile into the list (it becomes the last tile), tiles swapping, and in the sidebar a row dragged out (unpinned, the tab stays) and back in. Not tried: dragging a pin out into a new window, several pins at once, a real mouse.
- A link dragged onto the list picked before or after a row by how far across it was. Since `steady.patch` the list's rows use the height, as collapsed pins do; compiled, not tried: a link drag is a Windows drag, which follows the real pointer.

### Auto-grouping (rules engine)
- Ordered rules, first match wins. Match fields: registrable domain, subdomain, path prefix, title pattern, favicon fingerprint, opener tab.
- Default: group by domain once there are 3+ tabs. Names and colours from site name and favicon.
- Tabs you moved by hand are never regrouped.

**As built:** the default rule (`tab_housekeeper.cc`), on by default with a setting, and your own rules (`grouprules.patch`): Settings → Appearance → Behavior → "Your grouping rules". One group per line, a name, a colon and patterns separated by commas, for example `Work: github.com/chromium, jira.example.com, title:stand*up`. A pattern is a domain (with its subdomains), optionally with the start of a path, or `title:` words with `*` for any text; letter case doesn't matter. The first line that matches wins, even for a single tab, ahead of grouping by site, and also with "Group tabs by site" off. A tab joins the group of that name if the window has one. Rules apply to tabs that aren't in a group yet; tabs you moved, grouped or ungrouped yourself, pinned tabs and split tabs are left alone. The field saves when you leave it, and names the lines it can't read.
- **In C++, not Rust:** the engine is a short header (`group_rules.h`) matching strings that Chromium has already parsed, checked by `test_color_math.py`. A Rust library with a `cxx` bridge would add build parts without adding safety here.
- **Left out:** matching by favicon fingerprint (nothing a person could type) and by opener tab (Chromium already puts tabs opened from a grouped tab into its group). Domains in other scripts have to be written as punycode, and only ASCII letters ignore case. Rules have no colour of their own; it follows from the name.
- Checked by `grouprules.mjs`.
- **Saved-groups list (seen 2026-11-29):** Chromium saves every group, auto groups included. Closing or ungrouping a group's tabs removes its entry. A group still open when its window closes stays as a "Closed" entry, so starting without session restore adds one per auto group and run, and the next run makes a new group of the same name beside it. **Since 2026-12-01 (`sweep.patch`, at the user's request):** the housekeeper notes the saved entry of each group it made or took over (`hydrogen.tabs.auto_groups`, entry id and the name it gave), once a minute, and deletes an entry once its group is closed in every window and still has that name. A renamed group is kept, and session restore and Ctrl+Shift+T still bring the tabs back (Chromium saves the restored group anew). Closing a group's last tab, auto-close included, already deleted its entry; only groups open when their window closed were left. Checked by `autogroup.mjs` (two runs, with a group the user made as the control). Limit: a group made less than a minute before its window closes isn't noted yet and stays.

### Auto-close
1. Unload after N minutes inactive: Chromium's Memory Saver, tuned.
2. Close after 12 h / 24 h / 7 days / never. History and Ctrl+Shift+T cover recovery; no archive.

Never auto-closed: pinned tabs, Essentials, tabs playing audio or in picture-in-picture, active downloads/uploads, unsaved form input, camera/mic/screen share, DevTools open.

**As built:** off ("Never") until chosen in Settings → Appearance → Behavior. It follows Memory Saver's protection rules plus the list above, and leaves split tabs alone. Uploads started by a script in a loaded page are not detected: the browser keeps no count of a page's running requests, so it would take a proxy around every page's network loads. Left as it is.

### Smart preloading
- Typing: Chromium already prerenders the top address-bar suggestion. Tune it.
- Hover: prefetch same-site links after about 150 ms, built on speculation rules.
- Budget: 1 prerender, about 5 prefetches. Off in battery saver and on metered connections.
- Hovering an unloaded tab in the sidebar starts reloading it.

**Not done, needs a decision:** the base browser turns "Preload pages" off for privacy (`inox-patchset/modify-default-prefs.patch`), so Chromium preloads nothing by default; it can be turned on in Settings → Performance. Hydrogen keeps that default. Tuning the budget and hover prefetch (which means adding speculation rules to pages) are not built. Reload-on-hover is built (`steady.patch`).

### Command bar (Ctrl+T)
Floating glass box over the page. Searches URLs, open tabs, history and commands, and takes AI prompts. Built on Chromium's address-bar engine; only the floating view is new.

**As built (2026-11-28, `commandbar.patch`):** Ctrl+T opens and closes it (`command_bar.cc`); the New tab button and menu item still open the New Tab page. A child widget over the page with a blurred translucent box (solid when "Transparency effects" are off or in high contrast) that fades and scales in 180 ms and only fades with reduced motion. Escape or a click elsewhere closes it. Empty, it lists recent tabs, so Enter goes back to the last one. Typing lists the address bar's first suggestion, matching open tabs, up to three of 20 browser commands (matched from the start of words), then the other suggestions; 8 rows at most. Enter opens a page in a new tab (in place on the New Tab page), Alt+Enter beside the current one in a split. The commands are a fixed English list, not Chromium's own action suggestions. Search suggestions follow the browser's setting.

- Checked by `commandbar.mjs`, and by screenshot in dark and light themes.
- **Motion (`barmotion.patch`, `barmotion.py`):** the first opening in each window appeared in one step: a new widget reports itself visible before it is shown, so the starting opacity and scale were never set. Fixed 2026-11-28. Captures with slowed animations now show the bar fading and scaling in and out along the same path, only fading with reduced motion, and coming back from mid-fade when reopened while closing. At normal speed the first opening in a window is first seen about three quarters faded in (the first frame is late in this development build); later openings are seen almost from the start.
- **Accessibility (`accessibility.patch`, `access.py`):** with Chromium's switches for reduced motion, high contrast and right-to-left, the bar opens and runs a command; with transparency off the box is solid; its field and rows, and the sidebar header's buttons and address, have names in the accessibility tree; in right-to-left the sidebar and its snap-layout button move to the right. Transparency has no Chromium switch that reaches it, so `--force-prefers-reduced-transparency` was added for the test. Fixed on the way: closing a window with the bar open crashed the browser, and the bar ignored `--force-prefers-reduced-motion`.
- Not checked: a screen reader, a second monitor, Windows' own settings in place of the switches.

### AI from the command bar
- `claude, question`: a small patch lets search keywords trigger on a comma as well as a space. Providers and aliases are configurable.
- **Enter** = your default destination, **Alt+Enter** = the other one (Alt+Enter already means "new tab" in Chromium). Destinations: right-hand side panel, or a full tab. If the AI site is an Essential, full tab opens it in the tile.
- Prompt filled via URL parameter where supported (`claude.ai/new?q=`, `chatgpt.com/?q=`, `copilot.microsoft.com/?q=`). Gemini needs a small script that fills its text box; keep its selectors in a config file that can be updated without a release.
- Uses your normal web logins; no API keys.

**As built:** `claude`, `chatgpt` and `copilot` are added once as site searches, and a comma triggers any search keyword. In the command bar, "claude, question" shows one "Ask Claude" row. Settings → Appearance → "Open questions to an assistant" picks a new tab (default) or beside the page; Alt+Enter uses the other. "Beside" is Chromium's split view, in place of a side panel: the answer is an ordinary tab with your logins and extensions. With "new tab", an assistant pinned as an Essential answers in its tile. Checked against hosts that don't resolve, so no real prompt was sent. Not built: Gemini script (Chromium has its own `@gemini`).

### Split view
Upstream since Chrome 145. Style it only.

Checked 2026-11-28: opening beside from the command bar works and both pages keep the rounded frame. No extra styling.

### Auto picture-in-picture
Upstream: site-initiated since Chrome 134, browser-initiated for any video since Chrome 142 behind `#browser-initiated-automatic-picture-in-picture`. Turn that flag on by default in Hydrogen; nothing to build.

**As built:** the feature is enabled in `chrome_browser_field_trials.cc`. Checked 2026-11-28 with a local video with sound: switching tabs opened the picture-in-picture window and switching back closed it. Local files skip Chromium's engagement requirement; not tried on a website.

### Copy URL (Ctrl+Shift+C)
Page focused → copy URL and show a "Copied" toast. DevTools focused → its usual element picker.

**Helium already has this shortcut** (a setting, on by default). Copying and the "Link copied" toast checked 2026-11-28 (`access.py`, through the accessibility tree; the toast was not seen in a screenshot).

### Installer, updates, crash reports
- **Installer:** Helium's, rebranded: Chromium's `mini_installer`/`setup.exe` (handles in-use updates, shortcuts, default-browser setup) plus the NSIS wrapper (`installer/hydrogen.nsi`).
- **Updater:** Helium's WinSparkle integration, pointed at our GitHub Releases and signed with our own Ed25519 key (`enable_winsparkle`, `winsparkle_ed_key`; off in a default build). Check every 5 h, "Update ready, restart" in the sidebar, prereleases = beta channel.
  - The repo stays private, so the updater needs a way to read it (decision 3 below).
- **Code signing:** optional while it's personal. Expect a SmartScreen prompt on first install; the Ed25519 check still protects updates.
- **Crash reports:** Crashpad with uploading off; dumps stay local and are listed at `chrome://crashes`. Checked 2026-11-28 with a crashed tab: one local dump, shown as "Not yet uploaded"; the only outside request was the Google Drive extension check above. The page's "Send now" button would upload.
- **Renamed (2026-11-28, `installer.patch` and the repo's packaging scripts):** archives (`hydrogen.7z`, `Hydrogen-bin`), installer log `hydrogen_installer.log`, the NSIS wrapper (Hydrogen's folder without a company level, its own GUID), package file names, signing labels, the WinSparkle app name, and the update feed (`https://github.com/realCmdData/hydrogen/releases/latest/download/appcast.xml`). Still named Helium: `helium_update_helper.exe`, its event log source, version fields and copyright lines.
  - Checked on the development build: `he build mini_installer` makes the renamed archives, and `package.py` makes the installer, mini installer and ZIP from them. The updater code is only compiled with a key, so its two name changes are not compiled. No release build was made.
- **Installing the development build (2026-11-29):** `he build mini_installer`, then run `mini_installer.exe` (per user, no admin rights, no windows of its own, starts the browser when done). The NSIS wrapper can't be used with it: it unpacks `setup.exe` alone, and in a component build that needs its DLLs beside it (read from its imports, not run). About 1.3 GB installed.
  - **Not from a Claude Code session.** The Claude app is a packaged Windows app, so what its processes write under AppData is kept in the app's private storage. The install run from a session reported success, but its shortcuts pointed nowhere and Windows refused to start it (error 14001). It was uninstalled again (`setup.exe --uninstall --force-uninstall`; the profile folder stayed). A copy of the installed folder in a real location ran: page, `chrome://version`, all processes.
  - The installer was left on the Desktop as `Install Hydrogen.exe`, to be started from Windows by the user. **Not yet checked: that install, its shortcuts and taskbar icon, and the first start.** A new profile signs in to the Windows account once (see "Test browsers and the Windows account").

- **Build machine:** the development PC (Ryzen 9 9900X3D, 12 cores, 31 GB RAM), source on a 200 GB Dev Drive (`G:\devdrive.vhdx`). Below the 64 GB Chromium suggests for fast builds. Start with a development build (`he build`); release builds set `is_official_build=true` and are the memory-heavy case, not yet tried here. The checkout path must not contain spaces.

**Yours to decide or provide (nothing outward-facing has been done):**
1. An Ed25519 update key pair (WinSparkle's key tool): private half kept offline, public half in `WINSPARKLE_ED_KEY`.
2. Code signing. The build only enables the updater when `WINSPARKLE_AUTHENTICODE_ORG` is set too, and `signing.py` expects Azure signing credentials. Either get a certificate, or have the requirement relaxed for unsigned builds (code change).
3. How the updater reads a private repo. As it is, the feed address answers 404. Either a fine-grained read-only token stored in Windows Credential Manager (sending it is not built), or public releases, for example in a separate repo.
4. Publishing releases: the installer and a signed `appcast.xml` as release assets. The appcast has to match what Helium's update helper expects; not tried.
5. A version of Hydrogen's own. The updater compares Helium's version number, so a Hydrogen-only fix would not be offered.
6. Update checks only run once imput's "Helium services" are accepted, which also enables their other requests (see "Network services"). Decide whether to keep that tie.
7. "Preload pages" stays off (see "Smart preloading").
8. Giving Hydrogen to anyone means publishing its source under GPL-3.0.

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
| 1 | Done: glass window. Sidebar header, URL pill and zen mode removed again; refraction shader dropped (see "Look and feel"). | 4–7 weeks |
| 2 | Done: page tint, settings, accent, wallpaper, own-colour and image palettes. | 3–4 weeks |
| 3 | Done: Essentials behaviour, title badges, separate-login toggle, auto-grouping by site, auto-close. Second pin tier and grouping rules done. | 5–7 weeks |
| 4 | Done: command bar, assistant destinations (split view instead of a side panel), AI keywords, auto-PiP, split view checked, reload on hover. Copy URL comes with Helium. Left: preloading budget and hover prefetch, which wait on decision 7. | 3–4 weeks |
| 5 | Done: local crash reports, installer and updater rename, update feed address. Left: keys, signing, releases and the private-repo token (see "Installer, updates, crash reports"). | 1–2 weeks |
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
- 2026-11-28 (chosen while building, change if wanted): a removed Essential's login is deleted at the next start, not at once; switching logins asks first when input would be lost; the pinned list is a second kind of pin, shared by all windows; a row of it goes home only through its button (or closing it); grouping rules are written as text, in C++; a rule groups even a single tab.

## Sources

- Arc pinned tabs and Peek: https://allthings.how/how-do-pinned-tabs-work-in-arc-browser/, https://resources.arc.net/hc/en-us/articles/19335302900887-Peek-Preview-Sites-From-Pinned-Tabs
- Helium license and repo: https://github.com/imputnet/helium
- Helium uBO: https://www.mintlify.com/imputnet/helium/features/ublock-origin
- helium-windows: https://github.com/imputnet/helium-windows
- Auto-PiP: https://developer.chrome.com/blog/automatic-picture-in-picture-media-playback, https://developer.chrome.com/blog/automatic-picture-in-picture-initiated-by-the-browser
- Split view: https://developer.chrome.com/blog/split-view-api-extensions
- Vertical tabs: https://blog.google/products-and-platforms/products/chrome/new-chrome-productivity-features/
