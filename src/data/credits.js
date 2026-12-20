// About / Credits page data (Main menu > About & credits, src/ui/menu/about.js).
// Other builds: append third-party entries to THIRD_PARTY when you add assets or libraries.
// `href` values without a scheme are resolved against the site base (works under a subpath).

export const ABOUT = {
  title: 'Sir, We Have An Idiot Problem',
  blurb: 'A first-person roguelike tower defence against a robot invasion. Hold five chokepoints, call in support with arrow codes, and spend what the robots drop on anything that shoots back.',
  facts: [
    ['Engine', 'three.js r187 + Vite, plain ES modules'],
    ['Models & animation', 'Procedural, generated in code'],
    ['Audio & music', 'Recorded weapon & foley samples plus procedural Web Audio (see Sound below)'],
    ['Co-op', 'Host-authoritative, peer-to-peer over WebRTC (PeerJS)'],
    ['Saves', 'Local to this browser (localStorage)'],
  ],
  repo: 'https://github.com/ThatsALotOfBees2/sir-we-have-an-idiot-problem',
};

export const CREDITS = [
  { role: 'Game design, code, models & sound', who: 'The Sir, We Have An Idiot Problem team' },
  { role: 'Testing', who: 'Every trooper who walked into a gate on purpose' },
];

export const THIRD_PARTY = [
  { group: 'Typefaces', items: [
    { name: 'Archivo', by: 'The Archivo Project Authors (Omnibus-Type)', license: 'SIL Open Font License 1.1', href: 'licenses/Archivo-OFL.txt' },
    { name: 'JetBrains Mono', by: 'The JetBrains Mono Project Authors', license: 'SIL Open Font License 1.1', href: 'licenses/JetBrainsMono-OFL.txt' },
  ] },
  { group: 'Icons', items: [
    { name: 'Lucide (generic UI glyphs)', by: 'Lucide Icons and Contributors', license: 'ISC License', href: 'licenses/lucide-ISC.txt' },
    { name: 'Call-in, currency and HUD glyphs', by: 'Original drawings for this game', license: '—' },
  ] },
  { group: 'Textures & skies', items: [
    { name: 'HDRI skies and PBR texture sets', by: 'Poly Haven (polyhaven.com)', license: 'CC0 1.0 (public domain)', href: 'assets/CREDITS.md' },
  ] },
  { group: 'Models & animation', items: [
    { name: 'Soldier models + first-person arms (optional realistic look, ?models=real)', by: 'Microsoft Rocketbox, (c) 2020 Microsoft', license: 'MIT License', href: 'models/LICENSE-ROCKETBOX.md' },
    { name: 'Rifle animations', by: 'Mesh2Motion', license: 'CC0 1.0 (public domain)' },
  ] },
  { group: 'Sound', items: [
    { name: 'Firearm recordings and mechanical foley', by: 'Free Firearm Sound Library', license: 'CC0 1.0 (public domain)', href: 'assets/audio/CREDITS.md' },
  ] },
  { group: 'Libraries', items: [
    { name: 'three.js', by: 'three.js authors', license: 'MIT License', href: 'https://github.com/mrdoob/three.js/blob/dev/LICENSE' },
    { name: 'PeerJS', by: 'Michelle Bu, Eric Zhang and contributors', license: 'MIT License', href: 'https://github.com/peers/peerjs/blob/master/LICENSE' },
    { name: 'Vite (build tool)', by: 'VoidZero Inc. and Vite contributors', license: 'MIT License', href: 'https://github.com/vitejs/vite/blob/main/LICENSE' },
  ] },
];
