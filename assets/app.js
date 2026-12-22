(() => {
  'use strict';

  // Chinese is the static document. Translate only text leaves and attributes so
  // changing language never replaces a player or resets its playback position.
  const translations = [];
  for (const [english, attribute] of [
    ['data-en', null], ['data-en-label', 'aria-label'],
    ['data-en-alt', 'alt'], ['data-en-content', 'content']
  ]) {
    for (const node of document.querySelectorAll('[' + english + ']')) {
      translations.push({
        node, attribute, en: node.getAttribute(english),
        zh: attribute ? node.getAttribute(attribute) : node.textContent
      });
    }
  }
  const storageKey = 'omnistreamer-language';
  const crossPageLinks = Array.from(document.querySelectorAll('a[data-page]'), node => ({
    node, href: node.getAttribute('href')
  }));
  const languageButtons = document.querySelectorAll('button[data-lang]');
  const pageUrl = new URL(location.href);
  let initialLanguage = pageUrl.searchParams.get('lang');
  if (!['zh', 'en'].includes(initialLanguage)) {
    try { initialLanguage = localStorage.getItem(storageKey); }
    catch { /* Local files may have no persistent storage. */ }
  }

  function setLanguage(language, remember) {
    const currentLink = document.querySelector('.toc a[aria-current="location"]');
    const readingAnchor = remember && window.scrollY > 200 && currentLink
      ? document.getElementById(currentLink.hash.slice(1)) : null;
    const before = readingAnchor?.getBoundingClientRect().top;
    document.documentElement.lang = language === 'en' ? 'en' : 'zh-CN';
    for (const item of translations) {
      if (item.attribute) item.node.setAttribute(item.attribute, item[language]);
      else item.node.textContent = item[language];
    }
    for (const button of languageButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.lang === language));
    }
    for (const {node, href} of crossPageLinks) {
      const [path, hash] = href.split('#');
      node.setAttribute('href', path + '?lang=' + language + (hash ? '#' + hash : ''));
    }
    if (readingAnchor) {
      const delta = readingAnchor.getBoundingClientRect().top - before;
      if (Math.abs(delta) > 1) window.scrollBy({top: delta, behavior: 'instant'});
    }
    if (remember) {
      try { localStorage.setItem(storageKey, language); } catch { /* Optional. */ }
      const url = new URL(location.href);
      if (url.searchParams.has('lang')) {
        url.searchParams.set('lang', language);
        try { history.replaceState(history.state, '', url); } catch { /* file: URLs */ }
      }
    }
  }
  for (const button of languageButtons) {
    button.addEventListener('click', () => setLanguage(button.dataset.lang, true));
  }
  setLanguage(initialLanguage === 'en' ? 'en' : 'zh', false);

  const videos = document.querySelectorAll('video');
  for (const video of videos) {
    const portrait = video.querySelector('source[media]');
    if (portrait && window.matchMedia(portrait.media).matches) {
      video.poster = portrait.dataset.poster;
      video.width = Number(portrait.dataset.width);
      video.height = Number(portrait.dataset.height);
    }
    const error = video.parentElement.querySelector('.video-error');
    video.addEventListener('error', () => { error.hidden = false; });
    video.addEventListener('loadeddata', () => { error.hidden = true; });
    video.addEventListener('play', () => {
      if (video.closest('[hidden]')) { video.pause(); return; }
      for (const other of videos) if (other !== video) other.pause();
    });
    let pendingTime = null;
    video.addEventListener('loadedmetadata', () => {
      if (pendingTime !== null) video.currentTime = pendingTime;
      pendingTime = null;
    });
    const recording = video.closest('[data-recording], .capability-panel');
    for (const button of recording.querySelectorAll('[data-seek]')) {
      button.addEventListener('click', () => {
        const seconds = Number(button.dataset.seek);
        if (video.readyState === 0) pendingTime = seconds;
        else video.currentTime = seconds;
        video.play().catch(() => { /* Native controls remain available. */ });
      });
    }
  }

  for (const carousel of document.querySelectorAll('[data-media-carousel]')) {
    const slides = Array.from(carousel.querySelectorAll('[data-media-slide]'));
    const count = carousel.querySelector('[data-carousel-count]');
    const controls = carousel.querySelector('.media-carousel-controls');
    const linkedSlide = () => slides.findIndex(slide => '#' + slide.id === location.hash);
    let active = -1;

    function show(index) {
      if (active === index) return;
      if (active >= 0) slides[active].querySelector('video').pause();
      active = index;
      slides.forEach((slide, i) => { slide.hidden = i !== index; });
      count.textContent = (index + 1) + ' / ' + slides.length;
    }
    function select(index) {
      show((index + slides.length) % slides.length);
      try { history.replaceState(history.state, '', '#' + slides[active].id); }
      catch { /* Browsers may restrict history changes for local files. */ }
    }
    controls.querySelector('[data-carousel-previous]').addEventListener('click', () => select(active - 1));
    controls.querySelector('[data-carousel-next]').addEventListener('click', () => select(active + 1));
    controls.addEventListener('keydown', event => {
      const destinations = {ArrowLeft: active - 1, ArrowRight: active + 1, Home: 0, End: slides.length - 1};
      if (!(event.key in destinations)) return;
      event.preventDefault();
      select(destinations[event.key]);
    });
    window.addEventListener('hashchange', () => {
      const index = linkedSlide();
      if (index >= 0) {
        show(index);
        carousel.scrollIntoView({block: 'start'});
      }
    });
    show(Math.max(0, linkedSlide()));
  }

  // Use the published table cells as the single source for both comparison charts.
  for (const figure of document.querySelectorAll('[data-gains]')) {
    const scores = document.getElementById(figure.dataset.gains);
    const models = scores.querySelectorAll('.thinking-row');
    const names = figure.querySelectorAll('figcaption b');
    figure.querySelectorAll('li').forEach((item, i) => {
      models.forEach((thinking, model) => {
        const direct = thinking.previousElementSibling;
        const gain = Number(thinking.cells[i + 1].textContent) - Number(direct.cells[i + 1].textContent);
        const bar = document.createElement('span');
        bar.className = 'gain-value';
        // Both tracks use the same 0–5 percentage point scale.
        bar.style.setProperty('--gain', gain / 5 * 100 + '%');
        const label = document.createElement('span');
        label.className = 'visually-hidden';
        label.textContent = names[model].textContent + ' ';
        bar.append(label, '+' + gain.toFixed(1));
        item.append(bar);
      });
    });
  }

  // Every tab is also a real fragment link, including when JavaScript is off.
  for (const group of document.querySelectorAll('[data-tabs]')) {
    const list = group.querySelector('[role="tablist"]');
    const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
    const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
    const count = group.querySelector('[data-count]');
    const total = group.querySelector('[data-total]');
    if (total) total.textContent = String(tabs.length).padStart(2, '0');
    const status = group.querySelector('[role="status"].sr-only');
    let active = -1;

    function select(index, announce = false) {
      if (index === active) return;
      active = index;
      tabs.forEach((tab, i) => {
        const current = i === index;
        const panel = panels[i];
        if (!current) {
          for (const video of panel.querySelectorAll('video')) video.pause();
        }
        tab.setAttribute('aria-selected', String(current));
        tab.tabIndex = current ? 0 : -1;
        panel.hidden = !current;
      });
      const video = panels[index].querySelector('video');
      if (video) video.preload = 'metadata';
      if (count) count.textContent = String(index + 1).padStart(2, '0');
      if (announce && status) status.textContent = tabs[index].innerText.trim();
    }
    function navigate(index, focus = false) {
      select((index + tabs.length) % tabs.length, true);
      if (focus) tabs[active].focus({preventScroll: true});
      try { history.replaceState(history.state, '', tabs[active].hash); }
      catch { /* Fragment navigation still works when browser history is read-only. */ }
    }
    function fragmentIndex() {
      return tabs.findIndex(tab => tab.hash === location.hash);
    }
    for (const [i, tab] of tabs.entries()) {
      tab.addEventListener('click', event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        navigate(i);
      });
    }
    list.addEventListener('keydown', event => {
      const i = tabs.indexOf(event.target);
      if (i < 0) return;
      const destinations = {ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: tabs.length - 1};
      if (!(event.key in destinations)) return;
      event.preventDefault();
      navigate(destinations[event.key], true);
    });
    group.querySelector('[data-previous]')?.addEventListener('click', () => navigate(active - 1));
    group.querySelector('[data-next]')?.addEventListener('click', () => navigate(active + 1));
    window.addEventListener('hashchange', () => {
      const i = fragmentIndex();
      if (i < 0) return;
      select(i);
      panels[i].scrollIntoView({block: 'start'});
    });
    select(Math.max(0, fragmentIndex()));
  }
  for (const node of document.querySelectorAll('[data-enhance]')) node.hidden = false;

  const toc = document.querySelector('.toc');
  if (toc) {
    const narrow = window.matchMedia('(max-width: 900px)');
    const setTocLayout = () => { toc.open = !narrow.matches; };
    setTocLayout();
    narrow.addEventListener('change', setTocLayout);
    const links = Array.from(toc.querySelectorAll('a'));
    const sections = links.map(link => document.getElementById(link.hash.slice(1)));
    const header = document.querySelector('.site-header');
    const sidebar = toc.closest('.sidebar');
    toc.addEventListener('click', event => {
      if (!narrow.matches || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (event.target.closest('a')) toc.open = false;
    });
    let active = -1;
    let alignOutline = true;
    let pending = false;
    function updateToc() {
      const top = header.getBoundingClientRect().bottom + 40;
      let current = 0;
      sections.forEach((section, i) => { if (section.getBoundingClientRect().top <= top) current = i; });
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1) {
        // Several short final sections can share the same scroll position.
        const target = links.findIndex(link => link.hash === location.hash);
        current = target >= current && sections[target].getBoundingClientRect().top >= top - 40
          ? target : sections.length - 1;
      }
      pending = false;
      if (active === current && !alignOutline) return;
      alignOutline = false;
      links[active]?.removeAttribute('aria-current');
      active = current;
      links[active].setAttribute('aria-current', 'location');
      // Scroll the long desktop outline independently of the article.
      if (!sidebar || narrow.matches || !toc.open) return;
      const bounds = sidebar.getBoundingClientRect();
      const item = links[active].getBoundingClientRect();
      if (active === 0) sidebar.scrollTop = 0;
      else if (item.top < bounds.top || item.bottom > bounds.bottom) {
        sidebar.scrollTop += item.top - bounds.top - sidebar.clientHeight / 3;
      }
    }
    function scheduleUpdate() {
      if (pending) return;
      pending = true;
      requestAnimationFrame(updateToc);
    }
    window.addEventListener('scroll', scheduleUpdate, {passive: true});
    function refreshOutline() {
      alignOutline = true;
      scheduleUpdate();
    }
    window.addEventListener('resize', refreshOutline);
    toc.addEventListener('toggle', refreshOutline);
    window.addEventListener('hashchange', scheduleUpdate);
    window.addEventListener('load', scheduleUpdate);
    for (const button of languageButtons) button.addEventListener('click', refreshOutline);
    updateToc();
  }

  for (const region of document.querySelectorAll('.table-scroller')) {
    region.addEventListener('keydown', event => {
      if (event.target !== region || region.scrollWidth <= region.clientWidth) return;
      const positions = {ArrowLeft: region.scrollLeft - 160, ArrowRight: region.scrollLeft + 160, Home: 0, End: region.scrollWidth};
      if (!(event.key in positions)) return;
      event.preventDefault();
      region.scrollLeft = positions[event.key];
    });
  }

  const viewTotal = document.getElementById('vercount_value_site_pv');
  if (!viewTotal || !['http:', 'https:'].includes(location.protocol)) return;

  if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
    // Keep local preview traffic separate from the published site's total.
    fetch('/_preview/views', {method: 'POST', mode: 'same-origin'})
      .then(async response => {
        if (!response.ok) return;
        const {views} = await response.json();
        if (Number.isSafeInteger(views) && views > 0) viewTotal.textContent = String(views);
      })
      .catch(() => { /* Static-only previews keep the translated fallback. */ });
  } else {
    const plugin = document.createElement('script');
    plugin.src = 'https://events.vercount.one/js';
    plugin.async = true;
    document.head.appendChild(plugin);
  }
})();
