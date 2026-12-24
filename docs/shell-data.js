/* TwiShell demo data: home tiles, the Linux shelf, and emulator shelves. */
(function () {
  'use strict';

  var FIXED_APPS = [
    { id: 'browser', title: 'Browser', icon: 'globe', color: '#3E9AD6', group: 'Web', short: 'Search Wikipedia, read articles, or open a site.', tag: 'Real browser' },
    { id: 'store', title: 'Store', icon: 'bag', color: '#F29F3D', group: 'Linux shelf', short: 'Browse 12 rootless Linux apps and add them to your shelf.', tag: '12 apps' },
    { id: 'emu', title: 'Arcade', icon: 'gamepad', color: '#27B8A5', group: 'Emulator hub', short: 'Pocket-8 is built in, with eight more emulator shelves ready.', tag: '8 shelves' },
    { id: 'p8', title: 'Pocket-8', icon: 'chip8', color: '#F2555A', group: 'Built-in emulator', short: 'Play three original CHIP-8 games on both screens.', tag: 'Plays now' },
    { id: 'notes', title: 'Notes', icon: 'note', color: '#E6A235', group: 'Utilities', short: 'Quick notes that save as you type, in either look.', tag: 'Auto-save' },
    { id: 'settings', title: 'Settings', icon: 'gear', color: '#8B72D9', group: 'System', short: 'Flip DS and 3DS looks, tame motion, or reboot the shell.', tag: 'v0.1.0' }
  ];

  var STORE_APPS = [
    {
      id: 'firefox', name: 'Firefox', cat: 'Web', icon: 'globe', color: '#F07A3B', size: '~280 MB', pkg: 'firefox-esr',
      tagline: 'A full desktop browser on the touch deck.',
      desc: 'Mozilla\'s desktop browser runs inside a Debian PRoot container. On Ubuntu 24.04+, use Mozilla\'s official ARM64 tarball: the snap package cannot run in PRoot.',
      link: 'https://www.mozilla.org/firefox/new/', level: 'Needs X11'
    },
    {
      id: 'libreoffice', name: 'LibreOffice', cat: 'Office', icon: 'doc', color: '#27B8A5', size: '~600 MB', pkg: 'libreoffice',
      tagline: 'Writer, Calc and Impress for real documents.',
      desc: 'The full office suite, including Writer, Calc and Impress. It is large and likes RAM, so close other heavy apps and work on one document at a time.',
      link: 'https://www.libreoffice.org/download/download-libreoffice/', level: 'Needs RAM'
    },
    {
      id: 'gimp', name: 'GIMP', cat: 'Art', icon: 'brush', color: '#7B61C9', size: '~250 MB', pkg: 'gimp',
      tagline: 'Photo editing and digital painting.',
      desc: 'A desktop image editor for retouching, layers and painting. It works in PRoot with software rendering; expect brushes and filters to take a moment on busy files.',
      link: 'https://www.gimp.org/downloads/', level: 'No root'
    },
    {
      id: 'krita', name: 'Krita', cat: 'Art', icon: 'pen', color: '#F2555A', size: '~300 MB', pkg: 'krita',
      tagline: 'A studio for illustrators and comic artists.',
      desc: 'Krita brings brush engines, comic panels and animation tools to the Linux desktop. A stylus helps a lot, and canvas previews can be slow on a small chip.',
      link: 'https://krita.org/en/download/', level: 'Needs RAM'
    },
    {
      id: 'inkscape', name: 'Inkscape', cat: 'Art', icon: 'pen', color: '#3D8BD9', size: '~180 MB', pkg: 'inkscape',
      tagline: 'Vector drawings and logo design.',
      desc: 'An open-source vector editor for SVG illustrations, icons and logos. It is lighter than GIMP or Krita and behaves well on a touch screen with a stylus or mouse.',
      link: 'https://inkscape.org/release/', level: 'No root'
    },
    {
      id: 'vlc', name: 'VLC', cat: 'Media', icon: 'play-box', color: '#E09A2D', size: '~100 MB', pkg: 'vlc',
      tagline: 'Plays almost any video or audio file.',
      desc: 'The desktop VLC media player. It is one of the lightest picks on this shelf, though hardware video decoding inside PRoot is limited; short clips work best.',
      link: 'https://www.videolan.org/vlc/', level: 'Light'
    },
    {
      id: 'vscode', name: 'VS Code', cat: 'Dev', icon: 'code', color: '#2E8FD0', size: '~350 MB', pkg: 'code',
      tagline: 'A full code editor with extensions.',
      desc: 'Microsoft\'s desktop editor, with its extension ecosystem. In PRoot, start it with --no-sandbox, and expect the window to be happiest on a faster Snapdragon chip.',
      link: 'https://code.visualstudio.com/', level: 'Needs RAM'
    },
    {
      id: 'chromium', name: 'Chromium', cat: 'Web', icon: 'globe', color: '#3D8BD9', size: '~300 MB', pkg: 'chromium',
      tagline: 'Open-source browser, no snap required.',
      desc: 'The open-source Chromium browser. On Debian it installs from APT without snaps; on Ubuntu 24.04+, pin a Debian package or use Mozilla\'s Firefox tarball instead.',
      link: 'https://www.chromium.org/getting-involved/download-chromium/', level: 'Needs X11'
    },
    {
      id: 'thunderbird', name: 'Thunderbird', cat: 'Web', icon: 'message', color: '#3D72C9', size: '~150 MB', pkg: 'thunderbird',
      tagline: 'Desktop email and calendar.',
      desc: 'Mozilla\'s mail client with calendars and multiple accounts. It is a comfortable size for PRoot and useful on a bigger screen with a keyboard attached.',
      link: 'https://www.thunderbird.net/', level: 'Light'
    },
    {
      id: 'kdenlive', name: 'Kdenlive', cat: 'Media', icon: 'film', color: '#D9534F', size: '~350 MB', pkg: 'kdenlive',
      tagline: 'Video editing with a proper timeline.',
      desc: 'A multi-track video editor. Rendering is CPU-bound inside PRoot, so keep projects short, preview at low resolution and export while the handheld is charging.',
      link: 'https://kdenlive.org/en/download/', level: 'Heavy'
    },
    {
      id: 'audacity', name: 'Audacity', cat: 'Media', icon: 'music', color: '#D2A12A', size: '~120 MB', pkg: 'audacity',
      tagline: 'Record and edit audio without fuss.',
      desc: 'A straightforward audio editor for trimming, noise removal and simple multitrack work. Audio input inside PRoot depends on your device, so test recording first.',
      link: 'https://www.audacityteam.org/download/', level: 'Light'
    },
    {
      id: 'blender', name: 'Blender', cat: 'Art', icon: 'monitor', color: '#E07A34', size: '~400 MB', pkg: 'blender',
      tagline: '3D modelling, animation and rendering.',
      desc: 'Blender is a full 3D suite. It runs in PRoot with software rendering, so model and sculpt at low complexity; final renders will be slow without GPU acceleration.',
      link: 'https://www.blender.org/download/', level: 'Heavy'
    }
  ];

  var EMULATORS = [
    {
      id: 'pocket8', title: 'Pocket-8', icon: 'chip8', color: '#F7C948', sys: 'CHIP-8 · built in', sub: 'Three original games, playable right now',
      desc: 'A real, dependency-free CHIP-8 interpreter runs inside the shell. It uses the top screen as the LCD and turns the touch deck into a D-pad with A/B buttons. No ROM downloads, no BIOS, no assets.',
      tags: ['Built in', '64 × 32 pixels', '3 original games'], link: null, packages: []
    },
    {
      id: 'melonds', title: 'melonDS', icon: 'gamepad', color: '#3DB8AC', sys: 'Nintendo DS / DSi', sub: 'Clamshell layouts for two screens',
      desc: 'A free Nintendo DS and DSi emulator with Android builds and screen layout controls for dual-screen handhelds. Use your own game dumps and check the release notes for your device.',
      tags: ['Open source', 'DS + DSi', 'Two-screen layouts'],
      link: 'https://github.com/rafaelvcaetano/melonDS-android/releases', packages: ['me.magnum.melonds']
    },
    {
      id: 'azahar', title: 'Azahar', icon: 'chip', color: '#F2695C', sys: 'Nintendo 3DS', sub: 'The open-source 3DS emulator',
      desc: 'Azahar continues the work of Citra and Lime3DS. It is the heaviest shelf here: a Snapdragon 8 Gen 2 or better gives the smoothest 3DS play. Grab the official build from GitHub.',
      tags: ['Open source', '3DS', 'Needs a fast chip'],
      link: 'https://github.com/azahar-emu/azahar/releases', packages: ['org.azahar_emu.azahar', 'io.github.lime3ds.android']
    },
    {
      id: 'retroarch', title: 'RetroArch', icon: 'gamepad', color: '#6E93F2', sys: 'Many systems', sub: 'One front end, dozens of cores',
      desc: 'RetroArch covers NES, SNES, Game Boy, GBA, Mega Drive, PlayStation and more through Libretro cores. Pick it when you want one home for the older stuff.',
      tags: ['Open source', '40+ cores', 'Bring your own BIOS'],
      link: 'https://www.retroarch.com/', packages: ['com.retroarch', 'com.retroarch.aarch64']
    },
    {
      id: 'ppsspp', title: 'PPSSPP', icon: 'play-box', color: '#E6B450', sys: 'PSP', sub: 'Fast, friendly PSP emulation',
      desc: 'PPSSPP runs a huge share of the PSP library at full speed on modest Android chips, with touch controls, save states and resolution upscaling.',
      tags: ['Open source', 'PSP', 'Works on budget chips'],
      link: 'https://www.ppsspp.org/download/', packages: ['org.ppsspp.ppsspp', 'org.ppsspp.ppssppgold']
    },
    {
      id: 'dolphin', title: 'Dolphin', icon: 'play-box', color: '#8B72D9', sys: 'GameCube / Wii', sub: 'For the chips that can carry it',
      desc: 'Dolphin emulates GameCube and Wii. A flagship Snapdragon or Dragonwing chip is recommended; on lower-power clamshells, stick to lighter systems.',
      tags: ['Open source', 'GameCube + Wii', 'Flagship chip advised'],
      link: 'https://dolphin-emu.org/download/', packages: ['org.dolphinemu.dolphinemu']
    },
    {
      id: 'duckstation', title: 'DuckStation', icon: 'play-box', color: '#4EA8DE', sys: 'PlayStation', sub: 'PS1 with upscaling and widescreen',
      desc: 'DuckStation focuses on PlayStation 1 with a clean interface, upscaled 3D graphics and widescreen hacks. Some games need a BIOS dump from your own console.',
      tags: ['Open source', 'PS1', 'BIOS sometimes needed'],
      link: 'https://github.com/stenzek/duckstation', packages: ['com.github.stenzek.duckstation']
    },
    {
      id: 'flycast', title: 'Flycast', icon: 'play-box', color: '#FF9D5C', sys: 'Dreamcast', sub: 'Dreamcast and NAOMI',
      desc: 'Flycast is an active, open-source Dreamcast and NAOMI emulator with an Android build. Check per-game notes on the official releases page before you start.',
      tags: ['Open source', 'Dreamcast', 'Use your own BIOS'],
      link: 'https://github.com/flyinghead/flycast/releases', packages: ['com.flycast.emulator']
    },
    {
      id: 'lemuroid', title: 'Lemuroid', icon: 'gamepad', color: '#F58BB0', sys: 'All-in-one', sub: 'Easy retro setup',
      desc: 'Lemuroid wraps Libretro cores in a simple, friendly interface. It is a good first stop for NES, SNES, GBA, DS, PSP and other older systems.',
      tags: ['Open source', 'Simple setup', 'Many systems'],
      link: 'https://github.com/Swordfish90/Lemuroid', packages: ['com.swordfish.lemuroid']
    }
  ];

  window.TWISHELL_DATA = { FIXED_APPS: FIXED_APPS, STORE_APPS: STORE_APPS, EMULATORS: EMULATORS };
})();
