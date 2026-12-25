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
