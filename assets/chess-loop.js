import { Chess } from './chess-tactics/chess.js';

const games = [
  { id:'showdown-r1', date:'Dec 23, 2026 · R1', opponent:'chesstiger456', rating:1339, color:'White', opening:'London System', result:'W', light:'start', lesson:'Loop starting game', detail:'No lesson was under watch yet. This is the starting point for the loop.', pgn:'seed-action-showdown-vihaan-games-20261223.pgn' },
  { id:'showdown-r2', date:'Dec 23, 2026 · R2', opponent:'jedibishop', rating:1885, color:'Black', opening:'Fried Liver', result:'L', light:'amber', move:'5...Nxd5?', lesson:'Fried Liver Shield', detail:'The knight took on d5. Lesson born: in this position, play ...Na5 or leave the d5 pawn alone.', pgn:'seed-action-showdown-vihaan-games-20261223.pgn' },
  { id:'showdown-r3', date:'Dec 23, 2026 · R3', opponent:'CJL_GDS2016', rating:1423, color:'Black', opening:'Ruy Lopez', result:'L', light:'amber', move:'5...exd4?', lesson:'Guard the Centre', detail:'The centre opened while the king was still in the middle. Lesson born: ...Qe7 or keep the centre closed.', pgn:'seed-action-showdown-vihaan-games-20261223.pgn' },
  { id:'louisiana0404', date:'Dec 24, 2026', opponent:'louisiana0404', rating:1498, color:'Black', opening:'Scotch Game · Schmidt Variation', result:'W', light:'green', move:'9...d5 · 12...d5 · 14...d4', lesson:'Break the Loop · LANDED', detail:'Break the centre three times, aim everything at the castled king, and finish the tactic. One pawn push breaks the loop — Vidhu pushed three. Honest note: 11...Qf6 was loose (+2.2); White missed 12.Bg5!.', link:'https://lichess.org/game/9xtqv416', pgn:'louisiana0404-middlegame-win-20261224.pgn' }
];

const lessons = [
  { name:'Fried Liver Shield', rule:'In this position: ...Na5, or do not take on d5.', born:'Dec 23 R2', checks:[{game:'Dec 24 · window game 1', stamp:'~', text:'No test — the Scotch position never came up.'}], state:'WATCHING · 1 of 2 games checked' },
  { name:'Guard the Centre', rule:'Against this d4 position: ...Qe7 or keep the centre closed; never ...exd4.', born:'Dec 23 R3', checks:[{game:'Dec 24 · window game 1', stamp:'~', text:'No test — the Scotch position never came up.'}], state:'WATCHING · 1 of 2 games checked' },
  { name:'Break the Loop', rule:'Play at least one central pawn break by move 20.', born:'Dec 24 · December pattern', checks:[{game:'Dec 24', stamp:'✓', text:'Implemented: 9...d5, 12...d5, 14...d4.'}], state:'LANDED · game 1 of its window' }
];

const loopBadge=document.querySelector('#loop-new-badge');
const loopPublishedAt=Date.parse('2026-12-25T02:49:28Z');
if(loopBadge&&Date.now()>=loopPublishedAt&&Date.now()-loopPublishedAt<7*24*60*60*1000)loopBadge.hidden=false;

function renderTimeline(){
  const root=document.querySelector('#chess-loop-timeline');
  const course=document.querySelector('#course-correct');
  if(!root||!course)return;
  course.innerHTML='<strong>Course Correct: all clear — nothing to fix right now.</strong><span>Open lessons are still being watched. A fix appears here if a lesson closes still open.</span>';
  const ordered=[...games].reverse();
  root.innerHTML=ordered.map(g=>{
    const light=g.light==='green'?'🟢 GREEN':g.light==='amber'?'🟡 AMBER':'STARTING GAME';
    const evidence=g.move?`<span class="loop-evidence">Move evidence: ${g.move}</span>`:'';
    const pgnLink=g.pgn?`<a href="${g.pgn}" download>Game PGN ↗</a>`:'';
    const link=g.link?`<a href="${g.link}" target="_blank" rel="noopener">Open Lichess ↗</a>`:'';
    const gameRow=`<details class="loop-game"><summary><span class="loop-date">${g.date}</span><strong>${g.opponent} (${g.rating})</strong><span>${g.color} · ${g.opening}</span><span>Result: ${g.result}</span><b class="loop-light ${g.light}">${light}</b><span class="loop-chip">${g.lesson}</span>${evidence}</summary><div class="loop-detail"><p>${g.detail}</p>${link}${pgnLink}</div></details>`;
    const update=g.id==='showdown-r1'?`<article class="loop-update"><span class="loop-date">Dec 23, 2026 · Loop Update #1</span><h3>Three games checked</h3><p>Lights: 🟢 ×0 · 🟡 ×2 · 🔴 ×0 · one starting game had no light.</p><p>Lessons set: <b>2</b> · LANDED: <b>0</b> · STILL OPEN: <b>2</b></p><p>Lab snapshot: central pushes <b>8.4%</b> · median <b>8 s/move</b> · grab moves <b>26%</b>.</p></article>`:'';
    return gameRow+update;
  }).join('')+`<section class="loop-watch"><h3>Lesson bubbles · next two games</h3>${lessons.map(l=>`<article><h4>${l.name}</h4><p><b>Rule:</b> ${l.rule}</p><small>Born: ${l.born} · ${l.state}</small><ul>${l.checks.map(c=>`<li>${c.stamp} <b>${c.game}:</b> ${c.text}</li>`).join('')}</ul></article>`).join('')}</section>`;
}

const tests=[
 {title:'Knight to the Rescue Square!',group:'Dec 23 · Action Showdown',fen:'r1bqkb1r/ppp2ppp/2n2n2/3Pp1N1/2B5/8/PPPP1PPP/RNBQK2R b KQkq - 0 5',question:"White's knight is hungry on g5 and your c6 knight watches the d5 pawn. Which knight move SAVES the pawn and chases his bishop?",hints:['Look at your knight on c6 — one of its squares attacks his bishop.','Knights on the rim can be strong — this one jumps to the edge.'],why:'Na5! attacks his bishop, and Nxf7 no longer wins anything — there is no knight on d5 to take after the queen check.',uci:'c6a5',gif:'images/game-lab/action-showdown-test-1-fried-liver.gif'},
 {title:'Guard the Middle!',group:'Dec 23 · Action Showdown',fen:'r1bqk2r/pppp1ppp/2nb1n2/1B2p3/3PP3/5N2/PPP2PPP/RNBQ1RK1 b kq - 0 5',question:'White just pushed d4 and your e5 pawn is under attack. What move guards the middle WITHOUT opening the board for his pieces?',hints:['Your queen can guard the e5 pawn from behind.','The guarding piece wears a crown.'],why:'Qe7 guards e5 and keeps the board closed while your king is still in the middle. Taking on d4 opens lines for his whole army.',uci:'d8e7',gif:'images/game-lab/action-showdown-test-2-guard-middle.gif'},
 {title:'Give the Check First!',group:'Dec 14 · Lichess Practice',fen:'8/B6R/4kp2/5n2/P3B3/r7/2P2PPP/6K1 w - - 1 29',question:'Your bishop can grab his knight. Can it give CHECK while it grabs?',hints:['Your bishop is hungry for the knight on f5. How can it take with a bang?','Take the knight AND say check at the same time.'],why:'Bxf5+ grabs the knight with check, so he must answer the check — and your king stays safe.',uci:'e4f5',gif:'images/game-lab/lichess-recent-test-1-checks-first.gif'},
 {title:'Is It REALLY Free?',group:'Dec 14 · Lichess Practice',fen:'r2q1rk1/ppp2ppp/2np1n2/4p1N1/2B1P1b1/3PP3/PPPQ2PP/RN3RK1 b - - 2 9',question:'The e4 pawn looks free for your knight. If you grab it — who takes you back?',hints:['Look at the white knight on g5. What is it watching?','The pawn has a guard. Move your knight somewhere safe instead.'],why:"His knight on g5 was guarding e4, so the 'free' pawn cost a whole knight. Ne8 keeps your knight safe and sound.",uci:'f6e8',gif:'images/game-lab/lichess-recent-test-2-really-free.gif'},
 {title:'Fork Alert!',group:'Dec 14 · Lichess Practice',fen:'r2q1rk1/p1p2pp1/1p1bpn1p/4N3/3PQB2/2P5/PP3PPP/R4RK1 w - - 1 15',question:'His knight can jump to d5. If it does — what TWO pieces does it hit at once?',hints:['Pretend his knight is already on d5. Draw its arrows.','Move your queen where the knight\'s fork can\'t reach her.'],why:'From d5 his knight forks your queen and your bishop. Qe2 steps out of the fork before it happens.',uci:'e4e2',gif:'images/game-lab/lichess-recent-test-3-fork-alert.gif'},
 {title:'Queen, Watch the Laser!',group:'Dec 14 · Lichess Practice',fen:'r3r1k1/pp1q1ppp/1np2n2/2Np4/3QP3/P4P1P/1PP3PB/4RRK1 b - - 2 22',question:'Your queen needs a safe square. Which squares does his bishop on h2 shine on?',hints:['Find his bishop. Follow its long diagonal line with your eyes.','c7 is inside the laser line. Pick the square next to it that is not.'],why:'His bishop on h2 aims all the way to c7. Qc7 stepped into the laser; Qc8 is safe.',uci:'d7c8',gif:'images/game-lab/lichess-recent-test-4-queen-laser.gif'},
 {title:'Run to a SAFE Square!',group:'Dec 14 · Lichess Practice',fen:'r2q1rk1/1pp2ppp/p3pn2/3pPb2/8/2N1P3/PPPQ1PPP/2KR1B1R b - - 0 11',question:'Your bishop must move. One piece can run to e4 safely — and one gets eaten there. Which one?',hints:['Look at his knight on c3. Which square is it dreaming about?','Send YOUR knight to e4 — not the bishop.'],why:'His knight on c3 was aiming at e4, so the bishop got eaten there. Your own knight on e4 blocks the square and stays safe.',uci:'f6e4',gif:'images/game-lab/lichess-recent-test-5-safe-square.gif'}
];

const glyph={p:'♟',n:'♞',b:'♝',r:'♜',q:'♛',k:'♚'};
function buildPlayableTests(){
 const root=document.querySelector('#playable-lab-tests'); if(!root)return;
 root.innerHTML=tests.map((t,i)=>`<article class="play-test" data-play-test="${i}"><header><div><small>${t.group}</small><h4>Lab Test ${i+1}: ${t.title}</h4></div><span class="play-progress" aria-live="polite">Still trying</span></header><p class="play-question">${t.question}</p><p class="play-instructions">Tap one of your pieces, then tap where it should go.</p><div class="play-board" role="grid" aria-label="Chess puzzle board"></div><p class="play-feedback" aria-live="polite"></p><div class="play-hints"></div><p class="play-why" hidden>✓ ${t.why}</p><img class="play-gif" alt="Solved chess lesson animation" hidden><button class="play-reset" type="button">Try again</button></article>`).join('');
 root.querySelectorAll('.play-test').forEach((card,index)=>mountTest(card,tests[index],index));
}

function mountTest(card,test,index){
 const boardNode=card.querySelector('.play-board'), hintsNode=card.querySelector('.play-hints'), feedback=card.querySelector('.play-feedback'), why=card.querySelector('.play-why'), gif=card.querySelector('.play-gif'), progress=card.querySelector('.play-progress');
 let game,selected=null,wrongs=0,solved=localStorage.getItem('chess-play-test-'+index)==='solved';
 const blackSide=test.fen.split(' ')[1]==='b';
 boardNode.dataset.orientation=blackSide?'black':'white';
 const paint=()=>{boardNode.innerHTML=''; const matrix=game.board(); for(let r=0;r<8;r++)for(let c=0;c<8;c++){const logicalRow=blackSide?7-r:r,logicalCol=blackSide?7-c:c,piece=matrix[logicalRow][logicalCol],square=`${'abcdefgh'[logicalCol]}${8-logicalRow}`,sq=document.createElement('button');sq.type='button';sq.className='play-square '+((logicalRow+logicalCol)%2?'dark':'light');sq.setAttribute('role','gridcell');sq.setAttribute('aria-label',`${square}${piece?`, ${piece.color==='w'?'white':'black'} ${piece.type}`:''}`);sq.dataset.square=square;if(piece)sq.textContent=piece.color==='w'?glyph[piece.type].replace('♟','♙').replace('♞','♘').replace('♝','♗').replace('♜','♖').replace('♛','♕').replace('♚','♔'):glyph[piece.type];if(selected===sq.dataset.square)sq.classList.add('selected');sq.addEventListener('click',()=>tap(sq.dataset.square));boardNode.append(sq);}};
 const reset=()=>{game=new Chess(test.fen);selected=null;wrongs=0;feedback.textContent='';hintsNode.innerHTML='';why.hidden=!solved;gif.hidden=!solved;progress.textContent=solved?'Solved ✓':'Still trying';if(solved){gif.src=test.gif;}paint();};
 const tap=square=>{if(solved)return;const piece=game.get(square);if(selected){let move=null;try{move=game.move({from:selected,to:square,promotion:'q'});}catch{}if(move){const actual=move.from+move.to;if(actual===test.uci){solved=true;localStorage.setItem('chess-play-test-'+index,'solved');progress.textContent='Solved ✓';feedback.textContent='✓ You found it, Sous Scientist!';why.hidden=false;gif.src=test.gif;gif.hidden=false;boardNode.classList.add('solved');}else{wrongs++;feedback.textContent='Not that one — try again!';hintsNode.textContent='💡 Hint '+Math.min(wrongs,2)+': '+test.hints[Math.min(wrongs-1,1)];game=new Chess(test.fen);}selected=null;paint();return;}selected=null;}const p=game.get(square);if(p&&p.color===game.turn())selected=square;paint();};
 card.querySelector('.play-reset').addEventListener('click',()=>{if(solved){localStorage.removeItem('chess-play-test-'+index);solved=false;}reset();});reset();
}

renderTimeline();
buildPlayableTests();

// Daily thinking time from December 2026 classical games.
const dailyGrades = [
  { date:'2026-12-05', games:8, W:4, D:2, L:2, moves:283, avg_s:15.5, median_s:10.0, grab_pct:15, grade:'C' },
  { date:'2026-12-06', games:10, W:7, D:1, L:2, moves:214, avg_s:24.1, median_s:23.0, grab_pct:2, grade:'B' },
  { date:'2026-12-07', games:3, W:1, D:0, L:2, moves:133, avg_s:24.3, median_s:21.0, grab_pct:5, grade:'B' },
  { date:'2026-12-08', games:2, W:1, D:0, L:1, moves:62, avg_s:21.1, median_s:20.0, grab_pct:8, grade:'B' },
  { date:'2026-12-09', games:2, W:0, D:0, L:2, moves:30, avg_s:27.0, median_s:23.5, grab_pct:0, grade:'B' },
  { date:'2026-12-11', games:1, W:1, D:0, L:0, moves:35, avg_s:20.5, median_s:16.0, grab_pct:9, grade:'B' },
  { date:'2026-12-12', games:5, W:1, D:0, L:4, moves:117, avg_s:24.7, median_s:23.0, grab_pct:0, grade:'B' },
  { date:'2026-12-13', games:5, W:3, D:0, L:2, moves:147, avg_s:21.7, median_s:19.0, grab_pct:0, grade:'B' },
  { date:'2026-12-14', games:3, W:1, D:1, L:1, moves:113, avg_s:20.2, median_s:14.0, grab_pct:7, grade:'C' },
  { date:'2026-12-16', games:4, W:1, D:0, L:3, moves:198, avg_s:24.8, median_s:16.5, grab_pct:17, grade:'B' },
  { date:'2026-12-17', games:2, W:2, D:0, L:0, moves:26, avg_s:25.3, median_s:21.5, grab_pct:0, grade:'B' },
  { date:'2026-12-18', games:4, W:3, D:0, L:1, moves:70, avg_s:18.4, median_s:15.0, grab_pct:1, grade:'B' },
  { date:'2026-12-19', games:5, W:4, D:0, L:1, moves:272, avg_s:17.4, median_s:10.0, grab_pct:24, grade:'C' },
  { date:'2026-12-20', games:3, W:3, D:0, L:0, moves:91, avg_s:26.9, median_s:23.0, grab_pct:1, grade:'B' },
  { date:'2026-12-21', games:13, W:8, D:2, L:3, moves:404, avg_s:24.1, median_s:18.0, grab_pct:7, grade:'B' },
  { date:'2026-12-22', games:4, W:0, D:0, L:4, moves:86, avg_s:24.2, median_s:17.5, grab_pct:0, grade:'C' },
  { date:'2026-12-23', games:8, W:3, D:0, L:5, moves:239, avg_s:18.5, median_s:11.0, grab_pct:24, grade:'C' },
  { date:'2026-12-24', games:4, W:2, D:1, L:1, moves:105, avg_s:27.1, median_s:21.0, grab_pct:1, grade:'B' },
  { date:'2026-12-25', games:4, W:1, D:2, L:1, moves:147, avg_s:22.9, median_s:17.0, grab_pct:4, grade:'B' },
  { date:'2026-12-27', games:3, W:3, D:0, L:0, moves:94, avg_s:24.6, median_s:19.5, grab_pct:0, grade:'B' },
  { date:'2026-12-28', games:5, W:3, D:0, L:2, moves:166, avg_s:25.6, median_s:21.0, grab_pct:1, grade:'B' },
  { date:'2026-12-29', games:2, W:1, D:0, L:1, moves:74, avg_s:22.3, median_s:15.0, grab_pct:8, grade:'B' },
  { date:'2026-12-30', games:3, W:1, D:0, L:2, moves:155, avg_s:15.2, median_s:7, grab_pct:37, grade:'B-' }
];

// Pooled median and grab rate: A needs ≥25s and ≤10%, C means <15s or >25%.
// Two or more C days pull a B week down to B−.
const weekStats=[
 { id:'w-dec30', label:'This Week', range:'Dec 30', ...dailyGrades.find(row=>row.date==='2026-12-30'),
   note:'My model game was Game 3. I used my clock and fought all the way to mate!', days:['2026-12-30'] },
 { id:'w-dec22', label:'Dec 22–29', range:'Dec 22–29', games:30, W:13, D:3, L:14, moves:911, avg_s:23.0, median_s:17.0, grab_pct:8, grade:'B−',
   note:'Two too-fast days (Dec 22 & 23) pulled my grade down a notch. I finished the week strong — Dec 29 brought a win AND a brave fight! 💪',
   days:['2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26','2026-12-27','2026-12-28','2026-12-29'] },
 { id:'w-dec15', label:'Dec 15–21', range:'Dec 15–21', games:31, W:21, D:2, L:8, moves:1061, avg_s:22.4, median_s:16.0, grab_pct:12, grade:'B',
   note:'My busiest week — 31 games! My thinking time is climbing. 📈',
   days:['2026-12-15','2026-12-16','2026-12-17','2026-12-18','2026-12-19','2026-12-20','2026-12-21'] },
 { id:'w-dec08', label:'Dec 8–14', range:'Dec 8–14', games:18, W:7, D:1, L:10, moves:504, avg_s:22.2, median_s:19.0, grab_pct:3, grade:'B',
   note:'A careful week — almost no grab moves (3%)! 🐢',
   days:['2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12','2026-12-13','2026-12-14'] },
 { id:'w-dec05', label:'First Days', range:'Dec 5–7', games:21, W:12, D:3, L:6, moves:630, avg_s:20.3, median_s:17.0, grab_pct:8, grade:'B',
   note:'Where it all started — my first Lab days. 🌱',
   days:['2026-12-05','2026-12-06','2026-12-07'] },
];
const REST_DAYS={ '2026-12-10':1, '2026-12-15':1, '2026-12-26':1 };

function thinkingBar(seconds){
  return `<div class="thinking-bar"><div style="width:${Math.min(100,seconds/30*100)}%"></div></div>
    <small>thinking time vs the 30s A+ line</small>`;
}

function weekCard(week){
  const {range,grade,games,avg_s,median_s,grab_pct,W,D,L,moves,note}=week;
  return `<article class="week-card" style="--grade:var(--grade-${grade[0]})">
    <header><h3>🗓️ My Week · ${range}</h3>
      <div class="week-grade"><b>${grade}</b>WEEK GRADE</div></header>
    <div class="week-numbers">
      <div><b>${games}</b>games</div><div><b>${avg_s}s</b>thinking time avg</div>
      <div><b>${median_s}s</b>my usual move</div><div><b>${grab_pct}%</b>grab moves</div>
    </div>
    <p>🏆 ${W} won · 🤝 ${D} drew · ${L} lost · ♟️ ${moves} moves</p>
    ${thinkingBar(median_s)}
    <p>${note}</p>
  </article>`;
}

function dayCard(date){
  const label=new Date(date).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
  if(REST_DAYS[date])return `<div class="tl-row rest">
    <span class="tl-dot">💤</span><article class="tl-card"><strong>${label}</strong>
    <p>💤 Rest day — no games. Recharging! 🔋</p></article></div>`;
  const {grade,games,W,D,L,avg_s,median_s,grab_pct}=dailyGrades.find(row=>row.date===date);
  return `<div class="tl-row" style="--grade:var(--grade-${grade[0]})">
    <span class="tl-dot">${grade}</span>
    <article class="tl-card">
      <header><strong>${label}</strong><span class="grade-chip">Grade ${grade}</span></header>
      <p>♟️ ${games} ${games===1?'game':'games'} · 🏆 ${W} won · 🤝 ${D} drew · ${L} lost</p>
      <p>⏱️ Thinking time: about <b>${Math.round(avg_s)} seconds</b> a move · my usual move: <b>${median_s} seconds</b></p>
      ${thinkingBar(median_s)}
      <small>⚡ Grab moves (under 5 sec): ${grab_pct}%</small>
      ${date==='2026-12-29'?'<p style="margin-top:10px"><a href="#last-game-review">📖 Read the full story of this game ↓</a></p>':''}
    </article>
  </div>`;
}

function renderDayTimeline(){
  const filter=document.getElementById('week-filter');
  if(!filter)return;
  const options=weekStats.map(({id,label,range})=>[id,label===range?range:`${label} · ${range}`]);
  options.push(['all','🗓️ All Days']);
  function selectWeek(id){
    const week=weekStats.find(item=>item.id===id);
    for(const button of filter.children)button.setAttribute('aria-pressed',button.value===id);
    document.getElementById('week-summary').innerHTML=week?weekCard(week):'';
    const dates=week?week.days:weekStats.flatMap(item=>item.days);
    document.getElementById('day-timeline').innerHTML=[...dates].sort().reverse().map(dayCard).join('');
  }
  for(const [id,text] of options){
    const button=document.createElement('button');
    button.type='button';
    button.value=id;
    button.textContent=text;
    button.addEventListener('click',()=>selectWeek(id));
    filter.append(button);
  }
  selectWeek(weekStats[0].id);
}

renderDayTimeline();

function renderGradeGraph(){
  const root=document.querySelector('#chess-grade-graph');
  if(!root)return;
  const detail=root.parentElement.querySelector('.grade-detail');
  const strip=root.parentElement.querySelector('.grade-strip');
  const light=document.documentElement.dataset.theme==='light';
  const colors=light
    ? {A:'#2fbf71',B:'#ffb020',C:'#f2493f',target:'#2fbf71',grid:'#ddd3c2',path:'#214ca6'}
    : {A:'#3ad17a',B:'#ffb020',C:'#ff5252',target:'#82eac0',grid:'#304055',path:'#92bfff'};
  const y=seconds=>230-seconds*6;
  let axes='',path='',points='',chips='',command='M';
  const cards={};
  const lastDay=Math.max(28,...dailyGrades.map(r=>Number(r.date.slice(-2))));
  const chartW=41+(lastDay-5)*26+24;

  for(let seconds=0;seconds<=35;seconds+=5){
    const target=seconds===30?'A+ target · 30s':seconds===25?'A line · 25s':'';
    axes+=`<text x="29" y="${y(seconds)+4}" text-anchor="end">${seconds}s</text>
      <line x1="36" x2="${chartW-16}" y1="${y(seconds)}" y2="${y(seconds)}" stroke="${target?colors.target:colors.grid}" stroke-dasharray="${target?'6 4':'none'}"/>`;
    if(target)axes+=`<text x="42" y="${y(seconds)-6}" fill="${colors.target}">${target}</text>`;
  }

  for(let day=5;day<=lastDay;day++){
    const x=41+(day-5)*26;
    if(day%2)axes+=`<text x="${x}" y="252" text-anchor="middle">Dec ${day}</text>`;
    const row=dailyGrades.find(item=>item.date==='2026-12-'+String(day).padStart(2,'0'));
    if(!row){
      chips+=`<span class="grade-chip" aria-label="Dec ${day}, rest day"><span class="chip-day">${day}</span><span class="chip-dot">·</span></span>`;
      command='M';
      continue;
    }
    const {date,grade,games,W,D,L,median_s,grab_pct}=row;
    const label=new Date(date).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
    const stats=[`Games: ${games} · W${W} D${D} L${L}`,`Thinking time (median): ${median_s.toFixed(1)}s per move`,`Grab moves: ${grab_pct}%`];
    const color=colors[grade[0]];
    const attrs=`data-day="${day}" aria-label="${label}, grade ${grade}, ${stats.join(', ')}"`;
    cards[day]=`<strong>${label} <span class="grade-chip" style="--grade:${color}">${grade}</span></strong>`+stats.map(s=>`<span>${s}</span>`).join('');
    chips+=`<button type="button" class="grade-chip" style="--grade:${color}" ${attrs}><span class="chip-day">${day}</span><span class="chip-dot">${grade}</span></button>`;
    path+=`${command}${x} ${y(median_s)} `;
    command='L';
    points+=`<circle class="grade-point" cx="${x}" cy="${y(median_s)}" r="6" fill="${color}" tabindex="0" role="button" ${attrs}/>`;
  }
  root.innerHTML=`<svg class="grade-chart" viewBox="0 0 ${chartW} 266" width="100%" aria-label="Median seconds per move, December 5–${lastDay}, 2026">
    ${axes}<path d="${path}" fill="none" stroke="${colors.path}" stroke-width="2.5"/>${points}</svg>`;
  strip.innerHTML=chips;
  if(detail.dataset.day)detail.innerHTML=cards[detail.dataset.day];
  root.parentElement.querySelectorAll('[data-day]').forEach(node=>{
    const show=()=>{
      detail.dataset.day=node.dataset.day;
      detail.innerHTML=cards[node.dataset.day];
    };
    node.addEventListener('click',show);
    if(node.matches('circle')){
      node.addEventListener('mouseenter',show);
      node.addEventListener('focus',show);
      node.addEventListener('keydown',event=>{
        if(event.key==='Enter'||event.key===' '){
          event.preventDefault();
          show();
        }
      });
    }
  });
}

renderGradeGraph();
document.addEventListener('themechange',renderGradeGraph);

// ---------- Sync with Lichess (added Dec 28, 2026) ----------
// The 🔄 Sync buttons fetch Vihaan's latest CLASSICAL games (rated + casual —
// classical only, the standing rule) from the public Lichess API, recompute
// the daily rows from the PGN clocks, and re-render My Chess Days + the
// graph + the Lichess rating figures. Merged data persists in localStorage
// until the next baked update. USCF numbers are never synced (no public API).
const SYNC_KEY='vihaan-chess-sync-v1';
const SYNC_SINCE=Date.UTC(2026,11,22,6,0,0); // Dec 22, 2026 00:00 CT — start of the newest baked week
const ctFmt=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'});
function ctDate(ms){ const p={}; for(const part of ctFmt.formatToParts(new Date(ms))) p[part.type]=part.value; return p.year+'-'+p.month+'-'+p.day; }
function gradeFor(median,grab){ if(median>=25&&grab<=10)return 'A'; if(median<15||grab>25)return 'C'; return 'B'; }
function medianOf(a){ const s=[...a].sort((x,y)=>x-y); const m=s.length>>1; return s.length%2?s[m]:(s[m-1]+s[m])/2; }
function round1(x){ return Math.round(x*10)/10; }

function parseGames(pgn){
  const games=[];
  for(const block of pgn.split(/\n\n(?=\[Event )/)){
    const tag=n=>{ const m=block.match(new RegExp('\\['+n+' "([^"]*)"\\]')); return m?m[1]:''; };
    const result=tag('Result');
    if(!/^(1-0|0-1|1\/2-1\/2)$/.test(result)) continue;
    const meWhite=tag('White').toLowerCase()==='vihaan_67';
    if(!meWhite&&tag('Black').toLowerCase()!=='vihaan_67') continue;
    const date=ctDate(Date.parse(tag('UTCDate').replace(/\./g,'-')+'T'+tag('UTCTime')+'Z'));
    const tc=tag('TimeControl'); const inc=tc.includes('+')?(Number(tc.split('+')[1])||0):0;
    const clocks=[...block.matchAll(/\[%clk (\d+):(\d+):([0-9.]+)\]/g)].map(m=>Number(m[1])*3600+Number(m[2])*60+Number(m[3]));
    const his=clocks.filter((_,i)=>(i%2===0)===meWhite);
    const times=[]; for(let i=1;i<his.length;i++){ const t=his[i-1]-his[i]+inc; if(t>=0)times.push(t); }
    const event=tag('Event');
    // The existing export is classical only. Compare different clocks using
    // the estimated duration of a 40-move game, including the increment.
    const clock=/^(\d+)\+(\d+)$/.exec(tc);
    const duration=clock ? Number(clock[1])+40*Number(clock[2]) : null;
    // Tournament PGNs can use the tournament name instead of “Rated classical game”.
    const rated=/^Rated\b/i.test(event) || /^[+-]?\d+$/.test(tag(meWhite?'WhiteRatingDiff':'BlackRatingDiff'));
    const qualifies=/^Casual\b/i.test(event) ? false :
      !rated || duration===null ? null : duration>=900+40*10;
    const opponent=tag(meWhite?'Black':'White');
    games.push({date, qualifies, opponent, res:result==='1/2-1/2'?'D':((result==='1-0')===meWhite?'W':'L'), times});
  }
  return games;
}

// Keep this separate from daily grades, which include casual games.
function dailyClassical(games, at){
  const date=ctDate(at);
  const today=games.filter(game=>game.date===date);
  const game=today.find(game=>game.qualifies);
  if(game) return {date, done:true, result:game.res, opponent:game.opponent};
  if(today.some(game=>game.qualifies==null)) return {date, done:null};
  return {date, done:false};
}

function rowsFromGames(games){
  const byDate={};
  for(const g of games){
    const d=byDate[g.date]||(byDate[g.date]={date:g.date,games:0,W:0,D:0,L:0,times:[]});
    d.games++; d[g.res]++; d.times.push(...g.times);
  }
  return Object.values(byDate).map(d=>{
    const moves=d.times.length;
    const avg=moves?d.times.reduce((a,b)=>a+b,0)/moves:0;
    const med=moves?medianOf(d.times):0;
    const grab=moves?Math.round(100*d.times.filter(t=>t<5).length/moves):0;
    const row={date:d.date,games:d.games,W:d.W,D:d.D,L:d.L,moves,avg_s:round1(avg),median_s:round1(med),grab_pct:grab,grade:gradeFor(med,grab)};
    row._times=d.times;
    return row;
  });
}

function mergeDayRows(newRows){
  const map=new Map(dailyGrades.map(r=>[r.date,r]));
  for(const row of newRows){
    const old=map.get(row.date);
    // An unchanged day keeps its baked row — a grade earned by a repeated
    // lesson (Dec 22's C) is not in the clocks and must not be recomputed away.
    // The tournament report includes first moves that the clock sync omits.
    if(old && row.date==='2026-12-30' && row.games<=3) continue;
    if(old&&old.games===row.games&&old.W===row.W&&old.D===row.D&&old.L===row.L&&old.moves===row.moves) continue;
    const clean={...row}; delete clean._times; map.set(row.date,clean);
  }
  const merged=[...map.values()].sort((a,b)=>a.date<b.date?-1:1);
  dailyGrades.splice(0,dailyGrades.length,...merged);
}

function refreshWeek(games){
  const week=weekStats[0];
  const extra=[...new Set(games.map(g=>g.date))].filter(d=>d>week.days[0]&&!week.days.includes(d)).sort();
  if(extra.length){
    week.days=[...week.days,...extra].sort();
    week.range='Dec 30–'+new Date(extra[extra.length-1]+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
  }
  const inWeek=games.filter(g=>week.days.includes(g.date));
  if(!inWeek.length || (week.days.length===1 && inWeek.length<=3)) return;
  const times=inWeek.flatMap(g=>g.times);
  week.games=inWeek.length;
  week.W=inWeek.filter(g=>g.res==='W').length;
  week.D=inWeek.filter(g=>g.res==='D').length;
  week.L=inWeek.filter(g=>g.res==='L').length;
  week.moves=times.length;
  week.avg_s=round1(times.reduce((a,b)=>a+b,0)/times.length);
  week.median_s=round1(medianOf(times));
  week.grab_pct=Math.round(100*times.filter(t=>t<5).length/times.length);
  let g=gradeFor(medianOf(times),week.grab_pct);
  const cDays=week.days.filter(d=>{ const r=dailyGrades.find(x=>x.date===d); return r&&r.grade==='C'; }).length;
  if(g==='B'&&cDays>=2) g='B−';
  week.grade=g;
}

function rerenderDays(){
  const filter=document.getElementById('week-filter');
  if(filter) filter.innerHTML='';
  renderDayTimeline();
  renderGradeGraph();
}
function setNotes(text){ document.querySelectorAll('.sync-note').forEach(n=>{ n.textContent=text; }); }
function applyRating(rating){
  if(rating==null) return;
  const a=document.getElementById('li-classical'); if(a) a.textContent=rating;
  const b=document.getElementById('rank-lichess'); if(b) b.textContent=rating;
}
function stampText(iso){ return 'Last synced: '+new Date(iso).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}); }

function applyStoredSync(){
  let saved=null;
  try{ saved=JSON.parse(localStorage.getItem(SYNC_KEY)||'null'); }catch{}
  if(!saved) return;
  if(Array.isArray(saved.days)) mergeDayRows(saved.days.map(d=>({...d,_times:[]})));
  if(saved.week?.id===weekStats[0].id) Object.assign(weekStats[0],saved.week);
  applyRating(saved.lichess);
  rerenderDays();
  if(saved.at) setNotes(stampText(saved.at));
}

async function doSync(){
  const btns=[...document.querySelectorAll('.sync-btn')];
  btns.forEach(b=>{ b.disabled=true; b.dataset.label=b.textContent; b.textContent='⏳ Syncing…'; });
  try{
    const [profRes,gamesRes]=await Promise.all([
      fetch('https://lichess.org/api/user/vihaan_67'),
      fetch('https://lichess.org/api/games/user/vihaan_67?since='+SYNC_SINCE+'&perfType=classical&clocks=true&max=300',{headers:{Accept:'application/x-chess-pgn'}})
    ]);
    if(!profRes.ok||!gamesRes.ok) throw new Error('lichess down');
    const prof=await profRes.json();
    const games=parseGames(await gamesRes.text());
    mergeDayRows(rowsFromGames(games));
    refreshWeek(games);
    const rating=prof.perfs&&prof.perfs.classical?prof.perfs.classical.rating:null;
    applyRating(rating);
    const at=new Date().toISOString();
    const saved={at,days:dailyGrades,week:weekStats[0],lichess:rating,dailyClassical:dailyClassical(games,at)};
    try{ localStorage.setItem(SYNC_KEY,JSON.stringify(saved)); }catch{}
    rerenderDays();
    setNotes(stampText(saved.at));
  }catch(e){
    setNotes("Couldn't sync — showing saved games. Try again on Wi-Fi 🙂");
  }finally{
    btns.forEach(b=>{ b.disabled=false; b.textContent=b.dataset.label||'🔄 Sync'; });
  }
}
document.querySelectorAll('.sync-btn').forEach(b=>b.addEventListener('click',doSync));
applyStoredSync();
