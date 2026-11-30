'use strict';
const $ = id => document.getElementById(id);
/* ============ Dados fixos do jogo ============ */
const API = 'https://pokeapi.co/api/v2/pokemon/';
const ICON_URL = id => (id > 807 && id < 10000 ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png` : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-vii/icons/${id}.png`);
const TILE = 32, VILA_R = 300;

const CLASSES = {
  guerreiro: {
    nome: 'Guerreiro', icon: '⚔️', hd: 12, ac: 15, crit: 20, dieAdj: -1, attrs: { POD: 3, AGI: 1, VIG: 3 },
    spr: { h: '#9ca3af', b: '#b91c1c', d: '#7f1d1d' },
    desc: 'Tanque de curto alcance. Golpes pesados e muita vida. Veterano: recebe até 35% menos dano conforme sobe de nível.',
    wpn: { shots: 1, speed: 480, life: 0.55, size: 9, rate: 2.3, shape: 'blade', color: '#e5e7eb' },
    abil: { nome: 'Berserk', cd: 9, desc: 'Elmo do Berserker: por 5s você e os aliados próximos ganham +50% de cadência, +25% de velocidade e +1d6 de dano.' },
    weapons: ['Espada Curta', 'Espada Longa', 'Espada Bastarda', 'Montante', 'Lâmina Flamejante', 'Vingadora Sagrada', 'Matadora de Dragões'], wicon: '⚔️',
  },
  mago: {
    nome: 'Mago', icon: '🔮', hd: 7, ac: 11, crit: 20, dieAdj: 0, attrs: { POD: 4, AGI: 2, VIG: 1 },
    spr: { h: '#312e81', b: '#4338ca', d: '#1e1b4b' },
    desc: 'Frágil, mas com longo alcance e raios que saltam entre os inimigos. Escudo Arcano: absorve de 20% (Nv 1) a 45% (Nv 30) da vida e volta a carregar depois de 4 s (Nv 1) a 2,5 s (Nv 30) sem levar dano.',
    wpn: { shots: 2, speed: 420, life: 1.15, size: 6, rate: 2.2, wave: true, shape: 'orb', color: '#c4b5fd' },
    abil: { nome: 'Cetro Relampejante', cd: 3, desc: 'Cetro: um raio atinge o inimigo mais perto do cursor e salta para até 5 outros ((1 + nível/2)d8 + Poder/2, perde 15% por salto).' },
    weapons: ['Cajado de Aprendiz', 'Cajado de Carvalho', 'Cajado Arcano', 'Cajado das Tempestades', 'Cajado Astral', 'Cajado do Arquimago', 'Cajado do Vazio'], wicon: '🪄',
  },
  ladino: {
    nome: 'Ladino', icon: '🗡️', hd: 8, ac: 13, crit: 19, dieAdj: 5, attrs: { POD: 2, AGI: 4, VIG: 1 },
    spr: { h: '#111827', b: '#374151', d: '#1f2937' },
    desc: 'Ataques rápidos. Crítico em 19-20 com Ataque Furtivo.',
    wpn: { shots: 1, speed: 560, life: 0.6, size: 5, rate: 2.7, shape: 'dagger', color: '#cbd5e1' },
    abil: { nome: 'Manto Sombrio', cd: 9, desc: 'Manto: invisível por 1,5s (inimigos te ignoram e você fica mais rápido) e o próximo ataque é crítico.' },
    weapons: ['Adaga', 'Adaga Afiada', 'Punhal Élfico', 'Adaga Envenenada', 'Lâmina Sombria', 'Presa da Noite', 'Beijo da Morte'], wicon: '🗡️',
  },
  clerigo: {
    nome: 'Clérigo', icon: '✨', hd: 8, ac: 14, crit: 20, dieAdj: 4, attrs: { POD: 2, AGI: 1, VIG: 4 },
    spr: { h: '#eab308', b: '#f1f5f9', d: '#cbd5e1' },
    desc: 'Suporte resistente. Cura a si e aos aliados próximos.',
    wpn: { shots: 1, speed: 400, life: 0.95, size: 7, rate: 3.5, shape: 'orb', color: '#fde68a' }, // suporte: menos dano, mais cura
    abil: { nome: 'Tomo Sagrado', cd: 6, desc: 'Tomo: cura (2 + nível/3)d8 + Vigor em você e nos aliados próximos (em área grande) e tira paralisia, queimadura, veneno e confusão. Cada outro jogador perto aumenta a cura em 10% (até +30%).' },
    weapons: ['Maça Simples', 'Maça de Ferro', 'Martelo Abençoado', 'Maça Radiante', 'Martelo do Alvorecer', 'Maça dos Santos', 'Martelo Divino'], wicon: '🔨',
  },
  patrulheiro: {
    nome: 'Patrulheiro', icon: '🏹', hd: 10, ac: 14, crit: 20, dieAdj: 2, attrs: { POD: 3, AGI: 3, VIG: 1 },
    spr: { h: '#166534', b: '#15803d', d: '#14532d' },
    desc: 'Flechas de longo alcance que atravessam inimigos.',
    wpn: { shots: 1, speed: 520, life: 1.0, size: 5, rate: 2.5, pierce: true, shape: 'arrow', color: '#fbbf24' },
    abil: { nome: 'Aljava Pesada', cd: 3, desc: 'Aljava: dispara uma flecha enorme e perfurante que causa (3 + nível/3)d8 + Poder e deixa os inimigos lentos por 3s.' },
    weapons: ['Arco Curto', 'Arco Longo', 'Arco Composto', 'Arco Élfico', 'Arco do Vento', 'Arco Lunar', 'Arco das Estrelas'], wicon: '🏹',
  },
  druida: {
    nome: 'Druida', icon: '🌿', hd: 8, ac: 13, crit: 20, dieAdj: 0, attrs: { POD: 3, AGI: 2, VIG: 2 },
    spr: { h: '#4d7c0f', b: '#78350f', d: '#3f6212' },
    desc: 'Guardião da natureza. Atira espinhos e, na Forma Selvagem, vira o seu companheiro líder. Com a Pedra-Chave e a Megapedra do líder, [U] na forma megaevolui o próprio Druida; com o Bracelete Dynamax, ele vira gigante.',
    wpn: { shots: 1, speed: 440, life: 0.9, size: 6, rate: 3.1, shape: 'thorn', color: '#86efac' },
    abil: { nome: 'Forma Selvagem', cd: 24, desc: 'Forma Selvagem (transformado, o [Espaço] solta o golpe do Pokémon a cada 4,5s; a recarga da forma só começa quando você volta ao normal): vira o seu companheiro líder por 12s. Fica com o visual e o tipo dele, ganha +30% de PV e ataca com o golpe do tipo dele, causando os mesmos status que ele (o companheiro luta através de você e continua ganhando XP).' },
    weapons: ['Galho Retorcido', 'Cajado de Raiz', 'Cajado de Espinheiro', 'Cajado do Bosque', 'Cajado da Lua Cheia', 'Cajado do Carvalho Ancião', 'Cajado da Mãe Terra'], wicon: '🌿',
  },
};
// Forma Selvagem do Druida: o ataque depende do tipo do Pokémon em que ele se transformou
// golpe: corpo a corpo pesado que atravessa · leque: 3 projéteis curtos · rajada: 2 projéteis ondulados de longe
// medido no Nv 30 (alvo neutro): a forma bate ~300-450/s contra ~270/s do cajado com os companheiros; o Druida fica em ~330/s na média,
// abaixo dos atacantes puros (~380) e acima do Clérigo, porque cura (Terra) ou aguenta mais (Lua)
const WILD_STYLE = {
  fighting: 'golpe', rock: 'golpe', ground: 'golpe', steel: 'golpe', dragon: 'golpe', normal: 'golpe', dark: 'golpe',
  fire: 'leque', ice: 'leque', poison: 'leque', bug: 'leque', grass: 'leque',
  electric: 'rajada', psychic: 'rajada', fairy: 'rajada', ghost: 'rajada', flying: 'rajada', water: 'rajada',
};
const WILD_WPN = {
  // a cadência aqui é só o estilo: o dano de cada tiro é calculado em wildShotDmg (game.js) para a forma render
  // (dano do Druida + do companheiro) × 1,25, qualquer que seja o estilo
  golpe: { shots: 1, speed: 480, life: 0.55, size: 12, rate: 2.4, shape: 'blade', pierce: true },
  leque: { shots: 3, spread: 0.12, speed: 420, life: 0.68, size: 7, rate: 1.8, shape: 'orb' },
  rajada: { shots: 2, speed: 480, life: 0.9, size: 7, rate: 2.0, shape: 'orb', wave: true },
};
const wildWpn = t => ({ ...WILD_WPN[WILD_STYLE[t] || 'rajada'], color: TYPE_COLORS[t] || '#86efac' });

const WDICE = [[1, 6], [1, 8], [1, 8], [1, 10], [1, 10], [1, 12], [2, 8]];
const WBONUS = [0, 0, 1, 1, 2, 3, 4];
const ARMORS = ['Gibão de Couro', 'Couro Batido', 'Cota de Malha', 'Peitoral de Aço', 'Meia-Armadura', 'Armadura de Placas', 'Armadura Dracônica'];
const TIER_COLORS = ['#9ca3af', '#22c55e', '#3b82f6', '#a855f7', '#f59e0b', '#ef4444', '#f0f9ff'];
const TIER_NAMES = ['Comum', 'Incomum', 'Raro', 'Muito Raro', 'Épico', 'Lendário', 'Artefato'];

const ZONES = [
  { nome: 'Vila Pedrafunda', cols: ['#7cc46a', '#74bc62', '#82ca70'], lvl: 1 },
  { nome: 'Campos Verdes', cols: ['#6fbf55', '#76c55b', '#7fcc62', '#72c258'], lvl: 1 },
  { nome: 'Floresta Antiga', cols: ['#3f7d3a', '#447f3e', '#4a8744', '#418140'], lvl: 5 },
  { nome: 'Montanhas Rochosas', cols: ['#9a8b6c', '#a39474', '#94866a', '#9e9071'], lvl: 10 },
  { nome: 'Terras Sombrias', cols: ['#3b2f4a', '#40334f', '#382c47', '#43354f'], lvl: 15 },
];

// Pokémon por zona (IDs da PokeAPI)
const ZONE_POOLS = {
  1: [16, 19, 10, 13, 43, 60, 69, 161, 263, 399, 41, 21],
  2: [25, 58, 74, 77, 92, 63, 66, 37, 54, 46, 102, 86],
  3: [93, 64, 67, 75, 59, 55, 125, 126, 123, 95, 124, 208, 229],
  4: [94, 65, 68, 130, 149, 248, 373, 376, 445, 448, 282, 461],
};
// Pokémon que aparecem na água (aquáticos nadam, voadores pairam por cima)
const WATER_POOLS = {
  1: [129, 54, 60, 118, 72, 98, 183, 270, 278, 278, 16],
  2: [120, 90, 116, 79, 194, 341, 418, 223, 279, 21, 41],
  3: [86, 73, 117, 195, 121, 99, 61, 131, 226, 22, 279],
  4: [130, 171, 170, 319, 211, 87, 91, 230, 226, 142, 169],
};
const BOSSES = [150, 384, 383, 382, 145, 146, 144, 487, 249, 250, 483, 484];
// Torre Infinita: o último estágio de todos os Pokémon das 9 gerações (sem lendários e míticos) e os lendários/míticos
// já na forma final, para os guardiões a partir do andar 20 (lista tirada da PokeAPI: espécies sem evolução seguinte)
const TOWER_DEX = [3,  6,  9,  12,  15,  18,  20,  22,  24,  26,  28,  31,  34,  36,  38,  40,  45,  47,  49,  51,  53,  55,  59,  62,  65,  68,  71,  73,  76,  78,  80,  85,  87,  89,  91,  94,  97,  99,  101,  103,  105,  106,  107,  110,  115,  119,  121,  124,  127,  128,  130,  131,  132,  134,  135,  136,  139,  141,  142,  143,  149,  154,  157,  160,  162,  164,  166,  168,  169,  171,  178,  181,  182,  184,  185,  186,  189,  192,  195,  196,  197,  199,  201,  202,  205,  208,  210,  212,  213,  214,  219,  224,  225,  226,  227,  229,  230,  232,  235,  237,  241,  242,  248,  254,  257,  260,  262,  267,  269,  272,  275,  277,  279,  282,  284,  286,  289,  291,  292,  295,  297,  301,  302,  303,  306,  308,  310,  311,  312,  313,  314,  317,  319,  321,  323,  324,  326,  327,  330,  332,  334,  335,  336,  337,  338,  340,  342,  344,  346,  348,  350,  351,  352,  354,  357,  358,  359,  362,  365,  367,  368,  369,  370,  373,  376,  389,  392,  395,  398,  400,  402,  405,  407,  409,  411,  413,  414,  416,  417,  419,  421,  423,  424,  426,  428,  429,  430,  432,  435,  437,  441,  442,  445,  448,  450,  452,  454,  455,  457,  460,  461,  462,  463,  464,  465,  466,  467,  468,  469,  470,  471,  472,  473,  474,  475,  476,  477,  478,  479,  497,  500,  503,  505,  508,  510,  512,  514,  516,  518,  521,  523,  526,  528,  530,  531,  534,  537,  538,  539,  542,  545,  547,  549,  553,  555,  556,  558,  560,  561,  563,  565,  567,  569,  571,  573,  576,  579,  581,  584,  586,  587,  589,  591,  593,  594,  596,  598,  601,  604,  606,  609,  612,  614,  615,  617,  618,  620,  621,  623,  626,  628,  630,  631,  632,  635,  637,  652,  655,  658,  660,  663,  666,  668,  671,  673,  675,  676,  678,  681,  683,  685,  687,  689,  691,  693,  695,  697,  699,  700,  701,  702,  703,  706,  707,  709,  711,  713,  715,  724,  727,  730,  733,  735,  738,  740,  741,  743,  745,  746,  748,  750,  752,  754,  756,  758,  760,  763,  764,  765,  766,  768,  770,  771,  774,  775,  776,  777,  778,  779,  780,  781,  784,  793,  794,  795,  796,  797,  798,  799,  804,  805,  806,  812,  815,  818,  820,  823,  826,  828,  830,  832,  834,  836,  839,  841,  842,  844,  845,  847,  849,  851,  853,  855,  858,  861,  862,  863,  864,  865,  866,  867,  869,  870,  871,  873,  874,  875,  876,  877,  879,  880,  881,  882,  883,  887,  899,  900,  901,  902,  903,  904,  908,  911,  914,  916,  918,  920,  923,  925,  927,  930,  931,  934,  936,  937,  939,  941,  943,  945,  947,  949,  950,  952,  954,  956,  959,  961,  962,  964,  966,  967,  968,  970,  972,  973,  975,  976,  977,  978,  979,  980,  981,  982,  983,  984,  985,  986,  987,  988,  989,  990,  991,  992,  993,  994,  995,  998,  1000,  1005,  1006,  1009,  1010,  1013,  1018,  1019,  1020,  1021,  1022,  1023];
const TOWER_LEG = [144,  145,  146,  150,  151,  243,  244,  245,  249,  250,  251,  377,  378,  379,  380,  381,  382,  383,  384,  385,  386,  480,  481,  482,  483,  484,  485,  486,  487,  488,  489,  490,  491,  492,  493,  494,  638,  639,  640,  641,  642,  643,  644,  645,  646,  647,  648,  649,  716,  717,  718,  719,  720,  721,  773,  785,  786,  787,  788,  791,  792,  800,  801,  802,  807,  809,  888,  889,  890,  892,  893,  894,  895,  896,  897,  898,  905,  1001,  1002,  1003,  1004,  1007,  1008,  1014,  1015,  1016,  1017,  1024,  1025];

const TYPE_COLORS = {
  normal: '#d6d2b8', fire: '#ff7b3a', water: '#4fa3ff', grass: '#6fdc5a', electric: '#ffe14a', ice: '#9ff0ff',
  fighting: '#e0543c', poison: '#c86ee6', ground: '#e3c46d', flying: '#b2a6ff', psychic: '#ff6fa8', bug: '#b8d83a',
  rock: '#c9b25a', ghost: '#9b87e6', dragon: '#8a6cff', dark: '#a07a60', steel: '#c8d0e0', fairy: '#ffb3e6',
};

// Sprite 12x12 dos humanos (h = capacete/cabelo, s = pele, e = olho, b = roupa, d = detalhe, l = pernas)
const PSPR = [
  '....hhhh....',
  '...hhhhhh...',
  '...hssssh...',
  '...sesses...',
  '...ssssss...',
  '....ssss....',
  '..bbbbbbbb..',
  '.sbbddbbbbs.',
  '.s.bbbbbb.s.',
  '...bbddbb...',
];
const PLEGS = [['...ll..ll...', '...ll..ll...'], ['..ll....ll..', '..l......l..']];
