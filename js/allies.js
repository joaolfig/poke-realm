'use strict';
/* ============ Companheiros ============
 * P.pets guarda até 4 Pokémon capturados ({ pid, name, type, lvl, xp }).
 * P.petAct lista os que estão fora da Pokébola (o talento Batalha em Equipe libera até 4);
 * o primeiro (P.petIdx) é o líder: usa HMs e serve de montaria.
 * O ativo ganha XP com os abates, sobe de nível e evolui seguindo a cadeia de
 * evolução da PokeAPI. Em tempo de jogo, G.allies tem o ativo e os espíritos do Necromante.
 */
const PET_MAX = 30;
// vagas de companheiro: começa com 2 e compra mais com a Vendedora de Poké Balls (Cinto), até 6
const PET_CAP_MAX = 6, CINTO_PRECO = { 2: 350, 3: 750, 4: 1300, 5: 2000 };
const petCap = P => clamp(P.petCap || 2, 2, PET_CAP_MAX);
const petNeed = l => Math.round(55 * Math.pow(l, 1.75));
const mainType = p => { let t = p.types[0]; if (t === 'normal' && p.types[1]) t = p.types[1]; return t; };
const MOVES = {
  normal: 'Investida', fire: 'Lança-Chamas', water: 'Jato d\'Água', grass: 'Folha Navalha', electric: 'Choque do Trovão', ice: 'Raio de Gelo',
  fighting: 'Golpe Karatê', poison: 'Ácido', ground: 'Tremor', flying: 'Ataque de Asa', psychic: 'Confusão', bug: 'Picada', rock: 'Lançar Rochas',
  ghost: 'Bola Sombria', dragon: 'Fúria do Dragão', dark: 'Mordida', steel: 'Cauda de Ferro', fairy: 'Brilho Mágico',
};

/* ---------- Traços únicos de alguns companheiros ----------
 * Mais ou menos uma a cada 5 ou 6 famílias tem um traço próprio (no lugar da habilidade de status: uma ou outra,
 * a mais icônica da espécie) (fraquinho, para dar
 * variedade sem desbalancear) que combina com o que a espécie faz nos jogos.
 * Para não ficarem mais fortes que as outras, quem tem traço bate menos (dmg). Medido: o companheiro faz ~25% do dano
 * total, então cortar 20% do dano dele custa ~5% do dano do grupo; cada traço foi ajustado para valer mais ou menos isso.
 * Os que não são dano valem de 1/4 a 1/2 de um afixo de equipamento equivalente (ex.: ouro +15% contra +30% do anel
 * da Fortuna; cura do Ovo ≈ uma poção por minuto de luta), para não tirar a importância de itens, talentos e poções. Os traços de "líder" valem só
 * para o companheiro líder (o primeiro da equipe que está fora da Pokébola) e entram como bônus no herói.
 */
const TRAITS = {
  // suporte puro: não ataca, só cuida de você (Softboiled / Heal Pulse)
  cura: { nome: 'Ovo Curativo', desc: 'não ataca: a cada 10 s cura 5% da sua vida e tira o status', dmg: 0, heal: [0.05, 10], ids: [113, 242, 440, 531] },
  // cura mais fraca, mas ainda ataca (Moonlight / Milk Drink / Wish)
  curinha: { nome: 'Luz Curativa', desc: 'a cada 12 s cura 2% da sua vida e tira o status', dmg: 0.75, heal: [0.02, 12], ids: [35, 36, 173, 241, 594] },
  escudo: { nome: 'Couraça', desc: 'a cada 18 s te dá um escudo de 4% da vida (até 8%)', dmg: 0.8, ids: [213, 204, 205, 410, 411, 436, 437, 597, 598, 7, 8, 9, 90, 91, 11, 616, 589, 557, 558] },
  guarda: { nome: 'Guarda-Costas', desc: 'destrói as balas inimigas que encostam nele', dmg: 0.8, ids: [66, 67, 68, 296, 297, 532, 533, 534, 559, 560] },
  cabecas: { nome: 'Várias Cabeças', desc: 'atira com cada cabeça de uma vez (o dano é dividido entre elas)', dmg: 1, ids: [84, 85, 634, 635, 51, 103, 599, 600, 601, 415] },
  explosao: { nome: 'Explosivo', desc: 'o golpe especial vira uma explosão em área no alvo', dmg: 0.9, ids: [74, 75, 76, 524, 525, 526, 100, 101, 425, 426] },
  drenar: { nome: 'Dreno', desc: 'uma pontinha (1,5%) do dano que ele causa vira vida para você', dmg: 0.8, ids: [527, 528, 41, 42, 169] },
  rugido: { nome: 'Voz Potente', desc: 'o golpe especial apaga as balas inimigas em volta dele', dmg: 0.9, ids: [293, 294, 295, 401, 402, 441, 433, 358] },
  atirador: { nome: 'Atirador', desc: 'alcance maior e tiros mais rápidos', dmg: 0.9, ids: [116, 117, 230, 223, 224, 21, 22] },
  moedas: { nome: 'Pega-Moedas', desc: 'como líder: +15% de ouro', dmg: 0.85, lider: { gold: 0.15 }, ids: [52, 53, 509, 510] },
  coleta: { nome: 'Coleta', desc: 'como líder: caem mais itens dos inimigos', dmg: 0.85, lider: { loot: 0.02 }, ids: [263, 264, 190, 424, 302, 216, 417, 572, 573] },
  aura: { nome: 'Aura', desc: 'como líder: você atira 4% mais rápido', dmg: 0.9, lider: { rate: 0.04 }, ids: [447, 448] },
  sorte: { nome: 'Sorte Serena', desc: 'como líder: 2% de chance de esquivar', dmg: 0.85, lider: { dodge: 0.02 }, ids: [175, 176, 468] },
  barriga: { nome: 'Barriga Cheia', desc: 'como líder: +5% de vida máxima', dmg: 0.85, lider: { hp: 0.05 }, ids: [143, 446, 320, 321] },
  veloz: { nome: 'Velocidade', desc: 'como líder: você anda 4% mais rápido', dmg: 0.85, lider: { speed: 0.04 }, ids: [290, 291, 617, 522, 523, 276, 277] },
  adapt: { nome: 'Adaptável', desc: 'como líder: +5% de XP', dmg: 0.85, lider: { xp: 0.05 }, ids: [133, 137, 233, 474, 585, 586] },
};
const TRAIT_BY_ID = {};
for (const k in TRAITS) for (const id of TRAITS[k].ids) TRAIT_BY_ID[id] = Object.assign({ k }, TRAITS[k]);
const petTrait = pid => TRAIT_BY_ID[pid] || null;
// força do traço (e da chance de status) pelo nível do companheiro: 40% no Nv 1, ~70% no 15, 100% no 30 (fraco no começo,
// cheio no fim; um Pokémon capturado tarde e de nível baixo não dá o efeito todo de cara). Acima do 30 (Pokémon da Torre)
// segue o ritmo do dano (Nv 60 ≈ 2×), com teto: 2× no geral; 4× nas curas (quem cura não ataca, e no alto da Torre
// 2× ficava fraco); 1,5× nos bônus de líder, no alcance e na área; o Dreno fica em 1× porque já cresce junto com o dano.
// acima do 30 sobe um pouquinho a cada nível (o dano cresce em média 1,0625 por nível sobre os 33 do Nv 30), sem degraus
const traitK = (lvl, cap = 2) => ((lvl || 1) <= 30 ? 0.4 + 0.6 * clamp(((lvl || 1) - 1) / 29, 0, 1) : Math.min(cap, 1 + (lvl - 30) * 1.0625 / 33));
const TRAIT_CAP = { cura: 4, curinha: 4, drenar: 1, rugido: 1.5, atirador: 1.5 };
const trK = (tr, lvl) => traitK(lvl, tr.lider ? 1.5 : TRAIT_CAP[tr.k] || 2);
// texto do traço com os números do nível atual do companheiro e quanto chega no Nv 30
// (antes aparecia "48% da força", que ninguém entendia)
const pctTxt = v => `${String(Math.round(v * 1000) / 10).replace('.', ',')}%`;
// v(base, k): o valor no nível de agora e, se ainda não estiver no máximo, quanto chega no Nv 30
const tv = (base, k, f = pctTxt) => (k < 1 ? `${f(base * k)} (${f(base)} no Nv 30)` : f(base * k));
const mTxt = v => `${String(Math.round(v / 32 * 10) / 10).replace('.', ',')} m`;
const TRAIT_TXT = {
  cura: k => `a cada 10 s cura ${tv(0.05, k)} da sua vida e tira o status (queimadura, veneno...)`,
  curinha: k => `a cada 12 s cura ${tv(0.02, k)} da sua vida e tira o status (queimadura, veneno...)`,
  escudo: k => `a cada 18 s te dá um escudo de ${tv(0.04, k)} da vida, acumulando até o dobro`,
  drenar: k => `${tv(0.015, k)} do dano que ele causa vira vida para você`,
  rugido: k => `o golpe especial apaga as balas inimigas a até ${tv(100, k, mTxt)} dele`,
  atirador: k => `alcance ${tv(0.4, k)} maior e tiros mais rápidos`,
  moedas: k => `como líder: +${tv(0.15, k)} de ouro`,
  coleta: k => `como líder: +${tv(0.02, k)} de chance de cair item dos inimigos`,
  aura: k => `como líder: você atira ${tv(0.04, k)} mais rápido`,
  sorte: k => `como líder: ${tv(0.02, k)} de chance de esquivar`,
  barriga: k => `como líder: +${tv(0.05, k)} de vida máxima`,
  veloz: k => `como líder: você anda ${tv(0.04, k)} mais rápido`,
  adapt: k => `como líder: +${tv(0.05, k)} de XP`,
};
// Várias Cabeças, Explosivo e Guarda-Costas não mudam com o nível
const traitText = (tr, lvl) => (TRAIT_TXT[tr.k] ? TRAIT_TXT[tr.k](trK(tr, lvl)) : tr.desc);
const HEADS = { 84: 2, 85: 3, 634: 2, 635: 3, 51: 3, 103: 3, 599: 2, 600: 2, 601: 3, 415: 3 }; // quantas cabeças (ou engrenagens) atiram
// bônus do companheiro líder (entra em M(), junto dos equipamentos); só vale com ele fora da Pokébola
function leaderMods(P) {
  if (!P || !P.pets || !P.petAct || !P.petAct.length || !G || !G.allies) return null;
  const i = P.petAct[0], pt = P.pets[i], tr = pt && petTrait(pt.pid);
  if (!tr || !tr.lider || !G.allies.some(a => a.pet && a.slot === i)) return null;
  const k = trK(tr, pt.lvl), out = {};
  for (const m in tr.lider) out[m] = tr.lider[m] * k;
  return out;
}

/* ---------- Evolução (PokeAPI: pokemon-species -> evolution-chain) ---------- */
const EVO_KEY = 'pkr_evo_v2'; // v2: guarda também o tipo do cristal das evoluções por pedra
let EVO = null;
const evoLoading = new Set();
function evoCache() {
  if (!EVO) { try { EVO = JSON.parse(localStorage.getItem(EVO_KEY) || '{}'); } catch (e) { EVO = {}; } }
  return EVO;
}
// pedras de evolução dos jogos -> cristal do tipo que o jogador entrega ao companheiro
const STONE_TYPE = { 'fire-stone': 'fire', 'water-stone': 'water', 'thunder-stone': 'electric', 'leaf-stone': 'grass', 'ice-stone': 'ice', 'moon-stone': 'fairy', 'sun-stone': 'fire', 'shiny-stone': 'fairy', 'dusk-stone': 'dark', 'dawn-stone': 'psychic' };
// guarda, para cada Pokémon, as evoluções possíveis: [[id, nível do companheiro, tipo do cristal (só nas por pedra)], ...]
async function loadEvo(pid) {
  const C = evoCache();
  if (C[pid] || evoLoading.has(pid)) return;
  evoLoading.add(pid);
  try {
    const sp = await (await fetch('https://pokeapi.co/api/v2/pokemon-species/' + pid)).json();
    const ch = await (await fetch(sp.evolution_chain.url)).json();
    const idOf = u => +u.split('/').filter(Boolean).pop();
    const find = (n, depth) => {
      if (idOf(n.species.url) === pid) return [n, depth];
      for (const c of n.evolves_to) { const r = find(c, depth + 1); if (r) return r; }
      return null;
    };
    const f = find(ch.chain, 0);
    let opts = f ? f[0].evolves_to.map(c => {
      const det = (c.evolution_details || [])[0] || {};
      // níveis dos jogos comprimidos para o nosso ritmo; evoluções por pedra/troca viram nível fixo
      const lv = det.min_level ? Math.ceil(det.min_level * 0.6) : f[1] === 0 ? 14 : 22;
      const st = det.trigger && det.trigger.name === 'use-item' && det.item && STONE_TYPE[det.item.name];
      return st ? [idOf(c.species.url), clamp(lv, 3, 28), st] : [idOf(c.species.url), clamp(lv, 3, 28)];
    }) : [];
    const classic = opts.filter(o => o[0] <= 809);
    if (classic.length) opts = classic;
    C[pid] = opts;
    try { localStorage.setItem(EVO_KEY, JSON.stringify(C)); } catch (e) { /* cheio */ }
    if (G) G.dirty = true;
  } catch (e) { /* sem internet: tenta de novo depois */ } finally { evoLoading.delete(pid); }
}
// nível da evolução automática (as por pedra não contam: precisam do cristal)
function evoLevel(pid) {
  if (pid === EEVEE) return 0;
  const o = evoCache()[pid];
  if (!o) return undefined;
  const lv = o.filter(x => !x[2]);
  return lv.length ? Math.min(...lv.map(x => x[1])) : 0;
}
// evoluções por cristal: [[id, nível mínimo, tipo], ...] (o Eevee vira a evolução do tipo do cristal)
const stoneOpts = pid => (pid === EEVEE ? Object.entries(EEVEE_EVO).map(([t, id]) => [id, EEVEE_LVL, t]) : (evoCache()[pid] || []).filter(x => x[2]));
const hasCrystal = (P, t) => P.inv.findIndex(it => it && it.slot === 'pedra' && it.type === t);
// texto curto para o cartão do companheiro
function stoneTxt(pt) {
  const so = stoneOpts(pt.pid);
  if (!so.length) return '';
  const ts = [...new Set(so.map(o => TYPE_PT[o[2]]))], lv = Math.min(...so.map(o => o[1]));
  return `evolui com Cristal de ${ts.join(', ').replace(/, ([^,]*)$/, ' ou $1')}${pt.lvl < lv ? ` (a partir do Nv ${lv})` : ''}`;
}
// entrega o cristal (consome) e o companheiro evolui
function crystalEvolve(i) {
  const P = G.P, pt = P.pets[i];
  if (!pt || G.evo) return;
  const so = stoneOpts(pt.pid);
  const ok = so.filter(o => pt.lvl >= o[1] && hasCrystal(P, o[2]) >= 0);
  if (!ok.length) {
    const lv = Math.min(...so.map(o => o[1]));
    return G.toasts.push({ text: pt.lvl < lv ? `${pt.name} só aceita o cristal a partir do Nv ${lv}.` : `Você precisa de um ${stoneTxt(pt).replace('evolui com ', '')} na mochila.`, color: '#fca5a5', t: 3.5 });
  }
  const [id, , t] = ok[0], k = hasCrystal(P, t);
  P.inv[k] = null;
  G.evo = { pt, ids: [id], t: 3.2, ready: false };
  loadPokedex([id]).then(() => { if (G && G.evo && G.evo.pt === pt) G.evo.ready = true; });
  G.toasts.push({ text: `💎 ${pt.name} absorveu o Cristal de ${TYPE_PT[t]} e está evoluindo!`, color: TYPE_COLORS[t], t: 3.5, big: 1 });
  sfx('boss'); G.dirty = true; saveGame();
}

function petGainXP(n) {
  const P = G.P, act = G.allies.filter(a => a.pet);
  const k = hasT(P, 'mentor') ? 1.5 : 1; // cada Pokémon fora ganha o XP inteiro (não divide entre eles)
  for (const a of act) {
    const pt = P.pets[a.slot];
    if (!pt) continue;
    if (pt.lvl >= PET_MAX) { checkEvolve(pt); continue; } // no nível máximo (ou acima, os da torre) não ganha XP, mas ainda evolui
    pt.xp += Math.round(n * k);
    let up = false;
    while (pt.lvl < PET_MAX && pt.xp >= petNeed(pt.lvl)) { pt.xp -= petNeed(pt.lvl); pt.lvl++; up = true; }
    if (up) { text(a.x, a.y - 30, `${pt.name} subiu para o Nv ${pt.lvl}!`, '#86efac', 13); sfx('pick'); G.dirty = true; }
    checkEvolve(pt);
  }
}
// chama/guarda um companheiro; com o talento Batalha em Equipe vários ficam fora ao mesmo tempo
function togglePet(P, i) {
  if (!P.pets[i]) return;
  if (P.petAct.includes(i)) P.petAct = P.petAct.filter(j => j !== i);
  else if (P.petAct.length < petSlots(P)) P.petAct.push(i);
  else P.petAct[P.petAct.length - 1] = i;
  P.petIdx = P.petAct.length ? P.petAct[0] : -1;
  G.dirty = true;
}
function giveCandy() {
  const P = G.P, pt = P.pets[P.petIdx];
  if (pt && pt.lvl >= PET_MAX) return G.toasts.push({ text: `${pt.name} já está no Nv ${pt.lvl}: não sobe mais de nível.`, color: '#fca5a5', t: 2.5 });
  if (!pt || P.bag.doce <= 0) return;
  P.bag.doce--;
  pt.lvl++; pt.xp = 0;
  G.toasts.push({ text: `🍬 ${pt.name} comeu um Doce Raro e foi para o Nv ${pt.lvl}!`, color: '#f9a8d4', t: 3 });
  sfx('lvl');
  checkEvolve(pt);
  G.dirty = true;
  saveGame();
}

// Eevee: evolui com o cristal do tipo da evolução (Água, Elétrico, Fogo, Psíquico, Sombrio, Planta, Gelo ou Fada)
const EEVEE = 133, EEVEE_LVL = 14;
const EEVEE_EVO = { water: 134, electric: 135, fire: 136, psychic: 196, dark: 197, grass: 470, ice: 471, fairy: 700 };
function checkEvolve(pt) {
  if (G.evo || pt.pid === EEVEE) return;
  const opts = evoCache()[pt.pid];
  if (!opts) { loadEvo(pt.pid); return; }
  const ids = opts.filter(o => o[1] <= pt.lvl && !o[2]).map(o => o[0]); // as por pedra esperam o cristal
  if (!ids.length) return;
  G.evo = { pt, ids, t: 3.2, ready: false };
  loadPokedex(ids).then(() => { if (G && G.evo && G.evo.pt === pt) G.evo.ready = true; });
  G.toasts.push({ text: `✨ O quê? ${pt.name} está evoluindo!`, color: '#fde047', t: 3.5, big: 1 });
  sfx('boss');
}
function updateEvo(dt) {
  const ev = G.evo, P = G.P;
  if (!ev || !P) return;
  ev.t -= dt;
  const a = G.allies.find(x => x.pet && P.pets[x.slot] === ev.pt);
  if (a && Math.random() < 0.4) G.parts.push({ x: a.x + rand(-20, 20), y: a.y + rand(-20, 20), vx: 0, vy: -50, life: 0.6, color: '#fef9c3', size: 3 });
  if (ev.t > 0 || !ev.ready) return;
  G.evo = null;
  const ok = ev.ids.filter(id => POKE[id] && POKE[id].img);
  if (!ok.length) return;
  // evoluções ramificadas (ex.: Eevee) preferem o tipo do herói
  const same = ok.filter(id => POKE[id].types.includes(P.ptype));
  const id = pick(same.length ? same : ok), pt = ev.pt, old = pt.name;
  pt.pid = id; pt.name = POKE[id].name; pt.type = mainType(POKE[id]);
  if (a) { burst(a.x, a.y, '#fde047', 40); burst(a.x, a.y, '#ffffff', 30); G.fx.push({ k: 'ring', x: a.x, y: a.y, r: 0, R: 120, life: 0.8, max: 0.8, color: '#fde047' }); }
  G.toasts.push({ text: `🎉 Parabéns! ${old} evoluiu para ${pt.name}!`, color: '#fde047', t: 5, big: 1 });
  sfx('lvl');
  loadEvo(id);
  G.dirty = true;
  saveGame();
}

/* ---------- Montarias (como em Pokémon Let's Go) ---------- */
const RIDE_IDS = new Set([3, 6, 9, 18, 31, 34, 53, 59, 78, 85, 95, 111, 112, 115, 128, 130, 131, 142, 143, 149, 208, 229, 232, 234, 241, 248, 324, 373, 445]);
const FLY_RIDE = new Set([6, 18, 142, 149, 373]);
const canRide = pid => { const p = POKE[pid]; return !!p && (RIDE_IDS.has(pid) || (p.height >= 17 && !p.types.includes('ghost'))); };
const rideFlies = pid => FLY_RIDE.has(pid) || (canRide(pid) && petIsFlyer(pid));
function toggleRide() {
  const P = G.P;
  if (P.riding) { P.riding = false; text(P.x, P.y - 44, 'Desmontou', '#cbd5e1', 12); return; }
  if (P.wildT > 0 || P.lform) return text(P.x, P.y - 44, 'Transformado não dá para montar', '#fca5a5', 12);
  const pt = activePet(P);
  if (!pt || !G.allies.some(a => a.pet)) return G.toasts.push({ text: 'Chame um companheiro grande para montar (Arcanine, Rapidash, Onix, Lapras...).', color: '#fca5a5', t: 3 });
  if (!canRide(pt.pid)) return G.toasts.push({ text: `${pt.name} é pequeno demais para carregar você.`, color: '#fca5a5', t: 2.5 });
  if (inDungeonArea(P.x)) return G.toasts.push({ text: 'Não dá para montar dentro de masmorras.', color: '#fca5a5', t: 2 });
  P.riding = true;
  burst(P.x, P.y, '#fde68a', 16);
  text(P.x, P.y - 48, `Você montou em ${pt.name}!${rideFlies(pt.pid) ? ' (voando)' : ''}`, '#fde68a', 13);
  sfx('pot');
}
// companheiro que está carregando o herói: no Surf é quem sabe Surf; montado (ou na Forma Selvagem), o líder
const carrySlot = P => (!P ? -1 : P.surfing && !(P.wildT > 0) ? P.surfSlot : P.riding || P.wildT > 0 ? P.petIdx : -1);
const mountPid = P => { const pt = P && P.pets[P.surfing ? P.surfSlot : P.riding ? P.petIdx : -1]; return pt ? pt.pid : 0; };
// desenha a montaria embaixo do jogador; devolve quanto o jogador sobe
function drawMount(pid, wx, wy, x, y, face, moving, t) {
  const p = POKE[pid];
  if (!p || !p.img) { ensurePoke(pid); return 0; }
  const w = p.img.width * 1.9, h = p.img.height * 1.9, fl = rideFlies(pid) && !(G.P && G.P.surfing && !G.P.riding);
  const img = pmdFrame(pid, pmdTrack(pid, wx, wy), wx, wy, moving, face) || p.img;
  if (fl) {
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x, y + 26, w * 0.3, 6, 0, 0, 7); ctx.fill();
    const bob = Math.sin(t * 3) * 3;
    drawMon(img, p, x, y - 4 + bob, w, h, face, t, false, DG_BASE, wy, true, 1);
    return h * 0.35 + 10 - bob;
  }
  drawMon(img, p, x, y + 12, w, h, face, t, moving, wx, wy + 8, false, 1);
  return h * 0.3;
}

/* ---------- Forma Selvagem (Druida): vira o companheiro líder ---------- */
const wildDur = P => (hasS(P, 'lua') ? 18 : 12);
// tamanho da forma: 0 = Druida, 1 = Círculo da Terra (um pouco maior), 2 = Círculo da Lua (ainda maior)
const wildSizeK = P => (P.dynaT > 0 ? 3 : hasS(P, 'lua') ? 2 : hasS(P, 'terra') ? 1 : 0); // 3: Dynamax (gigante)
const WILD_SIZE = [1, 1.15, 1.3, 2.1];
function wildShape(P) {
  const pt = activePet(P);
  if (!pt || !POKE[pt.pid] || !G.allies.some(a => a.pet && a.slot === P.petIdx)) {
    text(P.x, P.y - 40, 'Chame um companheiro para usar a Forma Selvagem', '#fca5a5', 12); P.abilCd = 0.4; return false;
  }
  const before = maxHP(P);
  P.riding = false;
  P.wildT = wildDur(P); P.wildPid = pt.pid; P.wildType = mainType(POKE[pt.pid]); P.wildSlot = P.petIdx; P.abilCd = 1; // o primeiro golpe da forma sai logo
  P.hp += maxHP(P) - before; // os PV extras chegam cheios
  if (hasS(P, 'lua')) { P.hp = Math.min(maxHP(P), P.hp + maxHP(P) * 0.25); emitEvent({ t: 'heal', x: Math.round(P.x), y: Math.round(P.y), amt: Math.round(maxHP(P) * 0.15), name: P.name, quiet: 1, others: 1, r: 240 }); } // uivo: cura também os aliados perto
  if (hasS(P, 'terra')) G.zones.push({ k: 'raizes', x: P.x, y: P.y, r: 150, t: 6, wait: 0, every: 1, tick: 0 });
  burst(P.x, P.y, '#86efac', 30); burst(P.x, P.y, TYPE_COLORS[P.wildType], 24);
  emitEvent({ t: 'fx', x: Math.round(P.x), y: Math.round(P.y), r: 90, color: '#86efac' });
  text(P.x, P.y - 50, `🌿 Você virou ${pt.name}! [Espaço]: ${wildSigNext(P).nome}`, '#86efac', 14);
  sfx('lvl');
  return true;
}
function endWild(P) {
  P.wildT = 0; P.illuT = 0; P.dittoKey = null; P.dittoPid = 0; P.dittoType = null;
  if (P.cls === 'druida') P.abilCd = abilCd(P); // a recarga da Forma Selvagem começa agora
  P.hp = Math.min(P.hp, maxHP(P));
  burst(P.x, P.y, '#86efac', 22);
  text(P.x, P.y - 44, 'Você voltou à forma normal', '#cbd5e1', 12);
}
function wildTick(P, dt) {
  if (!(P.wildT > 0)) return;
  P.wildT -= dt;
  if (P.illuT > 0) { // a Ilusão acaba no tempo ou ao levar dano
    if ((P.illuT -= dt) <= 0) { P.illuT = 0.01; illuEnd(P, 'A ilusão se desfez'); }
    else if (P.hp < P.illuHp) illuEnd(P, 'O golpe desfez a ilusão!');
    else P.illuHp = P.hp;
  }
  if (P.wildT <= 0 || P.petIdx !== P.wildSlot || !activePet(P) || activePet(P).pid !== P.wildPid) endWild(P);
  else if (Math.random() < 0.12) G.parts.push({ x: P.x + rand(-16, 16), y: P.y + rand(-10, 14), vx: rand(-10, 10), vy: -30, life: 0.6, color: Math.random() < 0.5 ? '#86efac' : TYPE_COLORS[P.wildType], size: 3 });
}
/* Golpe da forma: na Forma Selvagem o especial solta um golpe do Pokémon (os de assinatura dele, como os chefes usam,
 * ou os do tipo). O aviso aparece verde no chão para todo o grupo; só quem lançou calcula o dano nos inimigos. */
let WSIG_CD = 4.5, WSIG_K = 0.8, WSIG_R = 0.7;
const ILLU_T = 4, ILLU_K = 1.5; // Ilusão: dura 4 s; a Explosão Noturna saindo do disfarce bate 50% mais forte
const illuNet = P => (P && P.wildT > 0 && P.illuT > 0 ? P.illuPid : 0);
function illuEnd(P, why) {
  if (!(P.illuT > 0)) return;
  P.illuT = 0; burst(P.x, P.y, '#7c3aed', 18);
  if (why) { text(P.x, P.y - 44, why, '#c4b5fd', 12); P.abilCd = Math.max(P.abilCd, 3); }
}
const wildSigNext = P => (P.illuT > 0 ? SIG_MOVES.explosaonoturna : SIG_MOVES[P.dittoKey || (P.wildT > 0 ? wildSigKey(P.wildPid, P.wildType) : lformSigKey(P))]); // sempre o mesmo golpe para cada Pokémon (o Ditto: o copiado)
// Ditto: depois de usar o golpe copiado, volta a ser Ditto
function dittoBack(P) {
  if (!P.dittoKey) return;
  P.dittoKey = null; P.dittoPid = 0; P.dittoType = null;
  burst(P.x, P.y, '#c084fc', 18); text(P.x, P.y - 44, 'Voltou a ser Ditto', '#d8b4fe', 11);
}
function wildSig(P) {
  if (P.abilCd > 0) return;
  if (!inDungeonArea(P.x) && inTown(P.x, P.y)) { text(P.x, P.y - 40, '🕊️ A vila é zona de paz', '#fef3c7', 12); return; }
  let S = wildSigNext(P);
  const t = aimPoint(P, 420), a = Math.atan2(t.y - P.y, t.x - P.x);
  if (S.u && wildUtil(P, S, t)) { dittoBack(P); return; }
  if (S.u === 'illu') { // Zoroark: disfarça de um Pokémon na mira
    const mw = mouseWorld(), dm = o => Math.hypot(o.x - mw.x, o.y - mw.y) - (o.r || 0);
    const e = G.enemies.filter(o => o.hp > 0 && !o.dead && !o.boss && dm(o) < 120 && Math.hypot(o.x - P.x, o.y - P.y) < 700).sort((p, q) => dm(p) - dm(q))[0];
    if (!e) { text(P.x, P.y - 40, 'Mire em um Pokémon para se disfarçar', '#cbd5e1', 12); P.abilCd = 0.5; return; }
    P.illuPid = e.pid; P.illuT = ILLU_T; P.illuHp = P.hp; P.abilCd = 0.4;
    burst(P.x, P.y, '#7c3aed', 24);
    text(P.x, P.y - 58, `🦊 Disfarçado de ${e.name}! Os ${e.name} não te atacam por ${ILLU_T}s`, '#c4b5fd', 13);
    return;
  }
  const surpresa = P.illuT > 0; // Explosão Noturna saindo do disfarce
  if (surpresa) illuEnd(P);
  if (S.u === 'copy') { // Ditto: o 1º toque vira o Pokémon na mira (e guarda o golpe dele); o 2º usa o golpe e volta a ser Ditto
    const mw = mouseWorld(), dm = o => Math.hypot(o.x - mw.x, o.y - mw.y) - (o.r || 0);
    const e = G.enemies.filter(o => o.hp > 0 && !o.dead && dm(o) < 120 && Math.hypot(o.x - P.x, o.y - P.y) < 700).sort((p, q) => dm(p) - dm(q))[0];
    if (!e) { text(P.x, P.y - 40, 'Mire em um Pokémon para copiar', '#cbd5e1', 12); P.abilCd = 0.5; return; }
    let k = wildSigKey(e.pid, e.type);
    if (!SIG_MOVES[k] || SIG_MOVES[k].u === 'copy') k = 'hiperraio';
    P.dittoKey = k; P.dittoPid = e.pid; P.dittoType = e.type;
    text(P.x, P.y - 58, `🟣 Virou ${e.name}! [Espaço]: ${SIG_MOVES[k].nome}`, '#d8b4fe', 13);
    burst(P.x, P.y, '#c084fc', 22); P.abilCd = 0.4;
    return;
  }
  if (S.u === 'dig') { // Escavar: some no chão e sai embaixo do alvo
    burst(P.x, P.y, '#a16207', 16);
    if (walkableR(t.x, t.y, 10) && !solidR(t.x, t.y, 10)) { P.x = t.x; P.y = t.y; }
    P.invis = Math.max(P.invis || 0, 0.5); P.dodgeT = Math.max(P.dodgeT || 0, 0.5);
  }
  const list = S.f(P, t, a);
  // no Druida os golpes chegam menos longe que nos chefes (WSIG_R): tudo encolhe em direção a ele
  for (const o of list) {
    o.x = Math.round(P.x + (o.x - P.x) * WSIG_R); o.y = Math.round(P.y + (o.y - P.y) * WSIG_R);
    if (o.s === 'l') o.len = Math.round(o.len * WSIG_R); else if (o.s === 'm') o.dur = +(o.dur * WSIG_R).toFixed(2); else o.r = Math.round(o.r * Math.sqrt(WSIG_R));
    o.d = +Math.max(0.3, o.d * 0.45).toFixed(2); o.fx = S.fx; if (S.ust) o.ust = S.ust; if (surpresa) o.k = ILLU_K; // o aviso do jogador é bem mais curto que o dos chefes
  }
  if (S.dash) P.dash = { a, t: 0.22, trailT: 0 }; // investidas: o Druida avança junto
  P.abilCd = surpresa ? SIG_MOVES.ilusao.cd : S.cd || WSIG_CD; P.shotT = G.time;
  G.wsig = (G.wsig || 0) + 1;
  emitEvent({ t: 'atele', l: list, nm: S.nome, bx: Math.round(P.x), by: Math.round(P.y), ty: P.dittoType || (P.wildT > 0 ? P.wildType : pType(P)), cid: G.wsig, lv: P.lvl });
  dittoBack(P);
  if (hasT(P, 'barreira')) { P.shield = Math.max(P.shield || 0, Math.round(maxHP(P) * 0.08)); P.shieldT = Math.max(P.shieldT || 0, 4); }
}
// golpes de suporte sem aviso no chão (clima, cura, Splash); devolve true se já resolveu
function wildUtil(P, S, t) {
  if (S.u === 'wx') {
    if (inDungeonArea(P.x)) { text(P.x, P.y - 40, 'Aqui dentro o tempo não muda', '#cbd5e1', 12); P.abilCd = 0.5; return true; }
    const z = zoneAt(P.x, P.y);
    if (!(z >= 1 && z <= 5)) { text(P.x, P.y - 40, 'Na cidade o tempo não muda', '#cbd5e1', 12); P.abilCd = 0.5; return true; }
    emitEvent({ t: 'wxset', z, k: S.wx, dur: 25, name: P.name });
  } else if (S.u === 'heal') {
    emitEvent({ t: 'heal', x: Math.round(P.x), y: Math.round(P.y), amt: Math.round(roll(2 + Math.floor(P.lvl / 4), 8) + A(P, 'VIG')), name: P.name, r: 240 });
    emitEvent({ t: 'fx', x: Math.round(P.x), y: Math.round(P.y), r: 240, color: S === SIG_MOVES.luzlua ? '#e0e7ff' : '#86efac' });
  } else if (S.u === 'buff') {
    emitEvent({ t: 'buff', k: S.bk, x: Math.round(P.x), y: Math.round(P.y), dur: S.dur, name: P.name });
    emitEvent({ t: 'fx', x: Math.round(P.x), y: Math.round(P.y), r: 240, color: S.bk === 'selo' ? '#fde68a' : S.bk === 'furia' ? '#ef4444' : '#e2e8f0' });
  } else if (S.u === 'nada') {
    for (let i = 0; i < 14; i++) G.parts.push({ x: P.x + rand(-14, 14), y: P.y + 10, vx: rand(-60, 60), vy: -rand(80, 180), life: 0.6, color: '#7dd3fc', size: 3 });
    text(P.x, P.y - 50, 'Mas nada aconteceu!', '#e5e7eb', 14);
  } else return false;
  text(P.x, P.y - 62, S.nome, '#86efac', 15);
  P.abilCd = S.cd || WSIG_CD; P.shotT = G.time;
  return true;
}
// dano (ou status) de um golpe da forma em um inimigo (só no jogador que lançou)
function wildSigHit(o, e) {
  const P = G.P, k = o.hit || (o.hit = new Set());
  if (k.has(e.id) || !P) return;
  k.add(e.id);
  if (o.ust) { if (!e.st) inflict(e, o.ust); return; } // golpe de status: só o efeito
  abilHit(e, (roll(2 + Math.floor(P.lvl / 4), 8) + A(P, 'POD')) * WSIG_K * 12 / wildDur(P) * (o.k || 1), o.ty); // forma mais longa (Lua) = mais golpes, cada um um pouco mais fraco
}

// desenha o Druida transformado: o Pokémon no lugar do herói, com os pés no mesmo ponto
function drawWildForm(pid, wx, wy, x, y, face, moving, alpha, ptype, sk, mul = 1, ev) {
  const p = POKE[pid];
  if (!p || !p.img) { ensurePoke(pid); return false; }
  const ih = p.img.height, k = clamp(1.9, 44 / ih, 92 / ih) * WILD_SIZE[sk || 0] * mul, w = p.img.width * k, h = ih * k;
  if (ptype) {
    ctx.strokeStyle = TYPE_COLORS[ptype]; ctx.lineWidth = 2; ctx.globalAlpha = (0.6 + Math.sin(G.time * 6) * 0.2) * alpha;
    ctx.beginPath(); ctx.ellipse(x, y + 16, Math.max(20, w * 0.36), 7, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
  }
  const img = pmdFrame(pid, pmdTrack(pid, wx, wy), wx, wy, moving, face, ev) || p.img;
  drawMon(img, p, x, y + 17 - h * 0.42, w, h, face, G.time, moving, wx, wy + 17 - h * 0.42, petIsFlyer(pid), alpha);
  return true;
}

/* ---------- Comportamento em jogo ---------- */
function syncPet() {
  const P = G.P;
  const slots = P.petAct.filter(i => P.pets[i]).slice(0, petSlots(P));
  G.allies = G.allies.filter(a => !a.pet || (slots.includes(a.slot) && P.pets[a.slot].pid === a.pid));
  slots.forEach((i, n) => {
    const pt = P.pets[i];
    let a = G.allies.find(x => x.pet && x.slot === i);
    if (!a && POKE[pt.pid]) { a = { pet: true, slot: i, pid: pt.pid, type: pt.type, lvl: pt.lvl, x: P.x - 30, y: P.y + 20, cd: 1 + n * 0.3, spT: 4 + n, t: 0, face: 1 }; G.allies.push(a); }
    if (a) a.lvl = pt.lvl;
  });
  // o líder vai na frente da lista (montaria e HMs)
  G.allies.sort((a, b) => (b.pet && b.slot === P.petIdx) - (a.pet && a.slot === P.petIdx));
}

function addSpirit(pid) {
  const P = G.P;
  if (!POKE[pid] || G.allies.filter(a => a.ghost).length >= 4) return;
  const p = POKE[pid];
  G.allies.push({ ghost: true, pid, type: mainType(p), x: P.x, y: P.y, ttl: 20, cd: 0.5, t: 0, face: 1 });
  text(P.x, P.y - 50, `💀 ${p.name} se ergue como espírito!`, '#c4b5fd', 13);
}

function updateAllies(dt) {
  const P = G.P;
  if (!P) { G.allies = []; return; }
  syncPet();
  updateEvo(dt);
  G.allies = G.allies.filter(a => a.ttl === undefined || (a.ttl -= dt) > 0);
  const n = G.allies.length;
  G.allies.forEach((a, i) => {
    a.t += dt;
    // fica atrás do herói em relação à mira, mas o ângulo gira devagar e a velocidade é limitada
    // (antes, mirar perto do herói fazia o ponto pular para o outro lado e o Pokémon atravessar a tela)
    const want = P.aim + Math.PI + (i - (n - 1) / 2) * 0.8;
    if (a.ang === undefined) a.ang = want;
    a.ang += clamp(Math.atan2(Math.sin(want - a.ang), Math.cos(want - a.ang)), -3 * dt, 3 * dt);
    const tx = P.x + Math.cos(a.ang) * 46, ty = P.y + Math.sin(a.ang) * 46;
    const ox = a.x, dd = Math.hypot(tx - a.x, ty - a.y), step = Math.min(dd, Math.max(moveSpeed(P) * 1.3, dd * 6) * dt);
    if (dd > 0.01) { a.x += (tx - a.x) / dd * step; a.y += (ty - a.y) / dd * step; }
    if (Math.hypot(a.x - P.x, a.y - P.y) > 400 || !walkable(a.x, a.y)) { a.x = P.x; a.y = P.y; }
    a.moving = Math.abs(a.x - ox) > 0.3;
    if (a.pet && a.pid === 132) dittoLook(a, dt);
    if (a.pet && a.slot === carrySlot(P)) { a.x = P.x; a.y = P.y; return; } // está carregando o jogador (ou o Druida virou ele)
    if (a.rageT > 0) a.rageT -= dt;
    const tr = a.pet && petTrait(a.pid);
    if (tr) traitTick(P, a, tr, dt);
    if (tr && tr.dmg === 0) return; // suporte puro: não ataca
    a.cd -= dt;
    if (a.pet) a.spT -= dt;
    if (a.cd > 0 || (G.evo && a.pet)) return;
    if (!inDungeonArea(P.x) && inTown(P.x, P.y)) { a.cd = 0.3; return; } // paz na vila
    let best = null, bd = tr && tr.k === 'atirador' ? 400 + 160 * trK(tr, a.lvl) : 400;
    for (const e of G.enemies) {
      if (e.hp <= 0) continue;
      const dd = Math.hypot(e.x - a.x, e.y - a.y);
      if (dd < bd) { bd = dd; best = e; }
    }
    if (!best) { a.cd = 0.3; return; }
    const shotAng = Math.atan2(best.y - a.y, best.x - a.x);
    a.shotT = G.time; a.shotA = shotAng; // sprite animado: vira e ataca
    a.face = Math.cos(shotAng) >= 0 ? 1 : -1;
    const col = TYPE_COLORS[a.type];
    const far = tr && tr.k === 'atirador';
    if (a.pet && a.slot === P.petIdx && P.dynaT > 0) { dynaBlast(a, best, col); a.cd = 1.1; return; } // Dynamax: todo golpe é um Golpe Max em área
    if (a.pet && a.spT <= 0) {
      if (tr && tr.k === 'explosao') traitBlast(a, best, col);
      else {
        // golpe especial: leque de projéteis mais fortes
        const shots = 3 + Math.floor(a.lvl / 10) * 2;
        for (let s = 0; s < shots; s++) spawnPB({ x: a.x, y: a.y, a: shotAng + (s - (shots - 1) / 2) * 0.16, spd: far ? 560 : 420, life: far ? 1.3 : 1.1, r: 8, color: col, shape: 'orb', ally: a, sp: 1 });
        text(a.x, a.y - 34, `${POKE[a.pid] ? POKE[a.pid].name : ''} usou ${MOVES[a.type] || 'Investida'}!`, col, 13);
      }
      if (tr && tr.k === 'rugido') traitRoar(a);
      a.spT = (a.lvl >= 15 ? 5 : 6.5) * (hasT(P, 'mentor') ? 0.7 : 1);
    } else {
      // Várias Cabeças: um tiro por cabeça, em leque
      const n = tr && tr.k === 'cabecas' ? HEADS[a.pid] || 1 : 1;
      for (let s = 0; s < n; s++) spawnPB({ x: a.x, y: a.y, a: shotAng + (s - (n - 1) / 2) * 0.12, spd: far ? 560 : 380, life: far ? 1.3 : 1.1, r: 5, color: col, shape: 'orb', ally: a });
    }
    a.cd = (a.ghost ? 1.2 : 0.9) / (a.rageT > 0 ? 1.6 : 1);
  });
}

// traços que agem sozinhos: curar, dar escudo, bloquear balas
function traitTick(P, a, tr, dt) {
  if (tr.heal) {
    a.trT = (a.trT === undefined ? 4 : a.trT) - dt;
    if (a.trT <= 0 && (P.hp < maxHP(P) || P.pstT > 0)) { a.trT = tr.heal[1]; curePlayerStatus(P); const h = Math.max(1, Math.round(maxHP(P) * tr.heal[0] * trK(tr, a.lvl))); P.hp = Math.min(maxHP(P), P.hp + h); text(P.x, P.y - 40, `🥚 +${h}`, '#86efac', 13); burst(P.x, P.y, '#fbcfe8', 12); }
  } else if (tr.k === 'escudo') {
    a.trT = (a.trT === undefined ? 4 : a.trT) - dt;
    if (a.trT <= 0) { a.trT = 18; const k = trK(tr, a.lvl), cap = maxHP(P) * 0.08 * k; if ((P.shield || 0) < cap) { P.shield = Math.round(Math.min(cap, (P.shield || 0) + maxHP(P) * 0.04 * k)); P.shieldT = Math.max(P.shieldT || 0, 8); text(P.x, P.y - 40, '🛡 Couraça!', '#93c5fd', 12); } }
  } else if (tr.k === 'guarda') {
    for (const b of G.eb) if (!b.dead && Math.abs(b.x - a.x) < 24 && Math.abs(b.y - a.y) < 24) { b.dead = true; burst(b.x, b.y, '#fde68a', 4); }
  }
}
// Explosivo: o especial explode no alvo e acerta todos em volta
function traitBlast(a, t, col) {
  burst(t.x, t.y, col, 26); burst(t.x, t.y, '#fde68a', 14);
  G.fx.push({ k: 'ring', x: t.x, y: t.y, r: 0, R: 80, life: 0.4, max: 0.4, color: col, fill: true });
  for (const e of G.enemies) if (e.hp > 0 && !e.dead && Math.hypot(e.x - t.x, e.y - t.y) < 80 + (e.r || 12)) allyHit(e, a, 2);
  text(a.x, a.y - 34, `${POKE[a.pid] ? POKE[a.pid].name : ''} usou Explosão!`, col, 13); sfx('boom');
}
// Voz Potente: o especial apaga as balas inimigas em volta
function traitRoar(a) {
  let n = 0;
  const R = Math.round(100 * traitK(a.lvl, TRAIT_CAP.rugido));
  for (const b of G.eb) if (!b.dead && Math.hypot(b.x - a.x, b.y - a.y) < R) { b.dead = true; n++; }
  G.fx.push({ k: 'ring', x: a.x, y: a.y, r: 0, R, life: 0.45, max: 0.45, color: '#e9d5ff' });
  if (n) text(a.x, a.y - 48, `🔊 ${n} balas apagadas`, '#e9d5ff', 12);
}

// Ditto copia a aparência do Pokémon mais perto (Transformação)
function dittoLook(a, dt) {
  let best = null, bd = 450;
  for (const e of G.enemies) { const dd = Math.hypot(e.x - a.x, e.y - a.y); if (e.hp > 0 && dd < bd && POKE[e.pid] && POKE[e.pid].img) { bd = dd; best = e; } }
  if (best) {
    a.lookT = 4;
    if (a.look !== best.pid) { a.look = best.pid; burst(a.x, a.y, '#c4b5fd', 18); text(a.x, a.y - 30, `Ditto usou Transformação! (${best.p.name})`, '#c4b5fd', 12); }
  } else if (a.look && (a.lookT -= dt) <= 0) { a.look = 0; burst(a.x, a.y, '#c4b5fd', 12); }
}

function petDmg(a) {
  const P = G.P;
  if (a.ghost) return Math.ceil((roll(1, 8) + Math.floor(P.lvl / 2)) * 1.3);
  const p = POKE[a.pid], st = p ? p.stats : {};
  const f = clamp(Math.max(st.attack || 60, st['special-attack'] || 60) / 80, 0.7, 1.7);
  return Math.round((roll(1 + Math.floor(a.lvl / 8), 8) + Math.floor(a.lvl / 2)) * f);
}
function allyHit(e, a, sp) {
  const P = G.P;
  // com vários companheiros fora, cada um bate menos (4 juntos ≈ 2,5× um sozinho)
  const nPets = G.allies.filter(x => x.pet).length;
  let dmg = petDmg(a) * (1 + M(P, 'pet')) * (sp ? 1.5 : 1) * (a.ghost ? 1 : [1, 0.8, 0.7, 0.62][Math.max(0, nPets - 1)] || 0.62);
  if (P.subclass === 'feras') dmg *= 2;
  if (a.pet && a.slot === P.petIdx) dmg *= boostMul(P); // Megaevolução e Dynamax
  if (P.ferasT > 0) dmg *= 1 + P.ferasK; // Bênção das Feras (Clérigo)
  const ab = !a.ghost && petAbility(a.pid), tr = !a.ghost && petTrait(a.pid);
  dmg *= abilDmgMul(ab) * hmDmgMul(a.pid) * (tr ? tr.dmg : 1);
  if (tr && tr.k === 'cabecas' && !sp) dmg /= HEADS[a.pid] || 1; // o dano é dividido entre as cabeças
  if (sp === 2) dmg *= 0.8; // explosão: cada Pokémon da área leva um pouco menos
  const r = typed(P, e, Math.max(1, Math.round(dmg)), a.type, true);
  dealDamage(e, r.dmg);
  hitText(e, r.dmg, r.eff, false, true);
  if (tr && tr.k === 'drenar' && P.hp > 0) P.hp = Math.min(maxHP(P), P.hp + r.dmg * 0.015 * trK(tr, a.lvl));
  // habilidade do companheiro (ex.: Canção de Ninar do Jigglypuff faz dormir); a chance cresce com o nível, como os traços
  if (ab && !e.dead && e.hp > 0 && !e.st && Math.random() < ab.ch * (a.pet ? traitK(a.lvl) : 1)) { const st = stPick(ab.st); if (st === 2 && a.type === 'electric') e.shockT = G.time + STATUS[2].dur; inflict(e, st); }
}

/* ---------- Captura ---------- */
// A Poké Ball comum perde força com o nível do Pokémon: −2 por nível acima do 11.
// Com o alvo quase sem vida e o herói no mesmo nível: ~45% no Nv 13, ~35% no Nv 14, ~15% no Nv 16 e só 20 natural do Nv 17 em diante.
const POKE_BALL_FREE = 11;
const BALLS = { poke: { nome: 'Poké Ball', icon: '⚪', bonus: 0 }, grande: CONS.grande, ultra: CONS.ultra };
// [C] / LB: troca o companheiro líder pelo próximo que está na Poké Ball (se todos já estão fora, passa a liderança)
function cyclePet() {
  const P = G.P;
  if (!P || G.evo) return;
  if (!P.pets.length) return G.toasts.push({ text: 'Você ainda não tem companheiros. Capture um com a Poké Ball!', color: '#fca5a5', t: 2.5 });
  if ((G.petSwapT || 0) > G.time) return;
  G.petSwapT = G.time + 0.4;
  const bench = P.pets.map((_, i) => i).filter(i => !P.petAct.includes(i));
  if (!P.petAct.length) P.petAct = [bench[0]];
  else if (!bench.length) P.petAct.push(P.petAct.shift());
  else { const cur = P.petAct[0], next = bench.find(i => i > cur); P.petAct[0] = next !== undefined ? next : bench[0]; }
  P.petIdx = P.petAct[0];
  const pt = P.pets[P.petIdx];
  G.toasts.push({ text: `⚪ Vai, ${pt.name}! (Nv ${pt.lvl})`, color: '#86efac', t: 2 });
  sfx('pick');
  G.dirty = true;
  saveGame();
}
// B (controle) / [G]: troca a bola que o F joga (pula as que estão em falta)
function cycleBall() {
  const P = G.P, ks = Object.keys(BALLS), cur = ks.indexOf(P.ballSel || 'poke');
  let k = ks[cur];
  for (let n = 1; n <= ks.length; n++) { const c = ks[(cur + n) % ks.length]; if (ballCount(P, c) > 0) { k = c; break; } }
  if (k === (P.ballSel || 'poke') && ballCount(P, k) <= 0) return G.toasts.push({ text: 'Você está sem Poké Balls.', color: '#fca5a5', t: 2 });
  P.ballSel = k;
  G.toasts.push({ text: `${BALLS[k].icon} F agora joga: ${BALLS[k].nome} (×${ballCount(P, k)})`, color: '#e5e7eb', t: 2 });
  sfx('pick');
  G.dirty = true;
}
const ballCount = (P, k) => (k === 'poke' ? P.balls : P.bag[k] || 0);
// rolagem de captura: d20 + nível/2 + bônus da bola contra uma CD que cai com a vida do alvo
// chance mínima de cada bola (faces do d20 que sempre prendem): Poké 5% (20), Great 10% (19-20), Ultra 15% (18-20)
const BALL_AUTO = { poke: 1, grande: 2, ultra: 3 };
// CD sobe com o nível do Pokémon e com a vida que ainda tem
function catchRoll(P, e, k) {
  const elv = e.lvl || e.zone * 5;
  const dc = 6 + Math.floor(elv * 0.6) + (e.alfa ? 4 : 0) + Math.round(e.hp / e.maxHp * 10) - (e.kind === 4 ? 6 : 0);
  const pen = k === 'poke' ? Math.max(0, elv - POKE_BALL_FREE) * 2 : 0;
  const mod = Math.floor(P.lvl / 2) + (hasT(P, 'domador') ? 4 : 0) + BALLS[k].bonus + M(P, 'cap') - pen;
  return { dc, pen, mod, chance: clamp((21 - dc + mod) / 20, BALL_AUTO[k] / 20, 1) };
}
// forceE/forceK: alvo e bola já escolhidos (botão de captura do celular)
function throwBall(forceE, forceK) {
  const P = G.P;
  let k = (forceK && ballCount(P, forceK) > 0 && forceK) || P.ballSel || 'poke';
  if (ballCount(P, k) <= 0) k = ['ultra', 'grande', 'poke'].find(b => ballCount(P, b) > 0);
  if (!k) { text(P.x, P.y - 40, 'Sem Poké Balls!', '#fca5a5', 13); return; }
  const mw = mouseWorld();
  let e = null, bd = 1e9;
  if (forceE) e = forceE;
  else if (typeof PAD !== 'undefined' && PAD.on) {
    // no controle a bola usa a mesma faixa da mira assistida dos ataques, com o mesmo alcance do mouse
    const cone = padCone(PAD.rm || 0, true);
    for (const o of G.enemies) {
      const dx = o.x - P.x, dy = o.y - P.y, dist = Math.hypot(dx, dy);
      if (o.hp <= 0 || o.dead || dist > 360) continue;
      const da = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - PAD.aim), Math.cos(Math.atan2(dy, dx) - PAD.aim)));
      const sc = da * 300 + dist * 0.3;
      if (da < cone && sc < bd) { bd = sc; e = o; }
    }
  } else for (const o of G.enemies) {
    if (o.hp <= 0) continue;
    const dd = Math.hypot(o.x - mw.x, o.y - mw.y);
    if (dd < o.r + 60 && dd < bd && Math.hypot(o.x - P.x, o.y - P.y) < 360) { bd = dd; e = o; }
  }
  if (!e) { text(P.x, P.y - 40, 'Mire num Pokémon próximo', '#cbd5e1', 12); return; }
  if (e.boss) { text(e.x, e.y - e.h / 2, 'Não pode ser capturado!', '#fca5a5', 13); return; }
  if (k === 'poke') P.balls--; else P.bag[k]--;
  G.dirty = true;
  const { dc, pen, mod } = catchRoll(P, e, k);
  const nat = d(20), total = nat + mod;
  const ok = nat > 20 - BALL_AUTO[k] || total >= dc, rollTxt = `${BALLS[k].icon} 🎲 ${nat}${total - nat >= 0 ? '+' : ''}${total - nat} vs CD ${dc}`;
  if (pen && !ok && !G.ballTip) { G.ballTip = 1; G.toasts.push({ text: '⚪ Essa Poké Ball não segurou... será que é forte o bastante?', color: '#fde68a', t: 8 }); }
  // a bola voa em arco até o Pokémon; o resultado sai quando ela chega
  const dist = Math.hypot(e.x - P.x, e.y - P.y);
  G.throws = G.throws || [];
  G.throws.push({ k, e, x0: P.x, y0: P.y - 10, t: 0, dur: clamp(dist / 700, 0.22, 0.5), ok, rollTxt });
  sfx('ui');
}
function updateThrows(dt) {
  if (!G.throws || !G.throws.length) return;
  for (const b of G.throws) {
    b.t += dt;
    if (b.t < b.dur) continue;
    b.done = true;
    const e = b.e;
    if (e.dead || e.hp <= 0 || !G.emap.has(e.id)) { text(e.x, e.y - 20, 'A Poké Ball caiu no chão...', '#cbd5e1', 12); continue; }
    G.fx.push({ k: 'ring', x: e.x, y: e.y, r: 0, R: e.r + 20, life: 0.5, max: 0.5, color: b.k === 'ultra' ? '#facc15' : b.k === 'grande' ? '#60a5fa' : '#f87171' });
    if (b.ok && G.P) capture(e, b.rollTxt, b.k);
    else { text(e.x, e.y - e.h / 2 - 10, `Escapou! (${b.rollTxt.replace(/^\S+ /, '')})`, '#fca5a5', 13); e.flash = 0.2; burst(e.x, e.y, '#f87171', 10); sfx('pick'); }
  }
  G.throws = G.throws.filter(b => !b.done);
}
function drawThrows(ox, oy) {
  if (!G.throws) return;
  for (const b of G.throws) {
    const p = Math.min(1, b.t / b.dur), tx = b.e.x, ty = b.e.y;
    const x = b.x0 + (tx - b.x0) * p + ox, y = b.y0 + (ty - b.y0) * p - Math.sin(p * Math.PI) * 50 + oy;
    const top = b.k === 'ultra' ? '#fbbf24' : b.k === 'grande' ? '#3b82f6' : '#ef4444';
    // sombra no chão
    ctx.beginPath(); ctx.ellipse(b.x0 + (tx - b.x0) * p + ox, b.y0 + (ty - b.y0) * p + oy + 12, 6, 2.5, 0, 0, 7); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.rotate(b.t * 18);
    ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI); ctx.fill();
    ctx.fillStyle = top; ctx.beginPath(); ctx.arc(0, 0, 7, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.stroke();
    ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, 7); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

function capture(e, rollTxt, k = 'poke') {
  const P = G.P;
  e.hp = 0; e.dead = true;
  // o companheiro vem no nível em que foi capturado; os da torre podem passar do 30, mas aí não sobem mais (nem com Doce Raro)
  const lvl = e.lvl > PET_MAX ? e.lvl : clamp(e.lvl || e.zone * 5 - 4, 1, 28);
  const mon = { pid: e.pid, name: e.p.name, type: e.type, lvl, xp: 0 };
  dexCatch(P, e.pid);
  const toPC = P.pets.length >= petCap(P);
  if (toPC) { P.box = P.box || []; P.box.push(mon); G.toasts.push({ text: `💻 Equipe cheia: ${e.p.name} foi para o PC. Troque num PC das cidades.`, color: '#93c5fd', t: 4.5 }); }
  else { P.pets.push(mon); if (P.petAct.length < petSlots(P)) { P.petAct.push(P.pets.length - 1); P.petIdx = P.petAct[0]; } }
  loadEvo(e.pid);
  burst(e.x, e.y, '#f87171', 30);
  burst(e.x, e.y, '#ffffff', 20);
  G.toasts.push({ text: `Você capturou ${e.p.name} (Nv ${lvl})! ${rollTxt}`, color: '#86efac', t: 3.5 });
  sfx('lvl');
  if (isHost()) hostRemoveCaptured(e.id);
  else if (NET.host && NET.host.open) NET.host.send({ t: 'cap', id: e.id });
  questProgress('captura', { types: e.p.types, zone: e.zone });
  if (G.remotes.size) { if (duoNear(P)) questProgress('duoCaptura', { types: e.p.types }); emitEvent({ t: 'cap2', x: Math.round(e.x), y: Math.round(e.y), types: e.p.types }); } // conta para o parceiro também
  questProgress('pegar', { pid: e.pid });
  if (inDungeonArea(e.x) && (dungeonAt(e.x) || {}).floor) questProgress('tCaptura');
  if (e.alfa) questProgress('pegaralfa');
  questProgress('pesquisa', { pid: e.pid, zone: e.zone });
  if (isNight()) questProgress('noturno', { zone: e.zone });
  if (k !== 'poke') questProgress('bolaboa', { zone: e.zone });
  storyCapture(P, e, k);
  G.dirty = true;
  saveGame();
}

function hostRemoveCaptured(id) {
  const e = G.emap.get(id);
  if (!e) return;
  e.dead = true;
  G.emap.delete(id);
  G.enemies = G.enemies.filter(x => x.id !== id);
  if (e.kind === 4) hostEventTargetGone(e, true);
}

/* ---------- Desenho e rede ---------- */
const alliesToNet = () => G.allies.filter(a => !(a.pet && a.slot === carrySlot(G.P))).map(a => [a.look || a.pid, Math.round(a.x), Math.round(a.y), a.ghost ? 1 : 0, allyScale(a)]);
const pokeLoading = new Set();
function ensurePoke(id) {
  if (POKE[id] || pokeLoading.has(id)) return;
  pokeLoading.add(id);
  loadPokedex([id]).finally(() => { pokeLoading.delete(id); if (G) G.dirty = true; });
}

function drawAlly(pid, wx, wy, ox, oy, ghost, t, face, moving, evolving, lvl, ev) {
  const p = POKE[pid];
  if (!p || !p.img) { ensurePoke(pid); return; }
  const x = wx + ox, y = wy + oy;
  const k = evolving ? 1 + Math.sin(G.time * 18) * 0.15 : 1;
  const w = p.img.width * 1.6 * k, h = p.img.height * 1.6 * k;
  const fr = ghost ? null : pmdFrame(pid, pmdTrack(pid, wx, wy), wx, wy, moving, face, ev);
  const pisca = evolving && Math.floor(G.time * 8) % 2;
  const img = ghost ? ghostImg(p) : fr ? (pisca ? pmdTint(fr, '#fff', 1) : fr) : pisca ? whiteImg(p) : p.img;
  drawMon(img, p, x, y, w, h, face, t, moving, wx, wy, ghost || petIsFlyer(pid), ghost ? 0.55 : 1);
  if (!ghost) {
    ctx.font = 'bold 10px Barlow Semi Condensed, system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#f87171';
    ctx.fillText(lvl ? `♥ ${lvl}` : '♥', x, y - h / 2 - 4);
  }
}
const ghostImg = p => variantImg(p, 'imgG', (x, im, c) => {
  x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = 0.6; x.fillStyle = '#a78bfa'; x.fillRect(0, 0, c.width, c.height);
});

function petIconUrl(pid) {
  const p = POKE[pid];
  if (!p || !p.img) { ensurePoke(pid); return ''; }
  if (!p.url) { try { p.url = p.img.toDataURL ? p.img.toDataURL() : ''; } catch (e) { p.url = ''; } }
  return p.url;
}

/* ---------- PC (nas cidades): guarda os Pokémon que não cabem na equipe ---------- */
// mexe na equipe mantendo quem está fora da Poké Ball (petAct guarda índices)
function teamEdit(P, fn) {
  const out = P.petAct.map(i => P.pets[i]);
  fn();
  P.petAct = out.map(m => P.pets.indexOf(m)).filter(i => i >= 0).slice(0, petSlots(P));
  // quem saiu estava fora da Poké Ball? o próximo da equipe assume o lugar
  for (let i = 0; i < P.pets.length && P.petAct.length < Math.min(petSlots(P), out.length || 1); i++) if (!P.petAct.includes(i)) P.petAct.push(i);
  P.petIdx = P.petAct.length ? P.petAct[0] : -1;
  G.dirty = true; saveGame();
}
// janela do PC: a equipe em cima, a ficha de quem está selecionado no meio e o PC embaixo, com busca, filtro de tipo e ordem.
// Clique seleciona (um da equipe + um do PC = troca; dois da equipe = trocam de lugar). Duplo clique ou arrastar leva direto
// de um lado para o outro. Favoritos (★) ficam sempre no começo do PC. Passar o mouse mostra a ficha (dano, cura, traço...).
const PC_SORT = { chegada: 'Chegada', nivel: 'Nível', poder: 'Poder', nome: 'Nome', dex: 'Nº Pokédex', tipo: 'Tipo' };
const monTypes = m => (POKE[m.pid] ? POKE[m.pid].types : [m.type]);
function openPC(n) {
  G.pcRef = n; G.pcSelT = -1; G.pcSelB = -1; G.pcRel = -1;
  G.pcView = G.pcView || { q: '', ty: '', sort: 'chegada', desc: true };
  $('pcwin').classList.remove('hidden');
  renderPCWin();
  const P = G.P;
  loadPokedex([...P.pets, ...(P.box || [])].map(m => m.pid)).then(() => { if (!$('pcwin').classList.contains('hidden')) renderPCWin(); });
  sfx('open');
}
function closePC() { $('pcwin').classList.add('hidden'); $('ptip').classList.add('hidden'); G.pcRef = null; }
function pcCard(m, attr, sel, out, ops) {
  if (!m) return `<div class="dexc pcempty" ${attr}><span>vaga livre</span></div>`;
  const ty = monTypes(m).map(t => `<i class="dt" style="background:${TYPE_COLORS[t]}"></i>`).join(''), pw = petPower(m);
  return `<div class="dexc pccard ${sel ? 'sel' : ''} ${out ? 'out' : ''}" ${attr} draggable="true"><em>Nv ${m.lvl}</em>${m.fav ? '<b class="fav">★</b>' : ''}
    <img src="${petIconUrl(m.pid) || dexIcon(m.pid)}" alt="" draggable="false"><span>${esc(m.name)}</span><div class="dts">${ty}</div><small>${pw ? `⚔ ${pw}/s` : 'não ataca'}</small>${sel && ops ? `<div class="pcops">${ops}</div>` : ''}</div>`;
}
// lista do PC já filtrada e ordenada; cada item guarda o índice real em P.box
function pcView(P) {
  const v = G.pcView, q = v.q.trim().toLowerCase();
  const key = { chegada: o => o.i, nivel: o => o.m.lvl, poder: o => petPower(o.m), nome: o => o.m.name, dex: o => o.m.pid, tipo: o => TYPE_PT[monTypes(o.m)[0]] || '' }[v.sort];
  return P.box.map((m, i) => ({ m, i })).filter(o => (!q || o.m.name.toLowerCase().includes(q)) && (!v.ty || monTypes(o.m).includes(v.ty)))
    .sort((a, b) => { const x = key(a), y = key(b), c = typeof x === 'string' ? x.localeCompare(y) : x - y; return (b.m.fav ? 1 : 0) - (a.m.fav ? 1 : 0) || (v.desc ? -c : c) || a.i - b.i; });
}
function renderPCWin() {
  const P = G.P; if (!P) return;
  P.box = P.box || [];
  const v = G.pcView;
  if (!$('pcgrid')) {
    $('pcwin').innerHTML = `<div class="dexhead"><span class="dextitle">💻 PC · Armazenamento <i class="pchelp" title="Passe o mouse num Pokémon para ver a ficha. Clique para selecionar: aparecem no cartão ★ favorito, ⬇⬆ guardar/levar e 🍃 soltar. Um da equipe + um do PC = trocam na hora; dois da equipe = trocam de lugar. Duplo clique ou arrastar o cartão leva direto de um lado para o outro. Favoritos (★) ficam sempre no começo do PC. Borda verde = está em campo.">?</i></span><button data-pca="x" title="Fechar (Esc)">✕</button></div>
      <h4 id="pcteamh"></h4><div class="pcteam" id="pcteam"></div>
      <h4 id="pcboxh"></h4>
      <div class="pctools"><input type="text" id="pcq" placeholder="🔎 Buscar pelo nome" autocomplete="off"><select id="pcty"></select><select id="pcsort" title="Ordenar por">${Object.entries(PC_SORT).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select><button data-pca="dir" id="pcdir"></button></div>
      <div class="dexgrid pcgrid" id="pcgrid"></div>`;
    $('pcq').addEventListener('input', ev => { G.pcView.q = ev.target.value; renderPCGrid(); });
    $('pcq').addEventListener('keydown', ev => { if (ev.key === 'Escape') ev.target.blur(); });
    $('pcty').addEventListener('change', ev => { G.pcView.ty = ev.target.value; renderPCGrid(); });
    $('pcsort').addEventListener('change', ev => { const s = ev.target.value; G.pcView.sort = s; G.pcView.desc = !['nome', 'dex', 'tipo'].includes(s); renderPCGrid(); });
    $('pcwin').addEventListener('mouseover', ev => pcHover(ev.target));
    $('pcwin').addEventListener('mouseleave', () => $('ptip').classList.add('hidden'));
  }
  if (document.activeElement !== $('pcq')) $('pcq').value = v.q;
  $('pcsort').value = v.sort;
  const cap = petCap(P), tS = G.pcSelT;
  $('pcteamh').innerHTML = `Equipe ${P.pets.length}/${cap}`;
  $('pcteam').innerHTML = Array.from({ length: cap }, (_, i) => pcCard(P.pets[i], `data-pct="${i}"`, tS === i, P.petAct.includes(i), pcOps(P, 't', P.pets[i]))).join('');
  renderPCGrid();
  $('ptip').classList.add('hidden');
}
function renderPCGrid() {
  const P = G.P, v = G.pcView, list = pcView(P);
  const tys = {}; for (const m of P.box) for (const t of monTypes(m)) tys[t] = (tys[t] || 0) + 1;
  if (v.ty && !tys[v.ty]) v.ty = '';
  $('pcty').innerHTML = '<option value="">Todos os tipos</option>' + Object.keys(tys).sort((a, b) => (TYPE_PT[a] || a).localeCompare(TYPE_PT[b] || b)).map(t => `<option value="${t}">${TYPE_PT[t] || t} (${tys[t]})</option>`).join('');
  $('pcty').value = v.ty;
  $('pcdir').textContent = v.desc ? '↓' : '↑'; $('pcdir').title = v.desc ? 'Do maior para o menor (clique para inverter)' : 'Do menor para o maior (clique para inverter)';
  $('pcboxh').textContent = `PC · ${P.box.length} Pokémon${list.length < P.box.length ? ` (mostrando ${list.length})` : ''}`;
  $('pcgrid').innerHTML = list.map(o => pcCard(o.m, `data-pcb="${o.i}"`, G.pcSelB === o.i, false, pcOps(P, 'b', o.m, o.i))).join('') ||
    `<div class="small">${P.box.length ? 'Nenhum Pokémon do PC combina com a busca.' : 'O PC está vazio. Quando a equipe estiver cheia, os Pokémon capturados vêm para cá.'}</div>`;
}
// botões no próprio cartão selecionado: favorito, guardar/levar para a equipe e soltar (este pede um 2º clique)
function pcOps(P, side, m, i) {
  if (!m) return '';
  const fav = `<button data-pca="fav" title="${m.fav ? 'Tirar dos favoritos' : 'Favorito (fica no começo do PC)'}">${m.fav ? '☆' : '★'}</button>`;
  if (side === 't') return fav + (P.pets.length > 1 ? '<button data-pca="guardar" title="Guardar no PC">⬇</button>' : '');
  return fav + (P.pets.length < petCap(P) ? '<button data-pca="pegar" class="good" title="Levar para a equipe">⬆</button>' : '') +
    `<button data-pca="soltar" class="${G.pcRel === i ? 'bad' : ''}" title="${G.pcRel === i ? 'Clique de novo para soltar para sempre' : 'Soltar (continua registrado na Pokédex)'}">${G.pcRel === i ? '⚠' : '🍃'}</button>`;
}
// mouse sobre um cartão: a mesma ficha do painel (dano por segundo, cura, traço, evolução, HMs)
function pcHover(el) {
  const t = el.closest && el.closest('[data-pct],[data-pcb]'), tip = $('ptip'), P = G && G.P;
  const m = t && P && (t.dataset.pcb !== undefined ? P.box[+t.dataset.pcb] : P.pets[+t.dataset.pct]);
  if (!m || document.body.classList.contains('mobile')) { tip.classList.add('hidden'); return; }
  tip.innerHTML = petTip(P, m);
  tip.classList.remove('hidden');
  const r = t.getBoundingClientRect();
  tip.style.top = Math.min(window.innerHeight - tip.offsetHeight - 8, Math.max(8, r.top)) + 'px';
  tip.style.left = (r.right + 10 + tip.offsetWidth < window.innerWidth ? r.right + 10 : Math.max(8, r.left - tip.offsetWidth - 10)) + 'px';
}
// leva direto: do PC para a equipe (ou troca com quem está no destino/selecionado), da equipe para o PC
function pcQuick(P, from, i, to) {
  if (from === 'b') {
    if (to !== undefined && P.pets[to]) { const m = P.box[i], out = P.pets[to]; teamEdit(P, () => { P.pets[to] = m; P.box[i] = out; }); G.toasts.push({ text: `💻 Troca feita: ${m.name} entrou, ${out.name} foi para o PC.`, color: '#86efac', t: 3 }); }
    else if (P.pets.length < petCap(P)) pcAct(P, 'pegar', i);
    else if (G.pcSelT >= 0) { G.pcSel = G.pcSelT; pcAct(P, 'pegar', i); }
    else { G.pcSelB = i; G.toasts.push({ text: 'Equipe cheia: escolha quem sai da equipe.', color: '#fca5a5', t: 2.5 }); }
  } else if (to !== undefined) { if (to !== i && P.pets[to]) teamEdit(P, () => { [P.pets[i], P.pets[to]] = [P.pets[to], P.pets[i]]; }); G.pcSelT = -1; }
  else pcAct(P, 'guardar', i);
}
document.addEventListener('click', ev => {
  const t = ev.target.closest('[data-pct],[data-pcb],[data-pca]');
  if (!t || !G || !G.P || $('pcwin').classList.contains('hidden')) return;
  const P = G.P, a = t.dataset.pca;
  if (t.dataset.pcb === undefined && a !== 'soltar') G.pcRel = -1;
  // duplo clique num cartão (contado aqui: o 1º clique redesenha a janela e o navegador não junta os dois): leva direto
  const card = t.dataset.pcb !== undefined ? 'b' + t.dataset.pcb : t.dataset.pct !== undefined ? 't' + t.dataset.pct : '', now = performance.now(), dbl = card && G.pcClick && G.pcClick[0] === card && now - G.pcClick[1] < 400;
  G.pcClick = dbl ? null : [card, now];
  if (dbl) {
    if (t.dataset.pcb !== undefined) { G.pcSelB = -1; pcQuick(P, 'b', +t.dataset.pcb); }
    else if (P.pets[+t.dataset.pct]) { G.pcSelT = -1; pcQuick(P, 't', +t.dataset.pct); }
    sfx('ui'); return renderPCWin();
  }
  if (t.dataset.pct !== undefined) {
    const i = +t.dataset.pct;
    if (!P.pets[i]) { if (G.pcSelB >= 0) pcAct(P, 'pegar', G.pcSelB); }
    else if (G.pcSelB >= 0) { pcQuick(P, 'b', G.pcSelB, i); G.pcSelB = -1; G.pcSelT = -1; } // um do PC já escolhido: troca
    else if (G.pcSelT >= 0 && G.pcSelT !== i) pcQuick(P, 't', G.pcSelT, i); // dois da equipe: trocam de lugar
    else G.pcSelT = G.pcSelT === i ? -1 : i;
  } else if (t.dataset.pcb !== undefined) {
    const i = +t.dataset.pcb; if (G.pcRel !== i) G.pcRel = -1;
    if (G.pcSelT >= 0 && P.pets[G.pcSelT]) { pcQuick(P, 'b', i, G.pcSelT); G.pcSelT = -1; G.pcSelB = -1; } // um da equipe já escolhido: troca
    else G.pcSelB = G.pcSelB === i ? -1 : i;
  }
  else if (a === 'x') return closePC();
  else if (a === 'guardar') pcAct(P, 'guardar', G.pcSelT);
  else if (a === 'pegar') pcAct(P, 'pegar', G.pcSelB);
  else if (a === 'trocar') { G.pcSel = G.pcSelT; pcAct(P, 'pegar', G.pcSelB); }
  else if (a === 'dir') G.pcView.desc = !G.pcView.desc;
  else if (a === 'esq' || a === 'dir2') { const i = G.pcSelT, j = i + (a === 'esq' ? -1 : 1); if (P.pets[i] && P.pets[j]) { teamEdit(P, () => { [P.pets[i], P.pets[j]] = [P.pets[j], P.pets[i]]; }); G.pcSelT = j; } }
  else if (a === 'fav') { const m = G.pcSelT >= 0 ? P.pets[G.pcSelT] : P.box[G.pcSelB]; if (m) { m.fav = !m.fav; saveGame(); } }
  else if (a === 'soltar') {
    const i = G.pcSelB, m = P.box[i];
    if (m && G.pcRel === i) { P.box.splice(i, 1); G.pcSelB = -1; G.pcRel = -1; saveGame(); G.toasts.push({ text: `🍃 ${m.name} voltou para a natureza.`, color: '#86efac', t: 3 }); }
    else G.pcRel = i;
  } else return;
  sfx('ui');
  renderPCWin();
});
// arrastar: do PC para um cartão da equipe (troca) ou vaga livre; da equipe para o PC (guarda) ou outro cartão (troca de lugar)
document.addEventListener('dragstart', ev => {
  const t = ev.target.closest && ev.target.closest('#pcwin [data-pct],#pcwin [data-pcb]');
  if (!t) return;
  G.pcDrag = t.dataset.pcb !== undefined ? ['b', +t.dataset.pcb] : ['t', +t.dataset.pct];
  ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', '');
  $('ptip').classList.add('hidden');
});
const pcDropAt = el => el && el.closest && (el.closest('#pcwin [data-pct]') || el.closest('#pcgrid'));
document.addEventListener('dragover', ev => {
  const d = G && G.pcDrag && pcDropAt(ev.target);
  if (!d) return;
  ev.preventDefault();
  document.querySelectorAll('#pcwin .drop').forEach(x => x !== d && x.classList.remove('drop')); d.classList.add('drop');
});
document.addEventListener('dragend', () => { if (G) G.pcDrag = null; document.querySelectorAll('#pcwin .drop').forEach(x => x.classList.remove('drop')); });
document.addEventListener('drop', ev => {
  const d = G && G.pcDrag && pcDropAt(ev.target);
  if (!d) return;
  ev.preventDefault();
  const [from, i] = G.pcDrag, P = G.P; G.pcDrag = null;
  if (d.id === 'pcgrid') { if (from === 't') pcQuick(P, 't', i); }
  else pcQuick(P, from, i, +d.dataset.pct);
  G.pcSelT = -1; G.pcSelB = -1; G.pcRel = -1;
  sfx('ui'); renderPCWin();
});
function pcAct(P, act, i) {
  P.box = P.box || [];
  if (act === 'sel') { G.pcSel = G.pcSel === i ? -1 : i; return; }
  if (act === 'guardar') {
    const m = P.pets[i];
    if (!m) return;
    if (P.pets.length <= 1) return G.toasts.push({ text: 'Fique com pelo menos um Pokémon na equipe.', color: '#fca5a5', t: 2.5 });
    teamEdit(P, () => { P.pets.splice(i, 1); P.box.push(m); });
    G.pcSel = -1; G.pcSelT = -1;
    G.toasts.push({ text: `💻 ${m.name} foi guardado no PC.`, color: '#93c5fd', t: 2.5 });
  } else if (act === 'pegar') {
    const m = P.box[i];
    if (!m) return;
    if (P.pets.length < petCap(P)) {
      teamEdit(P, () => { P.box.splice(i, 1); P.pets.push(m); });
      G.toasts.push({ text: `💻 ${m.name} entrou na equipe.`, color: '#86efac', t: 2.5 });
      G.pcSelB = -1;
    } else if (G.pcSel >= 0 && P.pets[G.pcSel]) {
      const out = P.pets[G.pcSel];
      teamEdit(P, () => { P.pets[G.pcSel] = m; P.box[i] = out; });
      G.toasts.push({ text: `💻 Troca feita: ${m.name} entrou, ${out.name} foi para o PC.`, color: '#86efac', t: 3 });
      G.pcSel = -1; G.pcSelT = -1; G.pcSelB = -1;
    } else G.toasts.push({ text: 'Equipe cheia: escolha primeiro quem sai da equipe.', color: '#fca5a5', t: 2.5 });
  }
  loadPokedex([...P.pets, ...P.box].map(m => m.pid)).then(() => { if (!$('pcwin').classList.contains('hidden')) renderPCWin(); });
}
function renderPC(P) {
  P.box = P.box || [];
  if (G.pcSel === undefined) G.pcSel = -1;
  const row = (m, html) => `<div class="pcrow"><img src="${petIconUrl(m.pid) || dexIcon(m.pid)}" alt=""><span>${esc(m.name)} <b>Nv ${m.lvl}</b> ${typeBadge(m.type)}</span>${html}</div>`;
  const full = P.pets.length >= petCap(P);
  return `<p class="fala">"Bem-vindo ao sistema de armazenamento de Pokémon!"</p>
    <h4>Equipe ${P.pets.length}/${petCap(P)}</h4>
    ${P.pets.map((m, i) => row(m, `<span><button data-act="pc:sel:${i}" class="${G.pcSel === i ? 'good' : ''}">${G.pcSel === i ? '✔ Sai da equipe' : 'Trocar'}</button> <button data-act="pc:guardar:${i}">Guardar</button></span>`)).join('')}
    <h4>PC ${P.box.length}</h4>
    ${P.box.length ? `<div class="pcbox">${P.box.map((m, i) => row(m, `<button data-act="pc:pegar:${i}" ${full && G.pcSel < 0 ? 'disabled' : ''}>${full ? (G.pcSel >= 0 ? 'Trocar' : 'Pegar') : 'Pegar'}</button>`)).join('')}</div>` : '<div class="small">O PC está vazio. Quando a equipe estiver cheia, os Pokémon capturados vêm para cá.</div>'}
    <div class="small">${full ? 'Equipe cheia: clique em "Trocar" em quem vai sair e depois em "Trocar" no Pokémon do PC.' : 'Há espaço na equipe: é só pegar.'}</div>`;
}
