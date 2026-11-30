'use strict';
/* ============ Multiplayer (PeerJS) ============
 * Topologia estrela: o host simula o mundo (inimigos, tiros inimigos, chefes)
 * e envia snapshots a 15 Hz. Cada jogador controla o próprio personagem,
 * calcula os próprios acertos e envia o dano ao host.
 */
const NET = {
  mode: 'solo', peer: null, conns: new Map(), host: null, room: null, myId: 'local', t: 0,
  outB: [], // tiros inimigos criados neste tick (host -> clientes)
  outS: [], // meus tiros cosméticos
  relayS: [], // tiros cosméticos de clientes para repassar
};
const ROOM_PREFIX = 'pokerealm-v2-'; // v2: salas com escolha de região
// servidores para atravessar roteadores (STUN) e um relay público de reserva (TURN) para redes mais fechadas
const PEER_OPTS = {
  config: {
    iceServers: [
      { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
      { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' },
    ],
  },
};
const isHost = () => NET.mode !== 'client';
const netActive = () => NET.mode === 'host' ? NET.conns.size > 0 : NET.mode === 'client';

function randCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}

function netHost() {
  return new Promise((res, rej) => {
    if (typeof Peer === 'undefined') return rej(new Error('PeerJS não carregou (verifique a internet).'));
    const code = randCode();
    const peer = new Peer(ROOM_PREFIX + code, PEER_OPTS);
    let opened = false, failed = false;
    const fail = e => { if (opened || failed) return; failed = true; try { peer.destroy(); } catch (x) { /* ignora */ } rej(e); };
    peer.on('open', id => {
      if (failed) return;
      opened = true;
      Object.assign(NET, { peer, mode: 'host', myId: id, room: code });
      res(code);
    });
    peer.on('connection', c => {
      if (!G) { c.close(); return; }
      c.on('open', () => { NET.conns.set(c.peer, c); c.send({ t: 'region', id: REGION_ID, lay: LAYOUT.seed, pmd: PMD.on ? 1 : 0 }); G.dirty = true; });
      c.on('data', m => hostOnData(c.peer, m));
      c.on('close', () => dropConn(c.peer));
      c.on('error', () => dropConn(c.peer));
    });
    peer.on('error', e => { if (!opened) fail(e); else console.warn('PeerJS:', e); });
    peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { /* ignora */ } });
    setTimeout(() => fail(new Error('Tempo esgotado ao contatar o servidor do PeerJS. Tente de novo.')), 20000);
  });
}

function netJoin(code) {
  return new Promise((res, rej) => {
    if (typeof Peer === 'undefined') return rej(new Error('PeerJS não carregou (verifique a internet).'));
    code = code.trim().toUpperCase();
    if (!code) return rej(new Error('Digite o código da sala.'));
    const peer = new Peer(PEER_OPTS);
    let done = false, failed = false;
    const fail = e => { if (done || failed) return; failed = true; try { peer.destroy(); } catch (x) { /* ignora */ } rej(e); };
    peer.on('open', id => {
      if (failed) return;
      NET.myId = id;
      const c = peer.connect(ROOM_PREFIX + code, { reliable: true });
      // espera o host dizer qual região está jogando (ou segue com a atual depois de 5s)
      const fin = () => { if (done || failed) return; done = true; res(); };
      c.on('open', () => {
        if (failed) return;
        Object.assign(NET, { peer, host: c, mode: 'client', room: code });
        setTimeout(fin, 5000);
      });
      c.on('data', m => { if (m && m.t === 'region') { NET.region = m.id; NET.layout = m.lay || 0; NET.pmd = !!m.pmd; fin(); } else clientOnData(m); });
      c.on('close', hostLost);
      c.on('error', hostLost);
    });
    peer.on('error', e => {
      if (!done) fail(e.type === 'peer-unavailable' ? new Error('Sala não encontrada. Confira o código.') : e);
      else console.warn('PeerJS:', e);
    });
    setTimeout(() => fail(new Error('Não foi possível conectar à sala (tempo esgotado). Tente de novo.')), 30000);
  });
}

function dropConn(id) {
  if (!NET.conns.has(id)) return;
  NET.conns.delete(id);
  const r = G.remotes.get(id);
  if (r && r.name) emitEvent({ t: 'chat', sys: 1, text: `${r.name} saiu do reino.` });
  G.remotes.delete(id);
  G.dirty = true;
}

function hostLost() {
  if (NET.mode !== 'client' || NET.lost) return;
  NET.lost = true;
  state = 'lost';
  $('lost').classList.remove('hidden');
}

function netBroadcastExcept(m, except) {
  for (const [id, c] of NET.conns) if (id !== except && c.open) c.send(m);
}

// Evento que todos devem ver: aplica localmente e propaga
function emitEvent(m) {
  m.from = NET.myId;
  handleEvent(m, true);
  if (NET.mode === 'client') { if (NET.host && NET.host.open) NET.host.send(m); }
  else if (NET.mode === 'host') netBroadcastExcept(m, null);
}

function hostOnData(from, m) {
  switch (m.t) {
    case 'p': {
      let r = G.remotes.get(from);
      if (m.dead) { if (r) r.dead = true; break; }
      if (!r) { r = { id: from, x: m.s[0], y: m.s[1], walk: 0 }; G.remotes.set(from, r); }
      const s = m.s;
      Object.assign(r, { name: m.name, cls: m.cls, tx: s[0], ty: s[1], face: s[2], moving: !!s[3], invis: !!s[4], hp: s[5], maxHp: s[6], lvl: s[7], aim: s[8], ptype: s[9] || '', mount: s[10] || 0, pst: s[11] || 0, illu: s[12] || 0, champ: !!m.ch, allies: m.al || [], dead: false });
      if (m.b) for (const sh of m.b) { addCosmetic(sh, from); NET.relayS.push([from, ...sh]); }
      break;
    }
    case 'cap':
      hostRemoveCaptured(m.id);
      break;
    case 'guard':
      spawnGuardian(m.pid, m.z, m.x, m.y);
      break;
    case 'tower':
      towerStart(m.f, m.x, m.y);
      break;
    case 'story':
      hostStory(m.ch);
      break;
    case 'bounty':
      hostBounty(m);
      break;
    case 'st':
      applyStatus(G.emap.get(m.id), m.st, from);
      break;
    case 'h': {
      const e = G.emap.get(m.id);
      if (e && !e.dead) { if (m.slow) e.slowT = m.slow; applyHit(e, m.dmg, from); }
      break;
    }
    case 'chat': case 'heal': case 'fx': case 'drop': case 'bag': case 'buff': case 'cut': case 'pz': case 'cap2': case 'gq': case 'decoy': case 'mark': case 'atele': case 'wxset': case 'pvpinv': case 'pvpok': case 'pvpout': case 'pvpaoe':
      m.from = from;
      handleEvent(m, false);
      netBroadcastExcept(m, from);
      break;
  }
}

function clientOnData(m) {
  if (!G) return;
  if (m.t === 'snap') {
    const seen = new Set();
    for (const a of m.e) {
      const [id, pid, kind, zone, x, y, hp, st, stat] = a;
      seen.add(id);
      let e = G.emap.get(id);
      if (!e) {
        if (!POKE[pid]) { ensurePoke(pid); continue; } // Pokémon de outra região (torre): carrega e aparece no próximo quadro
        e = makeEnemy(id, pid, zone, kind, x, y);
        if (inDungeonArea(x)) { e.maxHp = Math.round(e.maxHp * (kind === 3 ? 1.2 * (st ? 1 : grpK()) : 1.3)); e.hp = e.maxHp; const tdg = dungeonAt(x); if (tdg && tdg.floor) towerScale(e, tdg.floor); } // mesmo reforço de masmorra do host
        if (st === 60) moonMod(e); else if (st >= 40) gymMini(e, st - 40); else if (st >= 10) bountyMod(e, st - 10); else if (st) storyMod(e, st);
        G.enemies.push(e); G.emap.set(id, e);
      }
      e.tx = x; e.ty = y;
      if (stat && stat !== e.st && STATUS[stat]) text(e.x, e.y - e.h / 2 - 22, STATUS[stat].label, STATUS[stat].color, 12);
      e.st = stat || 0;
      if (G.time - (e.localHitT || -9) > 0.5) e.hp = hp; else e.hp = Math.min(e.hp, hp);
    }
    for (const e of G.enemies) if (!seen.has(e.id)) { e.gone = true; G.emap.delete(e.id); }
    G.enemies = G.enemies.filter(e => !e.gone);

    const ps = new Set();
    for (const a of m.pl) {
      if (a[0] === NET.myId) continue;
      ps.add(a[0]);
      let r = G.remotes.get(a[0]);
      if (!r) { r = { id: a[0], x: a[3], y: a[4], walk: 0 }; G.remotes.set(a[0], r); G.dirty = true; }
      Object.assign(r, { name: a[1], cls: a[2], tx: a[3], ty: a[4], face: a[5], moving: !!a[6], invis: !!a[7], hp: a[8], maxHp: a[9], lvl: a[10], aim: a[11], ptype: a[12] || '', allies: a[13] || [], mount: a[14] || 0, pst: a[15] || 0, illu: a[16] || 0, dead: false });
    }
    for (const id of [...G.remotes.keys()]) if (!ps.has(id)) { G.remotes.delete(id); G.dirty = true; }

    dungeonsFromNet(m.dg, m.po);
    G.evInfo = m.ev || null;
    if (m.wx) G.wx = m.wx;
    for (const b of m.b) spawnEB(G.emap.get(b[0]), b);
    for (const s of m.cs) if (s[0] !== NET.myId) addCosmetic(s.slice(1), s[0]);
    return;
  }
  handleEvent(m, false);
}

function sendSnapshot() {
  const e = G.enemies.map(e => [e.id, e.pid, e.kind, e.zone, Math.round(e.x), Math.round(e.y), Math.max(0, Math.round(e.hp)), e.story || (e.bountyT !== undefined ? 10 + e.bountyT : 0) || (e.mini ? 40 + e.mini : 0) || (e.moonA ? 60 : 0), e.st || 0]);
  const pl = [];
  const P = G.P;
  if (P) pl.push([NET.myId, P.name, P.cls, Math.round(P.x), Math.round(P.y), P.face, P.moving ? 1 : 0, P.invis > 0 ? 1 : 0, Math.round(P.hp), maxHP(P), P.lvl, +P.aim.toFixed(2), myType(P), alliesToNet(), netMount(P), pstNet(P), illuNet(P)]);
  for (const r of G.remotes.values()) if (!r.dead && r.name) pl.push([r.id, r.name, r.cls, Math.round(r.tx), Math.round(r.ty), r.face, r.moving ? 1 : 0, r.invis ? 1 : 0, r.hp, r.maxHp, r.lvl, r.aim || 0, r.ptype || '', r.allies || [], r.mount || 0, r.pst || 0, r.illu || 0]);
  const cs = NET.outS.map(s => [NET.myId, ...s]).concat(NET.relayS);
  const m = { t: 'snap', e, pl, b: NET.outB, cs, dg: dungeonsToNet(), po: portalsToNet(), ev: G.evInfo, wx: G.wx };
  for (const c of NET.conns.values()) if (c.open) c.send(m);
  NET.outB = []; NET.outS = []; NET.relayS = [];
}

function sendPlayerState() {
  if (!NET.host || !NET.host.open) return;
  const P = G.P;
  if (!P) { NET.host.send({ t: 'p', dead: 1 }); NET.outS = []; return; }
  const m = { t: 'p', name: P.name, cls: P.cls, s: [Math.round(P.x), Math.round(P.y), P.face, P.moving ? 1 : 0, P.invis > 0 ? 1 : 0, Math.round(P.hp), maxHP(P), P.lvl, +P.aim.toFixed(2), myType(P), netMount(P), pstNet(P), illuNet(P)], ch: storyOver(P) ? 1 : 0 };
  if (NET.outS.length) m.b = NET.outS;
  if (G.allies.length) m.al = alliesToNet();
  NET.host.send(m);
  NET.outS = [];
}

const myType = P => (pType(P) !== P.ptype ? pType(P) : '');
// montaria (id do Pokémon) ou, na Forma Selvagem do Druida, -(id × 4 + tamanho) do Pokémon em que ele virou
const netMount = P => (P.lform ? -(P.lform.pid * 4 + (isWolf(P) ? 1 : 0)) : P.wildT > 0 ? -(wildLook(P) * 4 + wildSizeK(P)) : mountPid(P));

function netTick(dt) {
  NET.t += dt;
  if (NET.t < 1 / 15) return;
  NET.t = 0;
  if (NET.mode === 'host') {
    if (NET.conns.size) sendSnapshot();
    else { NET.outB = []; NET.outS = []; NET.relayS = []; }
  } else if (NET.mode === 'client') sendPlayerState();
  else NET.outS = [];
}
