// ---------------------------------------------------------------------------
// OYEOII Island – text shown in the game. Edit freely: plain HTML is allowed.
// Lines marked  ✏️  are placeholders for you to fill in.
// ---------------------------------------------------------------------------
export const UI = {
  title: 'OYEOII 🏝 ISLAND',
  subtitle: 'Walk the cat around the island and find all the signs',
  start: 'Start exploring',
  found: (n, total) => `Found ${n}/${total}`,
  next: '🐾 Next spot',
  open: (label) => `Open: ${label}`,
  close: 'Close',
  allFound: 'You found every spot on the island! 🎉',
  ouch: 'OUCH!', boom: 'BOOM!',
  coins: (n) => `<span class="coin"></span> ${n}`,
  chests: (n, total) => `Chests ${n}/${total}`,
  openChest: 'Open the treasure chest',
  gotCoin: '+1 coin! Check in at the Projects plant in the great hall',
  checkInTitle: 'Projects',
  soundToggle: 'Sound on / off', musicToggle: 'Music on / off',
  reset: '↺ Reset progress', resetConfirm: 'Click again to reset everything',
  checkInIntro: (coins) => `Each project unlocks with 1 coin from a treasure chest. You have <b>${coins}</b> <span class="coin"></span>.`,
  unlock: 'Unlock with <span class="coin"></span> 1',
  needCoin: 'Find a treasure chest to get a coin',
  locked: 'Locked project',
  roomLocked: (n, coins) => `<p>🔒 This room's project is still locked.</p><p>Open treasure chests 🧰 to collect coins, then check in at the <b>Projects</b> plant in the middle of the great hall to unlock it.</p><p>You have <b>${coins}</b> <span class="coin"></span>.</p>`,
  inRoom: (n) => `📍 Room ${n}`,
  unlocksRoom: (n) => `📍 Opens Room ${n}`,
  // the screen and laptop in Rooms 2-6
  roomWord: 'Room', lockedShort: 'Locked', inProgress: 'IN PROGRESS',
  screenLocked1: 'This project is still locked.', screenLocked2: 'Unlock it with a coin at the Projects plant.',
  slidesSoon: 'Slides coming soon', codeOnGithub: 'Code on GitHub ↗', codeSoon: 'Code coming soon',
  screenHint: 'Click the screen on the wall to look closer',
  // Room 1 door
  hackDoor: 'Hack the door', hackToOpen: '💻 This room has no key. Walk to its door and hack your way in.',
  doorHacked: '🔓 You hacked the door! Room 1 is open.', doorSkipped: '🔓 Room 1 is open. Welcome in!',
  termHint: '💡 Hint', termSkip: 'Recruiter? Skip ▶', termSkipBig: "Just let me in ▶",
  prev: '◀', next: '▶', playVideo: '▶ Video', stopVideo: '■ Slides', github: 'GitHub ↗', close: '✕ Close',
  videoSoon: 'Demo video coming soon', githubSoon: 'GitHub link coming soon', screenIsLocked: '🔒 Unlock this room at the Projects plant first',
  help: [
    '<b>Click / tap</b> the ground to walk there',
    '<b>WASD / arrows</b> to walk · <b>Shift</b> to run',
    '<b>Drag</b> to turn the camera · <b>scroll / pinch</b> to zoom',
    'Walk into a glowing circle, then press <b>E</b> or tap the button',
    'Watch out for crabs 🦀 · bump things into the sea 🌊',
    'Open treasure chests 🧰 for coins, spend them at <b>Projects</b>',
    'Press <b>T</b> to skip to the next time of day',
  ],
  // the short version on the round start card ("kb" lines only show on computers with a keyboard)
  introHelp: [
    { html: '<b>Click / tap</b> the ground to walk' },
    { html: '<b>WASD / arrows</b> walk · <b>Shift</b> run', kb: true },
    { html: '<b>Drag</b> to turn · <b>scroll / pinch</b> to zoom' },
    { html: 'Step into a glowing circle to open it' },
    { html: 'Mind the crabs 🦀 · bump things into the sea' },
    { html: 'Chests 🧰 give coins to unlock <b>Projects</b>' },
    { html: '<b>T</b> skips to the next time of day', kb: true },
  ],
};

// ---- the carved About-me signpost at the foot of the jetty. Keep each plank short (about 25 letters);
// icons: wave, shield, screen, chat, paw
export const SIGN = {
  planks: [
    { text: "Hi, I'm Linda", icon: 'wave' },
    { text: 'IT & Network Security', icon: 'shield' },
    { text: 'Web · Video · Marketing', icon: 'screen' },
    { text: 'EN · TH · ES', icon: 'chat' },
  ],
  story: "I moved from marketing into IT and I'm learning to keep networks safe, one certification at a time. I still build websites, edit videos and run a cat channel with 10K+ friends. Walk around, open the chests, and say hi!",
  hint: 'Press E or click to step back',
  hintTouch: 'Tap to step back',
};

// ---- the little chalkboard "Today's Menu" on the bar counter = Blog & Contact. Lines starting with # are headings.
export const MENU = {
  title: "Today's Menu",
  lines: ['#Contact', 'Find me on LinkedIn', 'linda-pattarawarin', '', 'Come say hi :)'],
  links: [
    { label: 'LinkedIn', url: 'https://www.linkedin.com/in/linda-pattarawarin/' },
  ],
};

// ---- the carved board in front of the Cat Room (far-west pavilion)
export const CAT_BOARD = {
  title: 'Cat Room',
  lines: [
    'Nala x Bahamas',
    'with Link & Amor',
    '',
    'Instagram  ·  @nala.bahamas',
    'Facebook  ·  travelholiccats',
    'TikTok  ·  @nalaxbahamas',
    '',
    'Step inside to see their photos',
  ],
  links: [
    { label: 'Instagram', url: 'https://www.instagram.com/nala.bahamas/' },
    { label: 'Facebook', url: 'https://www.facebook.com/travelholiccats' },
    { label: 'TikTok', url: 'https://www.tiktok.com/@nalaxbahamas' },
  ],
};

// ---- the carved credits board on the east jetty
export const CREDITS = {
  title: 'Credits',
  lines: [
    'Developed by OYEOII',
    'Models & illustration by OYEOII',
    'Inspiration: Blender Diary, Maldives, Thailand',
    'Special thanks: Bruno Simon',
    'Cat model "Cute Chubby Cat" by deko (Sketchfab)',
    'Island & buildings made in Blender',
    'Built with three.js',
  ],
  // the board cannot hold links, so these show as small buttons while you read it
  links: [
    { label: 'Cat model', url: 'https://sketchfab.com/3d-models/cute-chubby-cat-1de04206dde44ee6a86f89b0579e2305' },
    { label: 'three.js', url: 'https://threejs.org' },
    { label: 'Bruno Simon', url: 'https://bruno-simon.com' },
  ],
};

export const SPOTS = {
  About: {
    label: 'About me', icon: '👋', sign: true,   // opens the carved signpost (SIGN above) instead of a panel
    html: `
      <h2>Hi! It's me Oye or Linda.</h2>
      <p>A self-taught freelancer who loves coding, 3D technology and designing websites —
         happy working on my own or as part of a team.</p>
      <p>✏️ Add a few lines about what you're focusing on now, your skills and what kind of work you're looking for.</p>`,
  },
  Projects: {
    label: 'Projects', icon: '🛠️', checkIn: true,   // panel built from PROJECTS below
    html: `
      <h2>Projects</h2>
      <div class="card"><h3>OYEOII Island</h3>
        <p>This site: an island modelled in Blender and explored in the browser with three.js.</p></div>
      <div class="card"><h3>✏️ Project name</h3><p>✏️ One or two lines about it.</p>
        <p><a href="https://example.com" target="_blank" rel="noopener">✏️ Link</a></p></div>
      <div class="card"><h3>✏️ Project name</h3><p>✏️ One or two lines about it.</p></div>`,
  },
  Blog: {
    label: 'Contact', icon: '✉️', sign: true,   // zooms to the chalkboard menu on the bar (MENU above)
    html: '',
  },
  Cat: {
    label: 'Cat Room', icon: '🐱', sign: true,   // opens the carved board (CAT_BOARD above)
    html: '',
  },
  Credit: {
    label: 'Credits', icon: '⭐', sign: true,   // opens the carved credits board (CREDITS above); the html below is no longer shown
    html: `
      <h2>Credits</h2>
      <p>Cat model: <a href="https://sketchfab.com/3d-models/cute-chubby-cat-1de04206dde44ee6a86f89b0579e2305" target="_blank" rel="noopener">“Cute Chubby Cat”</a>
         by <a href="https://sketchfab.com/deko_ai" target="_blank" rel="noopener">deko</a> (Sketchfab Standard license).</p>
      <p>Island, buildings and scene: made in Blender.</p>
      <p>Built with <a href="https://threejs.org" target="_blank" rel="noopener">three.js</a>.</p>`,
  },
};

// ---------------------------------------------------------------------------
// The 7 guest rooms (6 water villas + the far-west pavilion).
// Set  placeholder: false  and write the html when a room gets real content.
// Placeholder rooms can be visited but do not count towards "Found x/y".
// ---------------------------------------------------------------------------
const room = (n) => ({
  label: `Room ${n}`, icon: '🚪', placeholder: true,
  html: `<h2>Room ${n}</h2><p>✏️ Coming soon — a project or link will live here.</p>`,
});
// Rooms 1-6 each show one project (Room 1 = PROJECTS[0] ... Room 6 = PROJECTS[5]); it stays locked until it is unlocked with a coin at the Projects plant.
const projectRoom = (n) => ({ label: `Room ${n}`, icon: '🚪', placeholder: true, project: n - 1 });
// Room 7 (the far-west pavilion) is the Cat Room: photo frames on the walls (cats-data.js) and a flower pot in the middle.
const catRoom = { label: 'Cat Room', icon: '🐾', placeholder: true,
  html: `<h2>Cat Room 🐾</h2><p>Nala, Link, Amor and Bahamas — walk round the room to see their photos.</p>
    <p><a href="https://www.instagram.com/nala.bahamas/" target="_blank" rel="noopener">Instagram</a> ·
       <a href="https://www.facebook.com/travelholiccats" target="_blank" rel="noopener">Facebook</a> ·
       <a href="https://www.tiktok.com/@nalaxbahamas" target="_blank" rel="noopener">TikTok</a></p>` };
export const ROOMS = { Room1: projectRoom(1), Room2: projectRoom(2), Room3: projectRoom(3), Room4: projectRoom(4), Room5: projectRoom(5), Room6: projectRoom(6), Room7: catRoom };

// ---------------------------------------------------------------------------
// Projects unlocked with coins at the Projects spot (the green plant in the great hall).
// There is one treasure chest per project, so a player who finds every chest can open everything.
// Keep this list at 6 items unless chests are added in Blender (build: Chests collection).
// ---------------------------------------------------------------------------
export const PROJECTS = [
  // Room 1 opens by hacking its door (terminal.js), not with a coin.
  { title: 'OYEOII Island', hackDoor: true,
    html: `<p>This site: an island I modelled in Blender and turned into a game with three.js. A cat explores it, opens chests and finds my work.</p>
      <p>It is also a small security project: no email on the page, GPS stripped from photos, HTTPS, and a door you just had to hack to get in here.</p>`,
    media: { slides: ['projects/p1/slide1.jpg', 'projects/p1/slide2.jpg', 'projects/p1/slide3.jpg', 'projects/p1/slide4.jpg', 'projects/p1/slide5.jpg', 'projects/p1/slide6.jpg', 'projects/p1/slide7.jpg'], video: '', github: '' } },
  // Rooms 2-6: security projects in progress. When one is done, fill in its media (see "projects/README.txt"):
  //   slides: image files shown on the screen in the room (16:9 JPG/PNG), in order
  //   video:  an MP4 file in projects/pN/ (plays on the screen) or a YouTube/Vimeo link (opens in a new tab)
  //   github: the repo link (the laptop on the desk opens it)
  { title: 'Network Traffic Analysis with Wireshark', html: `<p>🚧 In progress. Capturing and reading my own lab traffic: DNS, HTTP vs HTTPS, the TCP handshake and a simulated port scan.</p>`,
    media: { slides: [], video: '', github: '' } },
  { title: 'Small Office Network in Packet Tracer', html: `<p>🚧 In progress. A small office network with VLANs, DHCP, routing and access lists, built and tested in Cisco Packet Tracer.</p>`,
    media: { slides: [], video: '', github: '' } },
  { title: 'Security Review of My Own Websites', html: `<p>🚧 In progress. Headers, TLS, exposed data and a scan of sites I own, with every fix measured before and after.</p>`,
    media: { slides: [], video: '', github: '' } },
  { title: 'Home SOC Lab', html: `<p>🚧 In progress. A SIEM in my home lab that collects logs, detects an SSH brute-force attempt and raises an alert.</p>`,
    media: { slides: [], video: '', github: '' } },
  { title: 'Vulnerability Scan & Hardening', html: `<p>🚧 In progress. Scanning a lab server, fixing what was found and scanning again to show the difference.</p>`,
    media: { slides: [], video: '', github: '' } },
];

// ---------------------------------------------------------------------------
// Time of day, in seconds. The island starts in daylight for `firstDay`, then loops:
// sunset -> night -> sunrise -> day -> sunset ...   `blend` = how long each change takes.
// ---------------------------------------------------------------------------
export const TIME = { firstDay: 180, sunset: 300, night: 60, sunrise: 180, day: 300, blend: 40 };

// ---------------------------------------------------------------------------
// Sound (audio.js). Waves, wind, birds, crickets, the music and every effect are generated in the browser, so no files are needed.
// To use a recorded track instead of the generated tune, put the file in the island-game folder and name it here,
// e.g. musicFile: 'audio/island-music.mp3'  (check its licence first; add the credit to CREDITS if the licence asks for one).
// ---------------------------------------------------------------------------
export const AUDIO = { musicFile: '' };
