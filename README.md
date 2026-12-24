# TwiShell OS

**Two screens. One tiny universe.** TwiShell is a DS- and 3DS-style home shell for Android handhelds. It swaps looks in one tap, keeps a shelf of Linux apps, includes a working web browser, and ships with a real built-in emulator.

**Live site and demo:** <https://wgsgmilo-bit.github.io/twinshell-os/>  
**Download the preview APK:** <https://wgsgmilo-bit.github.io/twinshell-os/download/twishell-preview.apk>

| DS Mode | 3DS Mode |
| --- | --- |
| ![TwiShell in DS Mode](docs/assets/preview-ds.png) | ![TwiShell in 3DS Mode](docs/assets/preview-3ds.png) |
| **Store shelf** (installs are simulated in the demo) | **Browser** (live Wikipedia data) |
| ![TwiShell Store](docs/assets/preview-store.png) | ![TwiShell Browser](docs/assets/preview-browser.png) |

<img src="docs/assets/preview-pocket8.png" alt="Pocket-8 running Byte Beat on a real CHIP-8 interpreter" width="640">

## What it is

TwiShell is an Android **home shell** (launcher), not a custom ROM or a new kernel. It runs on top of Android 9+ and changes what you see when you press Home: the look, the app grid, the store shelf, the browser entry point and the emulator hub. The install is a normal APK, needs no root, and is reversible by picking another home app.

The look can be switched at any moment between **DS Mode** and **3DS Mode**, even while an app is open. All visuals are original designs inspired by dual-screen handhelds. TwiShell uses no Nintendo assets, logos, fonts, sounds or code.

## What works today

- **Live site and demo** on GitHub Pages: the full story, device notes, FAQ, and a playable shell inside the page.
- **DS / 3DS look swap**: side buttons, shoulder buttons or the `L` / `R` keys. Apps stay open while the skin flips, and your choice is saved.
- **Home screens**: Browser, Store, Arcade, Pocket-8, Notes and Settings, plus 3DS-style pages and installed Linux app tiles.
- **Linux shelf**: 12 desktop Linux apps — Firefox, LibreOffice, GIMP, Krita, Inkscape, VLC, VS Code, Chromium, Thunderbird, Kdenlive, Audacity and Blender. Each listing shows size, needs and official source. In the page, installing runs a simulated progress flow and adds a tile to the home grid. In the APK, listings point to official sources and the Linux preview shows the real Termux + PRoot + Termux:X11 steps.
- **Browser**: omnibox, live Wikipedia search and reader-mode articles with images, back / forward, recents, direct embedding for sites that allow framing (try `example.com` or `neverssl.com`), and a clear external card for sites that block embedding. In the APK, external pages open in the system browser through the bridge.
- **Pocket-8**: an original, real CHIP-8 interpreter with three original games — Pocket Pong, Starfall and Byte Beat. It uses the CHIP-8 display, keypad and sound timer, with touch buttons and keyboard controls, in both looks.
- **Emulator hub**: nine shelves. Pocket-8 is built in; melonDS, Azahar, RetroArch, PPSSPP, Dolphin, DuckStation, Flycast and Lemuroid link to official sources on the web. In the APK, TwiShell tries to launch the installed app first, then falls back to the official page.
- **Notes and Settings**: notes save automatically; sound and reduced-motion toggles; soft reboot; device info on Android; persistence through `localStorage`.
- **Android preview APK**: a native `MainActivity` loads the bundled site in one WebView as a home app (`HOME` and `LAUNCHER` intent filters, Android 9+ / API 28+, target SDK 35). A JavaScript bridge (`TwiBridge`) launches installed apps by package, opens external links, requests the home role, vibrates and handles Back. The shell runs immersive full-screen. The APK is debug-signed and about 400 KB.
- **Controls**: click or tap the handheld, or use arrows, `Enter` (A), `Esc` (B), `L` / `R` (swap look), `1` / `2` (Browser / Store), `Space` / `S` (Start / Select). The embedded shell mode (`?embed=shell&android=1`) scales the handheld to fit the window.

## What is simulated or not done yet

- **Not a real operating system.** TwiShell is a launcher on top of Android. It does not replace the kernel, drivers, bootloader or Android's security model.
- **The APK is single-window.** Both screens are drawn inside one WebView, like the web demo. Native hosting on two physical panels (one activity per display and a shared state bridge) is the next milestone. It is not built or tested on dual-screen hardware yet.
- **Store installs are simulated.** Neither the site nor the APK downloads or runs desktop Linux apps, and no third-party binaries are bundled. The real path is Termux + PRoot + Termux:X11; tested install recipes come next.
- **Only Pocket-8 is bundled.** The emulator hub does not redistribute emulator binaries, games, ROMs, BIOS files or keys. Bring your own legally owned dumps for other emulators.
- **Browser embedding depends on the site.** Pages that send `X-Frame-Options` or a restrictive CSP cannot render inside the shell; they show an external card instead. Wikipedia data comes live from its public API under CC BY-SA.
- **The preview APK is debug-signed**, meant for sideloading and testing.

## Run the site locally

```bash
git clone https://github.com/wgsgmilo-bit/twinshell-os.git
cd twinshell-os
python3 -m http.server 8080 --directory docs
# open http://localhost:8080
```

## Build the Android preview APK

You need JDK 17+, `python3`, and an Android SDK with `platforms;android-35` and `build-tools;35.0.0`. The build uses the raw SDK tools (`aapt2`, `javac`, `d8`, `zipalign`, `apksigner`) — no Gradle.

```bash
export JAVA_HOME=/path/to/jdk-17
export PATH="$JAVA_HOME/bin:$PATH"
export ANDROID_SDK_ROOT=/path/to/android-sdk
bash scripts/build-android.sh
```

The script copies `docs/` (without the download folder) into `android/assets/www`, compiles and links resources, compiles `MainActivity.java`, builds `classes.dex`, aligns, signs with a locally generated debug keystore (`android/debug.keystore`, not committed), and writes `docs/download/twishell-preview.apk`. It then verifies the signature and prints the manifest summary.

The Pocket-8 ROMs in `docs/assets/roms/` and `docs/pocket8-roms.js` are generated by `python3 tools/build_roms.py`.

## Repository layout

```text
docs/                 GitHub Pages site + live demo (served as the public site)
  assets/             fonts, icons, OG card, README screenshots, ROMs
  download/           built preview APK
android/              AndroidManifest.xml, Java source, resources (icons, theme)
scripts/build-android.sh   raw-SDK APK build
tools/build_roms.py        CHIP-8 ROM assembler and game generator
```

`android/assets/www/`, `android/build/`, `android/debug.keystore` and the local `.qa/` folder are generated and ignored.

## Verification

- The web shell was checked in the cloud browser at desktop width and at a 390 px mobile width: DS / 3DS swap, store install flow, live Wikipedia search and article, Browser embeds and external cards, Pocket-8 gameplay, notes, settings, keyboard controls and the embedded Android layout.
- The Android package was checked statically: build, `apksigner verify`, `aapt2 dump badging` (package, min SDK 28, target SDK 35, HOME + LAUNCHER filters, permissions) and bundled assets. The `TwiBridge` calls were exercised in the browser against a mock bridge.
- The APK was **not** installed or run on a real Android or dual-screen device in this workspace.

## Credits, licenses and legal

MIT licensed — see [LICENSE](LICENSE). Fonts are self-hosted under the SIL Open Font License 1.1; details are in [docs/THIRD_PARTY.md](docs/THIRD_PARTY.md). Pocket-8 and its games are original to this project.

TwiShell is an original fan project. It is not affiliated with, sponsored by or endorsed by Nintendo. “Nintendo DS” and “Nintendo 3DS” are trademarks of Nintendo and are used only to describe the dual-screen style. Emulator names belong to their respective projects.
