/* Home page: day/night toggle + Vinyl Wall (Spotify) behaviour.
   - Theme persists via the shared `vihaan-theme` localStorage key,
     exactly like the chess pages. Home default (no stored choice)
     is dark — its original look.
   - The Spotify embed loads lazily (IntersectionObserver, or the
     "Put the record on" button) so the home page never pays for it
     upfront. Play state comes from Spotify's iFrame API
     `playback_update` events: playing -> vinyl spins + lights dim;
     paused -> everything restores. */
(() => {
  const root = document.documentElement;

  /* ---------- Day / night toggle ---------- */
  const themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) {
    if (root.dataset.theme !== 'dark' && root.dataset.theme !== 'light') root.dataset.theme = 'dark';
    const syncThemeBtn = () => {
      const dark = root.dataset.theme === 'dark';
      themeBtn.innerHTML = '';
      const ic = document.createElement('span');
      ic.className = 'tt-ic'; ic.setAttribute('aria-hidden', 'true');
      ic.textContent = dark ? '☀️' : '🌙';
      const tx = document.createElement('span');
      tx.className = 'tt-tx'; tx.textContent = dark ? 'Light' : 'Dark';
      themeBtn.append(ic, tx);
    };
    syncThemeBtn();
    themeBtn.addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('vihaan-theme', root.dataset.theme); } catch {}
      syncThemeBtn();
      document.dispatchEvent(new Event('themechange'));
    });
  }

  /* ---------- Vinyl Wall ---------- */
  const PLAYLIST_URI = 'spotify:playlist:2iwKm2IjWTx4XjsfIvgym1';
  const PLAYLIST_URL = 'https://open.spotify.com/playlist/2iwKm2IjWTx4XjsfIvgym1';
  const slot = document.getElementById('vinyl-embed-slot');
  if (!slot) return;
  const disc = document.getElementById('vinyl-disc');
  const player = document.getElementById('vinyl-player');
  const status = document.getElementById('vinyl-status');
  const lightsBtn = document.getElementById('vinyl-lights-btn');
  const dim = document.getElementById('vinyl-dim');

  let controller = null;
  let loadStarted = false;
  let userUndimmed = false; // he tapped for lights while this song keeps playing
  let dimTimer = 0;

  function dimLights(on) {
    if (!dim) return;
    window.clearTimeout(dimTimer);
    if (on) {
      dim.style.pointerEvents = '';
      dim.classList.add('on');
      document.body.classList.add('lights-dimmed');
    } else {
      dim.style.pointerEvents = 'none';
      dim.classList.remove('on');
      // keep the raised stacking until the fade has finished
      dimTimer = window.setTimeout(() => document.body.classList.remove('lights-dimmed'), 950);
    }
  }

  function setPlaying(playing) {
    document.body.classList.toggle('vinyl-is-playing', playing);
    if (disc) disc.classList.toggle('is-spinning', playing);
    if (player) player.classList.toggle('is-playing', playing);
    if (lightsBtn) lightsBtn.hidden = !playing;
    if (status) {
      status.textContent = playing
        ? '🎶 Now spinning — lights down low…'
        : '🎵 Press play on the record player!';
    }
    if (playing) {
      if (!userUndimmed) dimLights(true);
    } else {
      userUndimmed = false;
      dimLights(false);
    }
  }

  /* ---------- Now Playing readout ----------
     Track identity comes from the playback_update event's
     `playingURI`, mapped through the "Vihaan's Vinyl" playlist
     below (titles/artists verified from Spotify, Dec 29, 2026).
     If an event carries no URI we can map, the readout honestly
     says the music is "from Vihaan's Vinyl" — never a guess. */
  const TRACKS = {
    'spotify:track:1WkMMavIMc4JZ8cfMmxHkI': { title: "Can't Stop the Feeling!", artist: 'Justin Timberlake' },
    'spotify:track:1N3dZ7TTWO6VcD4Y3hHYLZ': { title: 'Try Everything', artist: 'Shakira' },
    'spotify:track:0RoA7ObU6phWpqhlC9zH4Z': { title: 'A Million Dreams', artist: 'Ziv Zaifman, Hugh Jackman & Michelle Williams' },
    'spotify:track:6F5c58TMEs1byxUstkzVeM': { title: 'Roar', artist: 'Katy Perry' },
    'spotify:track:60nZcImufyMA1MKQY3dcCH': { title: 'Happy', artist: 'Pharrell Williams' },
    'spotify:track:5Hroj5K7vLpIG4FNCRIjbP': { title: 'Best Day of My Life', artist: 'American Authors' },
    'spotify:track:7l1qvxWjxcKpB9PCtBuTbU': { title: 'Count on Me', artist: 'Bruno Mars' },
    'spotify:track:2stkLJ0JNcXkIRDNF3ld6c': { title: "You've Got a Friend in Me", artist: 'Randy Newman' },
  };
  const nowBox = document.getElementById('vinyl-now');
  const nowImg = document.getElementById('vinyl-now-img');
  const nowLabel = document.getElementById('vinyl-now-label');
  const nowTrack = document.getElementById('vinyl-now-track');
  const chip = document.getElementById('np-chip');
  const chipIc = document.getElementById('np-chip-ic');
  const chipTx = document.getElementById('np-chip-tx');
  let npShown = false; // a track (or the honest fallback) is on the readout

  function setNowPlaying(uri, playing) {
    const track = uri ? TRACKS[uri] : null;
    if (!track && !npShown && !playing) return; // nothing has played yet — keep the placeholder
    npShown = true;
    document.body.classList.add('np-on'); // nav makes room for the chip (see home-vinyl.css)
    if (nowBox) nowBox.classList.remove('is-idle');
    if (nowLabel) nowLabel.textContent = playing ? '♪ Now Playing' : '⏸ Paused';
    if (nowTrack) nowTrack.textContent = track ? track.title + ' — ' + track.artist : "from Vihaan's Vinyl";
    if (nowImg) {
      if (track && track.img) { nowImg.src = track.img; nowImg.hidden = false; }
      else { nowImg.hidden = true; nowImg.removeAttribute('src'); }
    }
    if (chip && chipTx) {
      chip.hidden = false;
      chip.classList.toggle('is-paused', !playing);
      if (chipIc) chipIc.textContent = playing ? '♪' : '⏸';
      const short = track ? track.title : "Vihaan's Vinyl";
      chipTx.textContent = short.length > 18 ? short.slice(0, 18).trimEnd() + '…' : short;
      chip.title = track ? track.title + ' — ' + track.artist : "Now playing from Vihaan's Vinyl";
    }
  }

  /* The one handler every Spotify playback event flows through —
     the listeners below and the test hook both call exactly this. */
  let currentUri = null;
  function onPlaybackUpdate(e) {
    const data = (e && e.data) || {};
    const uri = data.playingURI || data.playingUri || null;
    if (uri) currentUri = uri;
    setPlaying(!data.isPaused);
    setNowPlaying(currentUri, !data.isPaused);
  }

  function lightsBack() {
    userUndimmed = true;
    dimLights(false);
  }
  if (dim) dim.addEventListener('click', lightsBack);
  if (lightsBtn) lightsBtn.addEventListener('click', lightsBack);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('lights-dimmed')) lightsBack();
  });

  function loadPlayer() {
    if (loadStarted) return;
    loadStarted = true;
    const btn = document.getElementById('vinyl-load-btn');
    if (btn) btn.textContent = '🎵 Putting the record on…';
    window.onSpotifyIframeApiReady = (IFrameAPI) => {
      const mount = document.createElement('div');
      slot.replaceChildren(mount);
      IFrameAPI.createController(
        mount,
        { uri: PLAYLIST_URI, width: '100%', height: 352 },
        (ctl) => {
          controller = ctl;
          ctl.addListener('ready', () => {
            if (status) status.textContent = '🎵 The record is on — press play!';
          });
          ctl.addListener('playback_update', onPlaybackUpdate);
          ctl.addListener('playback_started', onPlaybackUpdate);
        }
      );
    };
    const script = document.createElement('script');
    script.src = 'https://open.spotify.com/embed/iframe-api/v1';
    script.async = true;
    script.onerror = () => {
      slot.innerHTML = '';
      const link = document.createElement('a');
      link.className = 'btn btn-yellow vinyl-load-btn';
      link.href = PLAYLIST_URL;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = "🎵 Open Vihaan's Vinyl on Spotify";
      slot.appendChild(link);
      if (status) status.textContent = '🎵 The player needs internet — tap to open Spotify!';
    };
    document.head.appendChild(script);
  }

  const loadBtn = document.getElementById('vinyl-load-btn');
  if (loadBtn) loadBtn.addEventListener('click', loadPlayer);
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        io.disconnect();
        loadPlayer();
      }
    }, { rootMargin: '500px 0px' });
    io.observe(slot);
  }

  /* Test/verification hook: drives the exact same state path the
     Spotify playback_update events use. */
  window.VinylPlayer = { setPlaying, loadPlayer, onPlaybackUpdate, get controller() { return controller; } };
})();
