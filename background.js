const log = (...a) => console.log('[AutoSkip BG]', ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function trustedClick(tabId) {
  const target = { tabId };
  let step = 'attach';
  let attached = false;
  try {
    await chrome.debugger.attach(target, '1.3');
    attached = true;
    log('Debugger attached to tab', tabId);
    await sleep(400); // let the page settle after the banner appears

    step = 'getPoint';
    const p = await chrome.tabs.sendMessage(tabId, { type: 'getPoint' });
    if (p.error) throw new Error(p.error);

    step = 'click';
    const send = (type, extra = {}) =>
      chrome.debugger.sendCommand(target, 'Input.dispatchMouseEvent', { type, x: p.x, y: p.y, ...extra });
    await send('mouseMoved');
    await sleep(80);
    await send('mousePressed', { button: 'left', buttons: 1, clickCount: 1 });
    await sleep(60);
    await send('mouseReleased', { button: 'left', buttons: 0, clickCount: 1 });
    log('Click sent at', Math.round(p.x), Math.round(p.y));
    return { ok: true };
  } catch (e) {
    log('FAILED at step', step, '-', e.message);
    return { ok: false, step, error: e.message };
  } finally {
    if (attached) {
      await chrome.debugger.detach(target).catch(e => log('Detach:', e.message));
    }
  }
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.type !== 'skip' || !sender.tab) return;
  trustedClick(sender.tab.id).then(reply);
  return true; // keep the channel open for the async reply
});

log('Service worker started');
