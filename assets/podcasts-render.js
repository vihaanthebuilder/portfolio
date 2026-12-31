// Shared podcast cards for the Watch page and Practice Hub.
function renderPodcastEpisodes(target, data) {
  var list = typeof target === 'string' ? document.getElementById(target) : target;
  if (!list) return;
  list.replaceChildren();
  if (!data || !Array.isArray(data.episodes) || !data.episodes.length) {
    list.textContent = 'Podcast episodes are loading — check back soon.';
    list.classList.add('podcast-meta');
    return;
  }
  list.classList.remove('podcast-meta');
  var episodes = data.episodes.slice().sort(function (a, b) {
    return String(b.date).localeCompare(String(a.date)) || (b.n || 0) - (a.n || 0);
  });
  episodes.forEach(function (episode) {
    var card = document.createElement('article');
    card.className = 'podcast-episode';
    var title = document.createElement('h3');
    title.textContent = episode.title;
    card.appendChild(title);
    var meta = document.createElement('p');
    meta.className = 'podcast-meta';
    meta.textContent = [episode.date, episode.description].filter(Boolean).join(' · ');
    card.appendChild(meta);
    if (episode.spotifyEpisodeId) {
      var frame = document.createElement('iframe');
      frame.title = 'Play ' + episode.title + ' on Spotify';
      frame.src = 'https://open.spotify.com/embed/episode/' +
        encodeURIComponent(episode.spotifyEpisodeId) + '?utm_source=generator';
      frame.width = '100%';
      frame.height = '152';
      frame.loading = 'lazy';
      frame.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
      card.appendChild(frame);
    }
    if (episode.audioUrl) {
      var audio = document.createElement('audio');
      audio.className = 'podcast-audio';
      audio.controls = true;
      audio.preload = 'metadata';
      audio.src = episode.audioUrl;
      card.appendChild(audio);
    }
    if (Array.isArray(episode.tags) && episode.tags.length) {
      var tags = document.createElement('div');
      tags.className = 'podcast-tags';
      episode.tags.forEach(function (tag) {
        var chip = document.createElement('span');
        chip.className = 'podcast-tag';
        chip.textContent = tag;
        tags.appendChild(chip);
      });
      card.appendChild(tags);
    }
    if (data.show && data.show.feedUrl) {
      var feed = document.createElement('a');
      feed.href = data.show.feedUrl;
      feed.target = '_blank';
      feed.rel = 'noopener';
      feed.textContent = '📡 Podcast RSS Feed';
      card.appendChild(feed);
    }
    list.appendChild(card);
  });
}
