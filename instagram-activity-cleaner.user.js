// ==UserScript==
// @name         Instagram Activity Cleaner
// @name:fr      Instagram Activity Cleaner
// @namespace    ig-cleaner
// @version      5.5
// @description  Unlike all posts & reels, delete all your comments, delete your archived stories, unsend your DMs and delete chats on your side.
// @description:fr Retire tes J'aime, supprime tes commentaires et tes stories archivées, annule l'envoi de tes messages privés et supprime des discussions de ton côté.
// @author       Timothée Meuwly
// @match        https://www.instagram.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  // Script et extension installés en même temps : un seul des deux travaille
  if (document.documentElement.hasAttribute('data-ig-cleaner')) return;
  document.documentElement.setAttribute('data-ig-cleaner', '');

  // =====================================================================
  // SÉCURITÉ : le script ne clique JAMAIS sur un élément qui contient
  // un de ces mots. S'il en croise un, il s'arrête immédiatement.
  // =====================================================================
  const FORBIDDEN_WORDS = [
    'signaler', 'signalement', 'report',
    'bloquer', 'block',
    'restreindre', 'restrict',
  ];

  // ---------- Modes ----------
  // group "activity" : pages « Votre activité » (un onglet = une page)
  // viewerPath       : autre adresse où le mode reste affiché
  // group "dm"       : une discussion privée ouverte (onglets sur la même page)
  const MODES = {
    likes: {
      group: 'activity',
      path: '/your_activity/interactions/likes',
      key: 'igcleaner',
      icon: '♥',
      actionLabels: ["Je n'aime plus", 'Unlike'],
      texts: {
        fr: { title: "Retirer les J'aime", count: "J'aime retirés", done: 'retirés', tab: "♥ J'aime",
          hint: "Retire tous tes J'aime sur les posts et les réels." },
        en: { title: 'Unlike everything', count: 'likes removed', done: 'removed', tab: '♥ Likes',
          hint: 'Removes all your likes on posts and reels.' },
      },
    },
    comments: {
      group: 'activity',
      path: '/your_activity/interactions/comments',
      key: 'igcleaner_comments',
      icon: '💬',
      actionLabels: ['Supprimer', 'Delete'],
      texts: {
        fr: { title: 'Supprimer les commentaires', count: 'commentaires supprimés', done: 'supprimés', tab: '💬 Commentaires',
          hint: 'Supprime tous les commentaires que tu as écrits.' },
        en: { title: 'Delete comments', count: 'comments deleted', done: 'deleted', tab: '💬 Comments',
          hint: 'Deletes every comment you wrote.' },
      },
    },
    stories: {
      group: 'activity',
      path: '/archive/stories',
      viewerPath: '/stories/archive/',
      key: 'igcleaner_stories',
      icon: '🕒',
      danger: true,
      pause: { key: 'pause_story', range: [3000, 6000], min: 1 },
      texts: {
        fr: { title: 'Supprimer les stories archivées', count: 'stories supprimées', done: 'supprimées', tab: '🕒 Stories',
          pauseLabel: 'Pause entre deux stories',
          hint: 'Supprime toutes les stories de tes archives, une par une. Elles disparaissent aussi de tes stories à la une.' },
        en: { title: 'Delete archived stories', count: 'stories deleted', done: 'deleted', tab: '🕒 Stories',
          pauseLabel: 'Pause between stories',
          hint: 'Deletes every story in your archive, one by one. They also disappear from your highlights.' },
      },
    },
    unsend: {
      group: 'dm',
      key: 'igcleaner_unsend',
      icon: '↩',
      // Pause entre deux messages. Plus rapide = Instagram bloque plus vite.
      pause: { key: 'pause_message', range: [500, 500], min: 0.5 },
      texts: {
        fr: { title: "Annuler l'envoi", count: 'messages retirés', done: 'retirés', tab: '↩ Mes messages',
          pauseLabel: 'Pause entre deux messages',
          hint: "Retire TES messages de cette discussion, pour toi ET pour l'autre personne. Ne touche jamais à « Signaler »." },
        en: { title: 'Unsend my messages', count: 'messages unsent', done: 'unsent', tab: '↩ Unsend',
          pauseLabel: 'Pause between messages',
          hint: 'Unsends YOUR messages in this chat, for you AND the other person. Never touches "Report".' },
      },
    },
    deleteChat: {
      group: 'dm',
      key: 'igcleaner_deletechat',
      icon: '🗑',
      danger: true,
      texts: {
        fr: { title: 'Supprimer la discussion', count: 'discussion supprimée', done: 'supprimée', tab: '🗑 Discussion',
          hint: "Efface toute la discussion (aussi les messages de l'autre) de TON côté seulement. L'autre personne garde tout. Instagram ne permet pas d'effacer ses messages chez lui." },
        en: { title: 'Delete chat (for me)', count: 'chat deleted', done: 'deleted', tab: '🗑 Delete chat',
          hint: "Deletes the whole chat (their messages too) on YOUR side only. The other person keeps everything. Instagram can't delete their messages on their side." },
      },
    },
  };

  // Textes d'Instagram que le script cherche (FR + EN)
  const LABELS = {
    select: ['Sélectionner', 'Select'],
    unsend: ["Annuler l'envoi", 'Unsend'],
    chatInfo: [
      'Conversation information', 'Conversation info', 'Informations sur la conversation',
      'Infos sur la conversation', 'Informations de la conversation', 'Détails de la conversation',
    ],
    deleteChat: ['Supprimer la discussion', 'Supprimer la conversation', 'Delete chat', 'Delete conversation'],
    deleteConfirm: ['Supprimer', 'Delete'],
  };

  const CONFIG = {
    batchSize: 20, // éléments par lot
    pauseBetweenBatches: [8000, 15000], // pause aléatoire (ms) entre deux lots
  };
  const DEFAULT_PAUSE = { key: 'pause', range: CONFIG.pauseBetweenBatches, min: 1 };
  const DONATE_URL = 'https://ko-fi.com/meuwly';
  const LANG_KEY = 'igcleaner_lang';
  const DM_MODE_KEY = 'igcleaner_dm_mode';

  // ---------- Langues ----------
  const I18N = {
    fr: {
      ready: 'Prêt à démarrer',
      running: 'En cours…',
      batchDone: '{n} {done} · pause avant le prochain lot…',
      searching: "Recherche d'autres éléments…",
      loadingOlder: 'Chargement des anciens messages…',
      reloading: 'Rechargement de la page…',
      resuming: 'Reprise dans 4 secondes…',
      stopped: 'Arrêté',
      finished: 'Terminé ✔',
      chatDeleted: 'Discussion supprimée de ton côté ✔',
      chatFailed: 'Impossible de supprimer la discussion. Regarde la console (F12).',
      safetyStop: 'Arrêt de sécurité : bouton interdit détecté. Rien n\'a été cliqué.',
      unsafeStop: 'Arrêt de sécurité : bouton non reconnu. Regarde la console (F12).',
      blocked: 'Instagram ne supprime plus les messages. Réessaie plus tard.',
      someLeft: 'Terminé, mais Instagram ne propose pas de retirer certains messages.',
      startNotReached: "Bloqué : les anciens messages ne se chargent pas. Regarde la console (F12).",
      blockedWait: 'Instagram freine. Reprise automatique dans {min} min…',
      tabHidden: 'En pause : reviens sur cet onglet pour continuer',
      blocker: 'Nettoyage en cours · Échap pour arrêter',
      confirmDeleteChat: 'Supprimer toute cette discussion de ton côté ?\n\nL\'autre personne gardera tous les messages. Ça ne peut pas être annulé.',
      storyFailed: 'Impossible de supprimer la story. Regarde la console (F12).',
      storyBlocked: 'Instagram ne supprime plus les stories. Réessaie plus tard.',
      confirmStories: 'Supprimer TOUTES les stories de tes archives ?\n\nElles disparaîtront aussi de tes stories à la une. Celles encore en ligne seront supprimées aussi.',
      pauseSet: 'Pause réglée : {a} à {b} s',
      pauseLabel: 'Pause entre deux lots',
      to: 'à',
      seconds: 'secondes',
      start: '▶ Démarrer',
      stop: '■ Arrêter',
      keepOpen: 'Garde cet onglet ouvert pendant le nettoyage',
      minimize: 'Réduire',
      expand: 'Agrandir',
      language: 'Langue',
      donate: '☕ Faire un don',
      credit: 'Développé avec ❤ par Timothée Meuwly',
    },
    en: {
      ready: 'Ready to start',
      running: 'Running…',
      batchDone: '{n} {done} · pausing before next batch…',
      searching: 'Looking for more items…',
      loadingOlder: 'Loading older messages…',
      reloading: 'Reloading the page…',
      resuming: 'Resuming in 4 seconds…',
      stopped: 'Stopped',
      finished: 'Done ✔',
      chatDeleted: 'Chat deleted on your side ✔',
      chatFailed: 'Could not delete the chat. Check the console (F12).',
      safetyStop: 'Safety stop: forbidden button detected. Nothing was clicked.',
      unsafeStop: 'Safety stop: unknown button. Check the console (F12).',
      blocked: 'Instagram stopped deleting messages. Try again later.',
      someLeft: 'Done, but Instagram offers no Unsend on some messages.',
      startNotReached: 'Stuck: older messages are not loading. Check the console (F12).',
      blockedWait: 'Instagram is slowing us down. Resuming in {min} min…',
      tabHidden: 'Paused: come back to this tab to continue',
      blocker: 'Cleaning in progress · Esc to stop',
      confirmDeleteChat: 'Delete this whole chat on your side?\n\nThe other person will keep all messages. This cannot be undone.',
      storyFailed: 'Could not delete the story. Check the console (F12).',
      storyBlocked: 'Instagram stopped deleting stories. Try again later.',
      confirmStories: 'Delete ALL the stories in your archive?\n\nThey will also disappear from your highlights. Stories that are still live will be deleted too.',
      pauseSet: 'Pause set: {a} to {b} s',
      pauseLabel: 'Pause between batches',
      to: 'to',
      seconds: 'seconds',
      start: '▶ Start',
      stop: '■ Stop',
      keepOpen: 'Keep this tab open while cleaning',
      minimize: 'Minimize',
      expand: 'Expand',
      language: 'Language',
      donate: '☕ Donate',
      credit: 'Made with ❤ by Timothée Meuwly',
    },
  };

  const store = {
    get: (area, k) => { try { return area.getItem(k); } catch (e) { return null; } },
    set: (area, k, v) => { try { area.setItem(k, v); } catch (e) { /* stockage indisponible */ } },
    del: (area, k) => { try { area.removeItem(k); } catch (e) { /* stockage indisponible */ } },
  };

  let lang = store.get(localStorage, LANG_KEY)
    || ((navigator.language || '').toLowerCase().startsWith('fr') ? 'fr' : 'en');
  if (!I18N[lang]) lang = 'en';

  // Mode de la page actuelle (ou null si la page n'est pas gérée)
  function detectMode() {
    if (location.pathname.startsWith('/direct/t/')) {
      const saved = store.get(localStorage, DM_MODE_KEY);
      return MODES[saved] && MODES[saved].group === 'dm' ? saved : 'unsend';
    }
    return Object.keys(MODES).find((m) => [MODES[m].path, MODES[m].viewerPath]
      .some((path) => path && location.pathname.startsWith(path))) || null;
  }

  let mode = detectMode();
  const M = () => MODES[mode];
  const pauseConfig = () => M().pause || DEFAULT_PAUSE;
  const storageKey = (name) => M().key + '_' + name;

  function t(key, params = {}) {
    const all = { ...I18N[lang], ...(mode ? M().texts[lang] : {}), ...params };
    return (all[key] || key).replace(/\{(\w+)\}/g, (_, k) => (all[k] !== undefined ? all[k] : ''));
  }

  // Pause sauvegardée (en secondes), une par mode
  function loadPause() {
    CONFIG.pauseBetweenBatches = pauseConfig().range;
    try {
      const saved = JSON.parse(store.get(localStorage, storageKey(pauseConfig().key)));
      if (Array.isArray(saved) && saved.length === 2) {
        CONFIG.pauseBetweenBatches = saved.map((sec) => sec * 1000);
      }
    } catch (e) { /* réglage illisible : on garde la valeur par défaut */ }
  }

  // ---------- Outils ----------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rand = ([a, b]) => Math.floor(a + Math.random() * (b - a));
  let running = false;
  let total = 0;

  const log = (...a) => console.log('[IG Cleaner]', ...a);

  // Texte normalisé : minuscules, apostrophes et espaces unifiés
  const norm = (txt) => (txt || '')
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  // Visible à l'écran (marche aussi pour les barres "fixed")
  const isVisible = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  };

  const isDisabled = (el) =>
    el.disabled || el.getAttribute('aria-disabled') === 'true';

  // Tous les textes d'un élément : texte visible + aria-label (lui et ses enfants)
  function allTextOf(el) {
    const parts = [el.textContent, el.getAttribute('aria-label'), el.getAttribute('title')];
    el.querySelectorAll('[aria-label], [title]').forEach((c) => {
      parts.push(c.getAttribute('aria-label'), c.getAttribute('title'));
    });
    return norm(parts.filter(Boolean).join(' '));
  }

  const hasForbiddenWord = (el) => {
    const txt = allTextOf(el);
    return FORBIDDEN_WORDS.some((w) => txt.includes(w));
  };

  class SafetyStop extends Error {}

  // Clic "complet" + contrôle de sécurité AVANT chaque clic
  function realClick(el) {
    if (!el || hasForbiddenWord(el)) {
      log('⛔ SAFETY STOP — refused to click:', el, el && allTextOf(el));
      throw new SafetyStop('forbidden');
    }
    const opts = { bubbles: true, cancelable: true, view: window };
    el.dispatchEvent(new PointerEvent('pointerdown', opts));
    el.dispatchEvent(new MouseEvent('mousedown', opts));
    el.dispatchEvent(new PointerEvent('pointerup', opts));
    el.dispatchEvent(new MouseEvent('mouseup', opts));
    el.click();
  }

  function pressEscape() {
    const opts = { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true };
    (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', opts));
    document.dispatchEvent(new KeyboardEvent('keydown', opts));
  }

  // Cherche un élément dont le texte OU l'aria-label est EXACTEMENT un des libellés.
  // Renvoie l'élément cliquable le plus proche, sauf s'il contient un mot interdit :
  // dans ce cas on garde l'élément exact (jamais un conteneur plus large).
  function findByText(labels, root = document, { last = true } = {}) {
    const wanted = labels.map(norm);
    const nodes = root.querySelectorAll('button, [role="button"], [role="menuitem"], [aria-label], span, div');
    let found = null;
    for (const n of nodes) {
      const txt = norm(n.textContent);
      const aria = norm(n.getAttribute('aria-label'));
      const match = wanted.includes(aria) || wanted.includes(txt);
      if (match && isVisible(n)) {
        const clickable = n.closest('button, [role="button"], [role="menuitem"], a');
        let target = n;
        if (clickable && root.contains(clickable) && !hasForbiddenWord(clickable)) {
          const ctext = norm(clickable.textContent);
          if (!ctext || wanted.includes(ctext)) target = clickable;
        }
        if (!last) return target;
        found = target;
      }
    }
    return found;
  }

  function lastDialog() {
    const d = [...document.querySelectorAll('div[role="dialog"]')].filter(isVisible);
    return d[d.length - 1] || null;
  }

  async function waitFor(fn, timeout = 10000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const r = fn();
      if (r && (!Array.isArray(r) || r.length)) return r;
      await sleep(250);
    }
    return null;
  }

  // =====================================================================
  // MODE « Votre activité » : J'aime / commentaires
  // =====================================================================
  function getCheckboxes() {
    const sel = [
      '[data-testid="bulk_action_checkbox"]',
      '[aria-label="Toggle checkbox"]',
      '[aria-label*="case à cocher"]',
    ].join(',');
    return [...document.querySelectorAll(sel)].filter((e) => e.offsetParent !== null);
  }

  // Cases déjà cochées par le script : recliquer dessus les décocherait
  let tickedBoxes = new WeakSet();

  async function activityBatch(isActive) {
    // 1. Mode sélection
    if (!getCheckboxes().length) {
      const selectBtn = await waitFor(() => findByText(LABELS.select));
      if (!selectBtn || !isActive()) return 0;
      realClick(selectBtn);
      tickedBoxes = new WeakSet();
    }

    // 2. Cocher les éléments
    const boxes = await waitFor(getCheckboxes);
    if (!boxes || !isActive()) return 0;
    let count = 0;
    for (const box of boxes.slice(0, CONFIG.batchSize)) {
      if (!isActive()) return 0;
      count++;
      if (tickedBoxes.has(box)) continue;
      realClick(box);
      tickedBoxes.add(box);
      await sleep(rand([150, 400]));
    }

    // 3. Bouton d'action en bas (on attend qu'il soit actif)
    const dialogsBefore = document.querySelectorAll('div[role="dialog"]').length;
    const actionBtn = await waitFor(() => {
      const b = findByText(M().actionLabels);
      return b && !isDisabled(b) ? b : null;
    });
    if (!actionBtn) {
      log('Action button not found. Labels:', M().actionLabels);
      return 0;
    }
    if (!isActive()) return 0;
    log('Clicking action button', actionBtn);
    realClick(actionBtn);

    // 4. Confirmation dans la nouvelle fenêtre
    const dialog = await waitFor(() => {
      const all = document.querySelectorAll('div[role="dialog"]');
      return all.length > dialogsBefore || lastDialog() ? lastDialog() : null;
    }, 6000);
    if (!dialog) {
      log('No confirmation dialog found.');
      return 0;
    }
    const confirm = await waitFor(() => {
      const b = findByText(M().actionLabels, dialog);
      return b && b !== actionBtn ? b : null;
    }, 6000);
    if (!confirm) {
      log('Confirm button not found in dialog:', dialog.innerText);
      return 0;
    }
    if (!isActive()) return 0;
    log('Clicking confirm button', confirm);
    realClick(confirm);

    // 5. Attendre que la fenêtre se ferme
    const closed = await waitFor(() => !document.body.contains(dialog) || !isVisible(dialog), 15000);
    if (!closed) {
      log('Confirmation dialog did not close: batch not counted.');
      return 0;
    }
    tickedBoxes = new WeakSet();
    await sleep(2000);
    return count;
  }

  // =====================================================================
  // MODE « Annuler l'envoi » : retire MES messages d'une discussion
  // Clics autorisés : « Plus » d'un message, « Annuler l'envoi » et sa
  // confirmation (bouton rouge). Bouton inconnu = arrêt, jamais de clic.
  //
  // Adapté de instagram-dm-unsender 1.3
  // https://github.com/Maxhem2/Instagram-DM-Unsender
  //
  // MIT License - Copyright (c) 2026 Maxhem2
  //
  // Permission is hereby granted, free of charge, to any person obtaining a copy
  // of this software and associated documentation files (the "Software"), to deal
  // in the Software without restriction, including without limitation the rights
  // to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
  // copies of the Software, and to permit persons to whom the Software is
  // furnished to do so, subject to the following conditions:
  //
  // The above copyright notice and this permission notice shall be included in all
  // copies or substantial portions of the Software.
  //
  // THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
  // IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
  // FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
  // AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
  // LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
  // OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
  // SOFTWARE.
  // =====================================================================
  function createDmUnsender({ getPanelHost, getBlockerText, getPause, onDeleted, onSearchOlder, onTabHidden, onTabVisible, onEscape }) {
    const STYLE_ID = "igc-dm-style";
    const BLOCKER_ID = "igc-dm-blocker";
    const UNSEND_LABELS = LABELS.unsend.map(norm);

    const GROUP_ROW_SELECTOR = 'div[role="group"][tabindex="-1"], div[role="group"]';

    const POLL_MS = 50;
    const ACTIVE_PULSE_MS = 150;

    const SCROLL_CHUNK_RATIO = 0.82;
    const SCROLL_CHUNK_MIN_PX = 220;
    const SCROLL_SETTLE_MS = 150;
    const BOTTOM_STABLE_MS = 700;
    const BOTTOM_TIMEOUT_MS = 20000;
    const LOAD_OLDER_TIMEOUT_MS = 5000;
    const LOAD_OLDER_MAX_TRIES = 3;
    const FIRST_ROWS_TIMEOUT_MS = 20000;

    const MORE_BUTTON_DISCOVERY_TIMEOUT_MS = 1600;
    const MENU_OPEN_VERIFY_TIMEOUT_MS = 900;
    const UNSEND_BUTTON_DISCOVERY_TIMEOUT_MS = 1800;
    const CONFIRM_BUTTON_DISCOVERY_TIMEOUT_MS = 2200;
    const DELETION_TIMEOUT_MS = 10000;

    const MAX_ATTEMPTS_WITHOUT_MENU = 2;
    const MAX_CONSECUTIVE_FAILURES = 3;
    const MAX_STEPS_WITHOUT_PROGRESS = 500;

    const CHAT_START_AVATAR_MIN_PX = 72;
    const CHAT_START_AVATAR_MAX_PX = 128;
    const CHAT_START_AVATAR_EXPECTED_PX = 96;
    const CHAT_START_MAX_ANCESTOR_STEPS = 14;

    // Never click a button whose label matches one of these (fr, en, de, es, it, pt).
    const FORBIDDEN_LABEL = /signal|report|denunci|reportar|melden|segnal|bloqu|block|blocc|restrei|restrict|restring/;

    let activeRunId = 0; // 0 = à l'arrêt
    let lastRunId = 0;
    let inputBlockerInstalled = false;
    let currentTargetRow = null;
    let activePulseTimer = 0;
    let activeRow = null;
    let revealedNodes = [];
    let modifiedRows = [];
    let nextSyntheticRowId = 1;

    function isRunActive(runId) {
      return runId === activeRunId;
    }

    function injectStyle() {
      if (document.getElementById(STYLE_ID)) return;

      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = `
        #${BLOCKER_ID} {
          position: fixed;
          inset: 0;
          z-index: 2147483646;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: not-allowed;
        }

        #${BLOCKER_ID} span {
          padding: 13px 16px;
          border-radius: 999px;
          color: white;
          background: rgba(17, 24, 39, 0.82);
          font: 700 13px/1 system-ui, -apple-system, "Segoe UI", sans-serif;
          pointer-events: none;
        }

        [data-ig-dm-active-row="1"],
        [data-ig-dm-hover-row="1"] {
          outline: none !important;
        }

        [data-ig-dm-active-row="1"],
        [data-ig-dm-active-row="1"] *,
        [data-ig-dm-hover-row="1"],
        [data-ig-dm-hover-row="1"] * {
          transition: none !important;
          animation-duration: 0s !important;
        }

        [data-ig-dm-active-row="1"] [role="button"],
        [data-ig-dm-active-row="1"] button,
        [data-ig-dm-active-row="1"] a,
        [data-ig-dm-active-row="1"] [aria-label],
        [data-ig-dm-active-row="1"] [tabindex],
        [data-ig-dm-hover-row="1"] [role="button"],
        [data-ig-dm-hover-row="1"] button,
        [data-ig-dm-hover-row="1"] a,
        [data-ig-dm-hover-row="1"] [aria-label],
        [data-ig-dm-hover-row="1"] [tabindex] {
          opacity: 1 !important;
          visibility: visible !important;
          pointer-events: auto !important;
        }
      `;

      document.head.appendChild(style);
    }

    // Pendant le nettoyage, seuls le menu du script et Échap restent utilisables.
    function blockUserInput(event) {
      if (!activeRunId || !event.isTrusted) return;

      const isEscape = event.type === "keydown" && event.key === "Escape";
      if (event.target === getPanelHost() && !isEscape) return;

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();

      if (isEscape) onEscape();
    }

    function installInputBlocker() {
      if (inputBlockerInstalled) return;
      inputBlockerInstalled = true;

      const blockedEvents = [
        "auxclick",
        "beforeinput",
        "click",
        "contextmenu",
        "dblclick",
        "drag",
        "dragend",
        "dragenter",
        "dragleave",
        "dragover",
        "dragstart",
        "drop",
        "input",
        "keydown",
        "keypress",
        "keyup",
        "mousedown",
        "mouseenter",
        "mouseleave",
        "mousemove",
        "mouseout",
        "mouseover",
        "mouseup",
        "pointercancel",
        "pointerdown",
        "pointerenter",
        "pointerleave",
        "pointermove",
        "pointerout",
        "pointerover",
        "pointerup",
        "selectionchange",
        "touchcancel",
        "touchend",
        "touchmove",
        "touchstart",
        "wheel"
      ];

      for (const eventName of blockedEvents) {
        window.addEventListener(eventName, blockUserInput, { capture: true, passive: false });
      }
    }

    function showBlocker() {
      injectStyle();
      installInputBlocker();

      const blocker = document.createElement("div");
      const label = document.createElement("span");
      blocker.id = BLOCKER_ID;
      label.textContent = getBlockerText();
      blocker.appendChild(label);
      document.body.appendChild(blocker);
    }

    function wait(ms) {
      return new Promise((resolve) => setTimeout(resolve, ms));
    }

    async function waitWhileActive(ms, runId) {
      const started = performance.now();

      while (performance.now() - started < ms) {
        if (!isRunActive(runId)) return false;
        await wait(POLL_MS);
      }

      return isRunActive(runId);
    }

    async function waitUntil(check, runId, timeoutMs) {
      const started = performance.now();

      while (isRunActive(runId)) {
        if (check()) return true;
        if (performance.now() - started >= timeoutMs) return false;
        await wait(POLL_MS);
      }

      return false;
    }

    function isElement(node) {
      return node instanceof Element;
    }

    function rectOf(el) {
      return el.getBoundingClientRect();
    }

    function textOf(el) {
      return (el?.textContent || "").replace(/\s+/g, " ").trim();
    }

    function hasForbiddenLabel(el) {
      if (!isElement(el)) return true;

      const labels = [el.textContent, el.getAttribute("aria-label"), el.getAttribute("title")];

      el.querySelectorAll("[aria-label], [title]").forEach((child) => {
        labels.push(child.getAttribute("aria-label"), child.getAttribute("title"));
      });

      const normalized = labels
        .filter(Boolean)
        .join(" ")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();

      return FORBIDDEN_LABEL.test(normalized);
    }

    function isVisible(el) {
      if (!isElement(el) || !el.isConnected) return false;

      const r = rectOf(el);
      const cs = getComputedStyle(el);

      return (
        r.width > 0 &&
        r.height > 0 &&
        cs.display !== "none" &&
        cs.visibility !== "hidden" &&
        cs.opacity !== "0"
      );
    }

    function rectSummary(el) {
      if (!isElement(el) || !el.isConnected) return "rect=detached";

      const r = rectOf(el);
      return `rect={x:${Math.round(r.left)},y:${Math.round(r.top)},w:${Math.round(r.width)},h:${Math.round(r.height)}}`;
    }

    function describeElement(el) {
      if (!el) return "(null)";
      if (!isElement(el)) return String(el);

      const bits = [(el.tagName || "").toLowerCase()];

      for (const attr of ["role", "aria-haspopup", "aria-expanded", "tabindex"]) {
        const value = el.getAttribute(attr);
        if (value) bits.push(`${attr}=${JSON.stringify(value)}`);
      }

      bits.push(rectSummary(el));

      return bits.join(" ");
    }

    function describeRow(row) {
      if (!row) return "(no row)";

      return `row id=${getRowId(row) || "(none)"} type=${getRowType(row) || "(unknown)"} ${rectSummary(row)} text=${JSON.stringify(textOf(row).slice(0, 120))}`;
    }

    function isSingleSegmentInstagramPath(href) {
      if (!href) return false;

      try {
        const url = new URL(href, location.origin);
        if (url.origin !== location.origin) return false;

        const path = url.pathname.replace(/\/+$/, "");
        if (!path || path === "/" || !/^\/[^/]+$/.test(path)) return false;

        const segment = path.slice(1).toLowerCase();

        return ![
          "about",
          "accounts",
          "api",
          "challenge",
          "developer",
          "direct",
          "explore",
          "graphql",
          "legal",
          "oauth",
          "p",
          "reel",
          "reels",
          "stories",
          "web"
        ].includes(segment);
      } catch {
        return false;
      }
    }

    function looksScrollable(el) {
      if (!isVisible(el)) return false;

      const overflowY = getComputedStyle(el).overflowY;

      return (
        (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") &&
        el.scrollHeight > el.clientHeight + 40
      );
    }

    function scoreMessagesList(el) {
      if (!isElement(el)) return -Infinity;

      let score = 0;
      const pagelet = el.getAttribute("data-pagelet") || "";

      if (pagelet === "IGDMessagesList") score += 100;
      else if (/MessagesList/i.test(pagelet)) score += 70;
      else if (/IGD/i.test(pagelet) && /Messages/i.test(pagelet)) score += 50;

      if (looksScrollable(el)) score += 25;

      score += Math.min(el.querySelectorAll('div[role="group"][tabindex="-1"]').length, 30) * 4;

      if (el.querySelector('div[role="presentation"], img, video, canvas, span')) score += 15;

      return score;
    }

    function resolveMessagesList() {
      const candidates = new Set();

      document
        .querySelectorAll('[data-pagelet="IGDMessagesList"], [data-pagelet*="MessagesList"], [data-pagelet*="IGDMessages"]')
        .forEach((el) => candidates.add(el));

      const mainRoot = document.querySelector("main") || document.body;

      candidates.add(mainRoot);

      mainRoot.querySelectorAll("div").forEach((el) => {
        if (looksScrollable(el)) candidates.add(el);
      });

      document.querySelectorAll('div[role="group"][tabindex="-1"]').forEach((row) => {
        let cur = row.parentElement;

        for (let i = 0; i < 7 && cur; i++, cur = cur.parentElement) {
          candidates.add(cur);
        }
      });

      let best = null;
      let bestScore = -Infinity;

      for (const el of candidates) {
        const score = scoreMessagesList(el);

        if (score > bestScore) {
          bestScore = score;
          best = el;
        }
      }

      return best || document.querySelector('[data-pagelet="IGDMessagesList"]') || document.body;
    }

    // Le bloc qui défile vraiment : le plus proche parent défilant des messages.
    function findScrollingAncestor(el) {
      let fallback = null;

      for (let cur = el?.parentElement; cur && cur !== document.body; cur = cur.parentElement) {
        if (!/(auto|scroll|overlay)/.test(getComputedStyle(cur).overflowY)) continue;
        if (cur.scrollHeight > cur.clientHeight + 1) return cur;
        fallback = fallback || cur; // trop peu de messages pour défiler
      }

      return fallback;
    }

    function resolveScrollContainer(list) {
      const fromMessages = findScrollingAncestor(list.querySelector(GROUP_ROW_SELECTOR));
      if (fromMessages) return fromMessages;

      const root = document.scrollingElement || document.documentElement;
      const candidates = [];
      let cur = list;

      while (cur && cur !== document.body) {
        if (cur.scrollHeight > cur.clientHeight + 24) candidates.push(cur);
        cur = cur.parentElement;
      }

      candidates.push(root);

      let best = root;
      let bestScore = -Infinity;

      for (const el of candidates) {
        const overflowY = getComputedStyle(el).overflowY || "";
        const canScroll = el.scrollHeight > el.clientHeight + 24;

        let score = 0;

        if (canScroll) score += 100;
        if (/(auto|scroll|overlay)/i.test(overflowY)) score += 40;
        if (el === list) score -= 60;

        score += Math.min(el === root ? window.innerHeight : el.clientHeight || 0, window.innerHeight) / 100;

        if (score > bestScore) {
          bestScore = score;
          best = el;
        }
      }

      return best;
    }

    function getViewportRectForScroller(scroller) {
      const root = document.scrollingElement || document.documentElement;

      if (scroller === root || scroller === document.documentElement || scroller === document.body) {
        return {
          top: 0,
          bottom: window.innerHeight,
          height: window.innerHeight,
          left: 0,
          right: window.innerWidth,
          width: window.innerWidth,
        };
      }

      const r = rectOf(scroller);

      return {
        top: r.top,
        bottom: r.bottom,
        height: r.height,
        left: r.left,
        right: r.right,
        width: r.width,
      };
    }

    function getScrollerClientHeight(scroller) {
      const root = document.scrollingElement || document.documentElement;

      if (scroller === root || scroller === document.documentElement || scroller === document.body) {
        return window.innerHeight;
      }

      return scroller.clientHeight;
    }

    function getScrollerScrollTop(scroller) {
      const root = document.scrollingElement || document.documentElement;

      if (scroller === root || scroller === document.documentElement || scroller === document.body) {
        return window.scrollY || root.scrollTop || 0;
      }

      return scroller.scrollTop;
    }

    function setScrollerScrollTop(scroller, top, behavior = "auto") {
      const nextTop = Math.round(top);
      const root = document.scrollingElement || document.documentElement;

      if (scroller === root || scroller === document.documentElement || scroller === document.body) {
        window.scrollTo({ top: nextTop, behavior });
      } else {
        scroller.scrollTo({ top: nextTop, behavior });
      }
    }

    function scrollScrollerBy(scroller, delta, behavior = "auto") {
      setScrollerScrollTop(scroller, getScrollerScrollTop(scroller) + delta, behavior);
    }

    function ensureRowId(row) {
      if (!row || !row.isConnected) return "";

      if (!row.dataset.igDmMarkerRowId) {
        row.dataset.igDmMarkerRowId = String(nextSyntheticRowId++);
      }

      return row.dataset.igDmMarkerRowId;
    }

    function getRowId(row) {
      if (!row || !row.isConnected) return "";
      return row.dataset.igDmMarkerRowId || ensureRowId(row);
    }

    function isSmallLinkedProfileImage(img) {
      if (!isElement(img) || (img.tagName || "").toLowerCase() !== "img" || !isVisible(img)) return false;

      const link = img.closest("a[href]");
      if (!link || !isSingleSegmentInstagramPath(link.getAttribute("href"))) return false;

      const r = rectOf(img);

      return r.width >= 20 && r.width <= 56 && r.height >= 20 && r.height <= 56;
    }

    function hasIncomingAvatar(row) {
      if (!row || !row.isConnected) return false;

      for (const img of row.querySelectorAll('a[href] img')) {
        if (isSmallLinkedProfileImage(img)) return true;
      }

      return false;
    }

    function isInsideIncomingAvatar(el) {
      if (!el || !el.isConnected) return false;

      const link = el.closest("a[href]");
      if (!link || !isSingleSegmentInstagramPath(link.getAttribute("href"))) return false;

      const img = link.querySelector("img");

      return !!img && isSmallLinkedProfileImage(img);
    }

    function isTinySquareButton(el) {
      const r = rectOf(el);
      return r.width <= 48 && r.height <= 48;
    }

    function hasVisibleHeading(el) {
      if (!el || !el.isConnected) return false;

      for (const heading of el.querySelectorAll("h1, h2")) {
        if (isVisible(heading) && textOf(heading)) return true;
      }

      return false;
    }

    function hasSingleSegmentProfileLink(el) {
      if (!el || !el.isConnected) return false;

      for (const link of el.querySelectorAll("a[href]")) {
        if (isSingleSegmentInstagramPath(link.getAttribute("href"))) return true;
      }

      return false;
    }

    function isLargeChatStartProfileImage(img) {
      if (!isElement(img) || (img.tagName || "").toLowerCase() !== "img") return false;
      if (!img.isConnected || img.closest(GROUP_ROW_SELECTOR) || isInsideIncomingAvatar(img)) return false;

      const r = rectOf(img);
      const attrWidth = Number(img.getAttribute("width")) || 0;
      const attrHeight = Number(img.getAttribute("height")) || 0;
      const width = r.width || attrWidth;
      const height = r.height || attrHeight;

      if (!width || !height) return false;
      if (width < CHAT_START_AVATAR_MIN_PX || height < CHAT_START_AVATAR_MIN_PX) return false;
      if (width > CHAT_START_AVATAR_MAX_PX || height > CHAT_START_AVATAR_MAX_PX) return false;
      if (Math.abs(width - height) > 8) return false;

      return (
        attrWidth === CHAT_START_AVATAR_EXPECTED_PX ||
        attrHeight === CHAT_START_AVATAR_EXPECTED_PX ||
        Math.abs(width - CHAT_START_AVATAR_EXPECTED_PX) <= 24
      );
    }

    function findChatStartProfileCard(list) {
      if (!list || !list.isConnected) return null;

      const imgs = list.querySelectorAll('img[width="96"][height="96"], img[height="96"][width="96"], img');

      for (const img of imgs) {
        if (!isLargeChatStartProfileImage(img)) continue;

        let cur = img.parentElement;

        for (let depth = 0; depth < CHAT_START_MAX_ANCESTOR_STEPS && cur && cur !== list; depth++, cur = cur.parentElement) {
          if (!list.contains(cur)) break;
          if (cur.matches?.(GROUP_ROW_SELECTOR)) break;
          if (!isVisible(cur)) continue;

          if (hasVisibleHeading(cur) && hasSingleSegmentProfileLink(cur)) return cur;
        }
      }

      return null;
    }

    function isInsideChatStartProfileCard(node, card) {
      return !!node && !!card && (node === card || card.contains(node));
    }

    function isChatStartProfileCardVisible(list, scroller) {
      const card = findChatStartProfileCard(list);
      if (!card || !isVisible(card)) return false;

      const viewport = getViewportRectForScroller(scroller);
      const r = rectOf(card);

      return r.bottom > viewport.top + 4 && r.top < viewport.bottom - 4;
    }

    function hasMeaningfulText(el) {
      return textOf(el).length > 0;
    }

    function hasVisibleMeaningfulTextDescendant(el) {
      for (const child of el.querySelectorAll("span, div[dir='auto'], p")) {
        if (child === el) continue;
        if (!isVisible(child)) continue;
        if (isInsideIncomingAvatar(child)) continue;
        if (child.closest("div[role='presentation']")) continue;
        if (hasMeaningfulText(child)) return true;
      }

      return false;
    }

    function isStandaloneTextPayloadLeaf(el) {
      if (!isElement(el) || !el.isConnected || !isVisible(el)) return false;
      if (isInsideIncomingAvatar(el)) return false;
      if (el.closest("button, [role='button'], a")) return false;
      if (!hasMeaningfulText(el)) return false;

      const r = rectOf(el);

      if (r.width < 4 || r.height < 8) return false;

      return !hasVisibleMeaningfulTextDescendant(el);
    }

    function getPayloadLeaves(root) {
      const raw = [];

      function add(el) {
        if (!el || !el.isConnected || !isVisible(el) || isInsideIncomingAvatar(el)) return;
        raw.push(el);
      }

      root.querySelectorAll('div[role="presentation"]').forEach((el) => {
        const r = rectOf(el);
        const hasMedia = !!el.querySelector("img, video, canvas");
        const txt = textOf(el);

        if (r.width >= 20 && r.height >= 12 && (txt || hasMedia)) add(el);
      });

      root.querySelectorAll('[role="button"]').forEach((el) => {
        if (isTinySquareButton(el)) return;
        if (!el.querySelector("img, video, canvas")) return;

        const r = rectOf(el);

        if (r.width >= 60 && r.height >= 60) add(el);
      });

      root.querySelectorAll("img, video, canvas").forEach((media) => {
        if (isInsideIncomingAvatar(media)) return;

        const r = rectOf(media);

        if (r.width < 40 || r.height < 40) return;

        add(media.closest('[role="button"], div[role="presentation"]') || media.parentElement || media);
      });

      root.querySelectorAll("span, div[dir='auto'], p, div[role='none'] span").forEach((el) => {
        if (isStandaloneTextPayloadLeaf(el)) add(el);
      });

      const uniq = [];
      const seen = new Set();

      for (const el of raw) {
        if (seen.has(el)) continue;
        seen.add(el);
        uniq.push(el);
      }

      return uniq.filter((item) => !uniq.some((other) => other !== item && other.contains(item)));
    }

    function normalizeRowNodeFromLeaf(leaf, boundary) {
      if (!leaf || !leaf.isConnected || !boundary.contains(leaf)) return null;

      const group = leaf.closest(GROUP_ROW_SELECTOR);

      if (group && boundary.contains(group) && isVisible(group)) return group;

      let cur = leaf;

      while (cur.parentElement && cur.parentElement !== boundary) {
        const parent = cur.parentElement;
        const visibleChildren = Array.from(parent.children).filter((child) => isVisible(child));

        if (visibleChildren.length !== 1) break;

        cur = parent;
      }

      return cur;
    }

    function getBasePayloadElements(row) {
      return getPayloadLeaves(row);
    }

    function rowHasMessagePayload(row) {
      if (!row || !row.isConnected) return false;

      if (row.querySelector('div[role="presentation"], img, video, canvas')) return true;

      if (row.matches(GROUP_ROW_SELECTOR) && getPayloadLeaves(row).some((el) => isStandaloneTextPayloadLeaf(el))) {
        return true;
      }

      for (const btn of row.querySelectorAll('[role="button"]')) {
        if (!isTinySquareButton(btn) && btn.querySelector('div[role="presentation"], img, video, canvas')) return true;
      }

      return false;
    }

    // Une ligne parfois aussi étroite que son texte : on compare alors à toute la discussion.
    function getAlignmentRect(row) {
      const rowRect = rectOf(row);
      const scroller = findScrollingAncestor(row);
      const scrollerRect = scroller && rectOf(scroller);

      return scrollerRect && rowRect.width < scrollerRect.width * 0.6 ? scrollerRect : rowRect;
    }

    function isCenteredSystemLike(row, payload) {
      if (!row || !payload?.length) return false;
      if (row.matches(GROUP_ROW_SELECTOR) && hasIncomingAvatar(row)) return false;

      const union = buildUnionRect(payload);
      if (!union) return false;

      const rowRect = getAlignmentRect(row);
      const rowCenterX = rowRect.left + rowRect.width / 2;
      const payloadCenterX = (union.left + union.right) / 2;
      const offset = Math.abs(payloadCenterX - rowCenterX);
      const threshold = Math.min(90, Math.max(28, rowRect.width * 0.12));

      return offset <= threshold;
    }

    function isEmojiLikeText(value) {
      const text = String(value || "");

      try {
        return /[\p{Extended_Pictographic}\p{Emoji_Presentation}]/u.test(text);
      } catch {
        return /[\u{1F300}-\u{1FAFF}]/u.test(text);
      }
    }

    function hasEmojiOnlyPayload(row, payload) {
      if (!row || !payload?.length) return false;
      if (!row.matches(GROUP_ROW_SELECTOR)) return false;

      const text = payload.map((el) => textOf(el)).join("").trim();

      if (!text) return false;
      if (text.length > 24) return false;

      return isEmojiLikeText(text);
    }

    function hasOutgoingSpacerSignature(row) {
      if (!row || !row.isConnected) return false;
      if (hasIncomingAvatar(row)) return false;

      const widths = Array.from(row.querySelectorAll('[style*="--x-width"]'))
        .map((el) => {
          const style = el.getAttribute("style") || "";
          const match = style.match(/--x-width\s*:\s*([0-9.]+)px/i);
          return match ? Number(match[1]) : NaN;
        })
        .filter((num) => Number.isFinite(num));

      return widths.some((width) => width >= 80) && widths.some((width) => width <= 24);
    }

    function isSystemRow(row, payload = null) {
      if (!row || !row.isConnected) return false;

      const base = payload || getBasePayloadElements(row);

      if (!base.length) return false;
      if (hasEmojiOnlyPayload(row, base)) return false;
      if (rowHasMessagePayload(row) && !isCenteredSystemLike(row, base)) return false;

      const hasVisibleText = base.some((el) => hasMeaningfulText(el));

      if (!hasVisibleText) return false;

      return isCenteredSystemLike(row, base) && !row.querySelector('div[role="presentation"], img, video, canvas');
    }

    function isCandidateRow(row) {
      if (!isVisible(row)) return false;

      const payload = getBasePayloadElements(row);

      if (!payload.length) return false;

      for (const nested of row.querySelectorAll(GROUP_ROW_SELECTOR)) {
        if (nested !== row && isVisible(nested)) return false;
      }

      return true;
    }

    function sortInDomOrder(nodes) {
      return [...nodes].sort((a, b) => {
        if (a === b) return 0;

        const rel = a.compareDocumentPosition(b);

        if (rel & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
        if (rel & Node.DOCUMENT_POSITION_PRECEDING) return 1;

        return 0;
      });
    }

    function getCandidateRows(boundary) {
      const rows = new Set();
      const chatStartCard = findChatStartProfileCard(boundary);

      boundary.querySelectorAll(GROUP_ROW_SELECTOR).forEach((row) => {
        if (!isInsideChatStartProfileCard(row, chatStartCard) && isCandidateRow(row)) rows.add(row);
      });

      for (const leaf of getPayloadLeaves(boundary)) {
        if (isInsideChatStartProfileCard(leaf, chatStartCard)) continue;

        const row = normalizeRowNodeFromLeaf(leaf, boundary);

        if (row && row !== boundary && !isInsideChatStartProfileCard(row, chatStartCard) && isCandidateRow(row)) rows.add(row);
      }

      const ordered = sortInDomOrder(rows);

      const filtered = ordered.filter((row) => {
        if (isInsideChatStartProfileCard(row, chatStartCard)) return false;

        return !ordered.some((other) => other !== row && row.contains(other) && isCandidateRow(other));
      });

      filtered.forEach(ensureRowId);

      return filtered;
    }

    function getRowsInDomOrder(list) {
      return getCandidateRows(list);
    }

    function buildUnionRect(elements) {
      if (!elements.length) return null;

      let left = Infinity;
      let top = Infinity;
      let right = -Infinity;
      let bottom = -Infinity;

      for (const el of elements) {
        const r = rectOf(el);

        left = Math.min(left, r.left);
        top = Math.min(top, r.top);
        right = Math.max(right, r.right);
        bottom = Math.max(bottom, r.bottom);
      }

      if (!isFinite(left) || !isFinite(top) || !isFinite(right) || !isFinite(bottom)) return null;

      return { left, top, right, bottom };
    }

    // En cas de doute : "mine". Sans danger, car seul le menu de MES messages contient « Annuler l'envoi ».
    function classifyRow(row, payload) {
      if (isSystemRow(row, payload)) return "other";
      if (hasOutgoingSpacerSignature(row) && hasEmojiOnlyPayload(row, payload)) return "mine";

      const union = buildUnionRect(payload);
      if (!union) return null;

      const area = getAlignmentRect(row);
      const leftGap = Math.max(0, union.left - area.left);
      const rightGap = Math.max(0, area.right - union.right);

      if (rightGap + 24 < leftGap) return "mine";
      if (leftGap + 24 < rightGap) return "other";

      return hasIncomingAvatar(row) ? "other" : "mine";
    }

    function getRowType(row) {
      if (!row || !row.isConnected) return null;

      const payload = getBasePayloadElements(row);

      if (!payload.length) return null;

      return classifyRow(row, payload);
    }

    function rememberStyle(el, prop) {
      if (!el.__igDmStore) el.__igDmStore = {};
      if (!(prop in el.__igDmStore)) el.__igDmStore[prop] = el.style.getPropertyValue(prop);
    }

    function chooseDisplayValue(el) {
      if (!el || !(el instanceof Element)) return "block";
      if (el.matches("button, [role='button'], a")) return "inline-flex";
      if (el.matches("svg")) return "block";
      return "flex";
    }

    function isHiddenish(el) {
      if (!el || !el.isConnected) return false;

      const cs = getComputedStyle(el);
      const r = rectOf(el);

      return (
        cs.display === "none" ||
        cs.visibility === "hidden" ||
        Number(cs.opacity) < 0.95 ||
        cs.pointerEvents === "none" ||
        r.width === 0 ||
        r.height === 0
      );
    }

    function revealNode(el) {
      if (!el || !el.isConnected) return;
      if (!revealedNodes.includes(el)) revealedNodes.push(el);

      for (const prop of ["display", "visibility", "opacity", "pointer-events", "max-width", "max-height", "width", "height"]) {
        rememberStyle(el, prop);
      }

      const cs = getComputedStyle(el);

      if (cs.display === "none") el.style.setProperty("display", chooseDisplayValue(el), "important");

      el.style.setProperty("visibility", "visible", "important");
      el.style.setProperty("opacity", "1", "important");
      el.style.setProperty("pointer-events", "auto", "important");

      if (rectOf(el).width === 0) {
        el.style.setProperty("width", "auto", "important");
        el.style.setProperty("max-width", "none", "important");
      }

      if (rectOf(el).height === 0) {
        el.style.setProperty("height", "auto", "important");
        el.style.setProperty("max-height", "none", "important");
      }
    }

    function restoreRevealedNodes() {
      for (const el of revealedNodes) {
        if (!el || !el.isConnected || !el.__igDmStore) continue;

        for (const [prop, value] of Object.entries(el.__igDmStore)) {
          if (value) el.style.setProperty(prop, value);
          else el.style.removeProperty(prop);
        }

        delete el.__igDmStore;
      }

      revealedNodes = [];
    }

    function focusRow(row) {
      if (!row || !row.isConnected) return;
      if (!modifiedRows.includes(row)) modifiedRows.push(row);

      if (!row.__igDmOriginalTabindex) row.__igDmOriginalTabindex = row.getAttribute("tabindex");
      if (!row.hasAttribute("tabindex")) row.setAttribute("tabindex", "-1");

      row.setAttribute("data-ig-dm-active-row", "1");

      try {
        row.focus({ preventScroll: true });
      } catch {
        try {
          row.focus();
        } catch {}
      }
    }

    function clearFocusedRows() {
      for (const row of modifiedRows) {
        if (!row || !row.isConnected) continue;

        row.removeAttribute("data-ig-dm-active-row");
        row.removeAttribute("data-ig-dm-hover-row");

        if (row.__igDmOriginalTabindex === null) row.removeAttribute("tabindex");
        else if (typeof row.__igDmOriginalTabindex === "string") row.setAttribute("tabindex", row.__igDmOriginalTabindex);

        delete row.__igDmOriginalTabindex;
      }

      modifiedRows = [];
    }

    function findControlCandidates(row) {
      if (!row || !row.isConnected) return [];

      const out = new Set();

      row.querySelectorAll('[role="button"], button, a, [aria-label], [tabindex]').forEach((el) => {
        if (isInsideIncomingAvatar(el)) return;

        out.add(el);

        let cur = el.parentElement;

        while (cur && cur !== row.parentElement) {
          out.add(cur);
          if (cur === row) break;
          cur = cur.parentElement;
        }
      });

      row.querySelectorAll("*").forEach((el) => {
        if (isInsideIncomingAvatar(el)) return;

        const cs = getComputedStyle(el);

        if (
          isHiddenish(el) &&
          (el.querySelector('[role="button"], button, a, [aria-label], [tabindex]') ||
            cs.position === "absolute" ||
            cs.position === "fixed")
        ) {
          out.add(el);

          let cur = el.parentElement;

          while (cur && cur !== row.parentElement) {
            out.add(cur);
            if (cur === row) break;
            cur = cur.parentElement;
          }
        }
      });

      return [...out];
    }

    function focusBestInnerControl(row) {
      if (!row || !row.isConnected) return;

      const candidates = row.querySelectorAll('[role="button"], button, a, [tabindex]:not([tabindex="-1"])');

      for (const el of candidates) {
        if (!isVisible(el) || isInsideIncomingAvatar(el)) continue;

        try {
          el.focus({ preventScroll: true });
          return;
        } catch {}
      }
    }

    function getElementCenterPoint(el) {
      const r = rectOf(el);

      return {
        x: Math.round(r.left + r.width / 2),
        y: Math.round(r.top + r.height / 2),
      };
    }

    function getUnionCenterPoint(elements, fallback) {
      const union = buildUnionRect(elements);
      if (!union) return getElementCenterPoint(fallback);

      return {
        x: Math.round((union.left + union.right) / 2),
        y: Math.round((union.top + union.bottom) / 2),
      };
    }

    function dispatchMouseLikeEvent(target, type, point, extra = {}) {
      if (!target || !target.isConnected) return false;

      const init = {
        bubbles: !/enter|leave/i.test(type),
        cancelable: true,
        composed: true,
        clientX: point.x,
        clientY: point.y,
        screenX: point.x,
        screenY: point.y,
        button: 0,
        buttons: /down/i.test(type) ? 1 : 0,
        ...extra,
      };

      try {
        const docWindow = target.ownerDocument?.defaultView;

        if (/^pointer/i.test(type) && typeof (docWindow?.PointerEvent || PointerEvent) === "function") {
          const PointerEventCtor = docWindow?.PointerEvent || PointerEvent;
          target.dispatchEvent(new PointerEventCtor(type, {
            ...init,
            pointerId: 1,
            pointerType: "mouse",
            isPrimary: true,
          }));
        } else {
          const MouseEventCtor = docWindow?.MouseEvent || MouseEvent;
          target.dispatchEvent(new MouseEventCtor(type, init));
        }

        return true;
      } catch (error) {
        log(`Event dispatch failed for ${type}`, describeElement(target), error);
        return false;
      }
    }

    function hoverRow(row) {
      if (!row || !row.isConnected) return false;
      if (!modifiedRows.includes(row)) modifiedRows.push(row);

      row.setAttribute("data-ig-dm-hover-row", "1");

      const payload = getBasePayloadElements(row);
      const target = payload.length ? payload[0] : row;
      const point = payload.length ? getUnionCenterPoint(payload, row) : getElementCenterPoint(row);

      for (const el of [row, target]) {
        if (!el || !el.isConnected) continue;

        dispatchMouseLikeEvent(el, "pointerover", point, { relatedTarget: document.body });
        dispatchMouseLikeEvent(el, "pointerenter", point, { relatedTarget: document.body });
        dispatchMouseLikeEvent(el, "mouseover", point, { relatedTarget: document.body });
        dispatchMouseLikeEvent(el, "mouseenter", point, { relatedTarget: document.body });
        dispatchMouseLikeEvent(el, "pointermove", point);
        dispatchMouseLikeEvent(el, "mousemove", point);
      }

      return true;
    }

    function parseNumberAttr(el, attr) {
      const value = Number(el.getAttribute(attr));
      return Number.isFinite(value) ? value : NaN;
    }

    function isStaticThreeVerticalDotsSvg(svg) {
      if (!isElement(svg) || (svg.tagName || "").toLowerCase() !== "svg") return false;

      const viewBox = (svg.getAttribute("viewBox") || "").trim().replace(/\s+/g, " ");
      if (viewBox && viewBox !== "0 0 24 24") return false;

      const circles = Array.from(svg.querySelectorAll("circle"));
      if (circles.length !== 3) return false;

      const points = circles
        .map((circle) => ({
          cx: parseNumberAttr(circle, "cx"),
          cy: parseNumberAttr(circle, "cy"),
          r: parseNumberAttr(circle, "r"),
        }))
        .sort((a, b) => a.cy - b.cy);

      const expectedY = [6, 12, 18];

      return points.every((point, index) => {
        return (
          Math.abs(point.cx - 12) <= 0.75 &&
          Math.abs(point.cy - expectedY[index]) <= 0.75 &&
          Math.abs(point.r - 1.5) <= 0.75
        );
      });
    }

    function hasStaticThreeVerticalDotsIcon(el) {
      if (!el || !el.isConnected) return false;

      if ((el.tagName || "").toLowerCase() === "svg" && isStaticThreeVerticalDotsSvg(el)) return true;

      for (const svg of el.querySelectorAll("svg")) {
        if (isStaticThreeVerticalDotsSvg(svg)) return true;
      }

      return false;
    }

    function compactPathData(d) {
      return String(d || "").replace(/[\s,]+/g, "");
    }

    function isStaticUnsendSvg(svg) {
      if (!isElement(svg) || (svg.tagName || "").toLowerCase() !== "svg") return false;

      const viewBox = (svg.getAttribute("viewBox") || "").trim().replace(/\s+/g, " ");
      if (viewBox !== "0 0 24 24") return false;

      const paths = Array.from(svg.querySelectorAll("path")).map((path) => compactPathData(path.getAttribute("d")));
      if (paths.length < 2) return false;

      const hasOuterCirclePath = paths.some((d) => {
        return (
          d.includes("M12.5C5.659.5.55.66.512S5.65923.51223.5") &&
          d.includes("11.5-11.5S18.34.512.5")
        );
      });

      const hasBackArrowPath = paths.some((d) => {
        return (
          d.includes("M14.510H9.414l1.293-1.293") &&
          d.includes("C1811.57116.431014.510")
        );
      });

      return hasOuterCirclePath && hasBackArrowPath;
    }

    function hasStaticUnsendIcon(el) {
      if (!el || !el.isConnected) return false;

      if ((el.tagName || "").toLowerCase() === "svg" && isStaticUnsendSvg(el)) return true;

      for (const svg of el.querySelectorAll("svg")) {
        if (isStaticUnsendSvg(svg)) return true;
      }

      return false;
    }

    function hasUsableHitRect(el) {
      if (!el || !el.isConnected) return false;

      const r = rectOf(el);
      const cs = getComputedStyle(el);

      return r.width >= 10 && r.height >= 10 && cs.display !== "none" && cs.visibility !== "hidden";
    }

    function isStaticMoreMenuButton(el) {
      if (!isElement(el) || !el.isConnected) return false;
      if (isInsideIncomingAvatar(el)) return false;
      if (el.closest('[role="menu"]')) return false;

      const role = (el.getAttribute("role") || "").toLowerCase();
      const tag = (el.tagName || "").toLowerCase();
      const hasMenuPopup = (el.getAttribute("aria-haspopup") || "").toLowerCase() === "menu";

      if (role !== "button" && tag !== "button") return false;
      if (!hasMenuPopup || !hasStaticThreeVerticalDotsIcon(el)) return false;

      const r = rectOf(el);
      return r.width <= 80 && r.height <= 80;
    }

    function getMoreButtonSearchRoots(row) {
      const roots = [];
      const seen = new Set();

      function add(root) {
        if (!root || !root.isConnected || seen.has(root)) return;
        seen.add(root);
        roots.push(root);
      }

      add(row);

      let cur = row?.parentElement || null;

      for (let i = 0; i < 6 && cur; i++, cur = cur.parentElement) {
        add(cur);
      }

      add(resolveMessagesList());

      return roots;
    }

    function revealButtonPath(button, maxSteps = 8) {
      if (!button || !button.isConnected) return;

      let cur = button;
      let steps = 0;

      while (cur && cur.isConnected && steps < maxSteps) {
        revealNode(cur);
        cur = cur.parentElement;
        steps++;
      }

      button.querySelectorAll("svg, circle, path").forEach(revealNode);
    }

    function revealMoreButtonPath(button, row) {
      if (!button || !button.isConnected) return;

      let cur = button;
      let steps = 0;

      while (cur && cur.isConnected && steps < 8) {
        revealNode(cur);
        if (cur === row) break;
        cur = cur.parentElement;
        steps++;
      }

      button.querySelectorAll("svg, circle").forEach(revealNode);
    }

    function scoreMoreButtonForRow(button, row) {
      const buttonRect = rectOf(button);
      const rowRect = rectOf(row);
      const payload = getBasePayloadElements(row);
      const payloadRect = buildUnionRect(payload);

      const buttonCenterX = buttonRect.left + buttonRect.width / 2;
      const buttonCenterY = buttonRect.top + buttonRect.height / 2;
      const rowCenterY = rowRect.top + rowRect.height / 2;

      let score = 0;

      if (row.contains(button)) score += 1000;
      if (hasUsableHitRect(button)) score += 140;
      if (isVisible(button)) score += 80;

      const verticalOverlap = Math.min(buttonRect.bottom, rowRect.bottom) - Math.max(buttonRect.top, rowRect.top);
      if (verticalOverlap > 0) score += 320;

      score -= Math.abs(buttonCenterY - rowCenterY) * 4;

      if (payloadRect) {
        const payloadCenterY = (payloadRect.top + payloadRect.bottom) / 2;
        const nearestPayloadEdgeX = Math.min(
          Math.abs(buttonCenterX - payloadRect.left),
          Math.abs(buttonCenterX - payloadRect.right)
        );

        score -= Math.abs(buttonCenterY - payloadCenterY) * 2;
        score -= Math.min(nearestPayloadEdgeX, 240);

        if (buttonCenterY >= payloadRect.top - 28 && buttonCenterY <= payloadRect.bottom + 28) score += 160;
        if (getRowType(row) === "mine" && buttonCenterX <= payloadRect.left + 24) score += 90;
      }

      return score;
    }

    function getScoredMoreButtonCandidatesForRow(row) {
      if (!row || !row.isConnected) return [];

      const candidates = new Set();

      for (const root of getMoreButtonSearchRoots(row)) {
        root.querySelectorAll('[role="button"][aria-haspopup="menu"], button[aria-haspopup="menu"]').forEach((el) => {
          if (isStaticMoreMenuButton(el)) candidates.add(el);
        });
      }

      return [...candidates]
        .filter((button) => hasUsableHitRect(button) || isHiddenish(button) || isVisible(button))
        .map((button) => ({
          button,
          score: scoreMoreButtonForRow(button, row),
        }))
        .sort((a, b) => b.score - a.score);
    }

    function findMoreButtonForRow(row) {
      const scored = getScoredMoreButtonCandidatesForRow(row);
      return scored.length ? scored[0].button : null;
    }

    function isMoreButtonOfRow(button, row) {
      if (row.contains(button)) return true;

      const buttonRect = rectOf(button);
      const rowRect = rectOf(row);
      const centerY = buttonRect.top + buttonRect.height / 2;

      return buttonRect.height > 0 && centerY >= rowRect.top && centerY <= rowRect.bottom;
    }

    async function waitForMoreButton(row, runId, timeoutMs = MORE_BUTTON_DISCOVERY_TIMEOUT_MS) {
      const started = performance.now();

      while (performance.now() - started < timeoutMs) {
        if (!isRunActive(runId)) return null;
        if (!row || !row.isConnected) return null;

        pulseActiveRow();
        hoverRow(row);

        const candidate = findMoreButtonForRow(row);

        if (candidate && isMoreButtonOfRow(candidate, row)) {
          revealMoreButtonPath(candidate, row);

          if (hasUsableHitRect(candidate) || isVisible(candidate)) return candidate;
        }

        await wait(POLL_MS);
      }

      return null;
    }

    function getVisibleMenuLikeElements() {
      return Array.from(document.querySelectorAll('[role="menu"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]')).filter(isVisible);
    }

    function getExpandedMenuButtons() {
      return Array.from(document.querySelectorAll('[aria-haspopup="menu"][aria-expanded="true"]')).filter(isVisible);
    }

    function getVisibleDialogLikeElements() {
      return Array.from(document.querySelectorAll('[role="dialog"], [aria-modal="true"]')).filter((el) => {
        return isVisible(el) && !el.closest('[role="menu"]');
      });
    }

    function getMenuSnapshot() {
      return {
        menuLikeCount: getVisibleMenuLikeElements().length,
        expandedMenuButtonCount: getExpandedMenuButtons().length,
      };
    }

    function getMenuOpenState(button, beforeSnapshot = null) {
      const menuLike = getVisibleMenuLikeElements();
      const expandedButtons = getExpandedMenuButtons();

      if (button && button.isConnected && button.getAttribute("aria-expanded") === "true") {
        return {
          open: true,
          reason: "target button aria-expanded=true",
          menuLikeCount: menuLike.length,
          expandedMenuButtonCount: expandedButtons.length,
        };
      }

      if (beforeSnapshot && expandedButtons.length > beforeSnapshot.expandedMenuButtonCount) {
        return {
          open: true,
          reason: "new expanded menu button",
          menuLikeCount: menuLike.length,
          expandedMenuButtonCount: expandedButtons.length,
        };
      }

      if (beforeSnapshot && menuLike.length > beforeSnapshot.menuLikeCount) {
        return {
          open: true,
          reason: "new menu/menuitem appeared",
          menuLikeCount: menuLike.length,
          expandedMenuButtonCount: expandedButtons.length,
        };
      }

      return {
        open: false,
        reason: "no expanded target/new visible menu detected",
        menuLikeCount: menuLike.length,
        expandedMenuButtonCount: expandedButtons.length,
      };
    }

    async function waitForMenuOpenAfterNativeClick(button, beforeSnapshot, timeoutMs = MENU_OPEN_VERIFY_TIMEOUT_MS) {
      const started = performance.now();
      let lastState = getMenuOpenState(button, beforeSnapshot);

      while (performance.now() - started < timeoutMs) {
        lastState = getMenuOpenState(button, beforeSnapshot);
        if (lastState.open) return lastState;
        await wait(80);
      }

      return lastState;
    }

    function focusElementNoScroll(el) {
      if (!el || !el.isConnected) return false;

      try {
        el.focus({ preventScroll: true });
        return true;
      } catch {
        try {
          el.focus();
          return true;
        } catch {
          return false;
        }
      }
    }

    function getUnsendButtonAncestorForSvg(svg) {
      if (!svg || !svg.isConnected) return null;

      let cur = svg;

      for (let steps = 0; steps < 10 && cur; steps++, cur = cur.parentElement) {
        if (!isElement(cur)) continue;

        const role = (cur.getAttribute("role") || "").toLowerCase();
        const tag = (cur.tagName || "").toLowerCase();

        const isButtonish =
          role === "button" ||
          role === "menuitem" ||
          role === "menuitemradio" ||
          role === "menuitemcheckbox" ||
          tag === "button";

        if (!isButtonish) continue;
        if (!hasStaticUnsendIcon(cur)) continue;
        if (!hasUsableHitRect(cur) && !isVisible(cur)) continue;

        return cur;
      }

      return null;
    }

    function hasUnsendLabel(button) {
      return [button, ...button.querySelectorAll("span, div")].some((el) => UNSEND_LABELS.includes(norm(el.textContent)));
    }

    function scoreUnsendButton(button) {
      if (!button || !button.isConnected) return -Infinity;

      const r = rectOf(button);
      const role = (button.getAttribute("role") || "").toLowerCase();
      const tag = (button.tagName || "").toLowerCase();

      let score = 0;

      if (hasStaticUnsendIcon(button)) score += 1000;
      if (isVisible(button)) score += 240;
      if (hasUsableHitRect(button)) score += 160;
      if (role === "button") score += 90;
      if (role.startsWith("menuitem")) score += 110;
      if (tag === "button") score += 90;
      if (r.width >= 100) score += 80;
      if (r.height >= 24 && r.height <= 72) score += 80;
      if (currentTargetRow && !currentTargetRow.contains(button)) score += 80;

      const svg = button.querySelector("svg");

      if (svg) {
        const sr = rectOf(svg);
        if (sr.width >= 14 && sr.width <= 28 && sr.height >= 14 && sr.height <= 28) score += 80;
      }

      const centerY = r.top + r.height / 2;

      if (centerY >= 0 && centerY <= window.innerHeight) score += 40;

      return score;
    }

    function getScoredUnsendButtonCandidates() {
      const candidates = new Set();

      document.querySelectorAll('svg[viewBox="0 0 24 24"]').forEach((svg) => {
        if (!isStaticUnsendSvg(svg)) return;

        const button = getUnsendButtonAncestorForSvg(svg);

        if (button && !hasForbiddenLabel(button)) candidates.add(button);
      });

      // Secours si Instagram change l'icône : le texte exact, dans un menu ouvert
      if (!candidates.size) {
        document.querySelectorAll('[role="menu"]').forEach((menu) => {
          menu.querySelectorAll('button, [role="button"], [role^="menuitem"]').forEach((button) => {
            if (hasUnsendLabel(button) && !hasForbiddenLabel(button)) candidates.add(button);
          });
        });
      }

      return [...candidates]
        .filter((button) => button.isConnected && (hasUsableHitRect(button) || isVisible(button)))
        .map((button) => ({
          button,
          score: scoreUnsendButton(button),
        }))
        .sort((a, b) => b.score - a.score);
    }

    function findUnsendButton() {
      const scored = getScoredUnsendButtonCandidates();
      return scored.length ? scored[0].button : null;
    }

    async function waitForUnsendButton(runId, timeoutMs = UNSEND_BUTTON_DISCOVERY_TIMEOUT_MS) {
      const started = performance.now();
      let lastCandidate = null;

      while (performance.now() - started < timeoutMs) {
        if (!isRunActive(runId)) return null;

        const candidate = findUnsendButton();

        if (candidate) {
          lastCandidate = candidate;
          revealButtonPath(candidate);

          if (hasUsableHitRect(candidate) || isVisible(candidate)) return candidate;
        }

        await wait(50);
      }

      if (lastCandidate) revealButtonPath(lastCandidate);

      return lastCandidate;
    }

    function parseRgbColor(value) {
      const match = String(value || "").trim().match(/^rgba?\(([^)]+)\)$/i);
      if (!match) return null;

      const parts = match[1]
        .split(",")
        .map((part) => Number(part.trim()))
        .filter((num) => Number.isFinite(num));

      if (parts.length < 3) return null;

      return {
        r: parts[0],
        g: parts[1],
        b: parts[2],
        a: parts.length >= 4 ? parts[3] : 1,
      };
    }

    function isDestructiveColorValue(value) {
      const rgb = parseRgbColor(value);
      if (!rgb || rgb.a === 0) return false;

      return (
        rgb.r >= 170 &&
        rgb.g <= 140 &&
        rgb.b <= 160 &&
        rgb.r - rgb.g >= 45 &&
        rgb.r - rgb.b >= 35
      );
    }

    function hasDestructiveVisualStyle(el) {
      if (!el || !el.isConnected) return false;

      const cs = getComputedStyle(el);

      return (
        isDestructiveColorValue(cs.color) ||
        isDestructiveColorValue(cs.backgroundColor) ||
        isDestructiveColorValue(cs.borderTopColor) ||
        isDestructiveColorValue(cs.borderRightColor) ||
        isDestructiveColorValue(cs.borderBottomColor) ||
        isDestructiveColorValue(cs.borderLeftColor)
      );
    }

    function getDialogRank(dialog) {
      if (!dialog || !dialog.isConnected) return -Infinity;

      const r = rectOf(dialog);
      const z = Number.parseInt(getComputedStyle(dialog).zIndex, 10);

      let score = 0;

      if (dialog.getAttribute("aria-modal") === "true") score += 1000;
      if ((dialog.getAttribute("role") || "").toLowerCase() === "dialog") score += 800;
      if (Number.isFinite(z)) score += Math.min(Math.max(z, 0), 2147483647) / 1000000;
      if (r.width >= 240 && r.height >= 120) score += 200;

      if (r.left >= -10 && r.top >= -10 && r.right <= window.innerWidth + 10 && r.bottom <= window.innerHeight + 10) score += 120;

      return score;
    }

    function getVisibleDialogsRanked() {
      return getVisibleDialogLikeElements().sort((a, b) => getDialogRank(b) - getDialogRank(a));
    }

    function isPossibleFinalConfirmButton(button, dialog) {
      if (!isElement(button) || !button.isConnected) return false;
      if (!dialog || !dialog.contains(button)) return false;
      if (!isVisible(button)) return false;
      if (button.closest('[role="menu"]')) return false;
      if (button.disabled) return false;
      if ((button.tagName || "").toLowerCase() !== "button") return false;

      const r = rectOf(button);

      if (r.width < 60 || r.height < 24) return false;
      if (r.width > Math.max(window.innerWidth, 1200)) return false;
      if (r.height > 120) return false;
      if (!textOf(button)) return false;
      if (hasForbiddenLabel(button)) return false;
      if (button.querySelector("svg, img, video, canvas")) return false;

      return true;
    }

    function scoreFinalConfirmButton(button, dialog) {
      if (!button || !button.isConnected) return -Infinity;

      const buttonRect = rectOf(button);
      const dialogRect = rectOf(dialog);
      const cs = getComputedStyle(button);

      let score = 0;

      if (hasDestructiveVisualStyle(button)) score += 1500;
      if (isVisible(button)) score += 260;
      if (hasUsableHitRect(button)) score += 180;
      if ((button.tagName || "").toLowerCase() === "button") score += 220;
      if (button.getAttribute("tabindex") === "0") score += 90;
      if (textOf(button)) score += 60;
      if (!button.querySelector("svg, img, video, canvas")) score += 90;
      if (buttonRect.width >= 90) score += 80;
      if (buttonRect.height >= 28 && buttonRect.height <= 72) score += 120;
      if (buttonRect.top >= dialogRect.top + dialogRect.height * 0.45) score += 80;

      const centerX = buttonRect.left + buttonRect.width / 2;

      if (centerX >= dialogRect.left && centerX <= dialogRect.right) score += 40;

      const fontWeight = Number.parseInt(cs.fontWeight, 10);

      if (Number.isFinite(fontWeight) && fontWeight >= 500) score += 30;

      return score;
    }

    function getScoredFinalConfirmButtonCandidates() {
      const out = [];

      for (const dialog of getVisibleDialogsRanked()) {
        for (const button of Array.from(dialog.querySelectorAll("button"))) {
          if (!isPossibleFinalConfirmButton(button, dialog)) continue;

          out.push({
            button,
            dialog,
            score: scoreFinalConfirmButton(button, dialog),
            destructive: hasDestructiveVisualStyle(button),
          });
        }
      }

      return out.sort((a, b) => b.score - a.score);
    }

    function findFinalConfirmButton() {
      const scored = getScoredFinalConfirmButtonCandidates();

      const destructive = scored.find((item) => item.destructive);

      // No red button means no click: never fall back to another button.
      return destructive ? destructive.button : null;
    }

    async function waitForFinalConfirmButton(runId, timeoutMs = CONFIRM_BUTTON_DISCOVERY_TIMEOUT_MS) {
      const started = performance.now();
      let lastCandidate = null;

      while (performance.now() - started < timeoutMs) {
        if (!isRunActive(runId)) return null;

        const candidate = findFinalConfirmButton();

        if (candidate) {
          lastCandidate = candidate;
          revealButtonPath(candidate, 6);

          if (hasUsableHitRect(candidate) || isVisible(candidate)) return candidate;
        }

        await wait(50);
      }

      if (lastCandidate) revealButtonPath(lastCandidate, 6);

      return lastCandidate;
    }

    function getRowContentKey(row) {
      const payload = getPayloadLeaves(row);
      const media = [...row.querySelectorAll("img, video")].map((el) => el.currentSrc || el.src);
      return [payload.length, ...payload.map(textOf), ...media].join("|");
    }

    async function closeOpenMenu(button) {
      if (button.isConnected && button.getAttribute("aria-expanded") === "true") {
        button.click();
      } else if (getVisibleMenuLikeElements().length) {
        document.activeElement?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true })
        );
      }

      await wait(SCROLL_SETTLE_MS);
    }

    function refuseClick(reason, button) {
      log(reason, describeElement(button));
      return "unsafe";
    }

    // Returns "deleted", "no-menu", "failed", "unsafe" or "stopped".
    async function unsendRow(row, runId) {
      const contentKey = getRowContentKey(row);

      currentTargetRow = row;
      activateMineRow(row);

      const moreButton = await waitForMoreButton(row, runId);
      if (!isRunActive(runId)) return "stopped";
      if (!moreButton) return "no-menu";

      const beforeSnapshot = getMenuSnapshot();
      focusElementNoScroll(moreButton);
      moreButton.click();

      const openState = await waitForMenuOpenAfterNativeClick(moreButton, beforeSnapshot);
      stopActivePulse();
      if (!isRunActive(runId)) return "stopped";
      if (!openState.open) return "no-menu";

      const unsendButton = await waitForUnsendButton(runId);
      if (!isRunActive(runId)) return "stopped";

      if (!unsendButton) {
        await closeOpenMenu(moreButton);
        return "no-menu";
      }

      if (hasForbiddenLabel(unsendButton) || !(hasStaticUnsendIcon(unsendButton) || hasUnsendLabel(unsendButton))) {
        return refuseClick("Unsafe menu button, stopping", unsendButton);
      }

      focusElementNoScroll(unsendButton);
      unsendButton.click();

      const confirmButton = await waitForFinalConfirmButton(runId);
      if (!isRunActive(runId)) return "stopped";
      if (!confirmButton) {
        log("No safe confirmation button found, nothing clicked");
        pressEscape();
        await wait(SCROLL_SETTLE_MS);
        return "failed";
      }

      if (hasForbiddenLabel(confirmButton) || !hasDestructiveVisualStyle(confirmButton)) {
        return refuseClick("Unsafe confirmation button, stopping", confirmButton);
      }

      focusElementNoScroll(confirmButton);
      confirmButton.click();
      clearSyntheticActivation();

      const dialogClosed = () => !confirmButton.isConnected || !isVisible(confirmButton);
      const rowGone = () => !row.isConnected || getRowContentKey(row) !== contentKey;
      const deleted = await waitUntil(() => dialogClosed() && rowGone(), runId, DELETION_TIMEOUT_MS);

      if (deleted) return "deleted";

      return isRunActive(runId) ? "failed" : "stopped";
    }

    function activateMineRow(row) {
      if (!row || !row.isConnected) return false;
      if (getRowType(row) !== "mine" || isSystemRow(row)) return false;

      clearSyntheticActivation();

      activeRow = row;
      focusRow(row);

      for (const el of findControlCandidates(row)) {
        if (isHiddenish(el)) revealNode(el);
      }

      focusBestInnerControl(row);
      startActivePulse();

      return true;
    }

    function pulseActiveRow() {
      if (!activeRow || !activeRow.isConnected) return;

      focusRow(activeRow);

      for (const el of findControlCandidates(activeRow)) {
        if (isHiddenish(el)) revealNode(el);
      }

      focusBestInnerControl(activeRow);
    }

    function startActivePulse() {
      stopActivePulse();
      activePulseTimer = window.setInterval(() => pulseActiveRow(), ACTIVE_PULSE_MS);
    }

    function stopActivePulse() {
      if (activePulseTimer) {
        clearInterval(activePulseTimer);
        activePulseTimer = 0;
      }
    }

    function clearSyntheticActivation() {
      stopActivePulse();
      clearFocusedRows();
      restoreRevealedNodes();
      activeRow = null;
    }

    async function scrollToNewestMessage(runId) {
      const started = performance.now();
      let lastHeight = -1;
      let stableSince = started;

      while (isRunActive(runId) && performance.now() - started < BOTTOM_TIMEOUT_MS) {
        const scroller = resolveScrollContainer(resolveMessagesList());

        if (scroller.scrollHeight !== lastHeight) {
          lastHeight = scroller.scrollHeight;
          stableSince = performance.now();
        }

        setScrollerScrollTop(scroller, scroller.scrollHeight);

        if (performance.now() - stableSince >= BOTTOM_STABLE_MS) return;

        await wait(SCROLL_SETTLE_MS);
      }
    }

    async function scrollChunkUp(scroller) {
      const before = getScrollerScrollTop(scroller);
      const amount = Math.max(SCROLL_CHUNK_MIN_PX, getScrollerClientHeight(scroller) * SCROLL_CHUNK_RATIO);

      scrollScrollerBy(scroller, -amount);
      await wait(SCROLL_SETTLE_MS);

      return Math.abs(getScrollerScrollTop(scroller) - before) > 2;
    }

    // At the very top: give Instagram time to load older messages.
    async function waitForOlderMessages(scroller, runId) {
      const countRows = () => document.querySelectorAll(GROUP_ROW_SELECTOR).length;
      const height = scroller.scrollHeight;
      const rowCount = countRows();
      const loaded = () => scroller.scrollHeight !== height || countRows() !== rowCount;

      for (let attempt = 0; attempt < LOAD_OLDER_MAX_TRIES; attempt++) {
        if (await waitUntil(loaded, runId, LOAD_OLDER_TIMEOUT_MS)) return true;
        if (!isRunActive(runId)) return false;

        scrollScrollerBy(scroller, SCROLL_CHUNK_MIN_PX);
        await wait(SCROLL_SETTLE_MS);
        scrollScrollerBy(scroller, -SCROLL_CHUNK_MIN_PX * 2);

        // Après beaucoup de suppressions, la liste peut être trop courte pour défiler :
        // on signale quand même le défilement à Instagram.
        for (const target of new Set([scroller, resolveMessagesList()])) {
          target.dispatchEvent(new WheelEvent("wheel", { deltaY: -SCROLL_CHUNK_MIN_PX, bubbles: true, cancelable: true }));
          target.dispatchEvent(new Event("scroll"));
        }
      }

      return false;
    }

    // Onglet caché : le navigateur ralentit tout, les menus ne s'ouvrent plus à temps.
    async function waitForVisibleTab(runId) {
      if (!document.hidden) return;
      onTabHidden();
      await waitUntil(() => !document.hidden, runId, Infinity);
      onTabVisible();
    }

    // Returns "finished" (start of the chat reached), "skipped" (reached, some messages left), "incomplete", "blocked", "unsafe" or "stopped".
    async function unsendConversation(runId) {
      const threadPath = location.pathname;
      const skippedRows = new WeakSet();
      const attemptsWithoutMenu = new Map();
      let consecutiveFailures = 0;
      let stepsWithoutProgress = 0;
      let lastHeight = 0;
      let skippedCount = 0;
      let reachedStart = false;

      const endOfPass = () => {
        const list = resolveMessagesList();
        const scroller = resolveScrollContainer(list);
        const rows = getRowsInDomOrder(list);
        log("End of pass", JSON.stringify({
          reachedStart,
          skippedCount,
          rows: rows.length,
          mine: rows.filter((row) => getRowType(row) === "mine").length,
          list: describeElement(list),
          scroller: describeElement(scroller),
          scrollTop: getScrollerScrollTop(scroller),
          scrollHeight: scroller.scrollHeight,
        }));

        if (!reachedStart) return "incomplete";
        return skippedCount ? "skipped" : "finished";
      };

      const isSkipped = (row) =>
        skippedRows.has(row) || attemptsWithoutMenu.get(getRowContentKey(row)) >= MAX_ATTEMPTS_WITHOUT_MENU;

      await waitForVisibleTab(runId);
      await waitUntil(() => getRowsInDomOrder(resolveMessagesList()).length > 0, runId, FIRST_ROWS_TIMEOUT_MS);
      await scrollToNewestMessage(runId);

      while (isRunActive(runId) && location.pathname === threadPath) {
        await waitForVisibleTab(runId);
        if (!isRunActive(runId)) break;

        const list = resolveMessagesList();
        const scroller = resolveScrollContainer(list);
        const row = getRowsInDomOrder(list)
          .reverse()
          .find((candidate) => getRowType(candidate) === "mine" && !isSkipped(candidate));

        if (row) {
          row.scrollIntoView({ behavior: "auto", block: "center", inline: "nearest" });
          await wait(SCROLL_SETTLE_MS);
          if (!isRunActive(runId) || location.pathname !== threadPath) break;
          if (!row.isConnected) continue;

          const result = await unsendRow(row, runId);
          clearSyntheticActivation();

          if (result === "stopped" || result === "unsafe") return result;

          if (result === "deleted") {
            onDeleted();
            consecutiveFailures = 0;
            stepsWithoutProgress = 0;
            if (!(await waitWhileActive(getPause(), runId))) break;
            continue;
          }

          if (document.hidden) continue; // onglet caché entre-temps : on réessaiera ce message

          log(`Message skipped (${result})`, describeRow(row));
          skippedRows.add(row);
          skippedCount += 1;

          if (result === "no-menu") {
            const key = getRowContentKey(row);
            attemptsWithoutMenu.set(key, (attemptsWithoutMenu.get(key) || 0) + 1);
          } else {
            consecutiveFailures += 1;

            const dialogStuck = getVisibleDialogLikeElements().length > 0;
            if (dialogStuck || consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) return "blocked";
          }

          continue;
        }

        onSearchOlder();

        if (scroller.scrollHeight !== lastHeight) {
          lastHeight = scroller.scrollHeight;
          stepsWithoutProgress = 0;
        } else if (++stepsWithoutProgress >= MAX_STEPS_WITHOUT_PROGRESS) {
          break;
        }

        if (await scrollChunkUp(scroller)) continue;
        if (isChatStartProfileCardVisible(list, scroller)) {
          reachedStart = true;
          break;
        }
        if (!(await waitForOlderMessages(scroller, runId))) break;
      }

      return isRunActive(runId) && location.pathname === threadPath
        ? endOfPass()
        : "stopped";
    }

    function stop() {
      activeRunId = 0;
      currentTargetRow = null;
      document.getElementById(BLOCKER_ID)?.remove();
      clearSyntheticActivation();
    }

    async function run() {
      stop();
      const runId = ++lastRunId;
      activeRunId = runId;
      showBlocker();

      try {
        return await unsendConversation(runId);
      } finally {
        if (isRunActive(runId)) stop();
      }
    }

    return { run, stop };
  }

  let deletedInRun = 0;

  const dmUnsender = createDmUnsender({
    getPanelHost: () => ui.root.host,
    getBlockerText: () => t('blocker'),
    getPause: () => rand(CONFIG.pauseBetweenBatches),
    onDeleted: () => {
      total++;
      deletedInRun++;
      setStatus('running', 'run');
    },
    onSearchOlder: () => {
      if (lastStatus.key !== 'loadingOlder') setStatus('loadingOlder', 'run');
    },
    onTabHidden: () => setStatus('tabHidden', 'wait'),
    onTabVisible: () => { if (running) setStatus('running', 'run'); },
    onEscape: () => stopRunning('stopped', 'idle'),
  });

  // =====================================================================
  // MODE « Supprimer la discussion » (de MON côté seulement)
  // Clics autorisés : « Informations sur la conversation »,
  // « Supprimer la discussion », puis « Supprimer ». RIEN d'autre.
  // =====================================================================
  async function deleteChatOnce(isActive) {
    const info = await waitFor(() => findByText(LABELS.chatInfo, document, { last: false }), 5000);
    if (!info) {
      log('Chat info button not found. Labels:', LABELS.chatInfo);
      return -1;
    }
    if (!isActive()) return 0;
    realClick(info);

    const del = await waitFor(() => findByText(LABELS.deleteChat), 5000);
    if (!del) {
      log('"Delete chat" button not found. Labels:', LABELS.deleteChat);
      return -1;
    }
    if (!isActive()) return 0;
    realClick(del);

    const confirm = await waitFor(() => {
      const d = lastDialog();
      const b = d && findByText(LABELS.deleteConfirm, d);
      return b && b !== del ? b : null;
    }, 5000);
    if (!confirm) {
      log('Delete confirmation not found.');
      return -1;
    }
    if (!isActive()) return 0;
    realClick(confirm);
    await sleep(2000);
    return 1;
  }

  // =====================================================================
  // MODE « Stories archivées »
  // Clics autorisés : une story de la grille, « Pause », le menu « … »,
  // « Supprimer » et sa confirmation. RIEN d'autre.
  //
  // Après chaque suppression, Instagram quitte la story tout seul (parfois
  // vers le profil) : on revient toujours sur la page des archives.
  // =====================================================================
  const STORIES_HOME = MODES.stories.path + '/';
  const STORY_PENDING_KEY = MODES.stories.key + '_pending';
  const STORY_PENDING_MAX_AGE = 60000;

  const inStoryViewer = () => location.pathname.startsWith(MODES.stories.viewerPath);
  const onStoriesHome = () => location.pathname.startsWith(MODES.stories.path);

  function openStoriesHome(attempts) {
    store.set(sessionStorage, MODES.stories.key + '_autostart', String(attempts));
    store.set(sessionStorage, MODES.stories.key + '_path', STORIES_HOME);
    location.href = STORIES_HOME;
  }

  function countDeletedStory() {
    const key = MODES.stories.key + '_total';
    const count = (Number(store.get(sessionStorage, key)) || 0) + 1;
    store.set(sessionStorage, key, String(count));
    if (mode === 'stories') {
      total = count;
      setStatus(lastStatus.key, lastStatus.state, lastStatus.params);
    }
  }

  function findStoryTile() {
    const tiles = document.querySelectorAll(
      `[data-polaris-grid-row] [role="button"], a[href*="${MODES.stories.viewerPath}"]`
    );
    return [...tiles].find(isVisible) || null;
  }

  // Grande icône affichée par Instagram quand les archives sont vides
  const hasEmptyArchiveIcon = () => !document.querySelector('[data-polaris-grid-row]')
    && [...document.querySelectorAll('svg[height="48"]')].some((icon) => isVisible(icon) && !icon.closest('nav'));

  // Boutons en haut de la story : […, Pause, Menu]
  function storyControls() {
    for (const header of document.querySelectorAll('header')) {
      const buttons = [...header.querySelectorAll('button, [role="button"]')]
        .filter((b) => isVisible(b) && b.querySelector('svg'));
      if (buttons.length >= 2) return { pause: buttons[buttons.length - 2], menu: buttons[buttons.length - 1] };
    }
    return null;
  }

  // Renvoie : 'deleted', 'empty' (plus rien), 'refused' (Instagram n'a pas
  // supprimé), 'notReady' (élément introuvable) ou 'stopped'
  async function deleteStoryOnce(isActive) {
    const found = await waitFor(() => findStoryTile() || hasEmptyArchiveIcon(), 20000);
    if (!isActive()) return 'stopped';
    if (found === true) {
      // On laisse le temps à la grille de s'afficher avant de conclure
      await sleep(3000);
      return hasEmptyArchiveIcon() ? 'empty' : 'notReady';
    }
    if (!found) {
      log('No archived story found on this page.');
      return 'notReady';
    }
    realClick(found);

    const controls = await waitFor(() => inStoryViewer() && storyControls());
    if (!isActive()) return 'stopped';
    if (!controls) {
      log('Story viewer did not open.');
      return 'notReady';
    }

    // En pause, la story ne se ferme pas toute seule : si on la quitte,
    // c'est qu'elle a bien été supprimée.
    // L'icône passe de « Pause » à « Lecture » : on compare, peu importe la langue.
    const playingLabel = allTextOf(controls.pause);
    realClick(controls.pause);
    const paused = await waitFor(() => {
      const current = storyControls();
      return current && allTextOf(current.pause) !== playingLabel ? current : null;
    }, 3000);
    if (!isActive()) return 'stopped';
    if (!paused) {
      log('Story could not be paused.');
      return 'notReady';
    }
    realClick(paused.menu);

    const findDelete = () => {
      const dialog = lastDialog();
      return dialog && findByText(LABELS.deleteConfirm, dialog);
    };
    const del = await waitFor(findDelete, 6000);
    if (!isActive()) return 'stopped';
    if (!del || !inStoryViewer()) {
      log('"Delete" not found in the story menu. Labels:', LABELS.deleteConfirm);
      return 'notReady';
    }
    realClick(del);

    const confirm = await waitFor(() => (del.isConnected ? null : findDelete()), 6000);
    if (!isActive()) return 'stopped';
    if (!confirm || !inStoryViewer()) {
      log('Story delete confirmation not found.');
      return 'notReady';
    }
    store.set(sessionStorage, STORY_PENDING_KEY, String(Date.now()));
    realClick(confirm);

    const deleted = await waitFor(() => !inStoryViewer(), 20000);
    store.del(sessionStorage, STORY_PENDING_KEY);
    if (deleted) return 'deleted';
    log('Instagram did not delete the story.');
    return 'refused';
  }

  async function storiesLoop(isActive, attempts) {
    if (!onStoriesHome()) {
      openStoriesHome(attempts);
      return;
    }
    const result = await deleteStoryOnce(isActive);
    if (result === 'deleted') countDeletedStory();
    if (!isActive()) return;

    if (result === 'deleted') {
      setStatus('running', 'wait');
      await sleep(rand(CONFIG.pauseBetweenBatches));
      if (isActive()) openStoriesHome(0);
    } else if (result === 'refused') {
      if (attempts >= BLOCKED_WAITS_MIN.length) stopRunning('storyBlocked', 'err');
      else if (await waitBlocked(attempts, isActive)) openStoriesHome(attempts + 1);
    } else if (attempts < MAX_EMPTY_RELOADS) {
      // Rien trouvé : on recharge pour vérifier
      openStoriesHome(attempts + 1);
    } else {
      stopRunning(result === 'empty' ? 'finished' : 'storyFailed', result === 'empty' ? 'idle' : 'err');
    }
  }

  // Page rechargée par Instagram juste après une suppression : on compte et on continue
  function resumePendingStory() {
    const startedAt = Number(store.get(sessionStorage, STORY_PENDING_KEY));
    if (!startedAt) return;
    store.del(sessionStorage, STORY_PENDING_KEY);
    if (Date.now() - startedAt > STORY_PENDING_MAX_AGE) return;
    if (/^\/(accounts|challenge|auth_platform)\//.test(location.pathname)) return; // connexion ou vérification demandée

    if (inStoryViewer()) {
      openStoriesHome(1);
    } else {
      countDeletedStory();
      openStoriesHome(0);
    }
  }

  // =====================================================================
  // Boucle principale
  // =====================================================================
  const MAX_EMPTY_RELOADS = 2; // rechargements sans rien trouver avant de conclure que c'est fini
  let lastLoopId = 0;

  // Instagram freine : on attend de plus en plus longtemps avant de reprendre
  const BLOCKED_WAITS_MIN = [2, 5, 10];
  const BLOCKED_RESET_AFTER = 10; // messages retirés avant de repartir sur l'attente la plus courte

  function reloadAndResume(attempts) {
    setStatus('reloading', 'wait');
    store.set(sessionStorage, storageKey('autostart'), String(attempts));
    store.set(sessionStorage, storageKey('path'), location.pathname);
    location.reload();
  }

  // Renvoie false si l'utilisateur a arrêté pendant l'attente
  async function waitBlocked(tries, isActive) {
    for (let left = BLOCKED_WAITS_MIN[tries]; left > 0; left--) {
      setStatus('blockedWait', 'wait', { min: left });
      await sleep(60000);
      if (!isActive()) return false;
    }
    return true;
  }

  async function unsendLoop(isActive, attempts) {
    deletedInRun = 0;
    const result = await dmUnsender.run();
    if (!isActive()) return;
    log('Unsend pass ended:', result, '- deleted:', deletedInRun, '- attempts:', attempts);

    if (result === 'unsafe') {
      stopRunning('unsafeStop', 'err');
    } else if (result === 'blocked') {
      const tries = deletedInRun >= BLOCKED_RESET_AFTER ? 0 : attempts;
      if (tries >= BLOCKED_WAITS_MIN.length) {
        stopRunning('blocked', 'err');
        return;
      }
      if (await waitBlocked(tries, isActive)) reloadAndResume(tries + 1);
    } else if (result === 'incomplete' || result === 'skipped') {
      // Début de la discussion pas atteint, ou messages sautés : on recharge pour vérifier
      const tries = deletedInRun ? 0 : attempts;
      if (tries >= MAX_EMPTY_RELOADS) stopRunning(result === 'skipped' ? 'someLeft' : 'startNotReached', 'err');
      else reloadAndResume(tries + 1);
    } else {
      stopRunning(result === 'finished' ? 'finished' : 'stopped', 'idle');
    }
  }

  async function loop() {
    const loopId = ++lastLoopId;
    const loopMode = mode;
    // Faux dès que l'utilisateur arrête, même s'il redémarre juste après
    const isActive = () => running && loopId === lastLoopId;
    let empty = 0;
    let emptyReloads = Number(store.get(sessionStorage, storageKey('autostart'))) || 0;

    try {
      if (mode === 'deleteChat') {
        const r = await deleteChatOnce(isActive);
        const deleted = r > 0 && mode === loopMode;
        if (deleted) total += r;
        if (isActive() || (deleted && !running)) stopRunning(r > 0 ? 'chatDeleted' : 'chatFailed', r > 0 ? 'idle' : 'err');
        return;
      }

      if (mode === 'unsend') {
        await unsendLoop(isActive, emptyReloads);
        return;
      }

      if (mode === 'stories') {
        await storiesLoop(isActive, emptyReloads);
        return;
      }

      while (isActive()) {
        const n = await activityBatch(isActive);
        if (n > 0 && mode === loopMode) total += n;
        if (!isActive()) {
          // Arrêté pendant le lot : on met juste le compteur à jour
          setStatus(lastStatus.key, lastStatus.state, lastStatus.params);
          return;
        }
        if (n > 0) {
          empty = 0;
          emptyReloads = 0;
          setStatus('batchDone', 'wait', { n });
          await sleep(rand(CONFIG.pauseBetweenBatches));
        } else {
          empty++;
          if (empty >= 3) {
            if (emptyReloads >= MAX_EMPTY_RELOADS) {
              stopRunning('finished', 'idle');
              return;
            }
            // On recharge la page pour voir s'il en reste
            reloadAndResume(emptyReloads + 1);
            return;
          }
          setStatus('searching', 'run');
          window.scrollTo(0, document.body.scrollHeight);
          await sleep(3000);
        }
      }
    } catch (e) {
      if (!(e instanceof SafetyStop)) log('Unexpected error', e);
      if (!isActive()) return;
      if (e instanceof SafetyStop) {
        pressEscape();
        stopRunning('safetyStop', 'err');
      } else {
        stopRunning('stopped', 'err');
      }
    }
  }

  // ---------- Menu ----------
  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
    .card {
      position: fixed; bottom: 24px; right: 24px; z-index: 2147483647; width: 300px;
      background: rgba(18, 18, 22, 0.92); color: #f5f5f5;
      border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 18px; overflow: hidden;
      box-shadow: 0 12px 40px rgba(0, 0, 0, 0.45);
      backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
      animation: pop .25s ease-out;
    }
    @keyframes pop { from { opacity: 0; transform: translateY(10px) scale(.97); } }
    .head {
      display: flex; align-items: center; gap: 10px; padding: 12px 14px; cursor: move; user-select: none;
      background: linear-gradient(120deg, #feda75, #fa7e1e 25%, #d62976 50%, #962fbf 75%, #4f5bd5);
    }
    .card.danger .head { background: linear-gradient(120deg, #f87171, #dc2626 60%, #991b1b); }
    .logo {
      width: 28px; height: 28px; border-radius: 9px; display: grid; place-items: center; flex: none;
      background: rgba(255, 255, 255, 0.22); font-size: 15px;
    }
    .title { flex: 1; font-weight: 700; font-size: 14px; text-shadow: 0 1px 2px rgba(0, 0, 0, .25); }
    .icon-btn {
      width: 26px; height: 26px; border: 0; border-radius: 8px; cursor: pointer; flex: none;
      background: rgba(255, 255, 255, 0.2); color: #fff; font-size: 16px; line-height: 1;
    }
    .icon-btn:hover { background: rgba(255, 255, 255, 0.35); }
    .body { padding: 16px; display: grid; gap: 14px; }
    .card.mini .body { display: none; }
    .card.hidden { display: none; }
    .tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; background: rgba(255, 255, 255, 0.07); border-radius: 12px; padding: 4px; }
    .tabs button {
      border: 0; background: transparent; color: #a8a8b3; font-size: 12px; font-weight: 700;
      padding: 7px 6px; border-radius: 9px; cursor: pointer;
    }
    .tabs button[hidden] { display: none; }
    .tabs button:hover:not(:disabled) { color: #fff; }
    .tabs button.on { background: rgba(255, 255, 255, 0.14); color: #fff; }
    .tabs button.on.danger { background: rgba(220, 38, 38, 0.35); }
    .tabs button:disabled:not(.on) { opacity: .4; cursor: not-allowed; }
    .hint {
      font-size: 12px; line-height: 1.45; color: #d4d4dc; padding: 9px 11px; border-radius: 10px;
      background: rgba(255, 255, 255, 0.05); border-left: 3px solid #962fbf;
    }
    .card.danger .hint { border-left-color: #dc2626; background: rgba(220, 38, 38, 0.1); }
    .counter { text-align: center; }
    .count { font-size: 38px; font-weight: 800; line-height: 1; }
    .count-label { font-size: 12px; color: #a8a8b3; margin-top: 4px; }
    .status {
      display: flex; align-items: center; gap: 8px; font-size: 13px; color: #d4d4dc;
      background: rgba(255, 255, 255, 0.05); padding: 8px 10px; border-radius: 10px;
    }
    .dot { width: 9px; height: 9px; border-radius: 50%; background: #71717a; flex: none; }
    .dot.run { background: #22c55e; animation: pulse 1.2s infinite; }
    .dot.wait { background: #f59e0b; }
    .dot.err { background: #ef4444; }
    @keyframes pulse { 50% { box-shadow: 0 0 0 5px rgba(34, 197, 94, .25); } }
    .label { font-size: 12px; color: #a8a8b3; margin-bottom: 6px; }
    .pause-box.hidden { display: none; }
    .pause { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #d4d4dc; }
    .pause input {
      width: 64px; padding: 7px 8px; border-radius: 9px; color: #fff; font-size: 13px; text-align: center;
      background: rgba(255, 255, 255, 0.07); border: 1px solid rgba(255, 255, 255, 0.12); outline: none;
    }
    .pause input:focus { border-color: #d62976; }
    .main-btn {
      width: 100%; padding: 11px; border: 0; border-radius: 12px; cursor: pointer;
      font-size: 14px; font-weight: 700; color: #fff; transition: transform .1s, filter .2s;
      background: linear-gradient(90deg, #fa7e1e, #d62976, #962fbf);
    }
    .card.danger .main-btn { background: linear-gradient(90deg, #ef4444, #b91c1c); }
    .main-btn:hover { filter: brightness(1.1); }
    .main-btn:active { transform: scale(.98); }
    .card .main-btn.stop { background: #3f3f46; }
    .row { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: #a8a8b3; }
    .lang { display: flex; background: rgba(255, 255, 255, 0.07); border-radius: 9px; padding: 3px; gap: 3px; }
    .lang button {
      border: 0; background: transparent; color: #a8a8b3; font-size: 12px; font-weight: 700;
      padding: 4px 10px; border-radius: 7px; cursor: pointer;
    }
    .lang button.on { background: linear-gradient(90deg, #d62976, #962fbf); color: #fff; }
    .foot { font-size: 11px; color: #71717a; text-align: center; line-height: 1.5; }
    .credit { color: #a8a8b3; }
    .donate { display: inline-block; margin-top: 4px; padding: 2px 4px; color: #f5a3c7; font-weight: 600; text-decoration: none; }
    .donate:hover { text-decoration: underline; }
    .heart { color: #ef4466; }
  `;

  let ui = {};
  let lastStatus = { key: 'ready', state: 'idle', params: {} };

  function setStatus(key, state = 'idle', params = {}) {
    lastStatus = { key, state, params };
    if (mode) store.set(sessionStorage, storageKey('total'), String(total));
    if (!ui.status) return;
    ui.status.textContent = t(key, params);
    ui.dot.className = 'dot' + (state === 'idle' ? '' : ' ' + state);
    ui.count.textContent = total;
  }

  // Met tous les textes du menu dans la langue choisie
  function applyLang() {
    ui.tabs.forEach((b) => {
      b.textContent = MODES[b.dataset.mode].texts[lang].tab;
    });
    ui.root.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    ui.credit.innerHTML = '';
    const [before, after] = t('credit').split('❤');
    const heart = document.createElement('span');
    heart.className = 'heart';
    heart.textContent = '❤';
    ui.credit.append(before, heart, after || '');
    ui.btn.textContent = t(running ? 'stop' : 'start');
    const mini = ui.card.classList.contains('mini');
    ui.mini.title = t(mini ? 'expand' : 'minimize');
    ui.root.querySelectorAll('.lang button').forEach((b) => {
      b.classList.toggle('on', b.dataset.lang === lang);
    });
    setStatus(lastStatus.key, lastStatus.state, lastStatus.params);
  }

  function makeDraggable(card, handle) {
    let sx, sy, ox, oy;
    handle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      const r = card.getBoundingClientRect();
      sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
      handle.setPointerCapture(e.pointerId);
    });
    handle.addEventListener('pointermove', (e) => {
      if (sx === undefined) return;
      const x = Math.min(Math.max(0, ox + e.clientX - sx), innerWidth - card.offsetWidth);
      const y = Math.min(Math.max(0, oy + e.clientY - sy), innerHeight - 40);
      Object.assign(card.style, { left: x + 'px', top: y + 'px', right: 'auto', bottom: 'auto' });
    });
    handle.addEventListener('pointerup', () => { sx = undefined; });
  }

  function buildPanel() {
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });

    root.innerHTML = `
      <style>${CSS}</style>
      <div class="card">
        <div class="head">
          <div class="logo" id="logo"></div>
          <div class="title" data-i18n="title"></div>
          <button class="icon-btn" id="mini">–</button>
        </div>
        <div class="body">
          <div class="tabs">
            <button data-mode="likes"></button>
            <button data-mode="comments"></button>
            <button data-mode="stories" class="danger"></button>
            <button data-mode="unsend"></button>
            <button data-mode="deleteChat" class="danger"></button>
          </div>
          <div class="hint" data-i18n="hint"></div>
          <div class="counter">
            <div class="count" id="count">0</div>
            <div class="count-label" data-i18n="count"></div>
          </div>
          <div class="status"><span class="dot" id="dot"></span><span id="status"></span></div>
          <div class="pause-box" id="pause-box">
            <div class="label" data-i18n="pauseLabel"></div>
            <div class="pause">
              <input id="min" type="number" min="1">
              <span data-i18n="to"></span>
              <input id="max" type="number" min="1">
              <span data-i18n="seconds"></span>
            </div>
          </div>
          <button class="main-btn" id="go"></button>
          <div class="row">
            <span data-i18n="language"></span>
            <div class="lang">
              <button data-lang="fr">FR</button>
              <button data-lang="en">EN</button>
            </div>
          </div>
          <div class="foot">
            <div data-i18n="keepOpen"></div>
            <div class="credit" id="credit"></div>
            <a class="donate" href="${DONATE_URL}" target="_blank" rel="noopener noreferrer" data-i18n="donate"></a>
          </div>
        </div>
      </div>`;
    document.body.appendChild(host);

    const $ = (id) => root.getElementById(id);
    ui = {
      root,
      card: root.querySelector('.card'),
      status: $('status'),
      dot: $('dot'),
      count: $('count'),
      btn: $('go'),
      mini: $('mini'),
      credit: $('credit'),
      logo: $('logo'),
      min: $('min'),
      max: $('max'),
      pauseBox: $('pause-box'),
      tabs: [...root.querySelectorAll('.tabs button')],
    };

    ui.tabs.forEach((b) => {
      b.onclick = () => {
        const target = b.dataset.mode;
        if (running || target === mode) return;
        if (MODES[target].group === 'activity') {
          // Autre page « Votre activité » : on y va
          location.href = MODES[target].path + '/';
        } else {
          // Onglets des messages privés : même page
          store.set(localStorage, DM_MODE_KEY, target);
          refreshMode();
        }
      };
    });

    ui.btn.onclick = toggle;
    ui.mini.onclick = () => {
      const mini = ui.card.classList.toggle('mini');
      ui.mini.textContent = mini ? '+' : '–';
      ui.mini.title = t(mini ? 'expand' : 'minimize');
    };
    makeDraggable(ui.card, root.querySelector('.head'));

    root.querySelectorAll('.lang button').forEach((b) => {
      b.onclick = () => {
        lang = b.dataset.lang;
        store.set(localStorage, LANG_KEY, lang);
        applyLang();
      };
    });

    const savePause = () => {
      const { min } = pauseConfig();
      let a = Math.max(min, Number(ui.min.value) || min);
      let b = Math.max(min, Number(ui.max.value) || a);
      if (b < a) [a, b] = [b, a];
      ui.min.value = a;
      ui.max.value = b;
      CONFIG.pauseBetweenBatches = [a * 1000, b * 1000];
      store.set(localStorage, storageKey(pauseConfig().key), JSON.stringify([a, b]));
      setStatus('pauseSet', running ? 'run' : 'idle', { a, b });
    };
    ui.min.onchange = savePause;
    ui.max.onchange = savePause;
  }

  // Affiche le menu pour le mode de la page (ou le cache)
  function refreshMode() {
    if (running) stopRunning('stopped', 'idle');
    mode = detectMode();
    ui.card.classList.toggle('hidden', !mode);
    if (!mode) return;

    const group = M().group;
    ui.tabs.forEach((b) => {
      b.hidden = MODES[b.dataset.mode].group !== group;
      b.classList.toggle('on', b.dataset.mode === mode);
    });
    ui.card.classList.toggle('danger', !!M().danger);
    ui.pauseBox.classList.toggle('hidden', mode === 'deleteChat');

    loadPause();
    const [pMin, pMax] = CONFIG.pauseBetweenBatches.map((ms) => ms / 1000);
    [ui.min, ui.max].forEach((input) => {
      input.min = pauseConfig().min;
      input.step = pauseConfig().min;
    });
    ui.min.value = pMin;
    ui.max.value = pMax;
    total = Number(store.get(sessionStorage, storageKey('total'))) || 0;
    ui.logo.textContent = M().icon;
    lastStatus = { key: 'ready', state: 'idle', params: {} };
    applyLang();
  }

  function setRunningUI() {
    ui.btn.textContent = t(running ? 'stop' : 'start');
    ui.btn.classList.toggle('stop', running);
    ui.tabs.forEach((b) => { b.disabled = running; });
  }

  function stopRunning(statusKey, state) {
    running = false;
    dmUnsender.stop();
    if (mode) store.del(sessionStorage, storageKey('autostart'));
    store.del(sessionStorage, STORY_PENDING_KEY);
    setRunningUI();
    setStatus(statusKey, state);
  }

  function toggle() {
    if (running) {
      stopRunning('stopped', 'idle');
      return;
    }
    if (mode === 'deleteChat' && !window.confirm(t('confirmDeleteChat'))) return;
    if (mode === 'stories' && !window.confirm(t('confirmStories'))) return;
    start();
  }

  function start() {
    running = true;
    setRunningUI();
    setStatus('running', 'run');
    loop();
  }

  buildPanel();
  refreshMode();

  // Instagram change de page sans recharger : on surveille l'adresse
  let lastPath = location.pathname;
  setInterval(() => {
    // Le nettoyage des stories change de page lui-même : on ne l'arrête pas
    if (running && mode === 'stories') {
      if (detectMode() === 'stories') lastPath = location.pathname;
      return;
    }
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      refreshMode();
    }
  }, 1000);

  resumePendingStory();

  // Reprise après un rechargement, uniquement sur la même page (jamais dans une autre discussion)
  if (mode && store.get(sessionStorage, storageKey('autostart'))) {
    const resumeKeys = [storageKey('autostart'), storageKey('path')];
    const resumePath = store.get(sessionStorage, resumeKeys[1]);
    const resumeMode = mode;
    const trimSlash = (path) => (path || '').replace(/\/+$/, '');
    const canResume = () => trimSlash(location.pathname) === trimSlash(resumePath) && mode === resumeMode;
    const forget = () => resumeKeys.forEach((k) => store.del(sessionStorage, k));

    if (canResume()) {
      setStatus('resuming', 'wait');
      setTimeout(() => {
        if (running) return;
        if (canResume()) start();
        else forget();
      }, 4000);
    } else {
      forget();
    }
  }
})();
