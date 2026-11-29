(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const catName = (k) => (CATS.find((c) => c.key === k) || {}).name || '';
  const idx = (id) => PARITTA.findIndex((p) => p.id === id);

  const prefs = JSON.parse(localStorage.getItem('pp-prefs') || '{"repeat":false,"bg":false}');
  const savePrefs = () => localStorage.setItem('pp-prefs', JSON.stringify(prefs));

  const st = { cat: 'all', q: '', cur: -1, loading: false };

  // බෆර් වෙමින් නම් spinner, ධාවනය නම් ❚❚, නැත්නම් ▶
  const icon = (cls = '') => st.loading
    ? `<span class="ring ${cls}" aria-label="බෆර් වෙමින්"></span>`
    : (isPlaying() ? '❚❚' : '▶');

  /* ---------- List ---------- */
  function renderChips() {
    const all = [{ key: 'all', name: 'සියල්ල', icon: '📿' }, ...CATS];
    $('#chips').innerHTML = all.map((c) =>
      `<button class="chip ${st.cat === c.key ? 'active' : ''}" data-cat="${c.key}">${c.icon} ${c.name}</button>`).join('');
  }

  function filtered() {
    const q = st.q.trim().toLowerCase();
    return PARITTA.filter((p) =>
      (st.cat === 'all' || p.cat === st.cat) &&
      (!q || [p.name, p.pali, p.sig, catName(p.cat)].join(' ').toLowerCase().includes(q)));
  }

  function renderGrid() {
    const list = filtered();
    $('#grid').innerHTML = list.map((p) => {
      const playing = st.cur >= 0 && PARITTA[st.cur].id === p.id;
      return `
      <article class="card ${playing ? 'playing' : ''}" data-go="${p.id}" tabindex="0">
        <div class="card-head">
          <div class="card-num">${p.id}</div>
          <div><h2>${esc(p.name)}</h2><div class="pali">${esc(p.pali)}</div></div>
        </div>
        <p class="card-sig">${esc(p.sig)}</p>
        <div class="card-foot">
          <span class="badge">${catName(p.cat)}</span>
          <button class="card-play" data-play="${p.id}" aria-label="ශ්‍රවණය කරන්න">${playing ? icon() : '▶'}</button>
        </div>
      </article>`;
    }).join('');
    $('#count').textContent = `පිරිත් ${list.length} ක්`;
    $('#empty').hidden = list.length > 0;
  }

  /* ---------- Detail ---------- */
  function renderDetail(id) {
    const i = idx(id);
    if (i < 0) return showList();
    const p = PARITTA[i];
    const playing = st.cur === i;
    const prev = PARITTA[i - 1], next = PARITTA[i + 1];
    $('#detail').innerHTML = `
      <h2>${p.id}. ${esc(p.name)}</h2>
      <div class="pali">${esc(p.pali)}</div>
      <span class="badge">${catName(p.cat)}</span>
      <div class="detail-actions">
        <button class="btn-play ${playing ? 'active' : ''}" data-play="${p.id}">${playing && st.loading ? '<span class="ring"></span> බෆර් වෙමින්…' : playing && isPlaying() ? '❚❚ නවත්වන්න' : '▶ ශ්‍රවණය කරන්න'}</button>
      </div>
      <div class="d-section"><h3>වැදගත්කම</h3><p>${esc(p.sig)}</p></div>
      <div class="d-section"><h3>නිදාන කතාව</h3><p>${esc(p.nidana)}</p></div>
      <div class="d-section" style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap">
        ${prev ? `<a href="#/p/${prev.id}" class="back">← ${esc(prev.name)}</a>` : '<span></span>'}
        ${next ? `<a href="#/p/${next.id}" class="back" style="margin-left:auto">${esc(next.name)} →</a>` : ''}
      </div>`;
  }

  function showList() {
    $('#list-view').hidden = false;
    $('#detail-view').hidden = true;
    renderGrid();
  }
  function showDetail(id) {
    $('#list-view').hidden = true;
    $('#detail-view').hidden = false;
    renderDetail(id);
    window.scrollTo(0, 0);
  }

  function route() {
    const m = location.hash.match(/^#\/p\/(\d+)$/);
    m ? showDetail(Number(m[1])) : showList();
  }

  /* ---------- YouTube audio player ---------- */
  let yt = null, ytReady = false, pending = null, seeking = false;
  const $pl = $('#player');

  window.onYouTubeIframeAPIReady = () => {
    const vars = { controls: 0, playsinline: 1, rel: 0, modestbranding: 1, iv_load_policy: 3, fs: 0 };
    if (location.protocol.startsWith('http')) vars.origin = location.origin;
    yt = new YT.Player('yt', {
      height: '200', width: '200', playerVars: vars,
      events: {
        onReady: () => { ytReady = true; if (pending) { pending(); pending = null; } },
        onStateChange: onState,
        onError: () => {
          st.loading = false;
          $('#p-sub').textContent = 'ධාවනය කළ නොහැක — වෙනත් පිරිතක් උත්සාහ කරන්න';
          updatePlayBtn(); refreshViews();
        },
      },
    });
  };
  // YouTube IFrame API
  const tag = document.createElement('script');
  tag.src = 'https://www.youtube.com/iframe_api';
  document.head.appendChild(tag);

  const isPlaying = () => ytReady && yt && yt.getPlayerState && yt.getPlayerState() === YT.PlayerState.PLAYING;

  function onState(e) {
    const S = YT.PlayerState;
    if (e.data === S.ENDED) {
      if (prefs.repeat) { yt.seekTo(0, true); yt.playVideo(); }
      else if (st.cur < PARITTA.length - 1) playAt(st.cur + 1);
      return;
    }
    // ධාවනය වන තෙක් (හෝ නවතන තෙක්) buffering ලෙස පෙන්වයි
    if (e.data === S.BUFFERING || e.data === S.UNSTARTED || e.data === S.CUED) st.loading = true;
    else if (e.data === S.PLAYING || e.data === S.PAUSED) st.loading = false;
    updateBar();
    if (e.data === S.PLAYING) setMediaSession();
    refreshViews();
  }

  function playAt(i) {
    if (i < 0 || i >= PARITTA.length) return;
    st.cur = i;
    st.loading = true; // click කළ වහාම loading පෙන්වන්න
    const p = PARITTA[i];
    $pl.hidden = false;
    updateBar();
    const go = () => yt.loadVideoById(p.yt);
    if (ytReady) go(); else pending = go;
    setMediaSession();
    refreshViews();
  }

  function togglePlay() {
    if (st.cur < 0) return playAt(0);
    if (!ytReady) return;
    // buffering වෙද්දී click කළොත් නවත්වයි; නැත්නම් play කරයි
    if (st.loading || isPlaying()) { yt.pauseVideo(); st.loading = false; }
    else { st.loading = true; yt.playVideo(); }
    updateBar();
    refreshViews();
  }

  function updateBar() {
    if (st.cur < 0) return;
    const p = PARITTA[st.cur];
    $('#p-title').textContent = `${p.id}. ${p.name}`;
    $('#p-sub').textContent = st.loading ? 'බෆර් වෙමින්… කරුණාකර රැඳී සිටින්න' : catName(p.cat) + ' · YouTube audio stream';
    updatePlayBtn();
    document.documentElement.style.setProperty('--player-h', ($pl.offsetHeight + 0) + 'px');
  }

  function updatePlayBtn() {
    $('#p-play').innerHTML = st.loading ? '<span class="ring dark"></span>' : (isPlaying() ? '❚❚' : '▶');
    $('#p-play').setAttribute('aria-label', st.loading ? 'බෆර් වෙමින්, නවත්වන්න' : (isPlaying() ? 'නවත්වන්න' : 'ධාවනය කරන්න'));
  }

  function refreshViews() {
    if (!$('#list-view').hidden) renderGrid();
    else {
      const m = location.hash.match(/^#\/p\/(\d+)$/);
      if (m) renderDetail(Number(m[1]));
    }
  }

  function fmt(s) {
    s = Math.max(0, Math.floor(s || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
  }

  setInterval(() => {
    if (!ytReady || !yt.getDuration || st.cur < 0) return;
    const d = yt.getDuration(), c = yt.getCurrentTime();
    $('#p-cur').textContent = fmt(c);
    $('#p-dur').textContent = fmt(d);
    if (!seeking && d > 0) $('#p-seekbar').value = Math.round((c / d) * 1000);
  }, 500);

  function setMediaSession() {
    if (!('mediaSession' in navigator) || st.cur < 0) return;
    const p = PARITTA[st.cur];
    navigator.mediaSession.metadata = new MediaMetadata({
      title: p.name, artist: 'පුණ්‍යානුමෝදනා පිරිත් පියස', album: catName(p.cat),
    });
    navigator.mediaSession.playbackState = isPlaying() ? 'playing' : 'paused';
    const h = {
      play: () => ytReady && yt.playVideo(),
      pause: () => ytReady && yt.pauseVideo(),
      previoustrack: () => playAt(st.cur - 1),
      nexttrack: () => playAt(st.cur + 1),
      seekbackward: () => ytReady && yt.seekTo(yt.getCurrentTime() - 10, true),
      seekforward: () => ytReady && yt.seekTo(yt.getCurrentTime() + 10, true),
    };
    for (const [k, fn] of Object.entries(h)) {
      try { navigator.mediaSession.setActionHandler(k, fn); } catch (_) {}
    }
  }

  // පසුබිම් ධාවනය: screen lock / tab switch වලදී නැවත play කිරීමට උත්සාහ කරයි.
  // (iOS/Android බ්‍රව්සර් සමහර විට මෙය අවහිර කරයි — Chrome/Android වඩා හොඳින් වැඩ කරයි.)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && prefs.bg && ytReady && st.cur >= 0 && wasPlaying) {
      setTimeout(() => { if (yt.getPlayerState() !== YT.PlayerState.PLAYING) yt.playVideo(); }, 400);
    }
  });
  let wasPlaying = false;
  setInterval(() => { if (ytReady && yt.getPlayerState) wasPlaying = isPlaying(); }, 800);

  /* ---------- Events ---------- */
  $('#q').addEventListener('input', (e) => { st.q = e.target.value; renderGrid(); });

  $('#chips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]'); if (!b) return;
    st.cat = b.dataset.cat; renderChips(); renderGrid();
  });

  $('#grid').addEventListener('click', (e) => {
    const pb = e.target.closest('[data-play]');
    if (pb) { e.stopPropagation(); const i = idx(Number(pb.dataset.play));
      if (i === st.cur) togglePlay(); else playAt(i); return; }
    const card = e.target.closest('[data-go]');
    if (card) location.hash = `#/p/${card.dataset.go}`;
  });
  $('#grid').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.dataset.go) location.hash = `#/p/${e.target.dataset.go}`;
  });

  $('#detail').addEventListener('click', (e) => {
    const pb = e.target.closest('[data-play]');
    if (!pb) return;
    const i = idx(Number(pb.dataset.play));
    i === st.cur ? togglePlay() : playAt(i);
  });

  $('#back').addEventListener('click', () => { location.hash = '#/'; });
  window.addEventListener('hashchange', route);

  $('#p-play').addEventListener('click', togglePlay);
  $('#p-prev').addEventListener('click', () => playAt(st.cur - 1));
  $('#p-next').addEventListener('click', () => playAt(st.cur + 1));
  $('#p-back').addEventListener('click', () => ytReady && yt.seekTo(yt.getCurrentTime() - 10, true));
  $('#p-fwd').addEventListener('click', () => ytReady && yt.seekTo(yt.getCurrentTime() + 10, true));
  $('#p-close').addEventListener('click', () => {
    if (ytReady) yt.stopVideo();
    st.cur = -1; $pl.hidden = true;
    document.documentElement.style.setProperty('--player-h', '0px');
    refreshViews();
  });

  const bar = $('#p-seekbar');
  bar.addEventListener('pointerdown', () => { seeking = true; });
  bar.addEventListener('pointerup', () => { seeking = false; });
  bar.addEventListener('change', () => {
    if (!ytReady) return;
    yt.seekTo((bar.value / 1000) * yt.getDuration(), true);
  });

  const tr = $('#t-repeat'), tb = $('#t-bg');
  tr.checked = prefs.repeat; tb.checked = prefs.bg;
  tr.addEventListener('change', () => { prefs.repeat = tr.checked; savePrefs(); });
  tb.addEventListener('change', () => { prefs.bg = tb.checked; savePrefs(); });

  /* ---------- Init ---------- */
  renderChips();
  route();
  renderGrid();
})();
