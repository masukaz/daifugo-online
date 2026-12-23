'use strict';
const SUITS=['S','H','D','C'];
const RANKS=[3,4,5,6,7,8,9,10,11,12,13,1,2];
const rankValue=v=>v===1?14:v===2?15:v;
const compare=(a,b,reverse)=>reverse?rankValue(b)-rankValue(a):rankValue(a)-rankValue(b);
function deck(){const d=[];for(const s of SUITS)for(const v of RANKS)d.push({id:s+v,suit:s,value:v});d.push({id:'JOKER1',suit:'J',value:16},{id:'JOKER2',suit:'J',value:16});return d;}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function classify(cards){
 if(!Array.isArray(cards)||!cards.length)return null;
 if(cards.some(c=>!c||typeof c.id!=='string'))return null;
 const jokers=cards.filter(c=>c.value===16), normal=cards.filter(c=>c.value!==16);
 if(jokers.length>1)return null;
 if(!normal.length)return cards.length===1?{type:'single',count:1,value:16,suit:'J'}:null;
 if(new Set(normal.map(c=>c.value)).size===1)return {type:cards.length===1?'single':'set',count:cards.length,value:normal[0].value,suit:normal.length===1?normal[0].suit:null};
 if(jokers.length||cards.length<3||cards.length>5)return null;
 const suit=cards[0].suit;if(!cards.every(c=>c.suit===suit))return null;
 const ix=cards.map(c=>RANKS.indexOf(c.value)).sort((a,b)=>a-b);
 if(ix.some((v,i)=>v<0||(i>0&&v!==ix[i-1]+1)))return null;
 return {type:'stairs',count:cards.length,value:RANKS[ix[ix.length-1]],suit};
}
function beats(cards,field,reverse,lockedSuit){
 if(!field)return true;
 const a=classify(cards),b=field.shape;
 if(!a||!b||a.count!==b.count||a.type!==b.type)return false;
 if(lockedSuit&&cards.some(c=>c.suit!==lockedSuit))return false;
 if(a.type==='single'&&a.value===16)return true;
 if(a.type==='stairs'&&a.suit!==b.suit)return false;
 return compare(a.value,b.value,reverse)>0;
}
function makeGame(room){
 const players=[...room.players.keys()].sort((a,b)=>room.players.get(a).seat-room.players.get(b).seat);
 const cards=shuffle(deck()),hands=new Map(players.map(id=>[id,[]]));
 cards.forEach((c,i)=>hands.get(players[i%players.length]).push(c));
 for(const h of hands.values())h.sort((a,b)=>RANKS.indexOf(a.value)-RANKS.indexOf(b.value)||SUITS.indexOf(a.suit)-SUITS.indexOf(b.suit));
 const starter=players.find(id=>hands.get(id).some(c=>c.id==='D3'));
 return {players,hands,turn:players.indexOf(starter),field:null,passes:new Set(),finished:[],revolution:false,elevenBack:false,suitLock:null,lastPlayer:null,roundOver:false,history:[],skipCount:0,round:1,previousRanking:[],points:new Map(players.map(id=>[id,0])),roundPoints:new Map(),pendingExchange:null};
}
function publicState(g,room){return {privacy:room.privacy==='private'?'private':'public',players:g.players.map(id=>({id,name:room.players.get(id)?.name||'退出',avatarId:room.players.get(id)?.avatarId??0,cpu:!!room.players.get(id)?.isCpu,seat:room.players.get(id)?.seat,cardCount:g.hands.get(id)?.length??0,rank:g.finished.indexOf(id)>=0?g.finished.indexOf(id)+1:null,score:g.points?.get(id)||0,roundPoints:g.roundPoints?.get(id)||0})),turnPlayerId:g.players[g.turn],field:g.field?{cards:g.field.cards,shape:g.field.shape,playerId:g.field.playerId}:null,passCount:g.passes.size,revolution:g.revolution,elevenBack:g.elevenBack,suitLock:g.suitLock,roundOver:g.roundOver,ranking:g.finished.slice(),history:g.history.slice(-20),round:g.round,pendingExchange:g.pendingExchange?g.pendingExchange.map(x=>({from:x.id,to:x.to,count:x.count,submitted:Array.isArray(x.cards)})):null};}
function clientState(g,room,id){return {...publicState(g,room),selfId:id,hand:(g.hands.get(id)||[]).map(c=>({...c})),isMyTurn:g.players[g.turn]===id};}
function nextActive(g,fromIndex=g.turn,steps=1){
 let idx=fromIndex;
 for(let n=0;n<steps;n++){
  let tries=0;do{idx=(idx+1)%g.players.length;tries++;}while((g.finished.includes(g.players[idx])||g.passes.has(g.players[idx]))&&tries<=g.players.length);
 }
 return idx;
}
function finishIfNeeded(g,id){
 if(g.hands.get(id).length===0&&!g.finished.includes(id)){
  g.finished.push(id);
  if(g.finished.length===g.players.length-1){g.finished.push(...g.players.filter(x=>!g.finished.includes(x)));g.roundOver=true;g.previousRanking=g.finished.slice();}
 }
}

function skipDisconnectedTurns(g,room){
 if(!g||g.roundOver||!g.players.length)return 0;
 const available=g.players.filter(id=>room.players.get(id)?.connected&&!g.finished.includes(id));
 if(!available.length)return 0;
 let skipped=0,guard=0;
 while(guard++<g.players.length){
  const id=g.players[g.turn],player=room.players.get(id);
  if(player?.connected||g.finished.includes(id))break;
  g.history.push((player?.name||'プレイヤー')+'：通信切断のため手番をスキップ');
  skipped++;
  let next=g.turn;
  for(let step=1;step<=g.players.length;step++){
   const candidate=(g.turn+step)%g.players.length;
   if(!g.finished.includes(g.players[candidate])){next=candidate;break;}
  }
  g.turn=next;
 }
 return skipped;
}
function action(g,room,id,m){
 if(g.pendingExchange)throw Error('順位交換が完了するまでカードを出せません');
 if(g.roundOver)throw Error('この対局は終了しています');
 if(g.players[g.turn]!==id)throw Error('あなたの手番ではありません');
 const hand=g.hands.get(id);
 if(m.action==='pass'){
  if(!g.field)throw Error('最初の場にはパスできません');
  g.passes.add(id);g.history.push((room.players.get(id)?.name||'プレイヤー')+'：パス');
  const eligible=g.players.filter(x=>!g.finished.includes(x)&&x!==g.field.playerId);
  if(eligible.every(x=>g.passes.has(x))){
   g.field=null;g.passes.clear();g.suitLock=null;g.elevenBack=false;
   const winner=g.lastPlayer;const winnerIndex=g.players.indexOf(winner);g.turn=g.finished.includes(winner)?nextActive(g,winnerIndex):winnerIndex;
  }else g.turn=nextActive(g);
  return;
 }
 if(m.action!=='play'||!Array.isArray(m.cards)||!m.cards.length)throw Error('操作内容が不正です');
 const chosen=m.cards.map(x=>hand.find(c=>c.id===x));
 if(chosen.some(x=>!x)||new Set(m.cards).size!==m.cards.length)throw Error('手札にないカードが含まれています');
 const shape=classify(chosen);if(!shape)throw Error('その組み合わせは出せません');
 if(g.field&&!beats(chosen,g.field,g.revolution!==g.elevenBack,g.suitLock))throw Error('場のカードより強い組み合わせではありません');
 const hasD3=hand.some(c=>c.id==='D3');
 if(!g.field&&g.history.length===0&&hasD3&&!chosen.some(c=>c.id==='D3'))throw Error('最初はダイヤの3を含めて出してください');
 const remaining=hand.filter(c=>!m.cards.includes(c.id));
 const count5=chosen.filter(c=>c.value===5).length,count7=chosen.filter(c=>c.value===7).length,count10=chosen.filter(c=>c.value===10).length;
 let transfer=null,discard=[];
 if(count7&&remaining.length){
  if(!m.transferCardId)throw Error('7渡し：渡すカードを1枚選んでください');
  transfer=remaining.find(c=>c.id===m.transferCardId);
  if(!transfer)throw Error('渡すカードが手札にありません');
 }
 if(count10&&remaining.length){
  if(remaining.length<count10)throw Error('10捨て：捨てるカードが足りません');
  if(!Array.isArray(m.discardCardIds)||m.discardCardIds.length!==count10)throw Error('10捨て：10の枚数と同じ枚数を選んでください');
  discard=m.discardCardIds.map(cid=>remaining.find(c=>c.id===cid));
  if(discard.some(c=>!c)||new Set(m.discardCardIds).size!==m.discardCardIds.length|| (transfer&&m.discardCardIds.includes(transfer.id)))throw Error('捨てるカードの選択が不正です');
 }
 const prevField=g.field;
 const previousSuit=prevField?.shape?.suit||null;
 let nextHand=remaining.filter(c=>!discard.some(d=>d.id===c.id));
 g.hands.set(id,nextHand);
 g.field={cards:chosen.map(c=>({...c})),shape,playerId:id};
 if(previousSuit&&shape.suit&&previousSuit===shape.suit)g.suitLock=shape.suit;
 else if(!g.suitLock)g.suitLock=null;
 g.lastPlayer=id;g.passes.clear();
 g.history.push((room.players.get(id)?.name||'プレイヤー')+'：'+chosen.map(c=>c.id).join(' '));
 if(count7&&transfer){
  const targetIndex=(g.players.indexOf(id)+1)%g.players.length;
  let target=g.players[targetIndex],guard=0;
  while(g.finished.includes(target)&&guard++<g.players.length){target=g.players[(g.players.indexOf(target)+1)%g.players.length];}
  if(!g.finished.includes(target)){g.hands.get(target).push(transfer);g.hands.set(id,g.hands.get(id).filter(c=>c.id!==transfer.id));g.history.push('7渡し：カード1枚を渡しました');}
 }
 if(count10)g.history.push('10捨て：'+discard.length+'枚を捨てました');
 if(count5)g.skipCount=count5;
 if(chosen.length>=4){g.revolution=!g.revolution;g.history.push('革命！');}
 if(chosen.some(c=>c.value===11)){g.elevenBack=!g.elevenBack;g.history.push('Jバック');}
 finishIfNeeded(g,id);
 if(chosen.some(c=>c.value===8)){
  g.history.push('8切り');g.field=null;g.passes.clear();g.suitLock=null;g.elevenBack=false;g.turn=g.finished.includes(id)?nextActive(g,g.players.indexOf(id)):g.players.indexOf(id);
 }else{
  g.turn=g.players.indexOf(id);
  const steps=1+(g.skipCount||0);g.skipCount=0;
  for(let i=0;i<steps;i++)g.turn=nextActive(g,g.turn);
 }
 if(g.roundOver)return;
}
function exchange(g,room,id,offers){
 if(!g.pendingExchange)throw Error('現在は順位交換の時間ではありません');
 const spec=g.pendingExchange.find(x=>x.id===id);if(!spec)throw Error('交換対象ではありません');
 if(Array.isArray(spec.cards))throw Error('順位交換はすでに提出済みです');
 if(!Array.isArray(offers)||offers.length!==spec.count)throw Error('交換するカード枚数が違います');
 const hand=g.hands.get(id),picked=offers.map(cid=>hand.find(c=>c.id===cid));
 if(picked.some(x=>!x)||new Set(offers).size!==offers.length)throw Error('交換カードが不正です');
 spec.cards=picked.map(c=>c.id);
 if(g.pendingExchange.every(x=>Array.isArray(x.cards))){
  const ranking=g.previousRanking;
  const transfers=g.pendingExchange.map(x=>({from:x.id,to:x.to,cards:g.hands.get(x.id).filter(c=>x.cards.includes(c.id))}));
  for(const t of transfers){g.hands.set(t.from,g.hands.get(t.from).filter(c=>!t.cards.some(give=>give.id===c.id)));}
  for(const t of transfers){g.hands.set(t.to,[...g.hands.get(t.to),...t.cards]);}
  g.pendingExchange=null;
 }
}
function beginNextRound(g,room){
 if(!g.roundOver)throw Error('対局が終了していません');
 const old=g;
 const fresh=makeGame(room);fresh.round=old.round+1;fresh.previousRanking=old.previousRanking.slice();
 // Rank points mirror the reference UI: 1st +2, 2nd +1, 3rd +0, 4th -1.
 const award=[2,1,0,-1];
 fresh.points=new Map(old.players.map(id=>[id,(old.points?.get(id)||0)+(award[old.previousRanking.indexOf(id)]??0)]));
 fresh.roundPoints=new Map(old.players.map(id=>[id,award[old.previousRanking.indexOf(id)]??0]));
 const rank=fresh.previousRanking;
 fresh.pendingExchange=rank.length>=4?[
  {id:rank[rank.length-1],to:rank[0],count:2,cards:null},
  {id:rank[rank.length-2],to:rank[1],count:1,cards:null}
]:null;
 if(fresh.pendingExchange&&!fresh.pendingExchange.length)fresh.pendingExchange=null;
 return fresh;
}
module.exports={deck,shuffle,classify,beats,start:makeGame,action,publicState,clientState,exchange,beginNextRound,skipDisconnectedTurns};
