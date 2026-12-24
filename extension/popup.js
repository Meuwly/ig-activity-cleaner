document.documentElement.lang = chrome.i18n.getUILanguage();

document.querySelectorAll('[data-i18n]').forEach((el) => {
  el.textContent = chrome.i18n.getMessage(el.dataset.i18n);
});

document.querySelectorAll('button').forEach((button) => {
  button.addEventListener('click', async () => {
    await chrome.tabs.create({ url: `https://www.instagram.com${button.dataset.path}` });
    window.close();
  });
});
