const settings = { enabled: true, debug: false, count: 0 };
const log = (...a) => settings.debug && console.log('[AutoSkip]', ...a);

// Load saved settings, then follow any changes made in the popup
chrome.storage.local.get(settings).then(saved => Object.assign(settings, saved));
chrome.storage.onChanged.addListener(changes => {
  for (const key in changes) settings[key] = changes[key].newValue;
});

const SELECTORS = [
  '.ytp-skip-ad-button',
  '.ytp-ad-skip-button-modern',
  '.ytp-ad-skip-button',
  '.ytp-ad-skip-button-slot button'
].join(',');

let busy = false;
let lastState = '';

// Log only when the state changes, to avoid flooding the console
function state(s) {
  if (s !== lastState) log(s);
  lastState = s;
}

function findButton() {
  if (!document.querySelector('.html5-video-player.ad-showing')) {
    state('No ad playing');
    return null;
  }
  for (const btn of document.querySelectorAll(SELECTORS)) {
    const r = btn.getBoundingClientRect();
    const visible = btn.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    if (r.width > 0 && r.height > 0 && visible && !btn.disabled) return btn;
  }
  state('Ad playing, waiting for a visible skip button');
  return null;
}

// The background script asks for the position AFTER attaching the debugger,
// because Chrome's debugging banner can change the page size
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.type !== 'getPoint') return;
  const btn = findButton();
  if (!btn) return reply({ error: 'button disappeared' });
  const r = btn.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const top = document.elementFromPoint(x, y);
  if (!top || !btn.contains(top)) {
    return reply({ error: 'button covered or off screen by: ' + (top ? top.className : 'nothing') });
  }
  log('Button position', Math.round(x), Math.round(y), btn.className);
  reply({ x, y });
});

async function tick() {
  if (!settings.enabled || busy || document.hidden) return;
  const btn = findButton();
  if (!btn) return;
  busy = true;
  let wait = 1000;
  state('Skip button found, requesting click');
  try {
    const res = await chrome.runtime.sendMessage({ type: 'skip' });
    log('Background replied:', res);
    await new Promise(r => setTimeout(r, 1000));
    // Success means the click was sent and that button is no longer showing
    if (res?.ok && (!btn.isConnected || !btn.checkVisibility() ||
        !document.querySelector('.ad-showing'))) {
      log('SUCCESS: ad skipped');
      await chrome.storage.local.set({ count: settings.count + 1 });
    } else {
      log('Skip failed, retrying in 3 seconds');
      wait = 3000;
    }
  } catch (e) {
    log('Error (reload this tab):', e.message);
    wait = 5000;
  }
  lastState = '';
  setTimeout(() => (busy = false), wait);
}

setInterval(tick, 500);
