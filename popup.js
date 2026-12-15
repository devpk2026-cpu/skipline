const defaults = { enabled: true, debug: false, count: 0 };

chrome.storage.local.get(defaults).then(saved => {
  document.getElementById('count').textContent = saved.count;
  for (const key of ['enabled', 'debug']) {
    const box = document.getElementById(key);
    box.checked = saved[key];
    box.addEventListener('change', () => chrome.storage.local.set({ [key]: box.checked }));
  }
});
