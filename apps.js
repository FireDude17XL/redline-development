// ─────────────────────────────────────────────────────────────
//  Redline Development: app catalog
//
//  Every app on the site comes from this list. To add an app,
//  copy one block, give it a unique `id` (used in its page URL:
//  app.html?id=<id>), and fill in the rest. Anything left empty
//  is simply hidden on the page.
//
//  Downloads come from the latest GitHub release of `repo`
//  (the repo must be public for visitors to download). For an
//  app whose repo is private, set `downloadsPublic: false` and
//  the page shows "Coming soon" instead of broken GitHub links.
// ─────────────────────────────────────────────────────────────
window.REDLINE_APPS = [
  {
    id: "redline-mods",
    name: "Redline Mods",
    repo: "FireDude17XL/redline-mods-releases", // public releases-only repo (source stays private)
    sourcePublic: false,                         // hides the "Source code" link
    tagline: "A Windows mod manager for a variety of games.",
    tags: ["Mods", "Windows"],
    icon: "assets/redline-mods/icon.png",        // 1–2 letters, or an image path
    about: [
      "Redline Mods is a Windows mod manager for a variety of games, with a built-in Mod Store for finding and installing mods.",
      "TODO: a sentence or two more about who it's for and what makes it different."
    ],
    features: [
      "Manage mods for multiple games in one place",
      "Browse and install mods from the built-in Mod Store",
      // "TODO: another key feature",
    ],
    screenshots: [
      // { src: "assets/redline-mods/shot-1.png", caption: "Main menu" },
    ]
  },
  {
    id: "overdrive-rgb",
    name: "Overdrive RGB",
    repo: "FireDude17XL/overdrive-rgb-releases", // public releases-only repo (source stays private)
    downloadsPublic: false,                       // wired in but hidden for now: flip to true to show the download button
    sourcePublic: false,                          // hides the "Source code" link
    tagline: "RGB lighting, fan control and PC monitoring in one Windows app.",
    tags: ["RGB", "Fans", "Windows"],
    icon: "assets/overdrive-rgb/icon.png",
    about: [
      "Overdrive RGB brings your PC's lighting, fans and sensors together in one app, so you don't need a separate vendor program for each device.",
      "It runs quietly in the system tray, keeps your fan curves and lighting going in the background, and updates itself when a new version is out."
    ],
    features: [
      "Live PC monitoring: CPU, GPU, memory, drives and fan speeds",
      "Fan curves with smoothing and a safe 100% fallback if a sensor is lost",
      "RGB lighting for fan controllers, motherboard headers, keyboards and DDR5 memory",
      "Mouse DPI stages and keyboard lighting",
      "Audio: switch devices, per-app volume and a 10-band EQ",
      "Updates itself automatically"
    ],
    screenshots: [
      // { src: "assets/overdrive-rgb/shot-1.png", caption: "PC Monitoring" },
    ]
  },
  {
    id: "scrambl",
    name: "Scrambl",
    repo: "CrackerJackM/Scrambl",
    downloadsPublic: false,                      // repo is private: downloads come from `downloads` below
    sourcePublic: false,
    tagline: "Free, anonymous chat where every message is end-to-end encrypted.",
    tags: ["Chat", "Windows", "Mac", "iPhone", "Web"],
    icon: "assets/scrambl/icon.png",
    version: "1.7.0",
    released: "2026-11-12",
    about: [
      "Scrambl is a free, anonymous chat app for Windows, Mac, iPhone and the web. Every message is end-to-end encrypted, there are no sign-ups and no tracking, and the server only ever stores and relays ciphertext it can't read.",
      "It's made for small groups and pairs who want a private chat without handing over a phone number or email. Start a chat, share its link, and talk. Everything else is optional."
    ],
    features: [
      "A chat code is the key: anyone holding it can read the chat, and nobody else can, including the server",
      "Steady chats keep their history; temporary chats delete themselves after a set time",
      "Add friends by code, link or QR code, with no phone number needed",
      "Replies, reactions, edits, typing indicators and delivery receipts",
      "Send photos, PDFs and videos; files up to 1 GB go straight device to device",
      "Blips: camera photos and videos that open once or stay in the chat",
      "Shared notes in every chat that everyone can edit live, plus private notes",
      "Optional account that backs everything up, encrypted with your password",
      "Blue-Mint and Crimson-Orange themes, each in light and dark"
    ],
    sections: [
      {
        title: "Privacy",
        paragraphs: [
          "The server sees traffic patterns, never content. It can see room ids, message timing and size, member counts and connection IP addresses. It can't see message text, files, Blips, notes, names, chat names or account backups."
        ],
        bullets: [
          "Every message is signed by the sender's device; only the original sender can edit or delete it",
          "Photos are redrawn before sending, which strips location and camera details",
          "Anyone with a chat's code can read it, so share invite links only with people you trust"
        ]
      }
    ],
    storeLinks: [
      { store: "app-store", url: "https://apps.apple.com/us/app/scrambl-private-chat/id6839503342" }
    ],
    downloads: [
      // os: windows | mac | iphone | web. The big button picks the visitor's platform.
      { os: "windows", platform: "Windows", label: "Download installer (86 MB)", url: "https://scrambl.duckdns.org/download/windows", note: "Unsigned: if SmartScreen warns, choose More info → Run anyway. Runs in the system tray." },
      { os: "mac", platform: "Mac", label: "Download disk image (182 MB)", url: "https://scrambl.duckdns.org/download/mac", note: "Apple Silicon and Intel. Unsigned: allow it once under Privacy & Security → Open Anyway." },
      { os: "iphone", store: "app-store", platform: "iPhone and iPad", label: "Get on the App Store", button: "Get on the App Store", url: "https://apps.apple.com/us/app/scrambl-private-chat/id6839503342", note: "Scrambl for iPhone and iPad, free on the App Store." },
      { os: "web", platform: "Web", label: "Open web app", button: "Open Scrambl", url: "https://scrambl.duckdns.org/", note: "Works in any modern browser." }
    ],
    screenshots: [
      { src: "assets/scrambl/group-chat.webp", caption: "Group chats with replies, reactions and photos" },
      { src: "assets/scrambl/temporary-chat.webp", caption: "Temporary chats that delete themselves" },
      { src: "assets/scrambl/invite.webp", caption: "Invite people with a link or QR code" },
      { src: "assets/scrambl/new-chat.webp", caption: "Start a steady or temporary chat" },
      { src: "assets/scrambl/blue-mint-light.webp", caption: "Blue-Mint light theme" }
    ]
  },
  {
    id: "redline-tones",
    name: "Redline Tones",
    repo: "FireDude17XL/redline-tones-releases", // public releases-only repo (source stays private)
    sourcePublic: false,
    tagline: "Turn your computer into a guitar rig.",
    tags: ["Audio", "Guitar", "Windows"],
    icon: "assets/redline-tones/icon.png",
    version: "1.5.2",
    released: "2026-12-04",
    about: [
      "Redline Tones turns your computer into a guitar rig: seven tube amp models, cabinets with movable mics, 32 pedals on a drag-and-drop pedalboard, a tuner and Tone Boards for your setlists. Plug into your audio interface and play.",
      "Plug in, pick your audio interface, set your input level, choose a tone. The first launch walks you through all four. Use headphones if your speakers share the interface; the input starts muted so it can't feed back."
    ],
    features: [
      "Seven built-in amp voices, from sparkling cleans and blues to plexi crunch and modern high gain, oversampled 4× for a smooth top end",
      "Load Neural Amp Modeler (.nam) captures in place of the built-in amps",
      "Cabinet section with six modelled cabs and two virtual mics, or load your own impulse responses",
      "32 pedals: gate, compressor, drives and fuzz, modulation, delays and reverb, wah, octave and pitch shifters, harmonizer, synth and more",
      "Free-form pedalboard with cables, where the chain order is the signal order; place pedals before or after the amp",
      "Built-in Recorder: record yourself, loop and overdub layers with undo, set a loop region, play along with a backing track and save to WAV",
      "Tone Library with favourites and recents, plus nine factory tones to start from",
      "Tone Boards: put your tones in setlist order and step through them with the arrow keys",
      "Built-in tuner and MIDI learn on any control"
    ],
    sections: [
      {
        title: "Requirements",
        bullets: [
          "Windows 10 or 11, 64-bit",
          "An audio interface with a guitar input (ASIO recommended)",
          "Headphones or studio monitors",
          "Installs for your user only; no admin rights needed",
          "Windows SmartScreen may warn about an unknown publisher; choose More info → Run anyway"
        ]
      }
    ],
    screenshots: []
  },
  {
    id: "groove",
    name: "Groove",
    repo: "FireDude17XL/groove-releases",          // public releases-only repo (not created yet)
    downloadsPublic: false,                      // no public release yet: page shows "Coming soon"; remove once v0.1.0 is published
    sourcePublic: false,
    tagline: "A vinyl record player for the music you're already playing.",
    tags: ["Music", "Windows"],
    icon: "assets/apps/groove/icon.png",
    version: "0.1.0",
    released: "2026-12-16",
    about: [
      "Groove turns whatever you're listening to into a record on a turntable. The song spins as a vinyl record with a moving tonearm, with the album sleeve beside it.",
      "It works with Spotify, Apple Music and any app that shows up in Windows' media controls. Flip through your album collection in a record crate and start music right from Groove."
    ],
    features: [
      "Now Playing: the album on a spinning record with the sleeve beside it, and real side letters (A/B, plus C/D on long albums pressed as two records)",
      "Immersive Mode: the artwork fills the screen behind a 3D turntable, with animated album covers where they exist and frosted glass that follows the cover's colours",
      "Widescreen artwork for albums without an animated cover",
      "Collection: flip through your Spotify or Apple Music albums in a record crate, or browse songs, artists and playlists, and play them from Groove",
      "Lyrics and song info panels",
      "Controls hide when the mouse rests, and Settings live in one window with pages"
    ],
    sections: [
      {
        title: "Requirements",
        bullets: [
          "Windows 10 or 11, 64-bit (uses Microsoft Edge WebView2, which the installer adds on Windows 10 if it's missing)",
          "Spotify Premium to start music from the Collection; showing what's playing works with any account",
          "Installs for your user only; no admin rights needed",
          "Windows SmartScreen may warn about an unknown publisher; choose More info → Run anyway"
        ]
      }
    ],
    screenshots: [
      { src: "assets/apps/groove/screenshots/now-playing.webp", caption: "Now Playing on a spinning record" },
      { src: "assets/apps/groove/screenshots/immersive.webp", caption: "Immersive Mode with a 3D turntable" },
      { src: "assets/apps/groove/screenshots/immersive-widescreen.webp", caption: "Widescreen artwork in Immersive Mode" },
      { src: "assets/apps/groove/screenshots/collection-crate.webp", caption: "Flip through your collection in a record crate" },
      { src: "assets/apps/groove/screenshots/collection-grid.webp", caption: "Album grid with sides and tracks" },
      { src: "assets/apps/groove/screenshots/settings.webp", caption: "Settings" }
    ]
  }
];
