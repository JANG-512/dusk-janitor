(() => {
  'use strict';

  const { buildStain, drawProp, drawHero, drawMonster, barriers } = DuskArt;
  const { TILE, MAP_W, MAP_H, cellAt, walkable, seeded, generateDungeon, buildDistances } = DuskDungeon;
  const { bakeWorld, makeGlow, drawExit } = DuskScene;

  const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map(el => [el.id, el]));
  const canvas = ui.world;
  let ctx = canvas.getContext('2d', { alpha: false });
  const stage = DuskStage.create();
  let startArea=0;
  const map = ui.map.getContext('2d', { alpha: false });
  const keys = new Set();
  const stick = { id: null, x: 0, y: 0 };
  const field = new Int16Array(MAP_W * MAP_H);
  const queue = new Int16Array(field.length);

  const weaponData = {
    broom: { label: '달빛 빗자루', icon: 'M16 9l7-7m-5 8-5-3-5 4-3 9 6-1 6-4 1-5ZM8 16l5 3m-2-7 5 3', desc: '공격 범위와 피해가 증가합니다.' },
    soap: { label: '회전 비눗방울', icon: 'M15 6h5v5h-5zM5 10h7l3 3v6l-3 3H5l-3-3v-6zm0 5h3m0-3v6', desc: '몸 주위를 도는 비눗방울이 적을 스칠 때마다 공격합니다.' },
    spray: { label: '별가루 분무기', icon: 'M4 12h9v10H4zm2 0V7h5v5m-6-5V4h9v3H5m11-2h3m0-3 3-1m-2 8 3 1', desc: '가까운 적을 향해 벽에 닿을 때까지 관통하는 물줄기를 쏩니다.' },
    ring: { label: '정화의 파동', icon: 'M12 3l8 4 3 6-4 7-7 3-8-4-3-7 4-6zm0 5 4 2 2 3-2 4-4 2-4-2-2-4 2-3z', desc: '일정 간격으로 사방에 정화 파동을 퍼뜨립니다.' }
  };
  const supplies = [
    ['match','성냥갑','폭발 피해 +2','ring'],
    ['ice','얼음 송곳','냉기 상태의 적에게 주 무기 피해 +2','spray'],
    ['tape','연장 테이프','주 무기 사거리 +16','broom'],
    ['foam','거품 캡슐','네 번 공격할 때마다 발밑에 미끄러운 거품 생성','soap'],
    ['mint','민트 사탕','회피 대기시간 25% 단축','ring'],
    ['pouch','행운 주머니','8마리 처치마다 경험치 +3','soap'],
    ['pad','충격 패드','피격 후 무적 시간 +0.5초','broom'],
    ['motor','소형 모터','이동 속도 +20%','spray'],
    ['clock','태엽 시계','방 정화 시 모든 조합 재충전','ring'],
    ['thorn','가시 장갑','피격 지점에서 위력 4의 정화탄 폭발','broom'],
    ['jar','축전병','12마리 처치마다 보호막 획득','soap'],
    ['prismLens','분광 렌즈','다섯 번째 주 공격 피해 +4','spray']
  ].map(([key,label,desc,icon])=>({key,label,desc,icon:weaponData[icon].icon,max:1,supply:true}));
  const utility = [
    ...supplies,
    {key:'basket',supply:true,label:'분리수거 바구니',desc:'방을 정화하면 그 방의 경험치 결정을 한꺼번에 수거합니다.',icon:weaponData.soap.icon,max:1},
    {key:'flint',supply:true,label:'불꽃 부싯돌',desc:'다섯 번째 처치마다 그 자리에 위력 3의 지연 폭발을 남깁니다.',icon:weaponData.ring.icon,max:1},
    {key:'boots',supply:true,label:'스프링 장화',desc:'회피할 때 주변 적에게 2초간 냉기를 남깁니다.',icon:weaponData.spray.icon,max:1},
    {key:'wildPocket',habit:true,label:'변덕 주머니',desc:'손패를 두 장 사용할 때마다 무작위 카드를 한 장 뽑습니다. 저주도 즉시 발동합니다.',icon:weaponData.soap.icon,max:1},
    {key:'spotless',habit:true,label:'무결점 청소',desc:'체력이 가득 차면 주 무기 피해 +2. 방 정화로 체력을 회복할 수 없습니다.',icon:weaponData.soap.icon,max:1},
    {key:'counting',habit:true,label:'세 번씩 쓸기',desc:'세 번째 공격 피해 +4. 앞선 두 번은 피해가 1씩 줄어듭니다(최소 1).',icon:weaponData.broom.icon,max:1},
    {key:'collector',habit:true,label:'수집벽',desc:'손패 한 장마다 주 무기 피해 +1(최대 +3). 경험치 흡수 거리가 절반이 됩니다.',icon:weaponData.ring.icon,max:1},
    {key:'rushwork',habit:true,label:'벼락 청소',desc:'회피 직후 1초 동안 주 무기 피해 +3. 회피 대기시간은 0.8초 늘어납니다.',icon:weaponData.spray.icon,max:1},
    { key: 'haste', label: '손놀림 연습', icon: 'M2 15h6m-3-4h5m-1-4h6m2-4-4 9h7l-8 10 3-9', desc: '주 무기의 재사용 대기시간과 자동 공격 주기가 12% 짧아집니다.', max: 3 },
    { key: 'magnet', label: '수거용 자석', icon: 'M3 4h6v10l3 3 3-3V4h6v10l-3 6-6 2-6-2-3-6zM3 8h6m6 0h6', desc: '멀리 있는 경험치까지 끌어당깁니다.', max: 3 },
    { key: 'heal', label: '따뜻한 차', icon: 'M4 9h12v7l-3 4H7l-3-4zm12 2h4v5h-4M7 6l2-4m3 4 2-4', desc: '최대 체력과 현재 체력이 1씩 증가합니다.', max: 4 }
  ];
  const warmGlow = makeGlow(47, '#f8a568');
  const coldGlow = makeGlow(46, '#ac85fa');
  const cleanGlow = makeGlow(51, '#99e4b3');
  const gemGlow = makeGlow(12, '#a6e9d0');
  const heroGlow = makeGlow(90, '#edba91');
  const dawnGlow = makeGlow(144, '#e0cd8d');
  const hints = ['금이 간 오염 통을 주 무기로 치면 주변 통까지 연쇄 폭발합니다.', '길이 갈라지면 어디든 먼저 탐색할 수 있습니다.', '피격 없이 연속 처치하면 겁먹은 몬스터가 청소를 돕습니다.'];
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  let dungeon, world, navigation, run, hero, monsters, gems, effects, shots, currentRoom, camera, motes;
  const roles = {
    sweeper: {
      name: "김덕수",
      weapon: "물걸레",
      start: "긴 물걸레로 한 줄을 밀고, 6마리마다 미끄러운 바닥을 남긴다.",
      chapter: "광장의 첫 발자국",
      story: ["첫차도 안 왔는데 발자국이 열두 개야. 저놈들, 신발도 안 털었구먼.", "덕수가 걸레를 짜자 돌바닥에 가로등이 비쳤다. 뒤쫓던 괴물이 제 발에 미끄러졌다."],
      paths: [["연장 자루", "찌르기 사거리 +12"], ["광택 왁스", "미끄럼 반경 +5"], ["속성 걸레질", "바닥 생성에 필요한 처치 수 −1"]],
      color: "#70d3ba",
      icon: "broom",
      interval: 0.55,
      reach: 82,
    },
    alchemist: {
      name: "박철수",
      weapon: "빗자루",
      start: "짧게 파고들어 공격 직전의 적을 친다. 카운터 시 18% 확률로 모래바람이 분다.",
      chapter: "역풍 부는 골목",
      story: ["바람 부는 날엔 쓸어 봐야 헛수고지. 그래서 난 바람이 돌아설 때까지 기다려.", "철수는 빗자루를 세우고 숨을 골랐다. 괴물이 덤비는 순간, 골목의 모래가 먼저 일어섰다."],
      paths: [["되치기", "카운터 추가 피해 +1"], ["바람잡이", "모래바람 확률 +4%p"], ["회오리 빗살", "모래바람 탐색 반경 +18"]],
      color: "#eda064",
      icon: "broom",
      interval: 0.49,
      reach: 32,
    },
    keeper: {
      name: "장억수",
      weapon: "물 호스",
      start: "빠른 관통 물줄기로 얼룩을 씻는다. 가끔 호스가 꺾이면 잠시 수리한다.",
      chapter: "급수탑의 새벽",
      story: ["압력 좋고, 밸브 좋고… 누가 또 호스 위에 수레를 세웠어?", "억수가 매듭을 풀자 시커먼 벽에 물길이 뚫렸다. 그 뒤로 가게 간판의 푸른 글자가 드러났다."],
      paths: [["고압 노즐", "물줄기 사거리 +14"], ["보강 피복", "고장 확률 −1%p"], ["현장 공구", "수리 시간 −0.22초"]],
      color: "#67bfe9",
      icon: "spray",
      interval: 0.19,
      reach: 114,
    },
  };
  let hardMode = false;
  let hardUnlocked = false;
  try { hardUnlocked = localStorage.getItem('dusk-hard') === '1'; } catch {}
  let role = 'sweeper';
  const defaults = { auto:false, sound:true, music:true, volume:65, shake:true, damage:true, particles:100, map:true, zoom:100, left:false, sensitivity:100, opacity:85 };
  let settings = {...defaults};
  try {
    const saved = JSON.parse(localStorage.getItem('dusk-settings') || '{}');
    for (const key of Object.keys(defaults)) {
      if (typeof saved[key] === typeof defaults[key]) settings[key] = saved[key];
    }
  } catch { /* Storage may be unavailable in private browsing. */ }
  let muted = !settings.sound;
  let sessionStarted = false;
  const saveKey = 'dusk-flight-v1';
  let nextSave = 0;
  let offlineStatus = '오프라인 파일 확인 중';
  function checkpoint() {
    if (crewSide || run.coop || !sessionStarted || mode!=='playing' || !hero.hp) return;
    const rooms=dungeon.rooms.map(({seen,state,spawned,resolved,batchSize,total,next,casks,station,terrain,cores})=>({
      seen,state,spawned,resolved,batchSize,total,next,casks,station,terrain,dirt:cores.map(core=>core.dirt)
    }));
    const data={legacy:dungeon.legacy,seed:dungeon.seed,region:dungeon.regionIndex,role,hardMode,hero,run,rooms,gems,current:currentRoom.id,
      monsters:monsters.map(m=>({...m,room:m.room.id})),
      shots:shots.map(s=>({...s,room:s.room?.id,hits:s.hits && [...s.hits]}))};
    try {localStorage.setItem(saveKey,JSON.stringify(data));}
    catch {announce('저장 공간을 확인하세요');}
    nextSave=run.time+5;
  }
  function savedRun() {
    try {return JSON.parse(localStorage.getItem(saveKey));} catch {return null;}
  }
  function forgetRun() {
    if(crewSide || run.coop) return;
    try {localStorage.removeItem(saveKey);} catch {}
  }
  function restoreRun(data) {
    role=data.role;
    hardMode=data.hardMode;
    unlockAudio();
    newRun(data.seed,false,data.region,data.legacy ?? data.region>=4);
    data.rooms.forEach(({dirt,...fields},i)=>{
      Object.assign(dungeon.rooms[i],fields);
      dirt.forEach((value,j)=>dungeon.rooms[i].cores[j].dirt=value);
    });
    Object.assign(run,data.run,{fieldAt:-1,fieldCooldown:0});
    Object.assign(hero,data.hero);
    currentRoom=dungeon.rooms[data.current];
    monsters=data.monsters.map(m=>({...m,room:dungeon.rooms[m.room]}));
    shots=data.shots.map(s=>({...s,room:dungeon.rooms[s.room],hits:s.hits && new Set(s.hits)}));
    gems=data.gems;
    effects=[];
    camera={x:hero.x,y:hero.y};
    sessionStarted=true;
    uiState={};
    updateHud();
    announce('저장된 탐험을 이어갑니다');
    nextSave=run.time+5;
  }
  let audio;
  let mode;
  let noticeUntil;
  let lastFocus;
  let uiState = {};

  function vector(x, y) {
    const d = Math.hypot(x, y) || 1;
    return { x: x / d, y: y / d };
  }
  const toward = (a, b) => vector(b.x - a.x, b.y - a.y);

  function tone(from, to, length, type = 'triangle', delay = 0) {
    if (muted || !settings.volume || audio?.state !== 'running') return;
    SweepAudio.effect(from,to,length,type,delay);
  }

  function svg(path) {
    return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="' + path +
      '" stroke="currentColor" stroke-width="1.5" stroke-linejoin="miter"/></svg>';
  }

  function releaseStick() {
    const id = stick.id;
    if (id !== null && ui.stick.hasPointerCapture(id)) ui.stick.releasePointerCapture(id);
    stick.id = null;
    stick.x = 0;
    stick.y = 0;
    ui.stick.firstElementChild.style.transform = '';
  }

  let heldAttack = null;
  function releaseAttack() {
    const held = heldAttack;
    heldAttack = null;
    if (held?.element.hasPointerCapture(held.id)) held.element.releasePointerCapture(held.id);
  }

  function resetInput() {
    releaseAttack();
    keys.clear();
    releaseStick();
  }

  const focus = { x: 0, y: 0 };
  function resize() {
    const { clientWidth: w, clientHeight: h } = ui.game;
    const segments=window.viewport?.segments;
    const folded=segments?.length>1 && navigator.devicePosture?.type!=='continuous';
    ui.game.classList.toggle('segmented',!!folded);
    if(folded){
      const seg=segments[0];
      for(const [key,val] of Object.entries({x:seg.x,y:seg.y,w:seg.width,h:seg.height})){
        ui.game.style.setProperty('--pane-'+key,val+'px');
      }
    }
    const zoom = clamp(Math.min(w, h) / 335, 1.55, 2.95) * settings.zoom / 100;
    canvas.width = Math.ceil(w / zoom);
    canvas.height = Math.ceil(h / zoom);
    focus.x = ui['camera-center'].offsetLeft * canvas.width / w;
    focus.y = ui['camera-center'].offsetTop * canvas.height / h;
    ctx.imageSmoothingEnabled = false;
  }

  function newRun(seed = crypto.getRandomValues(new Uint32Array(1))[0], travel = false, regionIndex = travel ? dungeon.regionIndex + 1 : 0, legacy=false) {
    dungeon = generateDungeon(seed, regionIndex,legacy);
    world = bakeWorld(dungeon);
    stage?.build(dungeon);
    navigation = dungeon.grid.map((value, i) => {
      const x = (i % MAP_W + .5) * TILE;
      const y = (Math.floor(i / MAP_W) + .5) * TILE;
      return feetFree(x, y, 3) ? value : -1;
    });
    currentRoom = dungeon.rooms[0];
    if (!travel) {

      hero = {
        x: currentRoom.cx, y: currentRoom.cy + 22, hp: 6, max: 6, moving: false,
        facing: { x: 0, y: -1 }, invulnerable: 0, dash: 0, dashCooldown: 0
      };
      run = {
        coop:!!crewSide, pocketUses:0, teamwork:0, xpRemainder:0, hazardAt:12, dashBoostUntil:0, bossLevel: 0, cardKills: 0, time: 0, kills: 0, allies: 0, streak: 0, mercy: 0, clean: 0, id: 0,
        xp: 0, need: 7, level: 1, weapons: { broom: 1 }, bonus: {}, timers: {}, shake: 0,
        charges: [], blastKills: 0, mods: {}, safeJets: 0, swings: 0, shield: false, fieldAt: -1, fieldCooldown: 0, hints: 0
      };
      run.circuits = [role==='alchemist' ? circuit('special','mine','heavy') : role==='keeper' ? circuit('special','darts','fast') : circuit('special','frost','wide')];
      hero.role = role;
      hero.scarf = roles[role].color;
      run.polishKills = 0;
      run.repairUntil = 0;
      weaponData.broom.label = roles[role].weapon;
      weaponData.broom.icon = {
        sweeper:'M4 20l12-12m-5-2 3-3 8 8-3 3zM13 5l7 7',
        alchemist:'M16 9l7-7m-5 8-5-3-5 4-3 9 6-1 6-4 1-5ZM8 16l5 3m-2-7 5 3',
        keeper:'M2 19h4l2-3v-6l3-3h4m0-2h6v5h-6zM5 20l3 2 3-3v-8l2-1'
      }[role];
      run.hand = [];
      run.pendingReveals = [];
      run.revealUntil = 0;
      ui['card-reveal'].hidden = true;
      run.mirrorUntil = run.fogUntil = 0;
    } else {
      hero.x = currentRoom.cx;
      hero.y = currentRoom.cy + 22;
      hero.moving = false;
      hero.dash = 0;
      hero.invulnerable = 1;
      run.clean = run.allies = run.streak = run.mercy = 0;
      run.fieldAt = -1;
      run.fieldCooldown = 0;
      run.charges = [];
    }
    hero.stroke = null;
    run.slicks = [];
    camera = { x: hero.x, y: hero.y };
    monsters = [];
    gems = [];
    effects = [];
    shots = [];
    mode = 'playing';
    for (const room of dungeon.rooms) {
      const kinds=['pool','wind','bloom'];
      room.terrain = [
        {kind:kinds[room.id%3],x:room.cx+42,y:room.cy-16,rx:24,ry:13},
        {kind:kinds[(room.id+1)%3],x:room.cx-27,y:room.cy+44,rx:24,ry:13}
      ];
      room.casks = [-1, 1].map(side => ({x: room.cx - 58, y: room.cy + side * 20, used: false}));
      room.station = { x: room.cx + 30, y: room.cy + 24, kind: room.id % 3, used: false };
      for (const core of room.cores) core.sprite = buildStain(core.type, core.seed);
    }
    const artworkRandom = seeded(seed ^ 0x92efc318);
    motes = Array.from({ length: 94 }, () => ({
      x: artworkRandom() * MAP_W * TILE, y: artworkRandom() * MAP_H * TILE,
      phase: artworkRandom() * 6.28, speed: .4 + artworkRandom(), warm: artworkRandom() > .65
    }));
    uiState = {};
    ui.modal.hidden = true;
    ui.hud.inert = false;
    ui.hint.hidden = false;
    ui['map-seed'].textContent = (seed >>> 0).toString(36).toUpperCase().padStart(4, '0').slice(-4);
    DuskLanguage.bind(ui.pause, 'aria-label', '일시 정지');
    resetInput();
    if(crewSide==='host' && guestRole) spawnPartner();
    activate(currentRoom, true);
    nextSave=0;
    if (run.bossLevel) spawnBatch(currentRoom,run.bossLevel);
    announce((travel ? '다음 지역 도착 · ' : '탐험 시작 · ') + dungeon.region.name, 4.2);
    updateHud();
    ui.game.focus({ preventScroll: true });
  }

  function announce(text, duration = 2.8) {
    DuskLanguage.bind(ui.message, 'text', text);
    noticeUntil = run.time + duration;
  }

  function activate(room, first = false) {
    if (room.state !== 'dormant') return;
    room.state = 'active';
    room.seen = true;
    room.spawned = 0;
    room.resolved = 0;
    room.batchSize = (room.id === 0 ? 8 : 6 + Math.min(4, room.tier)) + (hardMode ? 2 : 0);
    room.total = room.batches * room.batchSize;
    room.next = 0;
    if (!first) announce(room.theme.name + ' · 오염 무리 출현');
    spawnBatch(room);
  }

  function tileFree(x, y, radius = 0) {
    return walkable(dungeon.grid, x, y, radius);
  }

  function feetFree(x, y, radius) {
    if (!tileFree(x, y, radius)) return false;
    const room = dungeon.rooms[dungeon.grid[cellAt(x, y)]];
    return !room?.props.some(([kind, px, py]) => {
      if (!DuskStage.bounds[kind] && !['house','chapel','well'].includes(kind)) return false;
      const [w, h, lift] = DuskStage.bounds[kind] || barriers[kind];
      return Math.abs(px - x) < w + radius && Math.abs(py + lift - y) < h + radius;
    });
  }

  function terrainAt(actor) {
    const room=dungeon.rooms[dungeon.grid[cellAt(actor.x,actor.y)]];
    return room?.terrain.find(t=>((actor.x-t.x)/t.rx)**2+((actor.y-t.y)/t.ry)**2<=1);
  }

  function move(actor, dx, dy, radius = 4) {
    const ground=terrainAt(actor);
    const pace=ground?.kind==='wind' ? 1.35 : ground?.kind==='pool' && actor.type!==1 ? .65 : 1;
    dx*=pace;
    dy*=pace;
    if (feetFree(actor.x + dx, actor.y, radius)) actor.x += dx;
    if (feetFree(actor.x, actor.y + dy, radius)) actor.y += dy;
  }

  function clearLine(a, b) {
    const length = distance(a, b);
    const steps = Math.ceil(length / 10);
    for (let i = 1; i < steps; i++) {
      const x=a.x+(b.x-a.x)*i/steps, y=a.y+(b.y-a.y)*i/steps;
      if (dungeon.region.indoor ? !feetFree(x,y,0) : !tileFree(x,y)) return false;
    }
    return true;
  }

  const variants = [
    ['nova',1,'#ff835b'],['sniper',1,'#ffbf61'],['fan',1,'#a790ff'],['cross',1,'#69e7ca'],
    ['ram',2,'#e77d97'],['tank',2,'#a4bdd7'],['runner',0,'#eef579'],['shade',0,'#9080db'],
    ['fuse',0,'#ff535e'],['leech',0,'#e56bbc'],['frost',2,'#84dfff'],['drum',2,'#f8b275']
  ];
  function spawnBatch(room, bossLevel = 0) {
    if (!bossLevel) {
      room.spawned++;
      room.next = (room.id === 0 ? 8.5 : 7.2) * (hardMode ? .72 : 1);
    }
    const offset = Math.floor(Math.random() * room.cores.length);
    for (let i = 0; i < (bossLevel ? 1 : room.batchSize); i++) {
      const core = room.cores[(i + offset) % room.cores.length];
      let x = room.cx;
      let y = room.cy;
      for (let j = 0; j < 16; j++) {
        const px = core.x + (Math.random() - .5) * 48;
        const py = core.y + (Math.random() - .5) * 35;
        const cell=cellAt(px,py);
        if (!feetFree(px, py, 6) || dungeon.grid[cell] !== room.id || navigation[cell]===-1) continue;
        if (distance(hero, { x: px, y: py }) < 40 && j < 10) continue;
        x = px;
        y = py;
        break;
      }
      const warden = !!bossLevel || room === dungeon.exit && room.spawned === room.batches && i === 0;
      const spore = !warden && room.spawned >= 2 && i === 0;
      if (bossLevel) announce(bossLevel === 50 ? '중간 보스 · 황혼의 종지기 출현' : '최종 보스 · 자정의 종지기 출현', 6);
      else if (warden) announce('종지기 출현 · 바닥의 붉은 종소리를 피하세요', 4);
      const variant=i>=3 && i<=5 ? variants[(room.id*5+room.spawned*3+i-6+dungeon.seed)%variants.length] : null;
      const breed = variant ? variant[0] : i===1 ? ['prism','mender','crab'][(room.id+room.spawned-1)%3] : i===2 ? ['lantern','bell','moth'][(room.id+room.spawned-1)%3] : '';
      const type = variant ? variant[1] : breed==='moth' ? 1 : breed==='bell' ? 2 : breed==='prism' ? 1 : breed==='crab' ? 2 : breed==='mender' ? 0 : warden ? 2 : spore ? 1 : room.id === 0 && room.spawned === 1 ? (i === 3 ? 1 : 0) : i % 5 === 3 ? 2 : i % 4 === 1 ? 1 : 0;
      const baseHp = (bossLevel || (warden ? 24 : spore ? 5 : [2, 3, 4][type]) + Math.floor(room.tier / 3));
      const maxHp = Math.ceil(baseHp * (breed==="tank"?2:1) * (1 + .045 * (run.level - 1)) * (hardMode ? 1.5 : 1));
      monsters.push({
        id: run.id++, room, x, y, type, bossLevel, warden, spore, breed, crest:variant?.[2], crestId:variant && variants.indexOf(variant), shell:breed==='crab', specialTimer: 1.8, hp: maxHp, maxHp, fear: 0, friendly: false,
        cooldown: .65 + Math.random() * .7, windup: 0, recoil: 0, rush: 0, flash: 0, grace: .45,
        aim: { x: 0, y: 0 }, soapHit: 0
      });
      burst(x, y, '#d887b8', 7, 21);
    }
  }

  function iconBox(name, level) {
    const slot = document.createElement('div');
    slot.className = 'slot' + (level ? ' active' : '');
    slot.title = weaponData[name].label + (level ? ' Lv. ' + level : ' · 잠김');
    slot.setAttribute('role', 'img');
    const description = slot.title;
    DuskLanguage.bind(slot, 'title', description);
    DuskLanguage.bind(slot, 'aria-label', description);
    slot.innerHTML = svg(weaponData[name].icon) + (level ? '<b>' + level + '</b>' : '');
    return slot;
  }

  function updateCombatHud() {
    const tenth = Math.floor(run.time * 10);
    if (uiState.combatTick === tenth) return;
    uiState.combatTick = tenth;
    const remaining = seconds => seconds > 0 ? (Math.ceil(seconds*10)/10).toFixed(1)+'초' : '준비';
    const tools = [roles[role].weapon+' '+remaining(run.timers.broom), '회피 '+remaining(hero.dashCooldown)];
    if (run.weapons.spray) tools.push('분무기 '+remaining(run.timers.spray));
    if (run.weapons.ring) tools.push('파동 '+remaining(run.timers.ring));
    const specials = [];
    if(crewSide==='host' && SweepRoom.connected()) specials.push('협력도 '+run.teamwork+'/5');
    if (role === 'sweeper') specials.push('깨끗한 바닥 '+run.polishKills+'/'+(6-talent(2)));
    if (role === 'alchemist') specials.push('모래바람 '+(18+4*talent(1))+'%');
    if (run.repairUntil > run.time) specials.push('호스 수리 '+remaining(run.repairUntil-run.time));
    if (run.weapons.soap) specials.push('비눗방울 접촉 간격 '+soapInterval+'초/적');
    const lines = [(settings.auto ? '자동' : '수동')+' · 공속 '+(1/attackInterval(roles[role].interval)).toFixed(2)+'회/초',tools.join(' · ')];
    if (specials.length) lines.push(specials.join(' · '));
    for (const [i,slot] of run.circuits.entries()) {
      lines.push((i+1)+' '+formulas[slot.formula][0]+' '+remaining(slot.ready-run.time));
    }
    if(run.curseNoticeUntil>run.time) lines.push('저주 발동 · '+run.curseNotice);
    const ground=terrainAt(hero);
    if(ground) lines.push({pool:'갈대 여울 · 감속',wind:'바람 돌길 · 가속',bloom:'반딧불 화단'}[ground.kind]);
    if(run.fogUntil>run.time) lines.push('달안개 '+remaining(run.fogUntil-run.time));
    if(run.mirrorUntil>run.time) lines.push('반전 '+remaining(run.mirrorUntil-run.time));
    const display = lines.join('\n');
    if (uiState.combatText !== display) DuskLanguage.bind(ui.combat, 'text', uiState.combatText = display);
  }

  const cardInterval = () => 18 + 2 * Math.floor((run.level - 1) / 3);
  const recipes = [
    ['폭죽 행진','flint','match','부싯돌 폭발 반경 2배'],
    ['빙판 특급','boots','ice','회피 냉기 반경 2배'],
    ['돌풍','mint','motor','회피 지속 시간 +50%'],
    ['반사 갑옷','thorn','pad','반격탄 위력 +6'],
    ['수거 수당','basket','pouch','방 정화 시 경험치 +6'],
    ['비눗방울','foam','tape','거품이 두 번 공격마다 생성'],
    ['빙하 균열','ice','서리밤','냉기 상태의 적에게 즉시 6 피해'],
    ['불꽃놀이','match','도화선 지도','정화탄 표적이 6마리로 증가'],
    ['야근 수당','pouch','야간 수거차','수거한 결정마다 경험치 +1'],
    ['무한 동력','clock','태엽 감기','보호막 추가 획득'],
    ['폭풍전야','서리밤','맑은 바람','8초 안에 두 카드를 쓰면 주변에 정화탄 8개'],
    ['봄맞이','샘의 선물','꽃비','8초 안에 두 카드를 쓰면 최대 체력 +2']
  ];
  function synergy(name) {
    const [,first,second]=recipes.find(row=>row[0]===name);
    return run.bonus[first] && run.bonus[second];
  }
  function notifySynergy(key) {
    const active=recipes.find(([name,a,b])=>(a===key || b===key) && synergy(name));
    if(active) {
      ripple(hero,'#ffda86',72);
      announce('시너지 · '+active[0]+' · '+active[3],5);
    }
  }
  function playCombo(card) {
    for (const [name,a,b] of recipes) {
      const other=a===card ? b : b===card ? a : null;
      if (!other || !(run.bonus[other] || (run.lastCard===other && run.time-run.lastCardAt<=8))) continue;
      if (name==='빙하 균열') for (const m of hostiles()) {
        if (m.chilledUntil>run.time) damageMonster(m,6,hero,true,-1,name);
      }
      if (name==='무한 동력') run.shield=true;
      if (name==='폭풍전야') for (let i=0;i<8;i++) {
        const angle=i*Math.PI/4;
        arm({x:hero.x+45*Math.cos(angle),y:hero.y+45*Math.sin(angle)},28,.4+i*.09,5,-1,name);
      }
      if (name==='봄맞이') {hero.max+=2;hero.hp+=2;}
      ripple(hero,'#ffe184',65);
      announce('시너지 · '+name,4);
    }
    run.lastCard=card;
    run.lastCardAt=run.time;
  }
  const deck = [
    {name:'새벽의 종', kind:'축복', desc:'현재 화면에 보이는 적(레벨 보스 제외)을 모두 처치합니다. 동료는 보호됩니다.', play(){
      const {x,y}=viewOrigin();
      const visible = monsters.filter(m => m.hp>0 && !m.bossLevel && !m.friendly &&
        m.x>=x && m.x<x+canvas.width && m.y>=y && m.y<y+canvas.height &&
        (run.fogUntil<=run.time || distance(hero,m)<=95));
      for (const m of visible) {
        m.fear=0;
        damageMonster(m,m.hp,hero,false,-1,'새벽의 종');
      }
    }},
    {name:'접힌 지도', kind:'변화', desc:'새 던전으로 이동합니다. 레벨·장비·체력·카드는 가져가고 방 정화와 동료는 처음부터 시작합니다.', play(){newRun(undefined,true);}},
    {name:'거울 마을', kind:'저주', desc:'20초 동안 필드와 미니맵이 좌우 반전됩니다. 경험치 +6.', play(){run.mirrorUntil=run.time+20;run.xp+=6;}},
    {name:'달안개', kind:'저주', desc:'18초 동안 주변만 보입니다. 대가로 경험치 +8.', play(){run.fogUntil=run.time+18;run.xp+=8;}},
    {name:'샘의 선물', kind:'축복', desc:'체력 3을 회복하고 다음 피해를 한 번 막습니다.', play(){hero.hp=Math.min(hero.max,hero.hp+3);run.shield=true;}},
    {name:'서리밤', kind:'축복', desc:'이미 출현한 적들의 추격 속도를 8초 동안 낮춥니다.', play(){for(const m of hostiles()) m.chilledUntil=Math.max(m.chilledUntil||0,run.time+8);}},
    {name:'가시 계약', kind:'저주', desc:'체력을 최대 2 소모하고 경험치 12를 얻습니다. 체력은 최소 1이 남습니다.', play(){hero.hp=Math.max(1,hero.hp-2);run.xp+=12;}},
    {name:'맑은 바람', kind:'축복', desc:'안개와 필드 반전을 해제하고 회피를 즉시 준비합니다.', play(){run.fogUntil=run.mirrorUntil=0;hero.dashCooldown=0;}},
    {name:'야간 수거차',kind:'축복',desc:'필드에 남은 경험치 결정을 즉시 모두 수거합니다.',play(){
      for (const gem of gems) collectXp(gem.value+Number(!!run.bonus.pouch));
      gems=[];
      ripple(hero,'#a1f5c8',72);
    }},
    {name:'도화선 지도',kind:'축복',desc:'가까운 적 셋의 발밑에 위력 4의 시한 정화탄을 설치합니다.',play(){
      const targets=hostiles().sort((a,b)=>distance(hero,a)-distance(hero,b)).slice(0,run.bonus.match ? 6 : 3);
      for (const m of targets) arm(m,36,.6,4,-1,'도화선 지도');
    }},
    {name:'막차 종소리',kind:'저주',desc:'12초간 적의 추격 속도가 50% 증가하고 경험치 5를 얻습니다.',play(){
      run.hurryUntil=run.time+12;
      run.xp+=5;
      ripple(hero,'#ff9789',90);
    }},
    {name:'태엽 감기',kind:'축복',desc:'모든 조합과 무기 대기시간 초기화',play(){
      for (const slot of run.circuits) slot.ready=0;
      run.timers={};run.repairUntil=0;
    }},
    {name:'꽃비',kind:'축복',desc:'모든 방의 사용한 회복 꽃을 되살리고 체력 1 회복',play(){
      for (const room of dungeon.rooms) for (const t of room.terrain) if(t.kind==='bloom') t.spent=false;
      hero.hp=Math.min(hero.max,hero.hp+1);
    }},
    {name:'진공 청소',kind:'축복',desc:'적 탄환을 경험치 결정으로 변환',play(){
      for (const shot of shots) if(!shot.friendly) placeGem(shot);
      shots=shots.filter(shot=>shot.friendly);
    }},
    {name:'금빛 우산',kind:'축복',desc:'6초 동안 무적',play(){hero.invulnerable=Math.max(6,hero.invulnerable);}},
    {name:'대청소',kind:'축복',desc:'현재 방의 오염 통을 모두 점화',play(){for(const c of currentRoom.casks) if(!c.used) ignite(c);}},
    {name:'비누 소나기',kind:'축복',desc:'현재 방의 적 발밑에 10초간 미끄러운 바닥 생성',play(){
      for(const m of hostiles()) if(m.room===currentRoom) run.slicks.push({x:m.x,y:m.y,radius:22,until:run.time+10});
    }},
    {name:'두 배 근무',kind:'축복',desc:'15초 동안 경험치 결정 효과 두 배',play(){run.doubleUntil=run.time+15;}},
    {name:'빨간 고무장갑',kind:'축복',desc:'10초 동안 주 공격 피해 +4',play(){run.powerUntil=run.time+10;}},
    {name:'긴급 탈출',kind:'변화',desc:'첫 방으로 귀환하고 3초간 무적',play(){
      currentRoom=dungeon.rooms[0];hero.x=currentRoom.cx;hero.y=currentRoom.cy+22;hero.invulnerable=Math.max(hero.invulnerable,3);
    }},
    {name:'무거운 발',kind:'저주',desc:'10초간 이동 속도 30% 감소, 경험치 +5',play(){run.heavyUntil=run.time+10;run.xp+=5;}},
    {name:'불발탄',kind:'저주',desc:'발밑에 1.5초 후 폭발하는 위험 지대 생성, 경험치 +4',play(){arm(hero,42,1.5,0);run.xp+=4;}},
    {name:'정전',kind:'저주',desc:'조합 슬롯을 8초간 봉쇄, 경험치 +6',play(){
      for(const slot of run.circuits) slot.ready=Math.max(slot.ready,run.time+8);
      run.xp+=6;
    }}
  ];
  function drawRewardCard(){
    const id=Math.floor(Math.random()*deck.length);
    const card=deck[id];
    run.pendingReveals.push(id);
    updateReveal();
    if (card.kind==='저주') {
      card.play();
      run.curseNotice=card.name;
      run.curseNoticeUntil=run.time+3;
      burst(hero.x,hero.y-7,'#df86c5',18,46);
      tone(230,100,.22);
    } else {
      run.hand.push(id);
      tone(554,740,.09,'square');
      tone(831,1109,.15,'triangle',.08);
    }
  }

  function updateReveal() {
    if (run.time < run.revealUntil) return;
    const panel = ui['card-reveal'];
    if (!run.pendingReveals.length) {
      panel.hidden = true;
      return;
    }
    const id = run.pendingReveals.shift();
    const card = deck[id];
    const curse = card.kind === '저주';
    panel.hidden = false;
    panel.classList.toggle('curse', curse);
    ui['card-sigil'].textContent = ['♬','◇','◈','≋','✦','❄','†','≈','✧','✹','◷','◴','❀','◎','☂','✸','○','Ⅱ','✊','↺','▼','✷','ϟ'][id];
    DuskLanguage.bind(ui['card-state'], 'text', curse ? '저주 · 즉시 발동' : card.kind + ' · 손패에 추가');
    DuskLanguage.bind(ui['card-name'], 'text', card.name);
    DuskLanguage.bind(ui['card-effect'], 'text', card.desc);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      panel.animate([{opacity:0,transform:'perspective(320px) rotateY(-72deg) translateY(10px)'},{opacity:1,transform:'none'}],{duration:380,easing:'ease-out'});
    }
    run.revealUntil = run.time + 5;
  }

  function openHand() {
    if(crewSide==='guest') return;
    if(mode!=='playing') return;
    const counts=new Map();
    for(const id of run.hand) counts.set(id,(counts.get(id)||0)+1);
    const buttons=[...counts].map(([id,count])=>{
      const card=deck[id];
      const button=action('',()=>{
        const index=run.hand.indexOf(id);
        if(mode!=='cards' || index<0) return;
        if (run.bossLevel && card.name === '접힌 지도') {
          announce('보스 정화 후 이동할 수 있습니다');
          resume();
          return;
        }
        run.hand.splice(index,1);
        resume();
        card.play();
        if(run.bonus.wildPocket && ++run.pocketUses%2===0) drawRewardCard();
        burst(hero.x,hero.y-8,'#ead6a9',18,45);
        updateHud();
        announce(card.name+' 사용',2.5);
        playCombo(card.name);
        checkpoint();
        if (!run.bossLevel && run.xp >= run.need) levelUp();
      });
      button.className='choice';
      button.innerHTML='<b>'+DuskLanguage.translate(card.name)+' ×'+count+'</b><small>'+DuskLanguage.translate(card.kind)+' · '+DuskLanguage.translate(card.desc)+'</small>';
      return button;
    });
    buttons.push(action('닫기',resume,true));
    dialog('cards','달안개 카드','카드 손패','현재 레벨에서는 '+cardInterval()+'마리마다 한 장을 뽑습니다. 축복과 지도는 골라 쓰고, 저주는 즉시 발동합니다.',buttons);
  }

  function updateHud() {
    updateCombatHud();
    const handText='카드 '+run.hand.length+' · '+run.cardKills+'/'+cardInterval();
    if(uiState.handText!==handText) DuskLanguage.bind(ui.cards, 'text', uiState.handText = handText);
    if (uiState.blastKills !== run.blastKills) {
      uiState.blastKills = run.blastKills;
      DuskLanguage.bind(ui.contract, 'text', run.blastKills === 3 ? '✓ 폭파 의뢰 완료' : '폭파 의뢰 · 폭발로 처치 ' + run.blastKills + '/3');
    }
    const second = Math.floor(run.time);
    if (uiState.second !== second) {
      uiState.second = second;
      ui.clock.textContent = String(Math.floor(second / 60)).padStart(2, '0') + ':' + String(second % 60).padStart(2, '0');
    }
    if (uiState.room !== currentRoom.id) {
      uiState.room = currentRoom.id;
      DuskLanguage.bind(ui.region, 'text', (hardMode ? '하드 · ' : '') + (dungeon.regionIndex + 1) + '구역 · ' + currentRoom.theme.name);
    }
    if (uiState.clean !== run.clean) {
      uiState.clean = run.clean;
      DuskLanguage.bind(ui['area-progress'], 'text', '정화 ' + run.clean + ' / ' + dungeon.rooms.length);
    }
    if (uiState.hp !== hero.hp || uiState.max !== hero.max) {
      uiState.hp = hero.hp;
      uiState.max = hero.max;
      DuskLanguage.bind(ui.health, 'aria-label', '체력 ' + hero.hp + ' / ' + hero.max);
      ui.health.replaceChildren(...Array.from({ length: hero.max }, (_, i) => {
        const span = document.createElement('i');
        span.className = 'heart' + (i >= hero.hp ? ' empty' : '');
        span.setAttribute('aria-hidden', 'true');
        return span;
      }));
    }
    if (uiState.kills !== run.kills) ui.kills.textContent = uiState.kills = run.kills;
    if (uiState.allies !== run.allies) ui.party.textContent = uiState.allies = run.allies;
    const boss = run.bossLevel && monsters.find(m => m.bossLevel && m.hp > 0);
    const encounter = boss ? (boss.bossLevel === 50 ? '황혼의 종지기' : '자정의 종지기')+' · '+boss.hp+'/'+boss.maxHp : currentRoom.state === 'clean' ? '이 구역 정화 완료' :
      '무리 ' + currentRoom.spawned + ' / ' + currentRoom.batches + ' · 정화 ' + Math.round(currentRoom.resolved / currentRoom.total * 100) + '%';
    if (uiState.encounter !== encounter) DuskLanguage.bind(ui.encounter, 'text', uiState.encounter = encounter);
    const weapons = Object.keys(weaponData).map(key => run.weapons[key] ?? 0).join('/');
    if (uiState.weapons !== weapons) {
      uiState.weapons = weapons;
      ui.loadout.replaceChildren(...Object.keys(weaponData).map(key => iconBox(key, run.weapons[key])));
    }
    if (uiState.xp !== run.xp || uiState.level !== run.level) {
      uiState.xp = run.xp;
      uiState.level = run.level;
      ui.level.textContent = 'Lv. ' + run.level;
      ui.xp.textContent = run.xp + ' / ' + run.need;
      ui['xp-track'].setAttribute('aria-valuemax', run.need);
      ui['xp-track'].setAttribute('aria-valuenow', Math.min(run.xp, run.need));
      ui['xp-fill'].style.width = Math.min(100, 100 * run.xp / run.need) + '%';
    }
  }

  function action(label, select, secondary = false) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = secondary ? 'action secondary' : 'action';
    DuskLanguage.bind(button, 'text', label);
    button.onclick = select;
    return button;
  }

  function dialog(next, label, title, detail, buttons) {
    ui.modal.querySelector('.chapter-art, .crew-banner')?.remove();
    ui.modal.dataset.screen = next;
    if (['paused','cards','combat','build','station'].includes(next)) checkpoint();
    mode = next;
    lastFocus = document.activeElement;
    resetInput();
    DuskLanguage.bind(ui['dialog-label'], 'text', label);
    DuskLanguage.bind(ui['dialog-title'], 'text', title);
    DuskLanguage.bind(ui['dialog-detail'], 'text', detail);
    ui['dialog-actions'].replaceChildren(...buttons);
    ui.modal.hidden = false;
    ui.hud.inert = true;
    buttons[0].focus();
  }

  function resume() {
    mode = 'playing';
    ui.modal.hidden = true;
    ui.hud.inert = false;
    if (lastFocus === ui.pause) ui.pause.focus();
    else ui.game.focus({ preventScroll: true });
  }

  // Values shown on the bench are also used by the combat simulation.
  const parts = {
    wax:    {name:'보존 왁스', stat:'새 바닥 지속 시간', base:13, step:4, unit:'s'},
    glide:  {name:'저마찰 패드', stat:'적 미끄럼 시간', base:.52, step:.16, unit:'s'},
    edge:   {name:'고무 밀대날', stat:'미끄러지는 적 추가 피해', base:0, step:1},
    spring: {name:'반동 손잡이', stat:'카운터 시 공격 대기시간 환급', base:0, step:12, unit:'%'},
    gust:   {name:'삼중 빗살', stat:'모래바람이 세 번째 적까지 노릴 확률', base:50, step:15, unit:'%'},
    sieve:  {name:'집진망', stat:'모래바람 탐색 반경', base:90, step:14, unit:'px'},
    fan:    {name:'부채꼴 노즐', stat:'물줄기 타격·세척 폭', base:10, step:4, unit:'px'},
    sleeve: {name:'꺾임 방지 슬리브', stat:'수리 직후 고장 없는 분사 횟수', base:1, step:3},
    pump:   {name:'축압 펌프', stat:'세 번째 분사 추가 피해', base:0, step:1}
  };
  const benchParts = {sweeper:['wax','glide','edge'], alchemist:['spring','gust','sieve'], keeper:['fan','sleeve','pump']};
  const maxPartLevel=3;

  function partValue(key, level=run.mods[key] || 0) {
    const part=parts[key];
    const extra=key==='sieve' ? 18*talent(2) : 0;
    return part.base+extra+part.step*level;
  }
  function partReading(key,level) {
    return Number(partValue(key,level).toFixed(2))+(parts[key].unit || '');
  }

  const stationNames = ['수리 작업대', '샘물 제단', '청소부의 보급함'];
  const facilityNames={hospital:'응급 처치',prison:'진압 장치',school:'수업 종'};
  function nearbyFacility() {
    const room=currentRoom;
    return dungeon.region.indoor && !room.station.facilityUsed &&
      Math.hypot(hero.x-room.cx,hero.y-room.cy+49)<35;
  }
  function useFacility() {
    currentRoom.station.facilityUsed=true;
    const type=dungeon.region.material;
    if(type==='hospital') {
      hero.hp=Math.min(hero.max,hero.hp+3);
      run.shield=true;
      announce('응급 처치 · 체력 +3 및 보호막');
    } else if(type==='prison') {
      for(const m of hostiles()) if(m.room===currentRoom) {
        m.windup=m.rush=0;
        m.grace=Math.max(m.grace,5);
      }
      announce('진압 장치 · 방 안의 적 5초 정지');
    } else {
      run.xp+=5;
      for(const slot of run.circuits) slot.ready=0;
      announce('수업 종 · 경험치 +5 및 조합 재충전');
    }
    ripple(hero,'#8df7db',90);
    tone(520,870,.2);
    checkpoint();
  }
  function nearbyStation() {
    const station = currentRoom.station;
    return !station.used && distance(hero, station) <= 36 ? station : null;
  }

  function useStation() {
    if(crewSide==='guest') return;
    if (mode !== 'playing') return;
    if(nearbyFacility()) return useFacility();
    const station = nearbyStation();
    if (!station) return;
    function reward(label, apply) {
      return action(label, () => {
        if (mode!=='station' || station.used || station!==nearbyStation()) return;
        station.used = true;
        apply();
        burst(station.x, station.y - 12, '#e9c885', 24, 55);
        tone(420, 830, .22);
        resume();
        updateHud();
        announce(label);
        if(station.kind===2) notifySynergy(utility.find(item=>item.label===label)?.key);
        checkpoint();
      });
    }
    let options;
    if (station.kind === 0) {
      options = benchParts[role].map(key=>{
        const part=parts[key], level=run.mods[key] || 0;
        const full=level>=maxPartLevel;
        const reading=partReading(key,level)+(full ? '' : ' → '+partReading(key,level+1));
        const label=part.name+' · '+part.stat+' '+reading;
        const button=reward(label,()=>{
          run.mods[key]=level+1;
          if (role==='keeper' && run.repairUntil>run.time) {
            run.repairUntil=run.time;
            run.timers.broom=0;
            run.safeJets=partValue('sleeve');
          }
        });
        button.className='bench-part';
        button.disabled=full;
        button.replaceChildren();
        for (const [tag,text] of [['small','Lv.'+level+'/'+maxPartLevel],['b',part.name],['span',part.stat],['strong',reading]]) {
          const line=document.createElement(tag);
          DuskLanguage.bind(line,'text',text);
          button.append(line);
        }
        return button;
      });
      if (options.every(button=>button.disabled)) options.push(reward('예비 부품 교환 · 경험치 +8',()=>{run.xp+=8;}));
    } else if (station.kind === 1) {
      options = [reward('샘물 마시기 · 최대 체력 +1, 체력 3 회복', () => {
        hero.max++;
        hero.hp = Math.min(hero.hp + 3, hero.max);
      })];
      if (!run.shield) options.push(reward('샘물 부적 · 다음 피해 1회 방어', () => { run.shield = true; }));
    } else {
      const tools = ['soap','spray','ring'].filter(key => (run.weapons[key] ?? 0) < 5);
      const key = tools.length ? tools[currentRoom.id % tools.length] : null;
      options = [reward('경험치 결정 +8', () => { run.xp += 8; })];
      const supplies=utility.filter(item=>item.supply && !run.bonus[item.key]);
      if (supplies.length) {
        const item=supplies[(currentRoom.id+dungeon.seed)%supplies.length];
        const button=reward(item.label,()=>{run.bonus[item.key]=1;});
        const detail=document.createElement('small');
        DuskLanguage.bind(detail,'text',item.desc);
        button.append(detail);
        options.unshift(button);
      }
      if (key) options.unshift(reward(weaponData[key].label + ' +1', () => {
        run.weapons[key] = (run.weapons[key] ?? 0) + 1;
      }));
    }
    options.push(action('나중에', resume, true));
    const bench=station.kind===0;
    const detail=bench ? '부품 하나를 장착합니다. 개조는 다음 지역에도 유지됩니다.' : '이곳에서는 한 번만 보상을 받을 수 있습니다.';
    dialog('station', bench ? roles[role].name+' · '+roles[role].weapon : currentRoom.theme.name, stationNames[station.kind], detail, options);
    if (bench) options.find(button=>!button.disabled).focus();
  }

  function applySettings(save = true) {
    const game = ui.game;
    muted = !settings.sound;
    game.classList.toggle('southpaw',settings.left);
    game.style.setProperty('--control-opacity',settings.opacity / 100);
    ui.map.parentElement.hidden = !settings.map;
    ui.sound.setAttribute('aria-pressed',String(settings.sound));
    const soundLabel = muted ? '소리 켜기' : '소리 끄기';
    DuskLanguage.bind(ui.sound, 'title', soundLabel);
    DuskLanguage.bind(ui.sound, 'aria-label', soundLabel);
    if (save) {
      try { localStorage.setItem('dusk-settings',JSON.stringify(settings)); } catch { /* Keep session preferences. */ }
    }
    resize();
  }
  async function unlockAudio() {
    if (muted || !window.AudioContext) return;
    audio ??= new AudioContext();
    SweepAudio.connect(audio);
    await audio.resume();
  }
  document.addEventListener('pointerdown',unlockAudio,{once:true});
  document.addEventListener('keydown',unlockAudio,{once:true});
  let crewSide='', lastBroadcast=0, partner=null, guestRole='', guestWorld=null;
  let remote={}, guestAim=null, guestDash=false, actingGuest=false;
  let partnerRoom, partnerStats;
  const personal=['swings','safeJets','repairUntil','polishKills','dashBoostUntil'];
  function spawnPartner() {
    partner={...hero,x:hero.x+15,role:guestRole,scarf:roles[guestRole].color,stroke:null};
    if(!feetFree(partner.x,partner.y,4)) partner.x=hero.x;
    partnerRoom=currentRoom;
    partnerStats={swings:0,safeJets:0,repairUntil:0,polishKills:0,dashBoostUntil:0,broom:0};
    remote={};
  }
  // Swap only player-local state. Both cleaners spend the same health and earn the same loot.
  function withPartner(fn) {
    const primary=hero, room=currentRoom, cooldown=run.timers.broom;
    const saved={};
    for(const key of personal) {saved[key]=run[key];run[key]=partnerStats[key];}
    run.timers.broom=partnerStats.broom;
    partner.hp=hero.hp;partner.max=hero.max;
    hero=partner;role=hero.role;currentRoom=partnerRoom;actingGuest=true;
    try {fn();} finally {
      primary.hp=hero.hp;primary.max=hero.max;
      partnerRoom=currentRoom;currentRoom=room;hero=primary;role=primary.role;actingGuest=false;
      partnerStats.broom=run.timers.broom;run.timers.broom=cooldown;
      for(const key of personal) {partnerStats[key]=run[key];run[key]=saved[key];}
    }
  }
  function updatePartner(dt) {
    if(performance.now()-remote.received>350) remote={};
    withPartner(()=>{
      if(remote.dash) {dash();remote.dash=false;}
      updateHero(dt);
      run.timers.broom-=dt;
      if(remote.attack) swingBroom(remote.aim || hero.facing);
      else if(remote.auto) {
        const target=nearest(hero,hostiles().filter(m=>clearLine(hero,m)),weaponReach());
        if(target) swingBroom(toward(hero,target));
      }
    });
  }
  function leaveCrew(){
    SweepRoom.close();crewSide='';partner=null;guestRole='';guestWorld=null;remote={};guestAim=null;guestDash=false;
    ui.cards.disabled=ui.loadout.disabled=false;
    ui['team-stat'].hidden=true;
    if(run){run.teamwork=0;run.xpRemainder=0;}
  }
  function coopMenu(){
    leaveCrew();
    const input=document.createElement('input');
    input.className='room-code';input.maxLength=8;input.autocomplete='off';input.placeholder='XXXXXXXX';input.setAttribute('aria-label',DuskLanguage.translate('방 코드'));
    input.oninput=()=>{input.value=input.value.toUpperCase().replace(/[^A-Z2-9]/g,'');};
    dialog('lobby','CO-OP','비공개 협동','각자 청소부를 골라 함께 싸웁니다. 체력과 경험치를 공유하며 방장이 강화와 카드를 선택합니다. 같은 적을 함께 때리면 협력도가 오릅니다.',[
      action('방 만들기',()=>connectCrew('')),
      action('코드로 입장',()=>{if(!/^[A-HJ-NP-Z2-9]{8}$/.test(input.value)){input.focus();input.setCustomValidity(DuskLanguage.translate('8자리 방 코드를 입력하세요.'));input.reportValidity();input.setCustomValidity('');return;}connectCrew(input.value);}),
      action('뒤로',titleScreen,true)
    ]);
    ui['dialog-actions'].prepend(input);
  }
  function connectCrew(code){
    sessionStarted=false;
    crewSide=code?'guest':'host';
    const quit=titleScreen;
    dialog('lobby','CO-OP','연결 중','비공개 채널을 여는 중입니다.',[action('취소',quit,true)]);
    SweepRoom.open(code,{
      code(value){
        const copy=action('코드 복사',async()=>{
          try{await navigator.clipboard.writeText(value);DuskLanguage.bind(copy,'text','복사 완료');}
          catch{DuskLanguage.bind(ui['dialog-detail'],'text','화면의 8자리 코드를 전달하세요.');}
        });
        dialog('lobby','ROOM CODE',value,'이 코드를 함께할 사람에게 전달하세요.',[copy,action('취소',quit,true)]);
      },
      ready(){
        hardMode=false;
        if(crewSide==='guest') selectRole();
        else dialog('lobby','1P','동료 선택 대기','동료가 청소부를 고르고 있습니다.',[action('방 나가기',quit,true)]);
      },
      data(msg){
        if(crewSide==='host' && msg.kind==='join' && !guestRole && Object.hasOwn(roles,msg.role)) {
          guestRole=msg.role;
          selectRole();
        }
        if(crewSide==='host' && msg.kind==='input' && partner && msg.seed===dungeon.seed) {
          const valid=v=>v && Number.isFinite(v.x) && Number.isFinite(v.y);
          if(!valid(msg.move)) return;
          remote={move:vector(msg.move.x,msg.move.y),aim:valid(msg.aim)?vector(msg.aim.x,msg.aim.y):null,
            attack:!!msg.attack,auto:!!msg.auto,dash:remote.dash || !!msg.dash,received:performance.now()};
        }
        if(crewSide==='guest' && msg.kind==='frame' && guestRole) receiveFrame(msg);
      },
      end(reason){
        const inField=crewSide==='host' && sessionStarted && !['lobby','roles','title'].includes(mode);
        leaveCrew();
        if(mode==='victory' || mode==='lost') return;
        if(inField)announce(reason,4);
        else dialog('lobby','CO-OP','협동 종료',reason,[action('다시 연결',coopMenu),action('타이틀로',titleScreen,true)]);
      }
    });
  }
  function receiveFrame(frame) {
    if(frame.mode==='lost' || frame.mode==='victory') {
      const won=frame.mode==='victory';
      leaveCrew();
      dialog('result','CO-OP',won?'정화 완료':'마을에 밤이 남았습니다','처치 '+frame.run.kills,[action('타이틀로',titleScreen)]);
      return;
    }
    if(guestWorld!==frame.seed) {
      guestWorld=frame.seed;role=guestRole;
      newRun(frame.seed,false,frame.region);
      ui.cards.disabled=ui.loadout.disabled=true;
    }
    if(frame.second.stroke && frame.second.stroke.start!==hero.stroke?.start) tone(350,120,.09);
    partner=frame.primary;hero=frame.second;
    run=frame.run;
    currentRoom=dungeon.rooms[frame.room];
    for(const [id,state,resolved,total,spawned,casks,station,terrain,dirt,batchSize] of frame.rooms) {
      const room=dungeon.rooms[id];
      Object.assign(room,{seen:true,state,resolved,total,spawned,casks,station,terrain,batchSize});
      dirt.forEach((value,i)=>room.cores[i].dirt=value);
    }
    monsters=frame.enemies.map(m=>({...m,room:dungeon.rooms[m.room]}));
    gems=frame.gems;shots=frame.shots;effects=frame.effects;
    camera={x:hero.x,y:hero.y};
    ui.interact.hidden=true;
    DuskLanguage.bind(ui.message,'text',frame.mode==='playing'?'':'1P · '+frame.label);
    updateHud();
  }
  function broadcastCrew(now){
    if(!crewSide || !SweepRoom.connected() || !partner || now-lastBroadcast<50) return;
    lastBroadcast=now;
    ui['team-stat'].hidden=false;
    ui['team-level'].textContent=run.teamwork+'/5';
    if(crewSide==='guest') {
      if(heldAttack && mode==='playing') swingHeld();
      const move=mode==='playing'?movementAim():{x:0,y:0};
      SweepRoom.send({kind:'input',seed:guestWorld,move:{x:move.x,y:move.y},aim:guestAim,
        attack:!!guestAim,auto:mode==='playing' && settings.auto,dash:guestDash});
      guestAim=null;guestDash=false;
      return;
    }
    const rooms=dungeon.rooms.filter(r=>r.seen).map(r=>[r.id,r.state,r.resolved,r.total,r.spawned,r.casks,r.station,r.terrain,r.cores.map(c=>c.dirt),r.batchSize]);
    const near=point=>distance(point,partner)<440;
    SweepRoom.send({kind:'frame',seed:dungeon.seed,region:dungeon.regionIndex,primary:hero,second:{...partner,hp:hero.hp,max:hero.max},
      mode,label:ui['dialog-title'].textContent,room:partnerRoom.id,rooms,
      run:{...run,...partnerStats,timers:{...run.timers,broom:partnerStats.broom}},
      enemies:monsters.filter(near).map(m=>({...m,room:m.room.id})),gems:gems.filter(near),
      shots:shots.filter(near).map(({room,hits,...shot})=>shot),effects:effects.filter(near).slice(-55)});
  }

  function titleScreen() {
    leaveCrew();
    const buttons = [];
    if (run.coop) sessionStarted=false;
    if (sessionStarted) buttons.push(action('탐험 이어하기',resume));
    else {
      const data=savedRun();
      if (data && roles[data.role] && data.rooms?.length) buttons.push(action('저장된 탐험 이어하기',()=>restoreRun(data)));
    }
    buttons.push(action(sessionStarted ? '새 탐험 준비' : '탐험 준비',()=>{hardMode=false;selectRole();}),action('설정',()=>settingsScreen(titleScreen),true));
    buttons.push(action('비공개 협동',coopMenu,true));
    if (hardUnlocked) buttons.push(action('하드모드 탐험',()=>{hardMode=true;selectRole();}));
    dialog('title','OPERATION CLEAN SWEEP','쓱싹 대작전','달안개 마을의 마지막 야간 근무',buttons);
    const banner=document.createElement('canvas');
    banner.className='crew-banner';
    banner.width=260;banner.height=65;
    const brush=banner.getContext('2d');
    const sky=brush.createLinearGradient(0,0,0,55);
    sky.addColorStop(0,'#29283e');sky.addColorStop(1,'#936e73');
    brush.fillStyle=sky;brush.fillRect(0,0,260,65);
    brush.fillStyle='#efd1a4';brush.fillRect(195,7,8,8);
    brush.fillStyle='#393248';brush.fillRect(192,5,8,8);
    for(let i=0;i<42;i++){
      brush.fillStyle=i%3?'#c2a8a1':'#ebd7ae';
      brush.fillRect((i*79)%260,(i*17)%27,1,1);
    }
    for(let i=0;i<8;i++){
      const x=i*38-13,y=30+(i*7)%12;
      brush.fillStyle='#403648';brush.fillRect(x,y,31,28);
      brush.fillStyle='#594759';brush.fillRect(x-2,y-2,35,4);
      brush.fillStyle='#a47c6c';brush.fillRect(x+4,y+5,4,5);
    }
    brush.fillStyle='#504955';brush.fillRect(0,51,260,14);
    let x=101;
    for(const [id,member] of Object.entries(roles)){
      drawHero(brush,{x,y:55,role:id,scarf:member.color,facing:{x:1,y:0}},0);
      x+=27;
    }
    ui['dialog-label'].before(banner);
    ui['dialog-actions'].append(DuskLanguage.selector());
    const status=document.createElement('small');
    status.id='flight-status';
    status.setAttribute('role','status');
    DuskLanguage.bind(status,'text',offlineStatus);
    ui['dialog-actions'].append(status);
  }
  function showChapter(page) {
    const data=roles[role];
    const finish=()=>{resume();announce(data.start,5);};
    dialog('story',data.chapter,data.name,data.story[page],[
      action(page ? '출동' : '다음',page ? finish : ()=>showChapter(1)),
      action('건너뛰기',finish,true)
    ]);
    const panel=document.createElement('canvas');
    panel.width=224;panel.height=58;panel.className='chapter-art';
    ui['dialog-detail'].before(panel);
    paintChapter(panel,page);
  }

  function paintChapter(panel,page) {
    const brush=panel.getContext('2d');
    const color=roles[role].color;
    brush.fillStyle='#241f34';brush.fillRect(0,0,224,58);
    for(let i=0;i<8;i++){
      const y=11+(i*13)%17;
      brush.fillStyle=i%2?'#48374d':'#393749';brush.fillRect(i*31,y,27,45);
      brush.fillStyle='#cf9d74';brush.fillRect(i*31+6,y+6,3,4);
    }
    brush.fillStyle='#5a535e';brush.fillRect(0,46,224,12);
    const x=page?83:65;
    drawHero(brush,{x,y:47,role,scarf:color,facing:{x:1,y:0}},0);
    drawMonster(brush,{x:page?150:178,y:47,type:0,id:2,phase:0},0);
    if(page){
      brush.fillStyle=color;
      for(let i=0;i<16;i++){
        const y=role==='keeper'?39:role==='sweeper'?49:39+Math.sin(i)*6;
        brush.fillRect(x+8+i*4,y,role==='alchemist'?2:4,2);
      }
    }
  }

  function selectRole() {
    const cards = Object.entries(roles).map(([key,data])=>{
      const button = action('',()=>{
        if(crewSide==='guest'){
          guestRole=key;
          SweepRoom.send({kind:'join',role:key});
          dialog('lobby','2P',data.name,'방장이 캐릭터를 선택하고 있습니다.',[action('방 나가기',titleScreen,true)]);
          return;
        }
        role = key;
        sessionStarted = true;
        unlockAudio();
        newRun(undefined,false,startArea);
        checkpoint();
        showChapter(0);
      });
      button.className = 'role-card';
      const portrait = document.createElement('canvas');
      portrait.width = 36;
      portrait.height = 32;
      drawHero(portrait.getContext('2d'),{x:18,y:27,facing:{x:1,y:0},role:key,scarf:data.color},0);
      const name = document.createElement('b');
      DuskLanguage.bind(name, 'text', data.name);
      const desc = document.createElement('small');
      DuskLanguage.bind(desc, 'text', data.start);
      button.append(portrait,name,desc);
      return button;
    });
    dialog('roles','청소반 명부','캐릭터 선택',hardMode ? '하드모드 · 증원과 추격이 빨라지고 발밑에 오염이 솟습니다. 세 방마다 체력을 회복합니다.' : sessionStarted ? '선택하면 진행 중인 탐험을 끝내고 새 던전에서 시작합니다.' : '청소부를 선택하면 탐험이 시작됩니다.',[...cards,action('뒤로',titleScreen,true)]);
    if(crewSide!=='guest') {
      const label=document.createElement('label');
      label.className='area-select';
      const select=document.createElement('select');
      DuskDungeon.sites.forEach((site,index)=>select.add(new Option(DuskLanguage.translate(site.name),index)));
      select.value=String(startArea);
      select.onchange=()=>{startArea=Number(select.value);};
      label.append(DuskLanguage.translate('시작 장소'),select);
      ui['dialog-actions'].prepend(label);
    }
  }
  function settingsScreen(back) {
    const groups = [
      ['공격 방식',[['auto','기본 공격 자동 조준·연사']]],
      ['소리',[['sound','게임 소리'],['music','배경 음악'],['volume','전체 음량',0,100]]],
      ['화면과 효과',[['zoom','화면 배율',75,130],['map','미니맵'],['shake','화면 흔들림'],['particles','입자 효과 밀도',0,100],['damage','피해 숫자']]],
      ['터치 조작',[['left','오른손 이동 스틱'],['sensitivity','스틱 감도',60,160],['opacity','조작 버튼 불투명도',35,100]]]
    ];
    dialog('settings','환경 설정','설정','변경 사항은 이 기기에 자동 저장됩니다.',[action('완료',back)]);
    const form = document.createElement('div');
    form.className = 'settings-grid';
    for (const [heading,items] of groups) {
      const group = document.createElement('fieldset');
      const legend = document.createElement('legend');
      DuskLanguage.bind(legend, 'text', heading);
      group.append(legend);
      for (const [key,name,min,max] of items) {
        const label = document.createElement('label');
        const input = document.createElement('input');
        const value = document.createElement('output');
        input.type = min === undefined ? 'checkbox' : 'range';
        if (input.type === 'checkbox') input.checked = settings[key];
        else {
          input.min=min; input.max=max; input.step=5; input.value=settings[key];
          value.textContent=settings[key]+'%';
        }
        input.oninput=()=>{
          settings[key]=input.type==='checkbox' ? input.checked : Number(input.value);
          if (input.type==='range') value.textContent=settings[key]+'%';
          applySettings();
          if (key==='sound' || key==='volume') unlockAudio().then(()=>tone(440,630,.08));
        };
        const caption = document.createElement('span');
        DuskLanguage.bind(caption, 'text', name);
        label.append(caption,input,value);
        group.append(label);
      }
      form.append(group);
    }
    ui['dialog-actions'].prepend(DuskLanguage.selector(), form);
  }

  let installPrompt;
  function installed() {
    return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  }
  addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPrompt = event;
    if (mode === 'paused') showPauseMenu();
  });
  addEventListener('appinstalled', () => {
    installPrompt = null;
    if (mode === 'paused') showPauseMenu();
  });
  function showPauseMenu() {
    if(crewSide==='guest') {
      dialog('paused','2P','협동 진행 중','방장은 계속 플레이합니다.',[action('계속하기',resume),action('방 나가기',titleScreen,true)]);
      return;
    }
    const buttons = [action('계속하기', resume), action('내 빌드',()=>buildBook(showPauseMenu),true), action('설정',()=>settingsScreen(showPauseMenu),true), action('타이틀로',titleScreen,true)];
    if(document.fullscreenEnabled && matchMedia('(pointer:coarse) and (max-width:600px)').matches)
      buttons.push(action('전체 화면',()=>ui.fullscreen.click(),true));
    let detail = '도구를 내려놓고 잠시 쉬어 갑니다.';
    if (!installed() && installPrompt) {
      buttons.push(action('홈 화면에 설치', async () => {
        const prompt = installPrompt;
        installPrompt = null;
        if (prompt) await prompt.prompt();
        if (mode === 'paused') showPauseMenu();
      }, true));
    } else if (!installed() && location.protocol === 'https:' &&
      (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))) {
      detail = '홈 화면에 설치하려면 Safari의 공유 메뉴에서 ‘홈 화면에 추가’를 선택하세요.';
    }
    dialog('paused', 'PAUSE', '일시 정지', detail, buttons);
  }

  function togglePause() {
    if (mode === 'paused' || mode === 'combat') resume();
    else if (mode === 'playing') {
      showPauseMenu();
    }
  }

  const signatureEvents = {sweeper:'적 미끄러짐', alchemist:'카운터 적중', keeper:'물줄기 세 번째 분사'};
  const triggers = {
    broom:'주 무기 적중', dash:'회피 시작', gem:'경험치 수거', kill:'몬스터 처치',
    blast:'아군 폭발', ally:'동료 공격 적중', spray:'분무기 적중'
  };
  const formulas = {
    nova:['충격파','주변 적 전체에 피해를 줍니다.',3,'#ffcc80'],
    frost:['서릿가루','주변 적에게 피해를 주고 이동 속도를 55% 낮춥니다.',4,'#a8e8ff'],
    arc:['연쇄 번개','가까운 적부터 최대 네 마리 사이를 건너뜁니다.',3.6,'#cfacff'],
    darts:['팔방 분사','여덟 방향으로 관통하는 물방울을 발사합니다.',4,'#90e0d2'],
    lure:['소용돌이','벽 너머를 제외한 적과 경험치 결정을 발동 지점으로 당깁니다.',3.2,'#b1eed2'],
    mine:['시한 정화탄','잠시 뒤 폭발해 피해를 주고 주변 오염 통을 점화합니다.',4.6,'#ffa57d'],
    drain:['생기 환원','주변 적에게 피해를 줍니다. 한 마리라도 맞히면 체력 1을 회복합니다.',9,'#f4acbd']
  };
  const styles = { wide:'광역형', fast:'속사형', heavy:'고출력형' };
  const modules = [
    {key:'coil',label:'증폭 코일',desc:'두 슬롯의 조합 피해 +1',icon:weaponData.ring.icon,max:3},
    {key:'lens',label:'확장 렌즈',desc:'두 슬롯의 조합 반경과 탄 비행거리 +15%',icon:weaponData.spray.icon,max:3},
    {key:'relay',label:'순환 계전기',desc:'두 슬롯의 조합 재사용 시간 10% 단축',icon:weaponData.soap.icon,max:3}
  ];
  function circuit(trigger,formula,style) {
    return {trigger,formula,style,ready:0,count:0};
  }
  function specs(slot) {
    const {style,formula} = slot;
    return {
      power: (formula === 'mine' ? 1 : 0) + (style === 'heavy' ? 4 : style === 'fast' ? 1 : 2) + (run.bonus.coil ?? 0),
      radius: Math.round((style === 'wide' ? 72 : 48) * (1 + .15*(run.bonus.lens ?? 0))),
      delay: formulas[formula][2] * (style === 'heavy' ? 1.45 : style === 'fast' ? .55 : 1) * .9**(run.bonus.relay ?? 0)
    };
  }
  function circuitEvent(trigger,point,sourceSlot=-1) {
    // Effects may feed a later slot, but never retrigger themselves or an earlier slot.
    for (let i=sourceSlot+1;i<run.circuits.length;i++) {
      const slot=run.circuits[i];
      if (slot.trigger !== trigger || slot.ready > run.time) continue;
      const {power,radius,delay} = specs(slot);
      slot.ready = run.time + delay;
      slot.count++;
      const color = formulas[slot.formula][3];
      effects.push({kind:'ring',x:point.x,y:point.y-4,radius,life:.26,full:.26,color});
      const targets = hostiles().filter(m=>distance(point,m)<=radius && clearLine(point,m));
      switch (slot.formula) {
        case 'mine':
          arm(point,radius,.48,power,i,'정화탄');
          break;
        case 'darts':
          for (let ray=0;ray<8;ray++) {
            const a=ray*Math.PI/4;
            shots.push({x:point.x,y:point.y,vx:Math.cos(a)*145,vy:Math.sin(a)*145,life:radius/145,
              strength:power,friendly:true,sourceSlot:i,hits:new Set()});
          }
          break;
        case 'arc': {
          const struck = new Set();
          let from = point;
          for (let hop=0;hop<4;hop++) {
            const next=nearest(from,hostiles().filter(m=>!struck.has(m) && clearLine(from,m)),radius);
            if (!next) break;
            effects.push({kind:'bolt',x:from.x,y:from.y-6,toX:next.x,toY:next.y-6,color,life:.2});
            damageMonster(next,power,from,true,i,formulas[slot.formula][0]);
            struck.add(next);
            from=next;
          }
          break;
        }
        default:
          for (const m of targets) {
            if (slot.formula==='frost') m.chilledUntil=run.time+1.5+power*.25;
            if (slot.formula==='lure') {
              const dir=toward(m,point);
              const steps = Math.min(8,Math.floor(distance(m,point)/4));
              for(let i=0;i<steps;i++) move(m,dir.x*4,dir.y*4,3);
            }
            damageMonster(m,power,point,true,i,formulas[slot.formula][0]);
          }
          if (slot.formula==='drain' && targets.length) hero.hp=Math.min(hero.max,hero.hp+1);
          if (slot.formula==='lure') {
            for (const gem of gems) if(distance(point,gem)<=radius && clearLine(point,gem)) {
              gem.x=point.x; gem.y=point.y; gem.magnetized=true;
            }
          }
      }
    }
  }

  function buildBook(back=resume) {
    dialog('build','청소 장비','조합 작업실','발동 조건, 효과, 개조 방식을 선택하세요. 첫 슬롯의 폭발·처치로 두 번째 슬롯을 연쇄 발동할 수 있습니다.',[action('완료',back)]);
    const book=document.createElement('div');
    book.className='build-book';
    for(const [i,slot] of run.circuits.entries()) {
      const field=document.createElement('fieldset');
      const legend=document.createElement('legend');
      DuskLanguage.bind(legend, 'text', '조합 슬롯 '+(i+1));
      field.append(legend);
      const preview=document.createElement('p');
      const refresh=()=>{
        const stats=specs(slot);
        const prerequisite = {spray:'분무기 탄환이 필요합니다. ', ally:'임시 동료가 필요합니다. ', blast:'오염 통 또는 앞 슬롯의 정화탄 폭발로 발동합니다. '}[slot.trigger] ?? '';
        DuskLanguage.bind(preview, 'text', prerequisite + formulas[slot.formula][1]+' 피해 '+stats.power+' · 반경 '+stats.radius+' · 재사용 '+stats.delay.toFixed(1)+'초 · 발동 '+slot.count+'회');
      };
      for(const [key,label,items] of [['trigger','조건',{...triggers,special:signatureEvents[role]}],['formula','효과',formulas],['style','개조',styles]]) {
        const row=document.createElement('label');
        DuskLanguage.bind(row, 'text', label);
        const select=document.createElement('select');
        for(const [value,text] of Object.entries(items)) select.add(new Option(DuskLanguage.translate(Array.isArray(text)?text[0]:text),value));
        select.value=slot[key];
        select.onchange=()=>{slot[key]=select.value;refresh();};
        row.append(select);
        field.append(row);
      }
      refresh();
      field.append(preview);
      book.append(field);
    }
    const inventory=document.createElement('p');
    const owned=[...Object.entries(weaponData).map(([key,data])=>[data.label,run.weapons[key]]),
      ...[...utility,...modules].map(data=>[data.label,run.bonus[data.key]]),
      ...roles[role].paths.map(([name],i)=>[name,run.bonus[role+i]])];
    DuskLanguage.bind(inventory, 'text', (run.level<4?'Lv.4에서 두 번째 슬롯 개방 · ':'')+owned.filter(([,lv])=>lv).map(([name,lv])=>name+' '+lv).join(' · '));
    book.append(inventory);
    for (const key of benchParts[role].filter(key=>run.mods[key])) {
      const line=document.createElement('p');
      DuskLanguage.bind(line,'text',parts[key].name+' Lv.'+run.mods[key]+' · '+parts[key].stat+' '+partReading(key,run.mods[key]));
      book.append(line);
    }
    const bestiary=document.createElement('details');
    const heading=document.createElement('summary');
    heading.textContent=DuskLanguage.translate('새 몬스터 도감 · 12종');
    bestiary.append(heading);
    const entries=[
      '별먼지 · 사방으로 탄환 8개 발사','바늘눈 · 빠른 저격탄','부채나방 · 부채꼴 다섯 발','풍차령 · 십자 방향 사격',
      '돌진뿔 · 긴 돌진','철갑통 · 두 배 체력, 느린 이동','먼지쥐 · 빠른 추격','그림자 · 가속과 감속 반복',
      '쌍심지 · 처치 시 양옆 폭발','흡혈솜 · 타격 시 체력 회복','눈서리 · 처치 시 빙판 생성','북지기 · 주변 적 가속'
    ];
    variants.forEach(([breed,type,crest],id)=>{
      const row=document.createElement('div');
      const icon=document.createElement('canvas');
      icon.width=44;icon.height=30;
      drawMonster(icon.getContext('2d'),{x:22,y:27,id,type,breed,crest,crestId:id,hp:1,maxHp:1},0);
      row.append(icon,DuskLanguage.translate(entries[id]));
      bestiary.append(row);
    });
    book.append(bestiary);
    const guide=document.createElement('details');
    const title=document.createElement('summary');
    title.textContent=DuskLanguage.translate('시너지 도감 · 카드 연계는 8초 이내');
    guide.append(title);
    for (const [name,a,b,effect] of recipes) {
      const line=document.createElement('p');
      const names=[a,b].map(key=>utility.find(item=>item.key===key)?.label || key);
      line.textContent=DuskLanguage.translate(name+' · '+names.join(' + ')+' → '+effect);
      if (synergy(name)) line.style.color='#a9ffba';
      guide.append(line);
    }
    book.append(guide);
    ui['dialog-actions'].prepend(book);
  }

  function levelUp() {
    checkpoint();
    run.xp -= run.need;
    run.level++;
    if (run.level === 50 || run.level === 100) {
      run.bossLevel = run.level;
      spawnBatch(currentRoom, run.level);
    }
    if(run.level===4) run.circuits.push(circuit('dash','frost','fast'));
    run.need = Math.floor(6 + run.level * 2.7);
    const tools = Object.entries(weaponData).filter(([key]) => (run.weapons[key] ?? 0) < 5)
      .map(([key, data]) => ({ ...data, key, weapon: true }));
    const passives = [...utility,...modules].filter(({ key, max }) => (run.bonus[key] ?? 0) < max);
    const available = [...tools, ...passives];
    const unowned = tools.filter(({ key }) => !run.weapons[key]);
    const specialty = roles[role].paths.map(([label,desc],i)=>({
      key:role+i, label, desc, icon:weaponData[roles[role].icon].icon
    })).filter(item=>(run.bonus[item.key] ?? 0)<4);
    const options = specialty.length ? [specialty[Math.floor(Math.random()*specialty.length)]] : [];
    // On milestone levels, offer both branches so the player can deliberately specialize.
    if (run.level % 3 === 0 && specialty.length >= 2) options.push(specialty.find(item=>item!==options[0]));
    if (unowned.length) options.push(unowned[Math.floor(Math.random() * unowned.length)]);
    const habits=utility.filter(v=>v.habit && !run.bonus[v.key]);
    if(run.level%2===0 && habits.length)options.push(habits[Math.floor(Math.random()*habits.length)]);
    const gear=passives.filter(item=>item.supply);
    if (gear.length && run.level%2===1) {
      const pairs=gear.filter(item=>recipes.some(([,a,b])=>
        (a===item.key && run.bonus[b]) || (b===item.key && run.bonus[a])));
      const pool=pairs.length && Math.random()<.55 ? pairs : gear;
      options.push(pool[Math.floor(Math.random()*pool.length)]);
    }
    if(partner && partner.role!==role) {
      const paths=roles[partner.role].paths.map(([label,desc],index)=>({
        key:partner.role+index,label:'2P · '+label,desc,icon:weaponData[roles[partner.role].icon].icon
      })).filter(item=>(run.bonus[item.key]??0)<4);
      if(paths.length) options.push(paths[Math.floor(Math.random()*paths.length)]);
    }
    const upgrades=modules.filter(item=>(run.bonus[item.key]??0)<item.max);
    if(upgrades.length) options.push(upgrades[Math.floor(Math.random()*upgrades.length)]);
    while (options.length < 4 && available.some(item => !options.includes(item))) {
      const pool = available.filter(item => !options.includes(item));
      options.push(pool[Math.floor(Math.random() * pool.length)]);
    }
    if (options.length === 0) {
      hero.hp = Math.min(hero.max, hero.hp + 1);
      return;
    }
    tone(540, 720, .15);
    tone(740, 1000, .18, 'triangle', .12);
    dialog('upgrade', 'LEVEL ' + run.level, '청소 도구를 강화하세요', run.level===4 ? '두 번째 조합 슬롯 개방! 장비 칸에서 두 조합을 편집하세요.' : '하나를 선택하면 탐험을 이어갑니다.', options.map(option => {
      const button = document.createElement('button');
      const holder = option.weapon ? run.weapons : run.bonus;
      const next = (holder[option.key] ?? 0) + 1;
      button.type = 'button';
      button.className = 'choice';
      button.innerHTML = svg(option.icon) + '<b>' + DuskLanguage.translate(option.label) + ' Lv.' + next + '</b><small>' + DuskLanguage.translate(option.desc) + '</small>';
      button.onclick = () => {
        holder[option.key] = next;
        notifySynergy(option.key);
        if (option.key === 'heal') {
          hero.max++;
          hero.hp++;
        }
        updateHud();
        resume();
        checkpoint();
      };
      return button;
    }));
  }

  function burst(x, y, color, amount, speed) {
    for (let i = 0; i < Math.round(amount * settings.particles / 100); i++) {
      const angle = Math.random() * Math.PI * 2;
      const pace = speed * (.25 + Math.random() * .75);
      effects.push({ kind: 'pixel', x, y, vx: Math.cos(angle) * pace, vy: Math.sin(angle) * pace, color, life: .16 + Math.random() * .43, size: Math.random() < .28 ? 3 : 2 });
    }
  }

  function nearest(origin, pool, range = Infinity) {
    let hit = null;
    for (const m of pool) {
      const d = distance(origin, m);
      if (d >= range) continue;
      hit = m;
      range = d;
    }
    return hit;
  }

  function hostiles() {
    return monsters.filter(m => m.hp > 0 && !m.friendly && m.fear <= 0);
  }

  function showFear(origin) {
    if (run.streak < 4 || run.allies >= 2) return;
    if (monsters.filter(m => m.hp > 0 && m.fear > 0).length + run.allies >= 2) return;
    const candidates = hostiles().filter(m => !m.warden && m.room === origin.room && distance(origin, m) < 115);
    if (candidates.length < 2) return;
    if (Math.random() > .48 && run.mercy < 3) {
      run.mercy++;
      return;
    }
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    chosen.fear = .93;
    chosen.windup = chosen.rush = 0;
    run.mercy = 0;
    burst(chosen.x, chosen.y - 16, '#ffe7aa', 12, 34);
    announce('화들짝! 몬스터가 겁에 질렸습니다', 1.5);
    tone(480, 750, .12, 'square');
  }

  function updateRoomClean(room) {
    if (room.state === 'clean' || room.resolved < room.total) return;
    room.state = 'clean';
    run.clean++;
    if (run.bonus.clock) for(const slot of run.circuits) slot.ready=0;
    if (synergy('수거 수당')) run.xp+=6;
    if (run.bonus.basket) {
      for (const gem of gems) {
        if (dungeon.grid[cellAt(gem.x,gem.y)] === room.id) {
          collectXp(gem.value);
          gem.value = 0;
        }
      }
    }
    for (const ally of monsters) {
      if (!ally.friendly || ally.hp <= 0 || ally.room !== room) continue;
      ally.hp = 0;
      run.allies--;
      burst(ally.x, ally.y - 8, '#a1e8bd', 18, 59);
    }
    for (const core of room.cores) burst(core.x, core.y, '#bbefab', 20, 68);
    for (const shot of shots) {
      if (shot.room === room) shot.life = 0;
    }
    const heal=(!hardMode || run.clean%3===0) && !run.bonus.spotless;
    if(heal) hero.hp=Math.min(hero.max,hero.hp+1);
    tone(392, 494, .17);
    tone(587, 785, .26, 'triangle', .11);
    announce(run.clean === dungeon.rooms.length ? '모든 방 정화 완료' : room.theme.name + (heal?' 정화 완료 · 체력 +1':' 정화 완료'), 4);
  }

  function placeGem(m) {
    gems.push({ x: m.x, y: m.y, value: m.warden ? 12 : m.spore ? 3 : m.type === 2 ? 2 : 1, magnetized: false });
  }

  // Both hazards and player-triggered charges use the same telegraph and blast radius.
  function arm(point, radius, delay, damage, sourceSlot=-1, source='기폭제') {
    run.charges.push({x:point.x, y:point.y, radius, delay, damage, sourceSlot,source});
  }

  function updateCharges(dt) {
    const pending = run.charges;
    run.charges = [];
    for (const c of pending) {
      c.delay -= dt;
      if (c.delay > 0) {
        run.charges.push(c);
        continue;
      }
      const color = c.damage ? '#ffb359' : '#ec88b9';
      effects.push({kind:'blast', x:c.x, y:c.y, radius:c.radius, color, full:.65, life:.65});
      burst(c.x,c.y-5,color,24,95);
      if (distance(hero,c) < 190) {
        run.shake = Math.max(run.shake,.17);
        tone(130,35,.21,'sawtooth');
      }
      if (!c.damage) {
        if (distance(hero,c) <= c.radius && clearLine(c,hero)) damageHero();
        else if(partner && distance(partner,c)<=c.radius && clearLine(c,partner)) withPartner(damageHero);
        continue;
      }
      circuitEvent('blast',c,c.sourceSlot);
      for (const m of hostiles()) {
        if (distance(m,c) > c.radius || !clearLine(c,m)) continue;
          damageMonster(m,c.damage+(run.bonus.match?2:0),c,true,c.sourceSlot,c.source);
          if (m.hp === 0 && run.blastKills < 3) {
            run.blastKills++;
            if (run.blastKills === 3) {
              run.xp += 10;
              announce('폭파 의뢰 완료 · 경험치 +10', 4);
            }
          }
      }
      for (const room of dungeon.rooms) {
        for (const keg of room.casks) {
          if (!keg.used && distance(keg,c) <= c.radius && clearLine(c,keg)) ignite(keg);
        }
      }
    }
  }

  function ignite(keg) {
    keg.used = true;
    arm(keg,56,.24,5,-1,'오염 통');
    burst(keg.x,keg.y-8,'#ffe3a1',8,36);
  }

  function damageMonster(m, amount, origin, player = true, sourceSlot = -1, source = '빗질') {
    if (m.hp <= 0 || m.friendly || m.fear > 0) return;
    if (m.shell && source!=='새벽의 종' && source!=='모래바람') {
      m.shell=false;
      m.specialTimer=5;
      burst(m.x,m.y-8,'#bde1eb',12,54);
      effects.push({kind:'ring',x:m.x,y:m.y-6,radius:15,full:.3,life:.3,color:'#bde1eb'});
      return;
    }
    if (crewSide==='host' && SweepRoom.connected() && player) {
      const hitBy=actingGuest?'guest':'host';
      if(m.hitBy && m.hitBy!==hitBy && run.time-m.teamHitAt<=2){
        run.teamwork=Math.min(5,run.teamwork+1);
        burst(m.x,m.y-10,'#a9efe1',8,30);
      }
      m.hitBy=hitBy;m.teamHitAt=run.time;
      amount+=Math.floor(run.teamwork/2);
    }
    const lostHp = Math.min(m.hp,amount);
    m.hp -= lostHp;
    m.flash = .15;
    effects.push({kind:'impact', x:m.x, y:m.y-7, angle:Math.atan2(m.y-origin.y,m.x-origin.x), full:.18, life:.18});
    if (distance(hero,m) < 100) tone(m.hp ? 210 : 145,65,.055,'triangle');
    m.rush = m.windup = 0;
    m.cooldown = Math.max(m.cooldown, .29);
    m.recoil = .14;
    m.aim = toward(origin, m);
    burst(m.x, m.y - 7, m.hp ? '#e798b7' : '#dc91ba', m.hp ? 5 : 12, m.hp ? 36 : 61);
    if (settings.damage) {
      const lane = (m.hitCounter ?? 0) % 3;
      m.hitCounter = lane + 1;
      effects.push({ kind:'text', x:m.x+(lane-1)*7, y:m.y-15-lane*8, text:source+' −'+lostHp,
        color:sourceSlot>=0 ? '#ccaeff' : !player ? '#a6efc2' : source==='빗질' ? '#ffe4b0' : '#abe5ff', life:.65 });
    }
    if (m.hp > 0) return;
    if (player) {
      run.streak++;
      showFear(m);
    }
    run.kills++;
    if (run.bonus.pouch && run.kills%8===0) run.xp+=3;
    if (run.bonus.jar && run.kills%12===0) run.shield=true;
    if (run.bonus.flint && run.kills % 5 === 0) arm(m,synergy('폭죽 행진')?68:34,.45,3,-1,'불꽃 부싯돌');
    if(m.breed==='frost') run.slicks.push({x:m.x,y:m.y,radius:35,until:run.time+6});
    if(m.breed==='fuse') for(const dx of [-20,20]) arm({x:m.x+dx,y:m.y},19,1.2,0);
    if (m.breed === 'lantern') {
      ripple(m,'#ffc275',25);
      arm(m,25,1.1,0);
    }
    if (role === 'sweeper' && ++run.polishKills >= 6-talent(2)) {
      run.polishKills = 0;
      run.slicks.push({x:m.x, y:m.y, radius:24+5*talent(1), until:run.time+partValue('wax')});
      burst(m.x,m.y,'#acf5e1',15,40);
    }
    if (++run.cardKills >= cardInterval()) {
      run.cardKills = 0;
      drawRewardCard();
    }
    if (m.bossLevel) {
      run.bossLevel = 0;
      if (m.bossLevel === 100) {
        hardUnlocked = true;
        try { localStorage.setItem('dusk-hard','1'); } catch {}
        sessionStarted = false;
        forgetRun();
        dialog('victory','LV.100','자정의 종지기 정화 완료','하드모드가 열렸습니다.',[action('제목 화면',titleScreen)]);
      } else announce('황혼의 종지기 정화 완료', 5);
    } else m.room.resolved++;
    placeGem(m);
    updateRoomClean(m.room);
    if(source!=='새벽의 종') circuitEvent('kill',m,sourceSlot);
  }

  function recruit(m) {
    m.friendly = true;
    run.allies++;
    m.cooldown = .15;
    m.room.resolved++;
    placeGem(m);
    burst(m.x, m.y - 8, '#b0f9c9', 19, 52);
    announce('임시 동료 합류 · 이 구역의 정화를 돕습니다');
    tone(490, 660, .11);
    tone(670, 940, .17, 'triangle', .1);
    updateRoomClean(m.room);
  }

  function damageHero() {
    if (hero.dash > 0 || hero.invulnerable > 0 || mode !== 'playing') return;
    if (run.shield) {
      run.shield = false;
      hero.invulnerable = hardMode ? .62 : .95;
      burst(hero.x, hero.y-8, '#9debd9', 20, 57);
      announce('샘물 부적이 피해를 막았습니다');
      return;
    }
    hero.hp = Math.max(0, hero.hp - (1 + Math.floor((run.level - 1) / 25) + Number(hardMode)));
    hero.invulnerable = hardMode ? .62 : .95;
    if (run.bonus.pad) hero.invulnerable+=.5;
    if (run.bonus.thorn) arm(hero,42,.15,synergy('반사 갑옷')?10:4,-1,'가시 장갑');
    run.streak = run.mercy = 0;
    run.teamwork=Math.max(0,run.teamwork-1);
    run.shake = .25;
    burst(hero.x, hero.y - 7, '#f3819f', 14, 57);
    tone(135, 68, .24, 'sawtooth');
    if (hero.hp > 0) return;
    updateHud();
    forgetRun();
    dialog('lost', 'RUN ENDED', '마을에 밤이 남았습니다', '정화 ' + run.clean + ' / ' + dungeon.rooms.length + ' · 처치 ' + run.kills, [
      action('캐릭터 다시 선택', () => {sessionStarted=false;selectRole();}), action('같은 던전 다시 도전', () => newRun(dungeon.seed, false, dungeon.regionIndex,dungeon.legacy), true)
    ]);
  }

  const talent = index => run.bonus[role+index] || 0;
  function weaponReach() {
    const bonus = role === 'keeper' ? 14 : role === 'sweeper' ? 12 : 0;
    return roles[role].reach + (run.bonus.tape?16:0) + bonus * talent(0) + 3 * run.weapons.broom;
  }
  const soapInterval = .55;
  function attackInterval(base) {
    return base * .88 ** (run.bonus.haste ?? 0);
  }
  function cooldown(key, duration) {
    run.timers[key] = attackInterval(duration);
  }

  function sweep(origin, aim, color, radius) {
    effects.push({ kind: 'sweep', x: origin.x, y: origin.y - 6, life: .24, full: .24,
      angle: Math.atan2(aim.y, aim.x), radius, color });
  }

  function orbit(index) {
    const count = 1 + (run.weapons.soap ?? 0);
    const angle = run.time * 2.9 + index * Math.PI * 2 / count;
    const radius = 28 + (run.weapons.soap ?? 0) * 4;
    return { x: hero.x + Math.cos(angle) * radius, y: hero.y + Math.sin(angle) * radius };
  }

  function swingBroom(aim = hero.facing) {
    if(crewSide==='guest'){guestAim=aim;return;}
    if (mode !== 'playing' || (run.timers.broom ?? 0) > 0) return;
    const broom = run.weapons.broom;
    if (run.repairUntil > run.time) return;
    const hose = role === 'keeper';
    if (hose && run.swings > 0 && run.safeJets===0 && Math.random() < .06-.01*talent(1)) {
      run.repairUntil = run.time + 1.45-.22*talent(2);
      run.timers.broom = run.repairUntil-run.time;
      run.safeJets = partValue('sleeve');
      hero.stroke = null;
      announce('호스 수리',run.timers.broom);
      tone(150,57,.14,'square');
      return;
    }
    if (hose && run.safeJets>0) run.safeJets--;
    let reach = weaponReach();
    for (let step=3;step<=reach;step+=3) {
      if (!feetFree(hero.x+aim.x*step,hero.y+aim.y*step,0)) {reach=step-3;break;}
    }
    const halfWidth = role === 'alchemist' ? 11 : hose ? partValue('fan')/2 : 7;
    const hit = point => {
      const dx=point.x-hero.x, dy=point.y-hero.y;
      const forward=dx*aim.x+dy*aim.y;
      return forward>=-2 && forward<=reach && Math.abs(dx*aim.y-dy*aim.x)<=halfWidth && clearLine(hero,point);
    };
    hero.facing = aim;
    const end = {x:hero.x+aim.x*reach,y:hero.y+aim.y*reach};
    hero.stroke = {
      start:run.time, duration:Math.min(attackInterval(roles[role].interval), hose ? .19 : .34),
      dx:aim.x, dy:aim.y, reach, jetWidth:hose ? halfWidth*2 : 0
    };
    if (hose) washStripe(hero,end);
    cooldown('broom',roles[role].interval);
    run.swings++;
    if (run.bonus.foam && run.swings%(synergy('비눗방울')?2:4)===0)
      run.slicks.push({x:hero.x,y:hero.y,radius:22,until:run.time+5});
    for (const room of dungeon.rooms) {
      for (const keg of room.casks) {
        if (!keg.used && hit(keg)) ignite(keg);
      }
    }

    if (hose) tone(610,310,.075,'triangle');
    else if (role==='sweeper') tone(340,130,.13);
    else tone(235,94,.08,'square');
    for (const m of hostiles()) {
      if (!hit(m) || m.hp<=0 || m.fear>0) continue;
      const counter = role==='alchemist' && (m.windup>0 || m.rush>0);
      let damage=broom;
      if (run.bonus.ice && m.chilledUntil>run.time) damage+=2;
      if (run.bonus.prismLens && run.swings%5===0) damage+=4;
      if (run.powerUntil>run.time) damage+=4;
      if(run.bonus.spotless && hero.hp===hero.max)damage+=2;
      if(run.bonus.collector)damage+=Math.min(3,run.hand.length);
      if(run.bonus.rushwork && run.time<run.dashBoostUntil)damage+=3;
      if(run.bonus.counting)damage=Math.max(1,damage+(run.swings%3===0?4:-1));
      if (counter) damage+=1+talent(0);
      if (role==='sweeper' && m.slipUntil>run.time) damage+=partValue('edge');
      if (hose && run.swings%3===0) damage+=partValue('pump');
      damageMonster(m,damage,hero,true,-1,counter?'카운터':roles[role].weapon);
      if (counter) {
        run.timers.broom=attackInterval(roles[role].interval)*(1-partValue('spring')/100);
        if (Math.random()<.18+.04*talent(1)) sandstorm(m);
        circuitEvent('special',m);
      }
      circuitEvent('broom',m);
    }
    if (hose && run.swings%3===0) circuitEvent('special',end);
  }

  function washStripe(start,end) {
    for (const room of dungeon.rooms) for (const core of room.cores) {
      if (Math.abs(core.x-start.x)>weaponReach()+69 || Math.abs(core.y-start.y)>weaponReach()+44) continue;
      const brush=core.sprite.getContext('2d');
      brush.save();
      brush.scale(core.sprite.width/138,core.sprite.height/88);
      brush.translate(69-core.x,44-core.y);
      brush.globalCompositeOperation='destination-out';
      brush.lineWidth=partValue('fan');
      brush.lineCap='round';
      brush.beginPath();brush.moveTo(start.x,start.y);brush.lineTo(end.x,end.y);brush.stroke();
      brush.restore();
    }
  }

  function sandstorm(center) {
    const radius=partValue('sieve');
    const victims=hostiles().filter(m=>!m.bossLevel && !m.warden && distance(center,m)<=radius && clearLine(center,m))
      .sort((a,b)=>distance(center,a)-distance(center,b)).slice(0,Math.random()<1-partValue('gust')/100 ? 2 : 3);
    effects.push({kind:'gust',x:center.x,y:center.y,radius:32,life:.6,full:.6});
    tone(340,65,.28,'sawtooth');
    for (const m of victims) {
      if (m.hp<=0 || m.friendly) continue;
      m.fear=0;
      effects.push({kind:'gust',x:m.x,y:m.y,radius:17,life:.48,full:.48});
      damageMonster(m,m.hp,center,true,-1,'모래바람');
    }
  }

  function updateWeapons(dt) {
    for (const key of Object.keys(run.weapons)) run.timers[key] = (run.timers[key] ?? 0) - dt;
    if (run.timers.broom <= 0) {
      if (heldAttack) swingHeld();
      else if (settings.auto) {
        const reach = weaponReach();
        const target = nearest(hero,hostiles().filter(m=>clearLine(hero,m)),reach);
        if (target) swingBroom(toward(hero,target));
      }
    }
    const spray = run.weapons.spray;
    const ring = run.weapons.ring;
    const soap = run.weapons.soap;
    if (!spray && !ring && !soap) return;
    const visible = hostiles().filter(m => distance(hero, m) <= 170 && clearLine(hero, m));
    if (spray && run.timers.spray <= 0) {
      const enemy = nearest(hero, visible.filter(m => m.hp > 0 && m.fear <= 0), 150);
      if (enemy) {
        const aim = toward(hero, enemy);
        for (let i = 0; i < (spray >= 3 ? 3 : 1); i++) {
          const angle = Math.atan2(aim.y, aim.x) + (i ? (i === 1 ? -.17 : .17) : 0);
          shots.push({ x: hero.x, y: hero.y, vx: Math.cos(angle) * 186, vy: Math.sin(angle) * 186,
            life: .85, strength: spray, friendly: true, hits: new Set() });
        }
        cooldown('spray', 1.12);
      }
    }
    const radius = 50 + ring * 9;
    if (ring && run.timers.ring <= 0 && visible.some(m => m.hp > 0 && distance(hero, m) <= radius)) {
      effects.push({ kind: 'ring', x: hero.x, y: hero.y - 4, radius, life: .38, full: .38, color: '#d4a2fa' });
      for (const m of visible) {
        if (distance(hero, m) <= radius) damageMonster(m, ring + 1, hero,true,-1,'정화 파동');
      }
      cooldown('ring', 2.7);
    }
    if (!soap) return;
    for (let i = 0; i <= soap; i++) {
      const bubble = orbit(i);
      if (!tileFree(bubble.x, bubble.y)) continue;
      for (const m of visible) {
        if (m.soapHit <= 0 && distance(bubble, m) <= 11) {
          damageMonster(m, soap, bubble,true,-1,'비눗방울');
          m.soapHit = soapInterval;
        }
      }
    }
  }

  function steerEnemy(m) {
    const index = cellAt(m.x, m.y);
    const tx = index % MAP_W;
    const direct = toward(m, hero);
    if (distance(m, hero) < 49 && clearLine(m, hero) &&
      feetFree(m.x + direct.x * 10, m.y + direct.y * 10, 3)) return direct;
    let best = index;
    for (const next of [tx > 0 ? index - 1 : -1, tx < MAP_W - 1 ? index + 1 : -1, index - MAP_W, index + MAP_W]) {
      if (field[next] >= 0 && (field[best] < 0 || field[next] < field[best])) best = next;
    }
    if (best === index) return direct;
    const target = { x: (best % MAP_W + .5) * TILE, y: (Math.floor(best / MAP_W) + .5) * TILE };
    if (!feetFree(target.x, target.y, 3)) return direct;
    return toward(m, target);
  }

  function updateEnemy(m, dt) {
    if (m.fear > 0) {
      m.fear = Math.max(0, m.fear - dt);
      if (m.fear === 0) recruit(m);
      return;
    }
    if (m.friendly) {
      const target = nearest(m, hostiles().filter(other => other.room === m.room && clearLine(m, other)), 155);
      const goal = target ?? (currentRoom === m.room ? hero : { x: m.room.cx, y: m.room.cy });
      const dir = toward(m, goal);
      if (distance(m, goal) > (target ? 24 : 32)) move(m, dir.x * dt * 71, dir.y * dt * 71, 3);
      if (target && m.cooldown <= 0 && distance(m, target) < 29) {
        m.cooldown = .84;
        sweep(m, toward(m, target), '#a8ebc3', 26);
        damageMonster(target, 1, m, false,-1,'동료');
        circuitEvent('ally',target);
      }
      return;
    }
    if (m.slipUntil > run.time) {
      move(m,m.slide.x*dt*108,m.slide.y*dt*108,3);
      return;
    }
    if (!m.bossLevel && !(m.slipReady > run.time) && run.slicks.some(s => distance(m,s)<s.radius)) {
      m.slide = toward(m,hero);
      m.slipUntil = run.time+partValue('glide');
      m.slipReady = run.time+1.4;
      m.rush=m.windup=0;
      burst(m.x,m.y,'#b3fff0',5,22);
      circuitEvent('special',m);
      return;
    }
    if (m.grace > 0) {
      m.grace -= dt;
      return;
    }
    const r = distance(m, hero);
    if (m.breed==='drum' && (m.specialTimer-=dt)<=0) {
      ripple(m,m.crest,70);
      for(const other of hostiles()) if(distance(other,m)<70) other.hasteUntil=run.time+2;
      m.specialTimer=5;
    }
    if (m.breed==='bell' && r<78 && clearLine(m,hero)) {
      m.specialTimer-=dt;
      if (m.specialTimer<=0) {
        ripple(m,'#ffd889',38);
        arm(m,38,.85,0);
        m.specialTimer=3.4;
      }
    }
    if (m.breed==='crab' && !m.shell) {
      m.specialTimer-=dt;
      if(m.specialTimer<=0) m.shell=true;
    }
    if(m.breed==='mender') {
      m.specialTimer-=dt;
      if(m.specialTimer<=0) {
        const wounded=nearest(m,monsters.filter(other=>other!==m && other.hp>0 && other.hp<other.maxHp && !other.friendly && !other.fear && clearLine(m,other)),68);
        if(wounded) {
          wounded.hp=Math.min(wounded.maxHp,wounded.hp+2);
          effects.push({kind:'bolt',x:m.x,y:m.y-10,toX:wounded.x,toY:wounded.y-8,color:'#acf1c7',life:.4});
          burst(wounded.x,wounded.y-6,'#acf1c7',7,20);
        }
        m.specialTimer=wounded ? 3.8 : .4;
      }
    }
    if ((m.spore || m.warden) && r < 120 && clearLine(m,hero)) {
      m.specialTimer -= dt;
      if (m.specialTimer <= 0) {
        m.specialTimer = m.warden ? 3 : 4.5;
        arm(hero,m.warden ? 32 : 22,.95,0);
        if (m.warden) {
          for (const dx of [-39,39]) {
            if (tileFree(hero.x+dx,hero.y)) arm({x:hero.x+dx,y:hero.y},24,1.3,0);
          }
        }
      }
    }
    if (m.recoil > 0) {
      m.recoil -= dt;
      move(m, m.aim.x * dt * 51, m.aim.y * dt * 51, 3);
      return;
    }
    if (m.rush > 0) {
      m.rush -= dt;
      move(m, m.aim.x * dt * 139, m.aim.y * dt * 139, 3);
      if (r < 11) damageHero();
      return;
    }
    if (m.windup > 0) {
      m.windup -= dt;
      if (m.windup <= 0) {
        m.cooldown = [1.05, 1.95, 1.9][m.type];
        if (m.type === 0 && r <= 18 && clearLine(m, hero)) {
          const hp=hero.hp;
          damageHero();
          if (m.breed==='leech' && hero.hp<hp) m.hp=Math.min(m.maxHp,m.hp+2);
        }
        if (m.type === 1) {
          const aim=Math.atan2(m.aim.y,m.aim.x);
          if (m.breed==='moth') ripple(m,'#a0eeff',18);
          const patterns={prism:[-.28,0,.28],moth:[-.11,.11],fan:[-.6,-.3,0,.3,.6],
            cross:[0,Math.PI/2,Math.PI,-Math.PI/2],nova:Array.from({length:8},(_,i)=>i*Math.PI/4)};
          const speed=m.breed==='sniper'?175:m.breed==='nova'?62:100;
          for(const offset of (patterns[m.breed] || [0])) {
            shots.push({room:m.room,x:m.x,y:m.y,friendly:false,vx:Math.cos(aim+offset)*speed,vy:Math.sin(aim+offset)*speed,life:2.4});
          }
        }
        if (m.type === 2) m.rush = m.breed==="ram"?.67:.41;
      }
      return;
    }
    if (m.cooldown <= 0 && r < [18, 107, 67][m.type] && clearLine(m, hero)) {
      m.windup = [.29, .52, .39][m.type];
      m.aim = toward(m, hero);
      return;
    }
    if (r < 9 || (m.type === 1 && r < 74 && clearLine(m, hero))) return;
    let { x, y } = steerEnemy(m);
    for (const other of monsters) {
      if (other === m || other.hp <= 0 || other.friendly) continue;
      const dx = m.x - other.x;
      const dy = m.y - other.y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < 12) {
        x += dx / d * (12 - d) / 23;
        y += dy / d * (12 - d) / 23;
      }
    }
    const pace=m.breed==='runner'?1.65:m.breed==='tank'?.65:m.breed==='shade'?1+.75*Math.sin(run.time*5):1;
    const speed = pace * (m.hasteUntil>run.time?1.4:1) * ([38, 30, 44][m.type] + Math.min(13, m.room.tier * 3)) * (m.chilledUntil > run.time ? .45 : 1) * (run.hurryUntil > run.time ? 1.5 : 1) * (hardMode ? 1.18 : 1) * dt;
    move(m, x * speed, y * speed, 3);
  }

  function dash() {
    if(crewSide==='guest'){guestDash=mode==='playing';return;}
    if (mode !== 'playing' || hero.dashCooldown > 0) return;
    hero.dash = synergy('돌풍') ? .3 : .2;
    if (run.bonus.boots) {
      const radius=synergy('빙판 특급')?92:46;
      ripple(hero,'#9be7ff',radius);
      for (const m of hostiles()) if (distance(hero,m)<=radius) m.chilledUntil=Math.max(m.chilledUntil||0,run.time+2);
    }
    circuitEvent('dash',hero);
    hero.dashCooldown = run.bonus.rushwork ? 1.7 : .9;
    if(run.bonus.mint) hero.dashCooldown*=.75;
    run.dashBoostUntil=run.time+1;
    const aim = movementAim();
    hero.dashDirection = aim.x || aim.y ? vector(aim.x, aim.y) : hero.facing;
    burst(hero.x, hero.y - 4, '#c3b1f5', 13, 49);
    tone(225, 440, .09);
  }

  function movementAim() {
    if(actingGuest) return remote.move || {x:0,y:0};
    const x = Number(keys.has('d') || keys.has('ArrowRight')) - Number(keys.has('a') || keys.has('ArrowLeft'));
    const y = Number(keys.has('s') || keys.has('ArrowDown')) - Number(keys.has('w') || keys.has('ArrowUp'));
    const dir=x || y ? vector(x,y) : stick;
    return run.mirrorUntil>run.time ? {x:-dir.x,y:dir.y} : dir;
  }

  function updateHero(dt) {
    const aim = movementAim();
    hero.moving = Math.hypot(aim.x, aim.y) > .04;
    hero.invulnerable -= dt;
    hero.dashCooldown -= dt;
    if (hero.dash > 0) {
      hero.dash -= dt;
      move(hero, hero.dashDirection.x * 260 * dt, hero.dashDirection.y * 260 * dt);
      if (Math.random() < .55) burst(hero.x, hero.y - 4, '#c3b1f5', 2, 24);
    } else if (hero.moving) {
      hero.facing = vector(aim.x, aim.y);
      const speed=107*(run.bonus.motor?1.2:1)*(run.heavyUntil>run.time?.7:1);
      move(hero, aim.x * speed * dt, aim.y * speed * dt);
    }
    const patch=terrainAt(hero);
    if (patch?.kind==='bloom' && !patch.spent && hero.hp<hero.max) {
      patch.spent=true;
      hero.hp=Math.min(hero.max,hero.hp+2);
      burst(patch.x,patch.y,'#cdeca2',18,35);
      announce('반딧불 꽃가루 · 체력 회복');
    }
    const cell = cellAt(hero.x, hero.y);
    const room = dungeon.rooms[dungeon.grid[cell]];
    if (room && currentRoom !== room) {
      currentRoom = room;
      activate(room);
    }
    if(actingGuest) return;
    run.fieldCooldown -= dt;
    if (run.fieldAt !== cell && run.fieldCooldown <= 0) {
      run.fieldAt = cell;
      run.fieldCooldown = .13;
      buildDistances(navigation, cell, field, queue);
    }
  }

  function collectXp(value){
    const boost=crewSide==='host' && SweepRoom.connected()?run.teamwork:0;
    // Accumulate tenths so a single small crystal benefits from teamwork over time.
    if(run.doubleUntil>run.time) value*=2;
    const tenths=value*(10+boost)+run.xpRemainder;
    run.xp+=Math.floor(tenths/10);run.xpRemainder=tenths%10;
  }

  function updateFallout(dt) {
    for (const shot of shots) {
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      shot.life -= dt;
      if (dungeon.region.indoor ? !feetFree(shot.x,shot.y,0) : !tileFree(shot.x,shot.y)) shot.life=0;
      if (shot.life <= 0) continue;
      if (shot.friendly) {
        for (const m of hostiles()) {
          if (!shot.hits.has(m.id) && distance(shot, m) < 9) {
            shot.hits.add(m.id);
            damageMonster(m, shot.strength, shot,true,shot.sourceSlot,shot.sourceSlot===undefined ? '분무기' : '팔방 분사');
            if (shot.sourceSlot === undefined) circuitEvent('spray',m);
          }
        }
      } else if (partner && distance(shot,partner)<9) {
        shot.life=0;
        withPartner(damageHero);
        if(mode!=='playing') return;
      } else if (distance(shot, hero) < 9) {
        shot.life = 0;
        damageHero();
        if (mode !== 'playing') return;
      }
    }
    shots = shots.filter(s => s.life > 0);
    const radius = (31 + 22 * (run.bonus.magnet ?? 0)) * (run.bonus.collector ? .5 : 1);
    for (const gem of gems) {
      const collector=partner && distance(gem,partner)<distance(gem,hero) ? partner : hero;
      const range = distance(gem, collector);
      if (range < 10) {
        collectXp(gem.value);
        gem.value = 0;
        circuitEvent('gem',hero);
        burst(gem.x, gem.y, '#c0f6c7', 3, 24);
      } else if ((gem.magnetized || range <= radius) && clearLine(gem, collector)) {
        gem.magnetized = true;
        const dir = toward(gem, collector);
        gem.x += dir.x * 190 * dt;
        gem.y += dir.y * 190 * dt;
      }
    }
    gems = gems.filter(gem => gem.value > 0);
    for (const fx of effects) {
      fx.life -= dt;
      if (fx.kind === 'pixel') {
        fx.x += fx.vx * dt;
        fx.y += fx.vy * dt;
      } else if (fx.kind === 'text') fx.y -= dt * 16;
    }
    effects = effects.filter(fx => fx.life > 0);
  }

  function update(dt) {
    run.time += dt;
    if(hardMode && run.time>=run.hazardAt && currentRoom.state==='active'){
      arm(hero,26,1.2,0);run.hazardAt=run.time+Math.max(7,12-dungeon.regionIndex);
    }
    run.slicks = run.slicks.filter(s=>s.until>run.time);
    updateReveal();
    run.shake = Math.max(0, run.shake - dt);
    if (run.time >= noticeUntil && ui.message.textContent) DuskLanguage.bind(ui.message, 'text', '');
    if (run.time > 8 && !ui.hint.hidden) ui.hint.hidden = true;
    if (run.hints < hints.length && run.time > [5, 17, 37][run.hints] && run.time >= noticeUntil) {
      announce(hints[run.hints++], 4);
    }
    updateHero(dt);
    if(partner) {
      updatePartner(dt);
      if(partnerRoom!==currentRoom && partnerRoom.state==='active' && partnerRoom.spawned<partnerRoom.batches) {
        partnerRoom.next-=dt;
        if(partnerRoom.next<=0 || partnerRoom.resolved>=partnerRoom.spawned*partnerRoom.batchSize) spawnBatch(partnerRoom);
      }
    }
    const station = nearbyStation();
    const prompt=nearbyFacility()?facilityNames[dungeon.region.material]:stationNames[station?.kind];
    ui.interact.hidden=!prompt;
    if(prompt) DuskLanguage.bind(ui.interact,'text',(matchMedia('(pointer: coarse)').matches?'':'E · ')+prompt);
    camera.x = Math.round(hero.x);
    camera.y = Math.round(hero.y);
    if (currentRoom.state === 'active' && currentRoom.spawned < currentRoom.batches) {
      currentRoom.next -= dt;
      if (currentRoom.next <= 0 || currentRoom.resolved >= currentRoom.spawned * currentRoom.batchSize) spawnBatch(currentRoom);
    }
    updateWeapons(dt);
    if (mode !== 'playing') return;
    updateCharges(dt);
    if (mode !== "playing") return;
    for (const m of monsters) {
      if (m.hp <= 0) continue;
      m.cooldown -= dt;
      m.flash -= dt;
      m.soapHit -= dt;
      if(partner && distance(m,partner)<distance(m,hero)) withPartner(()=>updateEnemy(m,dt));
      else updateEnemy(m, dt);
      if (mode !== 'playing') return;
    }
    monsters = monsters.filter(m => m.hp > 0);
    updateFallout(dt);
    if (mode !== 'playing') return;
    for (const room of dungeon.rooms) {
      const cleared = room.total ? room.resolved / room.total : 0;
      for (let i = 0; i < room.cores.length; i++) {
        const goal = 1 - clamp(cleared * 1.6 - i * .2, 0, 1);
        room.cores[i].dirt = Math.max(goal, room.cores[i].dirt - dt * .75);
      }
    }
    if (!run.bossLevel && run.clean === dungeon.rooms.length) {
      for (const gem of gems) collectXp(gem.value);
      newRun(undefined, true);
    }
    if (!run.bossLevel && run.xp >= run.need) levelUp();
    if (!crewSide && !run.coop && run.time>=nextSave) checkpoint();
    updateHud();
  }

  function drawMap() {
    map.fillStyle = '#191723';
    map.fillRect(0, 0, 140, 99);
    const sx = 132 / MAP_W;
    const sy = 91 / MAP_H;
    for (const room of dungeon.rooms) {
      if (!room.seen) continue;
      for (const path of room.paths) {
        map.fillStyle = dungeon.rooms[path.to].seen ? '#685870' : '#4c3c53';
        for (const index of path.tiles) {
          map.fillRect(4 + Math.floor(index % MAP_W * sx), 4 + Math.floor(Math.floor(index / MAP_W) * sy), 2, 2);
        }
      }
    }
    for (const room of dungeon.rooms) {
      if (!room.seen) continue;
      const x = 4 + Math.round(room.x * sx);
      const y = 4 + Math.round(room.y * sy);
      const w = Math.round(room.w * sx);
      const h = Math.round(room.h * sy);
      map.fillStyle = room.state === 'clean' ? '#688f83' : room === currentRoom ? '#a783ac' : '#72546f';
      map.fillRect(x, y, w, h);
      map.fillStyle = room.state === 'clean' ? '#3f665d' : '#58425e';
      map.fillRect(x + 1, y + 1, w - 2, h - 2);
      if (room === dungeon.exit) {
        map.fillStyle = run.clean === dungeon.rooms.length ? '#f9d896' : '#b28b85';
        map.fillRect(x + (w >> 1) - 2, y + (h >> 1) - 2, 5, 5);
      }
    }
    if(partner) {
      map.fillStyle='#75f7eb';
      map.fillRect(3+Math.round(partner.x/TILE*sx),3+Math.round(partner.y/TILE*sy),4,4);
    }
    map.fillStyle = '#fff0b1';
    map.fillRect(3 + Math.round(hero.x / TILE * sx), 3 + Math.round(hero.y / TILE * sy), 3, 3);
  }

  function box(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }

  function glow(sprite, x, y, alpha = 1) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, Math.round(x - sprite.width / 2), Math.round(y - sprite.height / 2));
    ctx.globalAlpha = 1;
  }

  function ripple(point,color,radius) {
    effects.push({kind:'ripple',x:point.x,y:point.y,color,radius,life:.65,full:.65});
  }

  function drawEffects() {
    for (const fx of effects) {
      const fade = Math.min(1, fx.life * 5);
      ctx.globalAlpha = fade;
      if (fx.kind === 'ripple') {
        const progress=1-fx.life/fx.full;
        for (let i=0;i<24;i++) {
          const angle=i*Math.PI/12;
          box(fx.x+Math.cos(angle)*fx.radius*progress,fx.y+Math.sin(angle)*fx.radius*progress,3,2,fx.color);
        }
      } else if (fx.kind === 'gust') {
        const t=1-fx.life/fx.full;
        for(let i=0;i<42;i++){
          const a=i*.85+t*9, radius=fx.radius*(i%13)/13;
          box(fx.x+Math.cos(a)*radius,fx.y+Math.sin(a)*radius*.4-(i%13)-t*9,3,2,i%2?'#f4cf85':'#bc905e');
        }
      } else if (fx.kind === 'bolt') {
        ctx.strokeStyle=fx.color;
        ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(fx.x,fx.y);
        ctx.lineTo((fx.x+fx.toX)/2+3,(fx.y+fx.toY)/2-4);
        ctx.lineTo(fx.toX,fx.toY);ctx.stroke();
      } else if (fx.kind === 'impact' || fx.kind === 'blast') {
        const t = 1 - fx.life / fx.full;
        const blast = fx.kind === 'blast';
        if (blast) {
          for (let i=0; i<8; i++) {
            const a = i*Math.PI/4;
            const x = fx.x + Math.cos(a)*fx.radius*t*.65;
            const y = fx.y + Math.sin(a)*fx.radius*t*.6 - t*13;
            const size = Math.round((1-t)*14)+2;
            box(x-size/2,y-size/2,size,size,t<.32 ? '#fff2bd' : t<.65 ? fx.color : '#87697f');
          }
        }
        const count = blast ? 72 : 8;
        for (let i=0;i<count;i++) {
          const a = (fx.angle ?? 0) + i*Math.PI*2/count;
          const radius = blast ? fx.radius*Math.sqrt(t) : (i%2 ? 9 : 17)*(1-t*.55);
          const steps = blast ? 1 : 6;
          for (let j=1;j<=steps;j++) {
            const r = radius*j/steps;
            box(fx.x+Math.cos(a)*r,fx.y+Math.sin(a)*r,blast ? 4 : 2,2,blast ? fx.color : '#fff4c5');
          }
        }
      } else if (fx.kind === 'pixel') {
        box(fx.x, fx.y, fx.size, fx.size, fx.color);
      } else if (fx.kind === 'text') {
        ctx.font = '11px Galmuri, monospace';
        ctx.strokeStyle = '#2c1e32';
        ctx.lineWidth = 2;
        ctx.save();
        ctx.translate(Math.round(fx.x), Math.round(fx.y));
        if(run.mirrorUntil>run.time) ctx.scale(-1,1);
        ctx.strokeText(DuskLanguage.translate(fx.text),0,0);
        ctx.fillStyle = fx.color;
        ctx.fillText(DuskLanguage.translate(fx.text),0,0);
        ctx.restore();
      } else {
        const progress = 1 - fx.life / fx.full;
        const segments = fx.kind === 'ring' ? 90 : 44;
        const span = fx.kind === 'ring' ? Math.PI * 2 : 3.05;
        const radius = fx.radius * (.3 + progress * .7);
        for (let i = 0; i < segments; i++) {
          const u = i / segments;
          const angle = (fx.angle ?? 0) + (u - .5) * span;
          const r = radius - (fx.kind === 'sweep' ? 8 * Math.abs(u - .5) : 0);
          const x = fx.x + Math.cos(angle) * r;
          const y = fx.y + Math.sin(angle) * r * .82;
          box(x, y, fx.kind === 'ring' ? 2 : 3, 2, fx.color);
          if (i % 3 === 0) box(x - Math.cos(angle) * 4, y - Math.sin(angle) * 4, 2, 2, '#fff7d2');
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function viewOrigin() {
    const shakeX = Math.sin(run.time * 95) * Number(settings.shake) * run.shake * 14;
    const shakeY = Math.cos(run.time * 128) * Number(settings.shake) * run.shake * 10;
    return {
      x: Math.round(camera.x - (run.mirrorUntil>run.time ? canvas.width-focus.x : focus.x) + shakeX),
      y: Math.round(camera.y - focus.y + shakeY)
    };
  }

  function draw() {
    const w = canvas.width;
    const h = canvas.height;
    const { x: left, y: top } = viewOrigin();
    const inView = (x, y, pad = 45) => x > left - pad && x < left + w + pad && y > top - pad && y < top + h + pad;
    box(0, 0, w, h, '#191824');
    ctx.save();
    const mirror=run.mirrorUntil>run.time;
    ui.map.style.transform=mirror ? 'scaleX(-1)' : '';
    if (mirror) { ctx.translate(w,0); ctx.scale(-1,1); }
    ctx.translate(-left, -top);
    ctx.drawImage(world, 0, 0);
    const actors = [];
    for (const room of dungeon.rooms) {
      if (!inView(room.cx, room.cy, 203)) continue;
      if (room.state === 'clean') glow(dawnGlow, room.cx, room.cy, .26);
      for (const core of room.cores) {
        if (!inView(core.x, core.y, 75)) continue;
        if (core.dirt > 0) {
          ctx.globalAlpha = core.dirt * .91;
          ctx.drawImage(core.sprite, core.x - 69, core.y - 44, 138, 88);
          ctx.globalAlpha = 1;
          glow(coldGlow, core.x, core.y, core.dirt * (.45 + .12 * Math.sin(run.time * 2 + core.seed)));
        } else {
          glow(cleanGlow, core.x, core.y, .34);
          for (const [dx, dy] of [[-14, 1], [5, 13], [15, -9]]) {
            box(core.x + dx, core.y + dy, 1, 4, '#90b58b');
            box(core.x + dx - 1, core.y + dy - 1, 3, 2, '#bfdeb0');
          }
        }
      }
      for (const feature of room.terrain) DuskArt.drawTerrain(ctx,feature,run.time);
      for (const keg of room.casks) {
        if (!keg.used) actors.push({x:keg.x,y:keg.y, paint:() => DuskArt.drawKeg(ctx,keg.x,keg.y,run.time)});
      }
      const station = room.station;
      actors.push({ x: station.x, y: station.y, paint: () => DuskArt.drawStation(ctx, station, run.time, role,!stage?.active()) });
      for (const prop of room.props) {
        if (!inView(prop[1],prop[2],75) || (stage?.active() && DuskStage.modeled(prop[0]))) continue;
        actors.push({x:prop[1],y:prop[2],paint:()=>{
          if(DuskStage.bounds[prop[0]]) DuskStage.flat(ctx,prop);
          else drawProp(ctx,prop,room.theme,Number(room.state==='clean'),run.time,camera.x);
        }});
      }
      for (const [x, y] of room.lamps) {
        if (inView(x, y, 54)) glow(warmGlow, x, y, .58 + .07 * Math.sin(run.time * 4 + x));
      }
    }
    for (const slick of run.slicks) {
      ctx.fillStyle='#78d9c34d';ctx.beginPath();ctx.arc(slick.x,slick.y,slick.radius,0,Math.PI*2);ctx.fill();
      for(let i=0;i<7;i++){
        const a=i*2.4+run.time*.22;
        box(slick.x+Math.cos(a)*slick.radius*.7,slick.y+Math.sin(a)*slick.radius*.7,5,1,'#b4f0da');
      }
    }
    for (const c of run.charges) {
      for (let i=0;i<48;i++) {
        const angle = i*Math.PI/24;
        box(c.x+Math.cos(angle)*c.radius,c.y+Math.sin(angle)*c.radius,2,2,c.damage ? '#ffd48e' : '#ff7b90');
      }
      const size = 3 + Math.floor(run.time*9)%3;
      box(c.x-size,c.y,size*2+1,1,'#ffdcc4');
      box(c.x,c.y-size,1,size*2+1,'#ffdcc4');
    }
    glow(heroGlow, hero.x, hero.y - 8, .36);
    if (run.shield) {
      for (let i = 0; i < 12; i++) {
        const angle = i * Math.PI / 6 + run.time;
        box(hero.x + Math.cos(angle) * 13, hero.y - 8 + Math.sin(angle) * 13, 2, 2, '#a1e8da');
      }
    }
    if (inView(dungeon.exit.cx, dungeon.exit.cy)) {
      const ready = run.clean === dungeon.rooms.length;
      glow(ready ? cleanGlow : coldGlow, dungeon.exit.cx, dungeon.exit.cy - 17, .7);
      actors.push({ x: dungeon.exit.cx, y: dungeon.exit.cy, paint: () => drawExit(ctx, dungeon.exit, ready, run.time) });
    }
    for (const gem of gems) {
      if (!inView(gem.x, gem.y)) continue;
      const y = gem.y + Math.round(Math.sin(run.time * 5 + gem.x) * 2);
      glow(gemGlow, gem.x, y, .65);
      box(gem.x - 2, y - 1, 5, 3, '#79b4a0');
      box(gem.x - 1, y - 3, 3, 5, '#b6efb5');
      box(gem.x, y - 2, 1, 2, '#ecffd6');
    }
    for (const m of monsters) {
      if (m.hp <= 0 || !inView(m.x, m.y)) continue;
      if (m.type === 2 && m.windup > 0) {
        for (let n = 10; n < 51; n += 6) {
          const x = m.x + m.aim.x * n;
          const y = m.y + m.aim.y * n;
          if (!tileFree(x, y)) break;
          box(x, y, 3, 2, '#f7a08c8c');
        }
      }
      actors.push({ x: m.x, y: m.y, paint: () => drawMonster(ctx, m, run.time) });
    }
    if(partner) actors.push({player:true,x:partner.x,y:partner.y,paint:()=>{
      drawHero(ctx,partner,run.time);
      box(partner.x-4,partner.y-27,9,2,'#75f7eb');
      box(partner.x-2,partner.y-25,5,2,'#75f7eb');
    }});
    actors.push({ player:true, x: hero.x, y: hero.y, paint: () => drawHero(ctx, hero, run.time) });
    actors.sort((a, b) => a.y - b.y);
    if(stage?.active()) {
      const screen=ctx;
      const output=stage.render(canvas,left,top,mirror,actors,dungeon.rooms,run.time,(actor,brush)=>{
        ctx=brush;
        try {actor.paint();} finally {ctx=screen;}
      });
      ctx.drawImage(output,left,top);
    } else for (const actor of actors) actor.paint();
    for (const shot of shots) {
      if (!inView(shot.x, shot.y)) continue;
      box(shot.x - 2, shot.y - 6, 5, 4, shot.friendly ? '#9bd9ed' : '#d67bd9');
      box(shot.x - 1, shot.y - 5, 3, 2, shot.friendly ? '#e9fff2' : '#ffe1f0');
    }
    for (let i = 0; i <= (run.weapons.soap ?? -1); i++) {
      const bubble = orbit(i);
      if (!tileFree(bubble.x, bubble.y)) continue;
      glow(gemGlow, bubble.x, bubble.y - 2, .48);
      box(bubble.x - 3, bubble.y - 4, 7, 5, '#788bc8');
      box(bubble.x - 2, bubble.y - 5, 5, 7, '#8ecad4');
      box(bubble.x - 1, bubble.y - 4, 2, 2, '#eaf9e2');
    }
    for (const mote of motes) {
      const x = mote.x + Math.cos(mote.phase + run.time * mote.speed) * 11;
      const y = mote.y + Math.sin(mote.phase + run.time * mote.speed) * 15;
      if (!inView(x, y, 0) || !tileFree(x, y)) continue;
      ctx.globalAlpha = .4 + Math.sin(run.time * 2 + mote.phase) * .25;
      box(x, y, 2, 2, mote.warm ? '#f6cd84' : '#d7bafa');
    }
    ctx.globalAlpha = 1;
    drawEffects();
    if(run.fogUntil>run.time) {
      const mist=ctx.createRadialGradient(hero.x,hero.y,25,hero.x,hero.y,95);
      mist.addColorStop(0,'#4a465000');mist.addColorStop(.65,'#686774a8');mist.addColorStop(1,'#555260');
      ctx.fillStyle=mist;ctx.fillRect(left,top,w,h);
    }
    ctx.restore();
    if (settings.map) drawMap();
  }

  const control = new Set(['w', 'a', 's', 'd', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'Shift', 'Escape', ' ']);

  function swingForward() {
    const { x, y } = movementAim();
    swingBroom(Math.hypot(x, y) > .04 ? vector(x, y) : hero.facing);
  }

  addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (key === 'Tab' && !ui.modal.hidden) {
      const items = [...ui['dialog-actions'].querySelectorAll('button:enabled,input:enabled,select:enabled')];
      const at = items.indexOf(document.activeElement);
      items[(at + (event.shiftKey ? items.length - 1 : 1)) % items.length].focus();
      event.preventDefault();
    }
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
    if (key === 'c' && !event.repeat) openHand();
    if (crewSide!=='guest' && key === 'b' && !event.repeat && mode === 'playing') buildBook();
    if (key === 'e' && !event.repeat) useStation();
    if (!control.has(key)) return;
    if (key === ' ' && event.target instanceof HTMLButtonElement) return;
    event.preventDefault();
    if (key === 'Escape' && !event.repeat) togglePause();
    if (mode !== 'playing') return;
    if (key === 'Shift' && !event.repeat) dash();
    if (key === ' ' && !event.repeat) swingForward();
    keys.add(key);
  });

  addEventListener('keyup', event => keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key));
  addEventListener('blur', resetInput);
  addEventListener('pagehide', checkpoint);
  addEventListener('pagehide', resetInput);
  addEventListener('orientationchange', resetInput);
  addEventListener('resize', () => { resetInput(); resize(); });
  navigator.devicePosture?.addEventListener?.('change',()=>{resetInput();resize();});
  new ResizeObserver(resize).observe(ui.game);
  for (const axis of ['horizontal', 'vertical']) {
    matchMedia('(' + axis + '-viewport-segments: 2)').addEventListener('change', resize);
  }
  if (location.protocol !== 'file:' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').then(async registration => {
      const installing=registration.installing;
      installing?.addEventListener('statechange',()=>{
        if (installing.state==='redundant' && !navigator.serviceWorker.controller)
          setOfflineStatus('온라인에서 다시 열어 파일을 준비하세요');
      });
      const check=()=>{
        const worker=navigator.serviceWorker.controller;
        if (!worker) return;
        const channel=new MessageChannel();
        const timeout=setTimeout(()=>{channel.port1.close();setOfflineStatus('게임을 모두 닫고 다시 열어 업데이트하세요');},15000);
        channel.port1.onmessage=({data})=>{
          clearTimeout(timeout);
          channel.port1.close();
          setOfflineStatus(data.ready ? '오프라인 준비 완료' : '온라인에서 다시 열어 파일을 준비하세요');
        };
        worker.postMessage({type:'flight-check'},[channel.port2]);
      };
      navigator.serviceWorker.addEventListener('controllerchange',check);
      window.addEventListener('online',check);
      await navigator.serviceWorker.ready;
      check();
    }).catch(()=>setOfflineStatus('온라인에서 다시 열어 파일을 준비하세요'));
  } else {
    offlineStatus='오프라인 설치는 HTTPS에서 지원됩니다';
  }
  function setOfflineStatus(value) {
    offlineStatus=value;
    const status=document.getElementById('flight-status');
    if (status) DuskLanguage.bind(status,'text',value);
  }
  document.addEventListener('visibilitychange', () => {
    if (audio && document.hidden) audio.suspend();
    else if (audio && !muted) unlockAudio();
    if (document.hidden && mode === 'playing') {checkpoint();togglePause();}
  });

  function steer(event) {
    if (event.pointerId !== stick.id) return;
    const bounds = ui.stick.getBoundingClientRect();
    const x = event.clientX - (bounds.left + bounds.width / 2);
    const y = event.clientY - (bounds.top + bounds.height / 2);
    const length = Math.hypot(x, y);
    const dir = vector(x, y);
    const strength = Math.min(1, length * settings.sensitivity / 2600);
    stick.x = dir.x * strength;
    stick.y = dir.y * strength;
    ui.stick.firstElementChild.style.transform = 'translate(' + stick.x * 24 + 'px,' + stick.y * 24 + 'px)';
  }
  // WebKit can still start native selection or zoom during simultaneous play controls.
  for (const name of ['gesturestart', 'gesturechange', 'selectstart', 'dragstart', 'contextmenu']) {
    ui.game.addEventListener(name, event => event.preventDefault(), { passive: false });
  }
  ui.game.addEventListener('touchstart', event => {
    if (event.touches.length > 1 || event.target.closest('#world, #stick, #sweep, #dash')) {
      event.preventDefault();
    }
  }, { passive: false });
  ui.game.addEventListener('touchmove', event => {
    if (event.touches.length > 1) event.preventDefault();
  }, { passive: false });

  ui.stick.addEventListener('pointerdown', event => {
    if (mode !== 'playing') return;
    releaseStick();
    stick.id = event.pointerId;
    ui.stick.setPointerCapture(event.pointerId);
    steer(event);
  });
  ui.stick.addEventListener('pointermove', steer);
  function finishPointer(event) {
    if (event.pointerId === stick.id) releaseStick();
    if (event.pointerId === heldAttack?.id) releaseAttack();
  }
  for (const name of ['pointerup','pointercancel','lostpointercapture']) {
    window.addEventListener(name,finishPointer,true);
  }
  // A system gesture can terminate the touch stream without a matching capture event.
  function reconcileTouches(event) {
    if (heldAttack?.touch && !Array.from(event.touches).some(t=>heldAttack.element.contains(t.target))) releaseAttack();
    if (stick.id !== null && !Array.from(event.touches).some(t=>ui.stick.contains(t.target))) releaseStick();
  }
  for (const name of ['touchstart','touchmove','touchend','touchcancel']) {
    window.addEventListener(name,reconcileTouches,{capture:true, passive:true});
  }
  ui.dash.addEventListener('pointerdown', dash);
  ui.dash.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') dash();
  });
  function swingHeld() {
    if (heldAttack.element === ui.sweep) {
      swingForward();
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const origin = viewOrigin();
    const localX=(heldAttack.x-rect.left)*canvas.width/rect.width;
    const x=origin.x+(run.mirrorUntil>run.time ? canvas.width-localX : localX);
    const y = origin.y + (heldAttack.y - rect.top) * canvas.height / rect.height;
    const aim = toward(hero, { x, y });
    swingBroom(aim.x || aim.y ? aim : hero.facing);
  }
  function beginAttack(event) {
    const element = event.currentTarget;
    if (mode !== 'playing' || event.button !== 0 || (element === canvas && event.pointerType !== 'mouse')) return;
    event.preventDefault();
    releaseAttack();
    ui.game.focus({ preventScroll:true });
    heldAttack = {element,id:event.pointerId,touch:event.pointerType==='touch',x:event.clientX,y:event.clientY};
    element.setPointerCapture(event.pointerId);
    swingHeld();
  }
  for (const element of [canvas, ui.sweep]) element.addEventListener('pointerdown',beginAttack);
  canvas.addEventListener('pointermove',event=>{
    if (heldAttack?.id !== event.pointerId) return;
    if (!(event.buttons & 1)) { releaseAttack(); return; }
    heldAttack.x=event.clientX;
    heldAttack.y=event.clientY;
  });
  ui.sweep.addEventListener('click', event => {
    if (event.detail === 0) swingForward();
  });

  ui.game.tabIndex = -1;
  ui['combat-toggle'].onclick=()=>{
    if(mode==='playing') dialog('combat',roles[role].name,'전투 정보',uiState.combatText || '',[action('닫기',resume)]);
  };
  ui.cards.addEventListener('click',openHand);
  ui.loadout.addEventListener('click',()=>{ if(mode==='playing') buildBook(); });
  ui.interact.addEventListener('click', useStation);
  ui.pause.addEventListener('click', togglePause);
  ui.sound.addEventListener('click', async () => {
    settings.sound = !settings.sound;
    applySettings();
    await unlockAudio();
    tone(440,640,.12);
  });
  ui.fullscreen.hidden = !document.fullscreenEnabled;
  ui.fullscreen.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await ui.game.requestFullscreen();
    } catch {
      announce('현재 브라우저에서 전체 화면을 사용할 수 없습니다');
    }
  });
  document.addEventListener('fullscreenchange', () => {
    const full = Boolean(document.fullscreenElement);
    const label = full ? '전체 화면 끄기' : '전체 화면 켜기';
    ui.fullscreen.setAttribute('aria-pressed', String(full));
    DuskLanguage.bind(ui.fullscreen, 'aria-label', label);
    DuskLanguage.bind(ui.fullscreen, 'title', label);
    resize();
  });

  applySettings(false);
  newRun();
  titleScreen();
  let lastFrame = performance.now();
  function loop(now) {
    const dt = Math.min(.033, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    if (crewSide!=='guest') {
      if (mode === 'playing' && dt > 0) update(dt);
    }
    SweepAudio.tick(settings,mode,run.bossLevel,dungeon.regionIndex);
    draw();
    broadcastCrew(now);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
