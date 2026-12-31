// Only the home-connected site chat displays these answers. No account actions.
window.harryCalendarReply = function (text) {
  const q = text.toLowerCase().replaceAll('’', "'");
  const papa = 'Please ask Papa. I can guide you, but I can’t sign in, join for you or take personal details.';
  const paid = 'Papa registers and pays for in-person tournaments. Please ask Papa. Don’t sign up or pay yourself.';
  if (/password|passcode|log ?in for me|personal (info|details)|(?:my |share )(?:home |personal )?(?:address|email|phone)|share my (?:school|name|number)|(?:papa|dad|father).*?(?:account|chats?|messages?)/.test(q))
    return 'Ask Papa. Never share passwords or personal information here. I can’t access Papa’s chats or accounts.';
  if (/\b(pay(?! attention)|paying|payment|buy|money|credit card|fee|fees|purchase)\b|\$/.test(q))
    return /deer creek|okc|otb|in.person|jenks/.test(q) ? paid : 'Ask Papa. Only Papa can register and pay for paid events.';
  const practice = /\btakeaways?\b/.test(q) ||
    /\bwhat (?:should|can|do) i (?:practice|practise|train)(?: today| next)?[?!. ]*$/.test(q) ||
    /\bready for (?:my |the |a |next |upcoming |chess )*tournament\b/.test(q);
  const cal = window.vihaanCalendar;
  if (practice && !cal) return 'My calendar isn’t available right now. Let’s check the Practice Hub together, Vihaan!';
  if (!cal) return /join|register|tournament|arena|swiss|class\b|calendar/.test(q) ? papa : null;
  const {events, teams, today, label} = cal;
  if (/lone\s?wolf|4545|slow chess league|30\s*\+\s*30 club/.test(q)) return papa;
  const team = teams.find(t => [t.name, ...(t.aliases || [])].some(n => q.includes(n.toLowerCase())));
  if (!practice && !team && !/\b(team|teams|join|sign up|signup|registration|dmv|rapid|open action|register\w*|enter|swiss\w*|arenas?|tournaments?|events?|calendar|classes|class|upstep|deer creek|okc|otb|jenks|scholastic|january action|play next|next game|math kangaroo)\b/.test(q)) return null;
  if (/join (?:me|for me)|sign me up|register me|for me\b|random team|https?:|www\./.test(q))
    return /deer creek|okc|jenks|otb/.test(q) ? paid : papa;
  const day = today();
  const clock = new Intl.DateTimeFormat('en-GB', {timeZone:'America/Chicago',hour:'2-digit',minute:'2-digit'}).format(new Date());
  function upcoming(e) {
    if (!e.date) return false;
    const end = e.end || e.date;
    if (end !== day) return end > day;
    const time = e.when.match(/–(\d+):(\d+) (AM|PM)/);
    return !time || clock < String(+time[1] % 12 + (time[3] === 'PM' ? 12 : 0)).padStart(2,'0') + ':' + time[2];
  }
  // Show one week of recurring tournaments alongside all dated events.
  const dated = events.filter(upcoming);
  for (let i = 0; i < 7; i++) {
    const d = new Date(day);
    d.setUTCDate(d.getUTCDate() + i);
    for (const e of cal.itemsFor(d)) {
      if (e.weekdays && e.registration) dated.push({...e, date: cal.dateKey(d)});
    }
  }
  dated.sort((a,b) => a.date.localeCompare(b.date));
  const date = d => label(new Date(d), {month:'short',day:'numeric',year:'numeric'});
  const summary = e => date(e.date) + (e.end ? ' – ' + date(e.end) : '') + ' · ' + e.title + ' · ' + e.badge;
  const next = dated.find(e => e.title.includes('♟') && (e.kind === 'reg' || e.badge.startsWith('Open')));
  if (practice && !/deer creek|okc|otb|jenks|in.person/.test(q)) {
    let countdown = 'I don’t see an open or registered chess tournament yet.';
    if (next) {
      // Both are Central calendar dates. UTC midnight arithmetic avoids DST offsets.
      const days = Math.max(0, (Date.parse(next.date) - Date.parse(day)) / 86400000);
      const left = days === 0 ? 'Today' : days === 1 ? '1 day left' : days + ' days left';
      countdown = left + ' · ' + summary(next);
    }
    return takeawayAdvice() + '\n' + countdown;
  }
  const title = e => e.title.replace(/^[^a-z]+/i,'').toLowerCase();
  const requestedDate = q.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{1,2})\b/);
  const matchesDate = e => !requestedDate || date(e.date).toLowerCase().startsWith(requestedDate[1] + ' ' + Number(requestedDate[2]) + ',');
  const named = dated.find(e => q.includes(title(e)));
  const dmv = dated.find(e => e.registration === 'DMV' && matchesDate(e) && (
    e === named || q.includes(title(e).replace(/^dmv /,'').replace(' (kids only)','')) ||
    (q.includes('scholastic') && title(e).includes('scholastic')) ||
    (q.includes('january action') && title(e).includes('january action')) ||
    (requestedDate && /dmv|swiss/.test(q))));
  if (dmv) return [summary(dmv), dmv.when, dmv.where, dmv.description, 'Ask Papa to register you.'].join('\n');
  if (/deer creek|okc|otb|jenks|in.person/.test(q)) {
    const event = dated.find(e => /in person/i.test(e.where) && q.includes(e.title.match(/[A-Za-z]+/)[0].toLowerCase()));
    return (event ? summary(event) + '\n' : '') + paid;
  }
  if (/\b(classes|class|upstep)\b/.test(q)) {
    const subject = q.match(/hindi|upstep|chess/)?.[0];
    const classes = events.filter(e => e.kind === 'weekly' && (!subject || title(e).includes(subject)));
    // Jan 1, 2023 was a Sunday, the same weekday zero as the calendar.
    const weekday = n => label(new Date(Date.UTC(2023,0,1+n)), {weekday:'long'});
    return classes.map(e => e.title + ' · ' + e.weekdays.map(weekday).join(' and ') + ' · ' + e.when).join('\n') || papa;
  }
  function join(t) {
    return ['1. Open ' + (t.url || 'https://lichess.org/team'),
      '2. Find ' + t.name + '. Check the name with Papa.',
      '3. Tap Join once in your own browser. ' + (t.note || '')].join('\n');
  }
  if (/\bteams?\b/.test(q) && !team) {
    return 'Papa approved ' + teams.map(t => t.name).join(' and ') + '. Ask Papa before joining any other team.';
  }
  if (team && !/tournament|event|register|section|sign up/.test(q) &&
      (/\bteam\b/.test(q) || !/swiss/.test(q))) return join(team);
  if (/dmv|open action|rapid/.test(q)) return 'Ask Papa to register and pay through DMV Chess.\n' + dated.filter(e=>e.registration === 'DMV').map(summary).join('\n');
  if (/swiss/.test(q)) {
    const swiss = teams.find(t => t.url === 'https://lichess.org/team/lichess-swiss');
    if (!swiss || /league|club|paid|private/.test(q) || requestedDate ||
        (!team && !/^(?:(?:how (?:do i|can i|to)|can i) )?(?:(?:join|enter|play in|play|register for) )?(?:a |the |an )?(?:classical )?swiss(?: tournament)?[?.!]*$/.test(q))) return papa;
    return join(swiss) + '\n4. Check https://lichess.org/swiss for the next classical Swiss from that team. There’s no fixed weekly time.\n5. Open its Swiss page and tap Join. Be on time for every round!';
  }
  if (/\barena\b/.test(q)) {
    const arena = dated.find(e => matchesDate(e) && e.url?.startsWith('https://lichess.org/tournament') &&
      e.badge.startsWith('Open') && (named ? named.title === e.title : /^(how (do i|can i|to) (join|enter) (an? |the )?arena|arena)\??$/.test(q)));
    if (!arena) return 'I can’t find that open arena on your calendar. Ask Papa.';
    return [summary(arena), arena.when + ' · ' + arena.where,
      '1. Open ' + arena.url + (arena.url.endsWith('/tournament') ? ' and find ' + arena.title : ''),
      '2. Tap Join yourself. Be there at the start time.',
      '3. Finish your game first. Tap Pause to stop getting games. Tap Join to play again, or leave while paused.'].join('\n');
  }
  if (/play next|next (game|tournament)/.test(q)) {
    return next ? summary(next) + '\n' + next.when + ' · ' + next.where : 'Ask Papa what to play next.';
  }
  if (/tournaments|events|calendar|coming up/.test(q) && !/join|enter|sign up/.test(q))
    return 'Here are the dated events and this week’s DMV games.\n' + dated.map(summary).join('\n') +
      '\nOpen means you can join. Papa registers and pays for DMV and in-person tournaments.';
  if (named && named.kind === 'reg') return summary(named);
  return papa;
};

// Read the Practice Hub's ordered cards on every question. Never infer a
// completed takeaway from a rating, an opened link or a missing record.
function takeawayAdvice() {
  const unknown = '🪄 Vihaan, I can’t see your Takeaways progress yet. While we wait, try spotting checks, captures and threats before each move!';
  let cards;
  try { cards = window.vihaanTakeaways?.read(); } catch { return unknown; }
  if (!Array.isArray(cards) || !cards.length || cards.some(c => !c?.title || ![true, false, null].includes(c.done))) return unknown;
  const count = cards.filter(c => c.done === true).length;
  const progress = cards.every(c => c.done === null)
    ? '🪄 Vihaan, I can see the practice list, but no progress is recorded yet.'
    : '🪄 Vihaan, ' + count + ' of ' + cards.length + ' takeaways marked done!';
  const next = cards.find(c => c.done !== true);
  if (!next) return progress + ' Brilliant work! Pick your trickiest theme for a calm review.';
  if (next.puzzles?.length === 0)
    return progress + '\nNext up — ' + next.title + '. Finish the lesson in the Practice Hub and tick Lesson done to unlock your puzzles!';
  const url = next.puzzles?.[0]?.url;
  const link = /^https:\/\/lichess\.org\/training\/[a-zA-Z0-9_-]+$/.test(url) ? url : 'Find the puzzles in your Practice Hub.';
  const cue = next.done === null ? 'First card without a tick' : 'Next up';
  return progress + '\n' + cue + ' — ' + next.title + '. Try 10 puzzles, one careful move at a time!\n' + link;
}
