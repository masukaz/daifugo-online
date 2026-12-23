'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8')+'\n'+fs.readFileSync(path.join(__dirname,'../public/mobile-layout.css'),'utf8').replace(/\\s*([{}:;,])\\s*/g,'$1').replace(/\\s+/g,' ');
test('オンライン対局画面に参考画像どおりの4つの実ボタンがある',()=>{
 for(const id of ['onlineGameStartBtn','onlineGameLobbyBtn','onlineGameInviteBtn','onlineGameAvatarBtn'])
  assert.ok(html.includes('id="'+id+'"'),id+' が見つからない');
 for(const label of ['ゲーム開始','ロビーに戻る','招待する','アバター設定'])
  assert.ok(html.includes(label),label+' が見つからない');
});
test('オンライン画面の上部バーは4列の金色ボタン構成を持つ',()=>{
 assert.ok(html.includes('grid-template-columns:repeat(4,minmax(0,1fr))'));
 assert.ok(html.includes('background:linear-gradient(#fff4d9,#c1a16a)'));
});
test('基準画像の4席アバター割当が維持されている',()=>{
 for(const file of ['masukazu.jpeg','kiba.jpeg','beat.jpeg','yuumi.jpeg']) assert.ok(html.includes(file));
});

test('オンライン対戦は各プレイヤーの選択アバターを表示する',()=>{
 assert.ok(html.includes('avatarSrc(p.avatarId)'));
 assert.ok(html.includes('avatarSrc(ownAvatar)'));
 assert.ok(html.includes('avatarId:Number.isInteger(savedProfile().selected)'));
 for(let i=0;i<5;i++)assert.ok(fs.existsSync(path.join(__dirname,`../public/assets/avatars/avatar-${i}.jpg`)));
});
test('1170x825基準の画面を上下バー・テーブル・手札に分割する',()=>{
 assert.match(html,/#onlineGamePanel \.board\{height:100dvh!important/);
 assert.match(html,/#onlineGamePanel \.topline\{flex:0 0 5\.5%!important/);
 assert.match(html,/#onlineGamePanel \.tablegrid\{[\s\S]*?grid-template-areas:"\. top \." "left center right" "bottom \. \."/);
 assert.match(html,/#onlineGamePanel \.handarea\{position:relative!important;flex:0 0 17%!important/);
 assert.match(html,/#onlineGamePanel \.online-footer\{flex:0 0 16%!important/);
});

test('楕円操作盤はカードを出す・残り秒・自動パス・パスに絞る',()=>{
 assert.ok(html.includes('className=\'hand-utilities\''));
 assert.ok(html.includes('utilities.append(sortControl)'));
 assert.ok(html.includes('utilities.append(soundControl)'));
 assert.match(html,/\.actions #onlinePlayBtn\{order:1/);
 assert.match(html,/\.actions #onlineAutoBtn\{order:3/);
 assert.match(html,/\.actions #onlinePassBtn\{order:4/);
});

test('手札カードに読み上げラベルと選択状態が付与される',()=>{
 assert.ok(html.includes("b.setAttribute('aria-label'"));
 assert.ok(html.includes("b.setAttribute('aria-pressed'"));
 assert.ok(html.includes("b.title=`${rank(c.value)} ${suit[c.suit]}`"));
});
test('手札の並べ替えは数字とマークの両方で安定する',()=>{
 assert.ok(html.includes('suitOrder={S:0,H:1,D:2,C:3,J:4}'));
 assert.ok(html.includes('手札を数字・マーク順に並べ替えました。'));
});

test('参考画像の公開・音あり・設定確認ボタンを表示する',()=>{
 for(const id of ['onlineVisibilityBtn','onlineSoundStatusBtn','onlineSettingsCheckBtn']) assert.ok(html.includes('id="'+id+'"'));
 assert.ok(html.includes("g.privacy==='private'?'非公開 ▼':'公開 ▼'"));
 assert.ok(html.includes('設定を確認'));
});
test('音ありボタンは効果音設定と同期する',()=>{
 assert.ok(html.includes('syncSoundStatus'));
 assert.ok(html.includes("localStorage.setItem('daifugoOnlineSound'"));
});
test('設定確認は現在の部屋・接続・効果音・自動パスを表示する',()=>{
 for(const label of ['部屋番号：','接続状態：','効果音：','自動パス：']) assert.ok(html.includes(label));
});

test('相手の残り枚数に応じてカード裏面の束を描画する',()=>{
 assert.ok(html.includes('class="opponent-cardbacks"'));
 assert.ok(html.includes('Math.min(7,Math.max(0,p.cardCount||0))'));
 assert.ok(html.includes('opponent-cardbacks i:after'));
});
test('中央の場札は重なりのある実カードとして表示する',()=>{
 assert.match(html,/\.fieldcard:first-child\{margin-left:0/);
 assert.match(html,/\.fieldcard \.card-face\{width:100%;height:100%;display:block\}/);
});

test('ランキングはプレイヤー・順位・残り枚数を実データで表示する',()=>{
 assert.ok(html.includes('class="rankbox-head"'));
 assert.ok(html.includes('class="rankbox-rows"'));
 assert.ok(html.includes("${p.score||0}"));
 assert.ok(html.includes("p.rank?p.rank+'位':'対局中'"));
});
test('チャット欄にロビー番号・テーブル番号・人数を表示する',()=>{
 assert.ok(html.includes('ロビーNo.'));
 assert.ok(html.includes('テーブルNo.'));
 assert.ok(html.includes('class="chat-heading"'));
});

test('プレイヤーパネルとランキングに今回ポイント・累計ポイントを表示する',()=>{
 assert.ok(html.includes('合計${p.score||0}'));
 assert.ok(html.includes('合計${me?.score||0}'));
 assert.ok(html.includes('p.score>0?'));
});

test('最終参考画像の4席配置と手札のフェルト上配置を維持する',()=>{
 assert.match(html,/#onlineGamePanel \.seat\.top\{[\s\S]*?left:37%!important[\s\S]*?width:26%!important/);
 assert.match(html,/#onlineGamePanel \.seat\.left\{[\s\S]*?left:1\.5%!important[\s\S]*?width:22%!important/);
 assert.match(html,/#onlineGamePanel \.seat\.right\{[\s\S]*?right:1\.5%!important[\s\S]*?width:22%!important/);
 assert.match(html,/#onlineGamePanel \.seat\.bottom\{[\s\S]*?left:37%!important[\s\S]*?width:26%!important/);
 assert.match(html,/#onlineGamePanel \.handarea\{[\s\S]*?top:63\.7%!important;height:20\.3%!important/);
});
test('最終参考画像の中央プレイ場と下部固定チャット領域を維持する',()=>{
 assert.match(html,/#onlineGamePanel \.centerfelt\{[\s\S]*?left:25%!important;top:34%!important;width:50%!important;height:25%!important/);
 assert.match(html,/#onlineGamePanel \.online-footer\{flex-basis:16%!important;height:16%!important/);
});

test('手札はカードごとの扇状角度を持ち、選択時も角度を保つ',()=>{
 assert.ok(html.includes("b.style.setProperty('--fan-angle'"));
 assert.match(html,/rotate\(var\(--fan-angle,0deg\)\)/);
 assert.match(html,/translateY\(-16px\) rotate\(var\(--fan-angle,0deg\)\)/);
});
test('金色の楕円操作盤とカード裏面の装飾レイヤーを維持する',()=>{
 assert.match(html,/border-radius:48% \/ 42%/);
 assert.ok(html.includes('opponent-cardbacks i:before'));
 assert.ok(html.includes('rank-ribbon'));
});

test('参考画面の上部メニューは4つの実ボタンだけで構成し疑似文字を重ねない',()=>{
 assert.ok(html.includes('#onlineGamePanel .topline:before{content:none!important'));
 assert.ok(html.includes('#onlineGamePanel .topline button{flex:1 1 0!important'));
});
test('4席のアバター・カード束・中央フェルトの個別寸法を維持する',()=>{
 assert.ok(html.includes('#onlineGamePanel .seat.top{'));
 assert.ok(html.includes('#onlineGamePanel .seat img{'));
 assert.ok(html.includes('#onlineGamePanel .opponent-cardbacks{'));
 assert.ok(html.includes('#onlineGamePanel .centerfelt{'));
 assert.ok(html.includes('width:26%!important;height:16%!important'));
});
test('右下の操作盤はプレイ・秒数・自動パス・パスの順に表示する',()=>{
 assert.ok(html.includes('.actions #onlinePlayBtn{order:1!important'));
 assert.ok(html.includes('#onlineGamePanel .actions .online-countdown{order:2!important;position:relative!important;top:auto!important'));
 assert.ok(html.includes('.actions #onlineAutoBtn{order:3!important'));
 assert.ok(html.includes('.actions #onlinePassBtn{order:4!important'));
});

test('上部設定ボタンと中央の場札を金縁の参考デザインで表示する',()=>{
 assert.ok(html.includes('.table-statusbar button{min-height:34px!important'));
 assert.ok(html.includes('.centerfelt .fieldcard{flex:0 0 clamp(48px,6.2vw,72px)!important'));
});
test('プレイヤーパネルの順位リボンと手番ハイライトを装飾する',()=>{
 assert.ok(html.includes('.seat .rank-ribbon:before'));
 assert.ok(html.includes('.seat.active:after'));
});
test('手札・チャット・ランキングに操作性と視認性の調整を適用する',()=>{
 assert.ok(html.includes('#onlineOwnHand .playingcard:focus-visible'));
 assert.ok(html.includes('.online-footer .chatlog{scrollbar-color'));
 assert.ok(html.includes('.rankline.self{font-weight:900'));
});

test('順位交換UIは必要枚数の選択と送信済み状態を表示する',()=>{
 assert.ok(html.includes('順位交換：${task.count}枚を選択'));
 assert.ok(html.includes('交換カードを送信'));
 assert.ok(html.includes('順位交換はすでに提出済みです') || html.includes('task.submitted'));
});
test('次ラウンド開始ボタンはホストかつラウンド終了時だけ表示する',()=>{
 assert.ok(html.includes('if(g.roundOver&&isHost)'));
 assert.ok(html.includes("next.textContent='次の対局へ'"));
});

test('累計ポイントと今回ポイントを別々に表示するUIデータを公開する',()=>{
 const engine=require('../game-engine');
 const room={privacy:'private',players:new Map(['a','b','c','d'].map((id,i)=>[id,{id,name:id,seat:i,connected:true}]))};
 const g=engine.start(room);g.roundOver=true;g.previousRanking=['a','b','c','d'];
 const next=engine.beginNextRound(g,room);
 const state=engine.publicState(next,room);
 assert.ok(state.players.every(p=>typeof p.score==='number'));
 assert.ok(state.players.every(p=>typeof p.roundPoints==='number'));
 assert.equal(state.privacy,'private');
});


test('オンライン通信はpong監視で半開き接続を検知して再接続へ移す',()=>{
 const client=fs.readFileSync(path.join(__dirname,'../public/online-client.js'),'utf8');
 assert.ok(client.includes('lastPongAt=Date.now()'));
 assert.ok(client.includes("Date.now()-lastPongAt>45000"));
 assert.ok(client.includes("current.close(4000,'heartbeat timeout')"));
 assert.ok(client.includes("if(m.type==='pong'){lastPongAt=Date.now();return;}"));
});


test('2026-12-18完成目標スクリーンショットの1170x825構図を固定する',()=>{
 assert.match(html,/aspect-ratio:\s*1170\s*\/\s*825/);
 assert.match(html,/#onlineGamePanel \.board\{height:100dvh!important/);
 assert.match(html,/#onlineGamePanel \.topline\{flex:0 0 5\.5%!important/);
 assert.match(html,/#onlineGamePanel \.online-footer\{flex:0 0 16%!important/);
 assert.ok(html.includes('border-radius:48% / 42%'));
 for(const label of ['ゲーム開始','ロビーに戻る','招待する','アバター設定','カードを出す','自動パス','パス']) assert.ok(html.includes(label));
});


test('iPhoneのノッチ・ホームインジケータ領域を使えるviewport-fit設定を備える',()=>{
 assert.match(html,/<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">/);
 assert.match(html,/env\(safe-area-inset-top\)/);
 assert.match(html,/env\(safe-area-inset-left\)/);
 assert.match(html,/env\(safe-area-inset-right\)/);
 assert.match(html,/env\(safe-area-inset-bottom\)/);
});

test('iPhone Safari向けタッチ操作・セーフエリア・横向き低画面対応を備える',()=>{
 assert.match(html,/touch-action:manipulation/);
 assert.match(html,/env\(safe-area-inset-bottom\)/);
 assert.match(html,/orientation:landscape/);
 assert.match(html,/max-height:500px/);
 assert.match(html,/font-size:16px!important/);
});

test('新規オンラインルームは明示的に公開を選ばない限り非公開になる',()=>{
 const server=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8');
 assert.ok(server.includes("privacy:m.privacy==='public'?'public':'private'"));
 assert.ok(html.includes('<option value="非公開" selected>非公開（招待制）</option>'));
 assert.ok(html.includes("g.privacy==='private'?'非公開 ▼':'公開 ▼'"));
});

test('オンラインロビーにCPU人数設定があり、ホストからサーバーへ反映できる',()=>{
 assert.ok(html.includes('id="onlineCpuCount"'));
 assert.ok(html.includes('id="onlineSetCpuBtn"'));
 assert.ok(html.includes("send('setCpuPlayers',{count})"));
 assert.ok(html.includes("p.cpu?'（CPU）':''"));
});


test('オンライン対局のカード提出とパスは応答まで二重送信を抑止し、エラー時に解除する',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
 assert.match(html,/let onlineGame=null,chosenOnline=new Set\(\),onlineActionPending=false/);
 assert.match(html,/if\(onlineActionPending\)return/);
 assert.match(html,/onlineActionPending=true/);
 assert.match(html,/DaifugoOnline\.on\('error',m=>\{\s*onlineActionPending=false/);
 assert.match(html,/onlineGame=g;onlineActionPending=false/);
});


test('Ver.75はチャット欄を確保しスマホでも入力欄を押せる',()=>{
 assert.ok(html.includes('Ver.75: lock the match layout'));
 assert.ok(html.includes('.online-footer{max-height:none!important;min-height:156px!important;flex:0 0 23%!important'));
 assert.ok(html.includes('.online-footer{max-height:none!important;min-height:142px!important;flex-basis:27%!important'));
 assert.ok(html.includes('.online-footer .match-chat-compose input{font-size:16px!important'));
});
test('Ver.75は4席の肖像を木枠パネル内で大きく表示する',()=>{
 assert.ok(html.includes('.seat img{display:block!important;width:calc(100% - 10px)!important'));
 assert.ok(html.includes('.seat.top img{height:clamp(58px,8.5vh,78px)!important'));
 assert.ok(html.includes('.seat.bottom img{height:clamp(66px,9vh,86px)!important'));
});
test('Ver.75はスマホで手札と操作盤をチャット領域より上に配置する',()=>{
 assert.ok(html.includes('.handarea{bottom:27%!important;height:15%!important'));
 assert.ok(html.includes('.actions{bottom:27%!important'));
});

test('ローカルプレイヤーは固定名より選択済みアバターを優先する',()=>{
 const ownAvatarIndex=html.indexOf("const ownAvatar=Number.isInteger(savedProfile().selected)");
 assert.ok(ownAvatarIndex>=0,'選択済みアバターIDが定義されている');
 assert.ok(html.includes('const portraitFor=(p,place)=>{'),'名前別の既定画像とアバター選択を統合した表示関数がある');
 assert.ok(html.includes("avatarSrc(ownAvatar)")||html.includes('avatarSrc(p.avatarId)'),'自分と相手のアバターIDから画像を選ぶ');
 assert.ok(html.includes("namedPortraits[playerName]"),'相手プレイヤーの名前に対応した既定ポートレート割当は維持する');
 for(let i=0;i<5;i++)assert.ok(fs.existsSync(path.join(__dirname,`../public/assets/avatars/avatar-${i}.jpg`)));
});

test('オンライン対局の数字札は枚数に応じた標準ピップ配置を使う',()=>{
 const source=html.slice(html.indexOf('const cardFace=c=>'),html.indexOf('const me=g.players.find'));
 assert.ok(source.includes('const layouts={2:['));
 for(const value of [2,3,4,5,6,7,8,9,10])assert.ok(source.includes(value+':['),value+'のピップ配置');
 assert.ok(source.includes('class="pip-grid"'));
 assert.ok(source.includes('grid-column:${col};grid-row:${row}'));
});
test('A・絵札・ジョーカーは数字札と区別した専用デザインを持つ',()=>{
 const source=html.slice(html.indexOf('const cardFace=c=>'),html.indexOf('const me=g.players.find'));
 assert.ok(source.includes('ace-pip'));
 assert.ok(source.includes('face-card'));
 assert.ok(source.includes('joker-face'));
 assert.ok(source.includes('KING'));
 assert.ok(source.includes('QUEEN'));
 assert.ok(source.includes('JACK'));
});
test('全プレイヤーの選択済みアバターIDを固定名より優先する',()=>{
 assert.ok(html.includes('Number.isInteger(p?.avatarId)?avatarSrc(p.avatarId)'));
 assert.ok(html.includes('avatarSrc(ownAvatar)'));
 for(let i=0;i<5;i++)assert.ok(fs.existsSync(path.join(__dirname,`../public/assets/avatars/avatar-${i}.jpg`)));
});

test('ジョーカーは短いコーナー表記と専用の中央デザインを使う',()=>{
 const source=html.slice(html.indexOf("if(c.suit==='J'||c.value===16)"),html.indexOf("if(c.value>=11"));
 assert.ok(source.includes('jokerCorners'));
 assert.ok(source.includes('<b>★</b><i>J</i>'));
 assert.ok(source.includes('WILD CARD'));
});
test('相手のカード裏面は赤い幾何学模様と中央紋章で統一する',()=>{
 assert.ok(html.includes('repeating-linear-gradient(45deg,#fff3 0 2px,transparent 2px 5px)'));
 assert.ok(html.includes('opponent-cardbacks i:before'));
 assert.ok(html.includes('content:"✥"!important'));
});


test('CPUローカル卓の4席に専用アバター画像を割り当て、本人の変更で相手画像を上書きしない',()=>{
 const expected={pt:'/assets/beat.jpeg?v=3',pl:'/assets/kiba.jpeg?v=3',pr:'/assets/yuumi.jpeg?v=3',pb:'/assets/masukazu.jpeg?v=3'};
 for(const [seat,src] of Object.entries(expected)){
  const seatStart=html.indexOf('<div class="profile '+seat+'">');
  assert.notEqual(seatStart,-1,seat+'席の存在');
  const avatarEnd=html.indexOf('</div>',html.indexOf('<div class="avatar">',seatStart))+6;
  const avatarMarkup=html.slice(seatStart,avatarEnd);
  assert.ok(avatarMarkup.includes('src="'+src+'"'),seat+'席の専用アバター画像');
 }
 assert.ok(html.includes("const ownSeat=document.querySelector('#stage .profile.pb .avatar')"));
 assert.ok(!html.includes("const seats=[...document.querySelectorAll('.profile .avatar')]"));
});
 assert.ok(html.includes('aspect-ratio:1170 / 825!important'),'1170x825の基準比率');
 assert.ok(html.includes('#stage .profile .avatar img.avatarPortrait{'),'肖像画像の専用ルール');
 assert.ok(html.includes('object-fit:cover!important;'),'肖像画像のトリミング設定');
 assert.ok(html.includes('#stage .profile .avatar{'),'肖像の表示領域');
 assert.ok(html.includes('position:relative!important;flex:1 1 auto!important;'),'肖像領域の高さ確保');

test('iPhone縦向きでも参考画像のボードを隠さず、強制回転メッセージを出さない',()=>{
 assert.doesNotMatch(html,/画面を横向きにしてください/);
 assert.doesNotMatch(html,/#onlineGamePanel \.board\{visibility:hidden!important\}/);
 assert.match(html,/#onlineGamePanel \.board\{width:100vw!important;height:100dvh!important;aspect-ratio:auto!important/);
});


test('iPhone縦向きでもCPU盤とオンライン盤を画面高いっぱいに表示し、横長盤を縮小表示しない',()=>{
 assert.match(html,/@media\(max-width:700px\) and \(orientation:portrait\)\{[\s\S]*?#stage\{[\s\S]*?height:100dvh!important;[\s\S]*?aspect-ratio:auto!important/);
 assert.match(html,/#onlineGamePanel \.board\{[\s\S]*?width:100vw!important;height:100dvh!important;[\s\S]*?aspect-ratio:auto!important/);
 assert.match(html,/#onlineGamePanel \.seat\.top\{[\s\S]*?width:26%!important/);
 assert.match(html,/#onlineGamePanel \.seat\.bottom\{[\s\S]*?width:26%!important/);
});


test('CPU対局中はオンライン接続パネルを盤面に重ねず、ロビーでのみ表示する',()=>{
 assert.match(html,/function start\(\)\{[\s\S]*?if\(typeof document!=='undefined'\)\{const connectionPanel=document\.getElementById\('onlineConnectPanel'\);if\(connectionPanel\)connectionPanel\.style\.display='none'/);
 assert.match(html,/\$\('openLobby'\)\.onclick=\(\)=>\{\$\('lobbyOverlay'\)\.style\.display='block';const panel=\$\('onlineConnectPanel'\);if\(panel\)panel\.style\.display='block'/);
 assert.match(html,/\$\('closeLobby'\)\.onclick=\(\)=>\{\$\('lobbyOverlay'\)\.style\.display='none';const panel=\$\('onlineConnectPanel'\);if\(panel\)panel\.style\.display='none'/);
});
