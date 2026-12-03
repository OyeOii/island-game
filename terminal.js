// "Hack the door" – a small pretend Linux terminal for the Room 1 door.
// The puzzle (a hidden file, a base64 "encrypted" password, a login with brute-force lockout) shows three real lessons:
// hidden files are easy to find, base64 is encoding not encryption, and rate limiting stops guessing.
// Nothing here is real security: the check runs in the browser, so reading the source also works (and is the hacker way).

const USER = 'admin';
const PASS_SHA256 = '5a0bea048b55b0569692c0d519e33b82d65ed6ff31b622f18b80f276e17e3b9c';   // sha256 of the password (decoded from .backup)
const B64 = 'bmFsYS1sb3Zlcy10dW5h';

const FILES = {
  'welcome.txt': 'Room 1 holds the project behind this island.\nOnly the admin account can open the door.',
  'note.txt': 'From linda:\nI moved the admin password into a hidden backup file.\nIt is "encrypted", so it is safe there... right? 😺',
  '.backup': `# door backup – do not share\nuser=${USER}\npass=${B64}`,
};
const HINTS = [
  'Hidden files start with a dot and do not show in a plain "ls". Try: ls -a',
  'Read the hidden file: cat .backup',
  'That password is base64 – encoding, not encryption. Try: base64 -d <text>',
  `You have the username and the password. Try: login ${USER}`,
];

async function sha256(text) {
  try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''); }
  catch (e) { return text === atob(B64) ? PASS_SHA256 : ''; }          // no WebCrypto (plain http): compare directly
}

let el = null;
export function openTerminal({ onSuccess, onSkip, onClose, ui, sfx = () => {} }) {
  if (!el) {
    el = document.createElement('div'); el.id = 'term';
    el.innerHTML = `<div class="tw"><div class="tbar"><i></i><i></i><i></i><span>oyeoii-door — ssh</span><button class="tx" aria-label="Close">✕</button></div>
      <div class="tout"></div><form class="tin"><span class="tps"></span><input autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="send"></form>
      <div class="tbtns"><button class="thint"></button><button class="tskip"></button></div></div>`;
    const css = document.createElement('style');
    css.textContent = `#term{position:fixed;inset:0;display:none;align-items:center;justify-content:center;background:rgba(0,10,8,.45);z-index:30;padding:12px}
#term.show{display:flex}
#term .tw{width:min(680px,100%);max-height:min(560px,88vh);display:flex;flex-direction:column;background:#0b1410;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.5);overflow:hidden;border:1px solid #1f3a2c}
#term .tbar{display:flex;align-items:center;gap:6px;padding:8px 12px;background:#16241d;color:#8fb8a0;font:600 12px ui-monospace,Menlo,monospace}
#term .tbar i{width:11px;height:11px;border-radius:50%;background:#ff5f56}#term .tbar i:nth-child(2){background:#ffbd2e}#term .tbar i:nth-child(3){background:#27c93f}
#term .tbar span{flex:1;text-align:center}#term .tx{background:none;border:0;color:#8fb8a0;font-size:16px;cursor:pointer}
#term .tout{flex:1;overflow:auto;padding:12px 14px 4px;color:#b6f5c9;font:14px/1.45 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;word-break:break-word;min-height:220px}
#term .tout .e{color:#ff7b72}#term .tout .h{color:#f2c14e}#term .tout .g{color:#59ff9c;font-weight:700}#term .tout .c{color:#7fa7ff}
#term .tin{display:flex;gap:6px;padding:4px 14px 10px;font:14px ui-monospace,Menlo,Consolas,monospace;color:#59ff9c}
#term .tin input{flex:1;background:transparent;border:0;outline:0;color:#e8fff0;font:inherit;caret-color:#59ff9c;min-width:0}
#term .tbtns{display:flex;gap:8px;justify-content:space-between;padding:8px 12px;background:#101c16;border-top:1px solid #1f3a2c}
#term .tbtns button{border:0;border-radius:999px;padding:7px 13px;font:600 13px system-ui,sans-serif;cursor:pointer}
#term .thint{background:#f2c14e;color:#1b1400}#term .tskip{background:#2a3b33;color:#cfe9db}`;
    document.head.appendChild(css); document.body.appendChild(el);
  }
  const out = el.querySelector('.tout'), form = el.querySelector('.tin'), input = el.querySelector('input'), ps = el.querySelector('.tps');
  let stage = 'cmd', hintN = 0, fails = 0, lockUntil = 0, done = false, lockTimer = null;
  const print = (text, cls) => { const d = document.createElement('div'); if (cls) d.className = cls; d.textContent = text; out.appendChild(d); out.scrollTop = out.scrollHeight; };
  const prompt = () => { ps.textContent = stage === 'pass' ? 'password:' : stage === 'user' ? 'username:' : 'guest@door:~$'; input.type = stage === 'pass' ? 'password' : 'text'; input.value = ''; };
  const close = () => { el.classList.remove('show'); clearInterval(lockTimer); document.removeEventListener('keydown', esc, true); onClose && onClose(); };
  const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  const prog = { hidden: false, backup: false, decoded: false };
  const hint = () => { const step = prog.decoded ? 3 : prog.backup ? 2 : prog.hidden ? 1 : 0; const h = HINTS[step]; hintN++; print(`💡 ${h}`, 'h'); if (hintN >= 2) skipBtn.textContent = ui.termSkipBig; };
  const win = (how) => {
    done = true; input.disabled = true;
    if (how === 'hack') { print('Authenticating…'); setTimeout(() => { print('ACCESS GRANTED ✔  The door is opening.', 'g'); setTimeout(() => { close(); onSuccess(); }, 1100); }, 500); }
    else { print('Recruiter pass accepted. Welcome in! 👋', 'g'); setTimeout(() => { close(); onSkip(); }, 900); }
  };
  async function tryLogin(user, pass) {
    if (Date.now() < lockUntil) return print(`Locked. Try again in ${Math.ceil((lockUntil - Date.now()) / 1000)}s.`, 'e');
    if (user === USER && (await sha256(pass)) === PASS_SHA256) return win('hack');
    fails++;
    print('Login failed: wrong username or password.', 'e'); sfx('denied');
    if (fails % 3 === 0) {
      lockUntil = Date.now() + 30000; setTimeout(() => sfx('alarm'), 350);
      print('🚨 3 failed logins – brute-force protection is on. Locked for 30 seconds.', 'e');
      print('(This is rate limiting: real systems slow down guessing the same way.)', 'c');
      hint();
    }
  }
  function run(line) {
    const raw = line.trim(); if (!raw) return;
    const [cmd, ...args] = raw.split(/\s+/); const a = args.join(' ');
    switch (cmd.toLowerCase()) {
      case 'help': print('Commands:\n  ls [-a]          list files\n  cat <file>       show a file\n  base64 -d <text> decode base64\n  whoami           who am I?\n  login [user]     log in\n  hint             get a hint\n  clear            clear the screen\n  skip             recruiter pass – just let me in\n  exit             close'); break;
      case 'ls': if (/-\w*a/.test(a)) { prog.hidden = true; print('.  ..  .backup  note.txt  welcome.txt'); } else print('note.txt  welcome.txt'); break;
      case 'cat': { const f = args[0]; if (!f) print('cat: which file?', 'e'); else if (FILES[f.replace(/^\.\//, '')] !== undefined) { const n = f.replace(/^\.\//, ''); if (n === '.backup') prog.hidden = prog.backup = true; print(FILES[n]); } else print(`cat: ${f}: No such file or directory`, 'e'); break; }
      case 'base64': case 'decode': {
        const text = args.filter((x) => !/^-/.test(x)).join('');
        if (cmd === 'base64' && !args.some((x) => /^-(d|-decode)$/.test(x))) { print(text ? btoa(unescape(encodeURIComponent(text))) : 'usage: base64 -d <text>'); break; }
        try { const d = decodeURIComponent(escape(atob(text))); if (text === B64) prog.decoded = true; print(d); } catch (e) { print('base64: invalid input', 'e'); } break; }
      case 'echo': { const m = raw.match(/^echo\s+(\S+)\s*\|\s*base64\s+(-d|--decode)/); if (m) { try { if (m[1] === B64) prog.decoded = true; print(atob(m[1])); } catch (e) { print('base64: invalid input', 'e'); } } else print(a); break; }
      case 'whoami': print('guest'); break;
      case 'id': print('uid=1000(guest) gid=1000(guest) groups=1000(guest)'); break;
      case 'pwd': print('/home/guest'); break;
      case 'sudo': print('guest is not in the sudoers file. This incident will be reported. 🙀', 'e'); break;
      case 'rm': print('rm: permission denied (nice try 😼)', 'e'); break;
      case 'cd': print('There is only one folder here. The door is the way in.'); break;
      case 'hint': hint(); break;
      case 'clear': out.innerHTML = ''; break;
      case 'skip': win('skip'); break;
      case 'exit': case 'quit': close(); break;
      case 'login': case 'ssh': case 'su':
        if (Date.now() < lockUntil) { print(`Locked. Try again in ${Math.ceil((lockUntil - Date.now()) / 1000)}s.`, 'e'); break; }
        if (args[0] && cmd !== 'ssh') { pending.user = args[0].replace(/@.*/, ''); stage = 'pass'; } else if (args[0]) { pending.user = args[0].replace(/@.*/, ''); stage = 'pass'; } else stage = 'user';
        break;
      default: print(`${cmd}: command not found. Type "help".`, 'e');
    }
  }
  const pending = { user: '' };
  form.onsubmit = async (e) => {
    e.preventDefault(); if (done) return;
    const v = input.value;
    if (stage === 'user') { print(`username: ${v}`); pending.user = v.trim(); stage = 'pass'; prompt(); return; }
    if (stage === 'pass') { print('password: ' + '•'.repeat(v.length)); stage = 'cmd'; prompt(); await tryLogin(pending.user, v); return; }
    print(`guest@door:~$ ${v}`, 'c'); run(v); prompt();
  };
  input.onkeydown = (e) => { if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter') sfx('key'); };
  const hintBtn = el.querySelector('.thint'), skipBtn = el.querySelector('.tskip');
  hintBtn.textContent = ui.termHint; skipBtn.textContent = ui.termSkip;
  hintBtn.onclick = () => { if (!done) { hint(); input.focus(); } };
  skipBtn.onclick = () => { if (!done) win('skip'); };
  el.querySelector('.tx').onclick = close;
  // fresh session each time
  out.innerHTML = ''; input.disabled = false; stage = 'cmd'; prompt();
  print('OYEOII-DOOR v1.0 · Room 1 · restricted', 'g');
  print('Only the admin can open this door. Can you get in?\nType "help" to see the commands.');
  el.classList.add('show'); document.addEventListener('keydown', esc, true);
  setTimeout(() => input.focus(), 50);
}
export const isTerminalOpen = () => !!(el && el.classList.contains('show'));
