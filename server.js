const WebSocket = require('ws');
const http = require('http');
const crypto = require('crypto');

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.writeHead(200, {'Content-Type':'application/json'});
  res.end(JSON.stringify({status:'ok',rooms:rooms.size,users:users.size,clients:clients.size}));
});

const wss     = new WebSocket.Server({server});
const rooms   = new Map();
const clients = new Map();
const users   = new Map();    // username.toLowerCase() -> userObj
const sessions= new Map();    // token -> username

const hashPw = p => crypto.createHash('sha256').update(p+'ga_v5').digest('hex');
const genTok = () => crypto.randomBytes(24).toString('hex');
const uid    = () => Math.random().toString(36).slice(2,11);
const send   = (ws,o) => { if(ws?.readyState===1) ws.send(JSON.stringify(o)); };
const genCode= () => { const c='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s=''; for(let i=0;i<6;i++) s+=c[~~(Math.random()*c.length)]; return rooms.has(s)?genCode():s; };

function bcast(code,obj,exId){
  const r=rooms.get(code); if(!r) return;
  clients.forEach((cl,ws)=>{ if(cl.roomCode===code&&cl.id!==exId) send(ws,obj); });
}
const ball=(code,obj)=>bcast(code,obj,null);
function wsById(id){ for(const[ws,cl]of clients) if(cl.id===id) return ws; return null; }
function roomPub(r){ return{code:r.code,name:r.name,game:r.game,hostId:r.hostId,maxPlayers:r.maxPlayers,status:r.status,players:r.players.map(p=>({id:p.id,name:p.name,color:p.color,emoji:p.emoji,score:p.score||0}))}; }
function safeU(u){ return{username:u.username,color:u.color,emoji:u.emoji}; }

function leave(id,code){
  const r=rooms.get(code); if(!r) return;
  r.players=r.players.filter(p=>p.id!==id);
  ball(code,{type:'PLAYER_LEFT',id,players:r.players});
  if(!r.players.length){ clearTimers(r); rooms.delete(code); return; }
  if(r.hostId===id){ r.hostId=r.players[0].id; ball(code,{type:'HOST_CHANGED',hostId:r.hostId}); }
  if(r.game==='gartic'&&r.gartic?.submitted){ r.gartic.submitted.add(id); if(r.gartic.submitted.size>=r.players.length) garticAdv(code); }
  if(r.game==='alias'&&r.alias?.explainerId===id) aliasNextTurn(code);
  if(r.game==='heist'&&r.heist&&!r.heist.ended){
    const h=r.heist; h.submitted.delete(id); delete h.actions[id]; delete h.shares[id]; h.escapeVotes.delete(id);
    if(r.players.length&&h.submitted.size>=r.players.length){ clearTimeout(h.t); heistResolve(code); }
  }
  if(r.game==='echo'&&r.echo&&!r.echo.ended){
    const e=r.echo; e.submitted.delete(id); delete e.actions[id];
    if(r.players.length&&e.submitted.size>=r.players.length){ clearTimeout(e.t); echoResolve(code); }
  }
}
function clearTimers(r){ clearTimeout(r._t); if(r.gartic) clearTimeout(r.gartic.t); if(r.alias) clearTimeout(r.alias.t); if(r.heist) clearTimeout(r.heist.t); if(r.echo) clearTimeout(r.echo.t); }

wss.on('connection',ws=>{
  const id=uid();
  clients.set(ws,{id,roomCode:null,name:null,username:null});
  send(ws,{type:'HELLO',id});
  ws.on('message',raw=>{ let m; try{m=JSON.parse(raw);}catch{return;} const cl=clients.get(ws); if(!cl)return; H[m.type]?.(ws,cl,m); });
  ws.on('close',()=>{ const cl=clients.get(ws); if(cl?.roomCode) leave(cl.id,cl.roomCode); clients.delete(ws); });
  ws.on('error',()=>ws.close());
});

const H={
  PING(ws){ send(ws,{type:'PONG'}); },

  REGISTER(ws,cl,msg){
    const un=(msg.username||'').trim().toLowerCase();
    if(!un||un.length<2||un.length>16){ send(ws,{type:'AUTH_ERR',code:'BAD_NAME'}); return; }
    if(!msg.password||msg.password.length<4){ send(ws,{type:'AUTH_ERR',code:'BAD_PASS'}); return; }
    if(users.has(un)){ send(ws,{type:'AUTH_ERR',code:'NAME_TAKEN'}); return; }
    const u={username:msg.username.trim(),passHash:hashPw(msg.password),color:msg.color,emoji:msg.emoji,createdAt:Date.now()};
    users.set(un,u);
    const tok=genTok(); sessions.set(tok,un);
    cl.username=un; cl.name=u.username;
    send(ws,{type:'AUTH_OK',token:tok,user:safeU(u)});
  },

  LOGIN(ws,cl,msg){
    const un=(msg.username||'').trim().toLowerCase();
    const u=users.get(un);
    if(!u||u.passHash!==hashPw(msg.password||'')){ send(ws,{type:'AUTH_ERR',code:'WRONG_CREDS'}); return; }
    const tok=genTok(); sessions.set(tok,un);
    if(msg.color) u.color=msg.color;
    if(msg.emoji) u.emoji=msg.emoji;
    cl.username=un; cl.name=u.username;
    send(ws,{type:'AUTH_OK',token:tok,user:safeU(u)});
  },

  RESUME(ws,cl,msg){
    const un=sessions.get(msg.token);
    const u=un&&users.get(un);
    if(!u){ send(ws,{type:'AUTH_ERR',code:'EXPIRED'}); return; }
    cl.username=un; cl.name=u.username;
    send(ws,{type:'AUTH_OK',token:msg.token,user:safeU(u)});
  },

  CREATE_ROOM(ws,cl,msg){
    if(!cl.username){ send(ws,{type:'ERR',code:'NOT_AUTH'}); return; }
    const u=users.get(cl.username)||{};
    const code=genCode();
    const player={id:cl.id,name:cl.name,color:u.color||'#ff4dab',emoji:u.emoji||'🎮',score:0};
    const room={code,name:msg.roomName||cl.name+"'s Room",game:msg.game||'lobby',hostId:cl.id,maxPlayers:Math.min(msg.maxPlayers||10,10),status:'waiting',players:[player],chat:[],gameState:{},created:Date.now(),gartic:null,alias:null,heist:null,echo:null,_t:null};
    rooms.set(code,room); cl.roomCode=code;
    send(ws,{type:'ROOM_CREATED',room:roomPub(room),you:player});
  },

  JOIN_ROOM(ws,cl,msg){
    if(!cl.username){ send(ws,{type:'ERR',code:'NOT_AUTH'}); return; }
    const code=(msg.code||'').toUpperCase().trim();
    const r=rooms.get(code);
    if(!r){ send(ws,{type:'ERR',code:'NO_ROOM'}); return; }
    if(r.players.length>=r.maxPlayers){ send(ws,{type:'ERR',code:'FULL'}); return; }
    const u=users.get(cl.username)||{};
    let p=r.players.find(p=>p.id===cl.id);
    if(!p){ p={id:cl.id,name:cl.name,color:u.color||'#3dcfff',emoji:u.emoji||'🎮',score:0}; r.players.push(p); bcast(code,{type:'PLAYER_JOINED',player:p,players:r.players},cl.id); }
    cl.roomCode=code;
    send(ws,{type:'ROOM_JOINED',room:roomPub(r),you:p,chat:r.chat.slice(-80),gameState:r.gameState});
  },

  LEAVE_ROOM(ws,cl){ if(!cl.roomCode)return; leave(cl.id,cl.roomCode); cl.roomCode=null; send(ws,{type:'LEFT_ROOM'}); },

  CHAT(ws,cl,msg){
    const r=rooms.get(cl.roomCode); if(!r)return;
    if((msg.text||'').length>500)return;
    const m={id:uid(),senderId:cl.id,name:cl.name,text:msg.text||'',media:msg.media||null,ts:Date.now()};
    r.chat.push(m); if(r.chat.length>400) r.chat=r.chat.slice(-400);
    ball(cl.roomCode,{type:'CHAT',msg:m});
  },

  GAME_STATE(ws,cl,msg){
    const r=rooms.get(cl.roomCode); if(!r)return;
    r.gameState=msg.state;
    bcast(cl.roomCode,{type:'GAME_STATE',state:msg.state,from:cl.id},cl.id);
  },

  START_GAME(ws,cl,msg){
    const r=rooms.get(cl.roomCode); if(!r||r.hostId!==cl.id)return;
    r.game=msg.game; r.status='playing'; r.gameState=msg.initialState||{};
    if(msg.game==='gartic') garticInit(r.code,msg.words,msg.roundTime);
    else if(msg.game==='alias') aliasInit(r.code,msg.words,msg.roundTime);
    else if(msg.game==='uno') unoInit(r.code);
    else if(msg.game==='heist') heistInit(r.code,msg.roundTime,msg.rounds);
    else if(msg.game==='echo') echoInit(r.code,msg.roundTime,msg.rounds);
    else ball(r.code,{type:'GAME_STARTED',game:msg.game,state:r.gameState,players:r.players});
  },

  GAME_ACTION(ws,cl,msg){
    const r=rooms.get(cl.roomCode); if(!r)return;
    if(msg.state!==undefined) r.gameState=msg.state;
    ball(cl.roomCode,{type:'GAME_ACTION',from:cl.id,action:msg.action,state:msg.state});
  },

  LIST_ROOMS(ws){
    const list=[]; rooms.forEach(r=>{ if(r.status==='waiting') list.push(roomPub(r)); });
    send(ws,{type:'ROOMS_LIST',rooms:list});
  },

  // GARTIC
  GARTIC_SUBMIT(ws,cl,msg){
    const r=rooms.get(cl.roomCode); if(!r?.gartic)return;
    const g=r.gartic; if(g.submitted.has(cl.id))return;
    const n=g.order.length, i=g.order.indexOf(cl.id); if(i===-1)return;
    const bi=(i+g.round-1+n)%n, book=g.books[g.order[bi]]; if(!book)return;
    if(msg.phase==='draw') book.entries.push({type:'draw',playerId:cl.id,data:msg.imageData||null});
    else book.entries.push({type:'guess',playerId:cl.id,text:msg.text||'???'});
    g.submitted.add(cl.id);
    ball(r.code,{type:'GARTIC_SUBMITTED',playerId:cl.id,count:g.submitted.size,total:r.players.length});
    if(g.submitted.size>=r.players.length){ clearTimeout(g.t); garticAdv(r.code); }
  },
  GARTIC_CANVAS(ws,cl,msg){ bcast(cl.roomCode,{type:'GARTIC_CANVAS',from:cl.id,data:msg.data},cl.id); },

  // ALIAS
  ALIAS_CORRECT(ws,cl){
    const r=rooms.get(cl.roomCode); if(!r?.alias||r.alias.explainerId!==cl.id)return;
    const ns=JSON.parse(JSON.stringify(r.gameState));
    ns.scores[cl.id]=(ns.scores[cl.id]||0)+1; ns.correct=(ns.correct||0)+1;
    r.gameState=ns; ball(r.code,{type:'GAME_STATE',state:ns,from:'server'});
    aliasNextWord(r.code);
  },
  ALIAS_SKIP(ws,cl){ const r=rooms.get(cl.roomCode); if(!r?.alias||r.alias.explainerId!==cl.id)return; aliasNextWord(r.code); },
  ALIAS_GUESS(ws,cl,msg){ const r=rooms.get(cl.roomCode); if(!r)return; ball(r.code,{type:'ALIAS_GUESS',from:cl.id,name:cl.name,text:msg.text}); },

  // UNO
  UNO_PLAY(ws,cl,msg){
    const r=rooms.get(cl.roomCode); if(!r)return;
    const ns=JSON.parse(JSON.stringify(r.gameState));
    const pi=ns.players?.findIndex(p=>p.id===cl.id); if(pi===-1||ns.currentIdx!==pi)return;
    const res=unoPlay(ns,pi,msg.cardIdx,msg.color);
    if(!res){ send(ws,{type:'UNO_ERR',msg:'Cannot play'}); return; }
    r.gameState=ns; ball(r.code,{type:'GAME_STATE',state:ns,from:cl.id});
  },
  UNO_DRAW(ws,cl){
    const r=rooms.get(cl.roomCode); if(!r)return;
    const ns=JSON.parse(JSON.stringify(r.gameState));
    const pi=ns.players?.findIndex(p=>p.id===cl.id); if(pi===-1||ns.currentIdx!==pi)return;
    const n=Math.max(1,ns.drawPending||0);
    for(let i=0;i<n;i++) ns.players[pi].hand.push(unoDraw(ns));
    ns.drawPending=0; ns.currentIdx=unoNext(ns);
    r.gameState=ns; ball(r.code,{type:'GAME_STATE',state:ns,from:cl.id});
  },
  UNO_UNO(ws,cl){ const r=rooms.get(cl.roomCode); if(!r)return; ball(r.code,{type:'UNO_SHOUT',name:cl.name}); },

  // HEIST
  HEIST_ACTION(ws,cl,msg){
    const r=rooms.get(cl.roomCode); const h=r?.heist; if(!h||h.ended)return;
    if(h.submitted.has(cl.id))return;
    const type=msg.action; if(!['contribute','steal','sabotage'].includes(type))return;
    let targetId=null;
    if(type==='sabotage'){
      if(h.mission==='lockdown'){ send(ws,{type:'HEIST_ERR',msg:'חבלה נעולה הסיבוב הזה'}); return; }
      targetId=msg.targetId;
      if(!targetId||targetId===cl.id||!r.players.find(p=>p.id===targetId)){ send(ws,{type:'HEIST_ERR',msg:'מטרה לא חוקית'}); return; }
    }
    h.actions[cl.id]={type,targetId};
    h.submitted.add(cl.id);
    ball(r.code,{type:'HEIST_SUBMITTED',playerId:cl.id,count:h.submitted.size,total:r.players.length});
    if(h.submitted.size>=r.players.length){ clearTimeout(h.t); heistResolve(r.code); }
  },
  HEIST_VOTE_ESCAPE(ws,cl){
    const r=rooms.get(cl.roomCode); const h=r?.heist; if(!h||h.ended||h.round<3)return;
    h.escapeVotes.add(cl.id);
    const need=Math.ceil(r.players.length/2);
    ball(r.code,{type:'HEIST_ESCAPE_VOTE',votes:h.escapeVotes.size,need,total:r.players.length});
    if(h.escapeVotes.size>=need){ clearTimeout(h.t); heistEnd(r.code,'escaped'); }
  },

  // ECHO
  ECHO_ACTION(ws,cl,msg){
    const r=rooms.get(cl.roomCode); const e=r?.echo; if(!e||e.ended)return;
    if(e.submitted.has(cl.id))return;
    const type=msg.action; if(!['ping','collect','advance'].includes(type))return;
    e.actions[cl.id]={type};
    e.submitted.add(cl.id);
    ball(r.code,{type:'ECHO_SUBMITTED',playerId:cl.id,count:e.submitted.size,total:r.players.length});
    if(e.submitted.size>=r.players.length){ clearTimeout(e.t); echoResolve(r.code); }
  },
};

// ── GARTIC ────────────────────────────────────────────────────────────────────
const GW=['כלב','חתול','בית','עץ','מכונית','ספינה','שמש','ירח','פיצה','כדורגל','דינוזאור','טלפון','מחשב','אריה','רקטה','גשם','ים','הר','מטוס','דגל','שעון','ספר','תפוח','שוקולד','מגדל','כוכב','לב','עכביש','כדורסל','גיטרה','פינגווין','ג׳ירפה','חד-קרן','בלון','עוגה','שלג','נינג׳ה','ממתק','גשר','טירה','חרב','תנין','פיל','כריש','ציפור','פרפר','דבורה','סוס','ענן','קשת','מנגו','תמנון','דולפין'];
function garticInit(code,custom,rt){
  const r=rooms.get(code); if(!r)return;
  const words=custom?.filter(Boolean).length?custom:GW;
  const order=[...r.players].sort(()=>Math.random()-.5).map(p=>p.id);
  const books={}; order.forEach(pid=>{ const w=words[~~(Math.random()*words.length)]; books[pid]={ownerId:pid,startWord:w,entries:[{type:'word',text:w,playerId:pid}]}; });
  r.gartic={round:1,total:order.length,order,books,submitted:new Set(),t:null,phase:'draw',rt:rt||80};
  ball(code,{type:'GAME_STARTED',game:'gartic',players:r.players});
  setTimeout(()=>garticTurn(code),800);
}
function garticTurn(code){
  const r=rooms.get(code); if(!r?.gartic)return;
  const g=r.gartic; g.submitted=new Set();
  if(g.round>g.total){ garticReveal(code); return; }
  const n=g.order.length, isD=g.round%2===1, sec=isD?g.rt:~~(g.rt*.4);
  g.phase=isD?'draw':'guess';
  ball(code,{type:'GARTIC_TURN',round:g.round,total:g.total,phase:g.phase,timerSec:sec});
  g.order.forEach((pid,idx)=>{
    const bi=(idx+g.round-1+n)%n, book=g.books[g.order[bi]], last=book.entries[book.entries.length-1];
    const ws=wsById(pid); if(!ws)return;
    send(ws,{type:'GARTIC_TASK',phase:g.phase,payload:isD?last?.text||book.startWord:last?.data,round:g.round,timerSec:sec});
  });
  g.t=setTimeout(()=>garticAdv(code),(sec+4)*1000);
}
function garticAdv(code){ const r=rooms.get(code); if(!r?.gartic)return; clearTimeout(r.gartic.t); r.gartic.round++; garticTurn(code); }
function garticReveal(code){
  const r=rooms.get(code); if(!r?.gartic)return;
  const books=Object.values(r.gartic.books).map(b=>({ownerId:b.ownerId,ownerName:r.players.find(p=>p.id===b.ownerId)?.name||'?',entries:b.entries.map(e=>({...e,playerName:r.players.find(p=>p.id===e.playerId)?.name||'?'}))}));
  r.status='waiting'; ball(code,{type:'GARTIC_REVEAL',books});
}

// ── ALIAS ─────────────────────────────────────────────────────────────────────
const AW=['ספינת חלל','נמר','שוקולד חם','גלגל ענק','גיטרה חשמלית','תוכי','שחקן','מגדלור','שועל','עוגת יום הולדת','ריקוד','מטרייה','תנין','שדה תעופה','בלון','בריכת שחייה','דינוזאור','ירח','מסעדה','ג׳ונגל','ענן','אוטובוס','אבטיח','כינור','כדורסל','גשר','נהר','הר גבוה','זמר מפורסם','ספורטאי','גיבור על','חירבה','חלל חיצוני','שק שינה','אוצר','כפר','סירה','דג מטוגן','עיר גדולה','גן חיות','ממלכה','מדבר','אחו','מצנח','טנק'];
function aliasInit(code,custom,rt){
  const r=rooms.get(code); if(!r)return;
  const words=[...(custom?.filter(Boolean).length?custom:AW)].sort(()=>Math.random()-.5);
  const scores={}; r.players.forEach(p=>scores[p.id]=0);
  r.alias={explIdx:0,explainerId:r.players[0].id,words,wi:0,t:null,rt:rt||60,round:1,total:r.players.length};
  const ns={scores,explainerId:r.players[0].id,phase:'explain',correct:0,over:false};
  r.gameState=ns;
  ball(code,{type:'GAME_STARTED',game:'alias',players:r.players});
  setTimeout(()=>aliasTurn(code),600);
}
function aliasTurn(code){
  const r=rooms.get(code); if(!r?.alias)return;
  const g=r.alias;
  if(g.round>g.total){ aliasEnd(code); return; }
  const expl=r.players[g.explIdx%r.players.length]; g.explainerId=expl.id;
  const word=g.words[g.wi%g.words.length];
  const ns=JSON.parse(JSON.stringify(r.gameState));
  ns.explainerId=expl.id; ns.phase='explain'; r.gameState=ns;
  ball(code,{type:'ALIAS_TURN',explainerId:expl.id,explainerName:expl.name,timerSec:g.rt,round:g.round,total:g.total});
  const ews=wsById(expl.id); if(ews) send(ews,{type:'ALIAS_WORD',word,timerSec:g.rt});
  clearTimeout(g.t);
  g.t=setTimeout(()=>{ g.round++; g.explIdx++; aliasNextTurn(code); },(g.rt+3)*1000);
}
function aliasNextTurn(code){ const r=rooms.get(code); if(!r?.alias)return; if(r.alias.round>r.alias.total) aliasEnd(code); else aliasTurn(code); }
function aliasNextWord(code){ const r=rooms.get(code); if(!r?.alias)return; r.alias.wi++; const w=r.alias.words[r.alias.wi%r.alias.words.length]; const ews=wsById(r.alias.explainerId); if(ews) send(ews,{type:'ALIAS_NEXT',word:w}); }
function aliasEnd(code){ const r=rooms.get(code); if(!r)return; const ns=JSON.parse(JSON.stringify(r.gameState)); ns.phase='end'; ns.over=true; r.gameState=ns; r.status='waiting'; ball(code,{type:'GAME_STATE',state:ns,from:'server'}); }

// ── UNO ───────────────────────────────────────────────────────────────────────
function unoMakeDeck(){
  const d=[]; const COLS=['red','yellow','green','blue']; const VALS=['0','1','2','3','4','5','6','7','8','9','skip','reverse','draw2'];
  COLS.forEach(c=>VALS.forEach(v=>{d.push({color:c,value:v,ac:c});if(v!=='0')d.push({color:c,value:v,ac:c});}));
  for(let i=0;i<4;i++){d.push({color:'wild',value:'wild',ac:'wild'});d.push({color:'wild',value:'wild4',ac:'wild'});}
  for(let i=d.length-1;i>0;i--){const j=~~(Math.random()*(i+1));[d[i],d[j]]=[d[j],d[i]];}
  return d;
}
function unoDraw(ns){ if(!ns.deck.length){if(ns.discard.length<2)return{color:'red',value:'0',ac:'red'};const top=ns.discard.pop();const sh=ns.discard.splice(0);for(let i=sh.length-1;i>0;i--){const j=~~(Math.random()*(i+1));[sh[i],sh[j]]=[sh[j],sh[i]];}ns.deck.push(...sh);ns.discard.push(top);} return ns.deck.pop()||{color:'red',value:'0',ac:'red'}; }
function unoNext(ns){ return((ns.currentIdx+ns.dir)+ns.players.length)%ns.players.length; }
function unoPlay(ns,pi,ci,chosenColor){
  const p=ns.players[pi]; if(!p||ci<0||ci>=p.hand.length)return false;
  const card=p.hand[ci], top=ns.discard[ns.discard.length-1];
  const dp=ns.drawPending||0;
  if(dp>0&&card.value!=='draw2'&&card.value!=='wild4')return false;
  if(dp===0&&card.color!=='wild'&&card.ac!==top.ac&&card.value!==top.value)return false;
  p.hand.splice(ci,1);
  card.ac=card.color==='wild'?(chosenColor||'red'):card.color;
  ns.discard.push(card); ns.drawPending=0; ns.lastAction=`${p.name}: ${card.color} ${card.value}`;
  if(p.hand.length===0){ns.over=true;ns.winner=pi;return true;}
  let skip=false;
  if(card.value==='reverse'){ns.dir*=-1;if(ns.players.length===2)skip=true;}
  if(card.value==='skip')skip=true;
  if(card.value==='draw2')ns.drawPending=2;
  if(card.value==='wild4')ns.drawPending=4;
  ns.currentIdx=unoNext(ns); if(skip)ns.currentIdx=unoNext(ns);
  return true;
}
function unoInit(code){
  const r=rooms.get(code); if(!r)return;
  const deck=unoMakeDeck();
  const players=r.players.map(p=>({id:p.id,name:p.name,color:p.color,emoji:p.emoji,hand:[]}));
  const fakeNs={deck,discard:[]};
  players.forEach(p=>{for(let i=0;i<7;i++)p.hand.push(unoDraw(fakeNs));});
  let top=unoDraw(fakeNs); while(top.color==='wild'){fakeNs.deck.unshift(top);top=fakeNs.deck.splice(~~(Math.random()*fakeNs.deck.length),1)[0];}
  top.ac=top.color; fakeNs.discard.push(top);
  const ns={players,deck:fakeNs.deck,discard:fakeNs.discard,currentIdx:0,dir:1,drawPending:0,over:false,winner:null,lastAction:'Game started!',saidUno:{}};
  r.gameState=ns; ball(code,{type:'GAME_STARTED',game:'uno',state:ns,players:r.players});
}

// ── HEIST ─────────────────────────────────────────────────────────────────────
// Push-your-luck social deduction: each round every player secretly picks
// CONTRIBUTE (grow the shared vault, safe), STEAL (grab a cut for yourself,
// noisy), or SABOTAGE (secretly rob another player, very noisy). A mission
// card reshuffles the rules every round, and a rising alarm meter is the
// doom clock — if it maxes out the whole vault is lost. Players can also
// vote (from round 3 on) to cash out early and split whatever's banked.
const HEIST_MISSIONS=[
  {id:'double_vault',   name:'הכפלת הקופה', desc:'תרומות מכפילות את הערך שלהן הסיבוב הזה'},
  {id:'silent_alarm',   name:'אזעקה שקטה',  desc:'עליית האזעקה מופחתת בחצי'},
  {id:'heat_wave',      name:'גל חום',       desc:'כל פעולה מעלה את האזעקה כפול'},
  {id:'eagle_eye',      name:'עין הנשר',    desc:'סיכוי גבוה יותר לתפוס חבלנים'},
  {id:'jackpot',        name:'ג׳קפוט',      desc:'בונוס אקראי נוסף נכנס לקופה בתחילת הסיבוב'},
  {id:'lockdown',       name:'נעילה',        desc:'חבלה אסורה הסיבוב הזה'},
  {id:'generous_vault', name:'קופה נדיבה', desc:'גניבה פוגעת פחות בקופה המשותפת'},
];
function heistInit(code,rt,rounds){
  const r=rooms.get(code); if(!r)return;
  const shares={}; r.players.forEach(p=>{shares[p.id]=0; p.score=0;});
  r.heist={round:1,totalRounds:Math.min(Math.max(rounds||7,3),12),vault:0,alarm:0,shares,actions:{},submitted:new Set(),t:null,mission:null,lastMission:null,jackpotBonus:0,history:[],escapeVotes:new Set(),rt:rt||22,ended:false};
  r.gameState={vault:0,alarm:0,round:1};
  ball(code,{type:'GAME_STARTED',game:'heist',players:r.players});
  setTimeout(()=>heistRound(code),900);
}
function heistRound(code){
  const r=rooms.get(code); const h=r?.heist; if(!h||h.ended)return;
  if(h.round>h.totalRounds||h.alarm>=100){ heistEnd(code,h.alarm>=100?'busted':'completed'); return; }
  h.actions={}; h.submitted=new Set(); h.escapeVotes=new Set();
  const pool=HEIST_MISSIONS.filter(m=>m.id!==h.lastMission);
  const mission=pool[~~(Math.random()*pool.length)];
  h.mission=mission.id; h.lastMission=mission.id;
  h.jackpotBonus=0;
  if(mission.id==='jackpot'){ h.jackpotBonus=8+~~(Math.random()*15); h.vault+=h.jackpotBonus; }
  ball(code,{type:'HEIST_ROUND',round:h.round,total:h.totalRounds,vault:h.vault,alarm:h.alarm,mission:mission.id,missionName:mission.name,missionDesc:mission.desc,jackpotBonus:h.jackpotBonus,timerSec:h.rt,players:r.players.map(p=>({id:p.id,name:p.name}))});
  clearTimeout(h.t);
  h.t=setTimeout(()=>heistResolve(code),(h.rt+2)*1000);
}
function heistResolve(code){
  const r=rooms.get(code); const h=r?.heist; if(!h||h.ended)return;
  clearTimeout(h.t);
  r.players.forEach(p=>{ if(!h.actions[p.id]) h.actions[p.id]={type:'contribute',targetId:null,auto:true}; });
  const mission=h.mission;
  const alarmMult=mission==='heat_wave'?2:mission==='silent_alarm'?0.5:1;
  const vaultCutMult=mission==='generous_vault'?0.5:1;
  const contributeMult=mission==='double_vault'?2:1;
  const catchBonus=mission==='eagle_eye'?0.25:0;
  const entries=Object.entries(h.actions);
  const stealers=entries.filter(([,a])=>a.type==='steal');
  const saboteurs=entries.filter(([,a])=>a.type==='sabotage');
  const contributors=entries.filter(([,a])=>a.type==='contribute');
  const report=[];
  contributors.forEach(([pid])=>{
    const p=r.players.find(pp=>pp.id===pid); if(!p)return;
    const amt=10*contributeMult;
    h.vault+=amt; h.shares[pid]=(h.shares[pid]||0)+1; p.score+=2;
    report.push({id:pid,name:p.name,action:'contribute',amount:amt});
  });
  stealers.forEach(([pid])=>{
    const p=r.players.find(pp=>pp.id===pid); if(!p)return;
    const cut=Math.max(5,Math.floor((h.vault*0.35*vaultCutMult)/stealers.length));
    const taken=Math.min(cut,h.vault);
    h.vault-=taken; p.score+=taken;
    h.alarm=Math.min(100,Math.round(h.alarm+8*alarmMult));
    report.push({id:pid,name:p.name,action:'steal',amount:taken});
  });
  saboteurs.forEach(([pid,a])=>{
    const p=r.players.find(pp=>pp.id===pid); const target=r.players.find(pp=>pp.id===a.targetId);
    if(!p||!target)return;
    const stolen=Math.min(15,Math.max(0,target.score));
    target.score-=stolen; p.score+=stolen;
    h.alarm=Math.min(100,Math.round(h.alarm+15*alarmMult));
    const chance=Math.min(0.9,0.2+0.12*(saboteurs.length-1)+catchBonus);
    const caught=Math.random()<chance;
    if(caught) p.score=Math.max(0,p.score-10);
    report.push({id:pid,name:p.name,action:'sabotage',targetId:target.id,targetName:target.name,amount:stolen,caught});
  });
  h.history.push({round:h.round,mission,vaultAfter:h.vault,alarmAfter:h.alarm});
  r.gameState={vault:h.vault,alarm:h.alarm,round:h.round};
  ball(code,{type:'HEIST_RESULT',round:h.round,total:h.totalRounds,mission,vault:h.vault,alarm:h.alarm,report,players:r.players.map(p=>({id:p.id,name:p.name,score:p.score}))});
  h.round++;
  if(h.alarm>=100){ setTimeout(()=>heistEnd(code,'busted'),1200); return; }
  if(h.round>h.totalRounds){ setTimeout(()=>heistEnd(code,'completed'),1200); return; }
  setTimeout(()=>heistRound(code),4200);
}
function heistEnd(code,reason){
  const r=rooms.get(code); const h=r?.heist; if(!h||h.ended)return;
  h.ended=true; clearTimeout(h.t);
  const split=[];
  if(reason!=='busted'&&h.vault>0){
    const totalShares=Object.values(h.shares).reduce((a,b)=>a+b,0);
    if(totalShares>0) r.players.forEach(p=>{
      const sh=h.shares[p.id]||0; if(!sh)return;
      const cut=Math.floor(h.vault*(sh/totalShares));
      p.score+=cut; split.push({id:p.id,name:p.name,cut});
    });
  }
  r.status='waiting';
  const final=r.players.map(p=>({id:p.id,name:p.name,score:p.score})).sort((a,b)=>b.score-a.score);
  ball(code,{type:'HEIST_END',reason,vault:h.vault,alarm:h.alarm,split,final});
}

// ── ECHO ──────────────────────────────────────────────────────────────────────
// Co-op/competitive dive: each round everyone secretly picks PING (lights up
// the cave for the whole team so COLLECT pays out big, but wakes the dark and
// raises the alarm), COLLECT (cash in crystals — pays off only if someone
// pinged this round, otherwise scraps), or ADVANCE (push deeper for steady
// depth score). Nobody wants to be the only one pinging; nobody scores much
// if everyone just advances. Alarm cools off on rounds with no ping.
function echoInit(code,rt,rounds){
  const r=rooms.get(code); if(!r)return;
  r.players.forEach(p=>{p.score=0; p.depth=0;});
  r.echo={round:1,totalRounds:Math.min(Math.max(rounds||8,4),14),alarm:0,actions:{},submitted:new Set(),t:null,rt:rt||20,ended:false};
  r.gameState={round:1,alarm:0,depth:0};
  ball(code,{type:'GAME_STARTED',game:'echo',players:r.players});
  setTimeout(()=>echoRound(code),900);
}
function echoRound(code){
  const r=rooms.get(code); const e=r?.echo; if(!e||e.ended)return;
  if(e.round>e.totalRounds){ echoEnd(code); return; }
  e.actions={}; e.submitted=new Set();
  ball(code,{type:'ECHO_ROUND',round:e.round,total:e.totalRounds,alarm:e.alarm,timerSec:e.rt,players:r.players.map(p=>({id:p.id,name:p.name,depth:p.depth||0}))});
  clearTimeout(e.t);
  e.t=setTimeout(()=>echoResolve(code),(e.rt+2)*1000);
}
function echoResolve(code){
  const r=rooms.get(code); const e=r?.echo; if(!e||e.ended)return;
  clearTimeout(e.t);
  r.players.forEach(p=>{ if(!e.actions[p.id]) e.actions[p.id]={type:'advance',auto:true}; });
  const entries=Object.entries(e.actions);
  const pingers=entries.filter(([,a])=>a.type==='ping');
  const collectors=entries.filter(([,a])=>a.type==='collect');
  const advancers=entries.filter(([,a])=>a.type==='advance');
  const revealed=pingers.length>0;
  const report=[];
  advancers.forEach(([pid])=>{
    const p=r.players.find(pp=>pp.id===pid); if(!p)return;
    p.depth=(p.depth||0)+1; p.score+=3;
    report.push({id:pid,name:p.name,action:'advance'});
  });
  pingers.forEach(([pid])=>{
    const p=r.players.find(pp=>pp.id===pid); if(!p)return;
    p.score+=2;
    report.push({id:pid,name:p.name,action:'ping'});
  });
  const caughtChance=Math.min(0.85,0.15+e.alarm/140);
  collectors.forEach(([pid])=>{
    const p=r.players.find(pp=>pp.id===pid); if(!p)return;
    const base=revealed?16:6;
    const caught=Math.random()<caughtChance;
    const amount=caught?Math.max(0,Math.floor(base*0.3)):base;
    p.score+=amount;
    report.push({id:pid,name:p.name,action:'collect',amount,caught,revealed});
  });
  e.alarm=Math.max(0,Math.min(100, e.alarm + pingers.length*14 - (pingers.length===0?10:0)));
  ball(r.code,{type:'ECHO_RESULT',round:e.round,total:e.totalRounds,alarm:e.alarm,revealed,report,players:r.players.map(p=>({id:p.id,name:p.name,score:p.score,depth:p.depth||0}))});
  e.round++;
  if(e.round>e.totalRounds){ setTimeout(()=>echoEnd(code),1200); return; }
  setTimeout(()=>echoRound(code),3200);
}
function echoEnd(code){
  const r=rooms.get(code); const e=r?.echo; if(!e||e.ended)return;
  e.ended=true; clearTimeout(e.t);
  r.status='waiting';
  const final=r.players.map(p=>({id:p.id,name:p.name,score:p.score,depth:p.depth||0})).sort((a,b)=>b.score-a.score);
  ball(code,{type:'ECHO_END',final});
}

setInterval(()=>{const cut=Date.now()-8*3600000; rooms.forEach((r,c)=>{if(r.created<cut){clearTimers(r);rooms.delete(c);}});},1800000);
const PORT=process.env.PORT||3001;
server.listen(PORT,()=>console.log(`🎮 Game Arena v5 — port ${PORT}`));
