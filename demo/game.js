const app = document.querySelector("#app");

const ROLES = {
  mind: {
    name: "心算怪物",
    tagline: "精确控点",
    ability: "每题一次，让场上一张数字牌 ±1。完成两题后可用两次。",
    quote: "答案没问题。黑板可能有一点自己的想法。",
  },
  copy: {
    name: "抄答案的人",
    tagline: "提前看牌",
    ability: "每题一次，看牌堆顶 3 张并拿走 1 张。",
    quote: "知识属于全人类，尤其属于坐我前面那个人。",
  },
  unlucky: {
    name: "倒霉蛋",
    tagline: "越倒霉越有牌",
    ability: "手牌被小数扰动时，额外抽 1 张整数牌。完成两题后改为 2 张。",
    quote: "我不是准备充分。我只是出事出得比较早。",
  },
};

const NUMBER_DEFS = [
  ["摆烂的 0", 0, 3, "反正也没贡献"],
  ["认真 1", 1, 4, "一分也是分"],
  ["夹带的 2", 2, 4, "看起来很老实"],
  ["复读的 3", 3, 4, "场上已有 3 时抽 1 张"],
  ["不吉利的 4", 4, 3, "老师不信这个"],
  ["卷王 5", 5, 3, "用它答对时抽 1 张"],
  ["翻面的 6", [6, 9], 3, "打出时选择 6 或 9"],
  ["孤独的 7", 7, 3, "它只是看起来很孤独"],
  ["胡说的 8", [2, 4, 6, 8], 2, "任选偶数，错误值 +1"],
  ["爆裂的 9", 9, 2, "本题失败时错误值额外 +1"],
  ["负一分也是分", -1, 3, "超出目标时能救命"],
  ["扣两分警告", -2, 2, "打出后弃 1 张手牌"],
];

const MODIFIER_DEFS = [
  ["看错了", "adjust", 3, "让场上一张数字牌 +1 或 -1"],
  ["橡皮擦", "erase", 2, "移除场上一张数字牌"],
  ["反向理解", "reverse", 1, "把一张非 0 数字牌变成相反数"],
  ["漏写一位", "targetDown", 1, "本题目标数 -1"],
  ["多写一笔", "targetUp", 1, "本题目标数 +1"],
];

const SKILL_DEFS = [
  ["老师出去接电话", "moreActions", 2, "本次尝试增加 1 个出牌回合"],
  ["我有一个大胆想法", "bold", 2, "看牌堆顶 3 张，拿走 1 张"],
  ["祖传草稿纸", "recycle", 2, "从弃牌堆拿回 1 张牌"],
];

const QUESTIONS = {
  easy: [
    { name: "老师说这题很简单", target: 8, req: "none", requirement: "无附加要求" },
    { name: "这题我讲过", target: 10, req: "minNumbers", count: 2, requirement: "场上至少使用 2 张数字牌" },
    { name: "基础题都不会", target: 9, req: "lastOdd", requirement: "触发答对的最后一张必须是奇数数字牌" },
  ],
  normal: [
    { name: "全班一起上黑板", target: 14, req: "both", requirement: "玩家和 AI 都至少打出 1 张数字牌" },
    { name: "单位没写", target: 13, req: "discard", requirement: "答对时玩家还须有 1 张手牌可交作业" },
    { name: "禁止使用橡皮", target: 16, req: "noEraser", requirement: "本题不能使用“橡皮擦”" },
  ],
  hard: [
    { name: "下课铃已经响了", target: 18, req: "none", requirement: "本题每次尝试只有 4 个出牌回合", baseTurns: 4, failExtra: 1 },
    { name: "过程分也没有", target: 21, req: "exactly4", requirement: "场上必须刚好有 4 张数字牌", failExtra: 1 },
  ],
};

let nextId = 1;
let state = { screen: "landing", toast: "" };
let aiTimer = null;

function cardId() { return nextId++; }
function shuffled(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function makeDeck() {
  const deck = [];
  for (const [name, value, count, effect] of NUMBER_DEFS) {
    for (let i = 0; i < count; i++) deck.push({ id: cardId(), type: "number", name, value, effect, offset: 0 });
  }
  for (const [name, action, count, effect] of MODIFIER_DEFS) {
    for (let i = 0; i < count; i++) deck.push({ id: cardId(), type: "modifier", name, action, effect });
  }
  for (const [name, action, count, effect] of SKILL_DEFS) {
    for (let i = 0; i < count; i++) deck.push({ id: cardId(), type: "skill", name, action, effect });
  }
  return shuffled(deck);
}

function pickQuestions() {
  return [
    ...shuffled(QUESTIONS.easy).slice(0, 2),
    ...shuffled(QUESTIONS.normal).slice(0, 2),
    ...shuffled(QUESTIONS.hard).slice(0, 1),
  ];
}

function startGame(role) {
  clearTimeout(aiTimer);
  state = {
    screen: "game",
    role,
    deck: makeDeck(),
    discard: [],
    playerHand: [],
    aiHand: [],
    publicCards: [],
    field: [],
    questions: pickQuestions(),
    questionIndex: 0,
    completed: 0,
    error: 0,
    debuff: false,
    turn: "player",
    turnsLeft: 6,
    turnMax: 6,
    turnPlayCount: 0,
    target: 0,
    roleUses: 0,
    lastAction: null,
    justPlayedId: null,
    floatingCard: null,
    animating: false,
    modal: null,
    logs: ["整数之主敲了敲黑板：不要让我重复题目。"],
    gameOver: null,
  };
  drawTo("player", 5);
  drawTo("ai", 5);
  refillPublic(2);
  beginQuestion();
  state.modal = { type: "intro" };
  render();
}

function currentQuestion() { return state.questions[state.questionIndex]; }

function beginQuestion() {
  const q = currentQuestion();
  state.target = q.target * 10;
  state.turnMax = q.baseTurns || 6;
  state.turnsLeft = state.turnMax;
  state.turnPlayCount = 0;
  state.turn = "player";
  state.roleUses = 0;
  state.lastAction = null;
  addLog(`第 ${state.questionIndex + 1} 题：${q.name}，目标 ${q.target}。`);
  render();
}

function ensureDeck() {
  if (state.deck.length) return true;
  if (!state.discard.length) return false;
  state.deck = shuffled(state.discard.map(clearCardState));
  state.discard = [];
  addLog("弃牌堆重新洗回了牌库。 ");
  return true;
}

function drawOne(owner) {
  const hand = owner === "player" ? state.playerHand : state.aiHand;
  if (hand.length >= 5 || !ensureDeck()) return null;
  const card = state.deck.shift();
  card.offset = 0;
  hand.push(card);
  return card;
}

function drawTo(owner, count) {
  for (let i = 0; i < count; i++) if (!drawOne(owner)) break;
}

function refillPublic(count) {
  while (state.publicCards.length < count && ensureDeck()) {
    const card = state.deck.shift();
    card.offset = 0;
    state.publicCards.push(card);
  }
}

function clearCardState(card) {
  const copy = { ...card, offset: 0 };
  delete copy.current;
  delete copy.originalBase;
  delete copy.owner;
  return copy;
}

function discardCard(card) { state.discard.push(clearCardState(card)); }

function addLog(text) {
  state.logs.unshift(text);
  state.logs = state.logs.slice(0, 10);
}

function formatTenths(value) {
  if (value % 10 === 0) return String(value / 10);
  return (value / 10).toFixed(1).replace("-0.0", "0");
}

function baseValue(card) {
  return Array.isArray(card.value) ? card.value[0] : card.value;
}

function handValue(card) {
  if (card.type !== "number") return null;
  return baseValue(card) * 10 + (card.offset || 0);
}

function fieldTotal() { return state.field.reduce((sum, card) => sum + card.current, 0); }

function showToast(text) {
  state.toast = text;
  render();
  setTimeout(() => {
    if (state.toast === text) {
      state.toast = "";
      render();
    }
  }, 1800);
}

function canAct() { return state.screen === "game" && state.turn === "player" && !state.modal && !state.gameOver && !state.animating; }

function markCardAnimation(card) {
  state.justPlayedId = card.id;
  state.animating = true;
  const id = card.id;
  setTimeout(() => {
    if (state.justPlayedId === id) state.justPlayedId = null;
    state.animating = false;
    render();
  }, 360);
}

function markEffectAnimation(card, owner) {
  state.floatingCard = { id: card.id, name: card.name, owner, type: card.type };
  state.animating = true;
  const id = card.id;
  setTimeout(() => {
    if (state.floatingCard?.id === id) state.floatingCard = null;
    state.animating = false;
    render();
  }, 360);
}

function removeSourceCard(source, index) {
  if (source === "player") return state.playerHand.splice(index, 1)[0];
  if (source === "public") return state.publicCards.splice(index, 1)[0];
  return null;
}

function playSelectedCard(source, index) {
  if (!canAct()) return;
  const list = source === "player" ? state.playerHand : state.publicCards;
  const card = list[index];
  if (!card) return;
  if (card.type === "number") {
    if (Array.isArray(card.value)) {
      state.modal = { type: "numberChoice", source, index, card, options: card.value };
      render();
    } else {
      playNumber(source, index, card.value, "player");
    }
    return;
  }
  if (card.type === "modifier") playModifier(source, index, card);
  else playSkill(source, index, card);
}

function playNumber(source, index, chosenBase, owner) {
  const card = owner === "ai" ? state.aiHand.splice(index, 1)[0] : removeSourceCard(source, index);
  if (!card) return;
  card.originalBase = chosenBase;
  card.current = chosenBase * 10 + (card.offset || 0);
  card.owner = owner;
  state.field.push(card);
  markCardAnimation(card);
  state.lastAction = { kind: "number", base: chosenBase, owner };
  addLog(`${owner === "player" ? "你" : "AI 同桌"}打出“${card.name}” ${formatTenths(card.current)}。`);

  if (card.name === "胡说的 8") {
    state.error += 1;
    addLog("整数之主：你最好能解释这个数字。错误值 +1。 ");
  }
  if (card.name === "扣两分警告") {
    const hand = owner === "player" ? state.playerHand : state.aiHand;
    if (hand.length) {
      const dropped = hand.pop();
      discardCard(dropped);
      addLog(`${owner === "player" ? "你" : "AI 同桌"}被迫弃掉“${dropped.name}”。`);
    }
  }
  if (card.name === "复读的 3") {
    const otherThree = state.field.some((c) => c.id !== card.id && c.originalBase === 3);
    if (otherThree) drawOne(owner);
  }
  finishPlay(owner);
}

function playModifier(source, index, card) {
  const q = currentQuestion();
  if (card.action === "erase" && q.req === "noEraser") {
    showToast("这题禁止使用橡皮擦。老师盯着呢。");
    return;
  }
  if (["adjust", "erase", "reverse"].includes(card.action) && !state.field.length) {
    showToast("场上还没有可以修改的数字牌。");
    return;
  }
  if (card.action === "adjust") {
    state.modal = { type: "adjustTarget", source, index, card };
    render();
    return;
  }
  if (card.action === "erase" || card.action === "reverse") {
    const valid = state.field.map((c, i) => ({ c, i })).filter(({ c }) => card.action !== "reverse" || c.current !== 0);
    if (!valid.length) { showToast("没有合适的目标。"); return; }
    state.modal = { type: "fieldTarget", source, index, card, valid };
    render();
    return;
  }
  const used = removeSourceCard(source, index);
  markEffectAnimation(used, "player");
  if (card.action === "targetDown") state.target -= 10;
  if (card.action === "targetUp") state.target += 10;
  discardCard(used);
  state.lastAction = { kind: "modifier", owner: "player" };
  addLog(`你使用“${card.name}”，目标变成 ${formatTenths(state.target)}。`);
  finishPlay("player");
}

function playSkill(source, index, card) {
  if (card.action === "recycle" && !state.discard.length) {
    showToast("弃牌堆还是空的，祖传草稿纸也没东西可抄。");
    return;
  }
  if (["bold", "recycle"].includes(card.action) && state.playerHand.length >= 5 && source === "public") {
    showToast("手牌已经满了，先出一张再拿公共牌。");
    return;
  }
  const used = removeSourceCard(source, index);
  markEffectAnimation(used, "player");
  discardCard(used);
  if (card.action === "moreActions") {
    state.turnMax += 1;
    state.turnsLeft += 1;
    addLog("老师出去接电话：本次尝试多了 1 个出牌回合。 ");
    state.lastAction = { kind: "skill", owner: "player" };
    finishPlay("player");
  } else if (card.action === "bold") {
    openDeckChoice("bold", "我有一个大胆想法");
  } else if (card.action === "recycle") {
    state.modal = { type: "recycle", cards: state.discard.filter((c) => c.id !== used.id).slice(-8) };
    render();
  }
}

function useAbility() {
  if (!canAct()) return;
  const maxUses = state.completed >= 2 && state.role === "mind" ? 2 : 1;
  if (state.roleUses >= maxUses) return showToast("这题的角色能力已经用完了。");
  if (state.role === "mind") {
    if (!state.field.length) return showToast("场上还没有可以心算的数字。");
    state.modal = { type: "abilityAdjust" };
    render();
  } else if (state.role === "copy") {
    if (state.playerHand.length >= 5) return showToast("手牌已经满了，先出一张再抄。");
    openDeckChoice("ability", "抄答案");
  } else {
    showToast("倒霉蛋是被动能力：答错后自动触发。");
  }
}

function openDeckChoice(origin, title) {
  const cards = [];
  for (let i = 0; i < 3; i++) {
    if (!ensureDeck()) break;
    cards.push(state.deck.shift());
  }
  if (!cards.length) return showToast("牌库里什么也没有。");
  state.modal = { type: "deckChoice", origin, title, cards };
  render();
}

function playerDraw() {
  if (!canAct()) return;
  const card = drawOne("player");
  if (!card) return showToast("手牌已满，不能再抽了。");
  state.lastAction = { kind: "draw", owner: "player" };
  addLog(`你抽了 1 张牌。`);
  finishPlay("player");
}

function playerEndTurn() {
  if (!canAct()) return;
  addLog(state.turnPlayCount ? `你打完了 ${state.turnPlayCount} 张牌，把粉笔交给同桌。` : "你没有出牌，把粉笔交给同桌。 ");
  endTurn("player");
}

function requirementMet() {
  const q = currentQuestion();
  if (q.req === "minNumbers") return state.field.length >= q.count;
  if (q.req === "lastOdd") return state.lastAction?.kind === "number" && Math.abs(state.lastAction.base) % 2 === 1;
  if (q.req === "both") return state.field.some((c) => c.owner === "player") && state.field.some((c) => c.owner === "ai");
  if (q.req === "discard") return state.playerHand.length > 0;
  if (q.req === "exactly4") return state.field.length === 4;
  return true;
}

function finishPlay(owner, forceEnd = false) {
  state.turnPlayCount += 1;
  if (state.error >= 6) return endGame(false, "胡说的代价比预想来得快。 ");
  if (fieldTotal() === state.target && requirementMet()) return solveQuestion();
  const limit = owner === "player" ? 3 : 2;
  if (forceEnd || state.turnPlayCount >= limit) return endTurn(owner);
  render();
  if (owner === "ai") scheduleAi();
}

function endTurn(owner) {
  state.turnsLeft -= 1;
  if (state.turnsLeft <= 0) return failAttempt();
  state.turn = owner === "player" ? "ai" : "player";
  state.turnPlayCount = 0;
  render();
  if (state.turn === "ai") scheduleAi();
}

function solveQuestion() {
  const q = currentQuestion();
  if (q.req === "discard" && state.playerHand.length) {
    const homework = state.playerHand.pop();
    discardCard(homework);
    addLog(`你交出了“${homework.name}”作为过程，老师勉强收下。`);
  }
  state.completed += 1;
  addLog(`答案正好是 ${formatTenths(state.target)}。这题居然对了。`);
  if (state.completed >= 5) return endGame(true, "五道题全部完成，下课铃终于归你管了。 ");
  state.turn = "locked";
  state.modal = { type: "reward", choices: rewardChoices() };
  render();
}

function rewardChoices() {
  const pool = [];
  if (state.error > 0) pool.push({ id: "heal", title: "老师没看见", text: "错误值 -1" });
  if (state.debuff) pool.push({ id: "cleanse", title: "重新点小数点", text: "清除 Debuff 与手牌扰动" });
  pool.push({ id: "skill", title: "捡到一张小抄", text: "获得随机技能牌" });
  if (state.playerHand.length < 5 || state.aiHand.length < 5) pool.push({ id: "draw", title: "课间补给", text: "双方各抽 1 张牌" });
  return shuffled(pool).slice(0, 2);
}

function applyReward(id) {
  if (id === "heal") state.error = Math.max(0, state.error - 1);
  if (id === "cleanse") {
    state.debuff = false;
    [...state.playerHand, ...state.aiHand].forEach((c) => { if (c.type === "number") c.offset = 0; });
  }
  if (id === "skill") {
    const def = SKILL_DEFS[Math.floor(Math.random() * SKILL_DEFS.length)];
    state.playerHand.push({ id: cardId(), type: "skill", name: def[0], action: def[1], effect: def[3] });
  }
  if (id === "draw") { drawOne("player"); drawOne("ai"); }

  state.field.forEach(discardCard);
  state.publicCards.forEach(discardCard);
  state.field = [];
  state.publicCards = [];
  refillPublic(2);
  state.modal = null;
  state.questionIndex += 1;
  beginQuestion();
}

function failAttempt() {
  const q = currentQuestion();
  let added = 2 + (q.failExtra || 0);
  if (state.field.some((c) => c.name === "爆裂的 9")) added += 1;
  state.error += added;
  addLog(`出牌回合用完，错误值 +${added}。整数之主拿起了红笔。`);
  if (state.error >= 6) return endGame(false, "整数之主宣布：本班基础过于薄弱。 ");

  drawOne("player");
  drawOne("ai");
  refillPublic(state.publicCards.length + 1);
  disturbHands();
  state.turnMax = q.baseTurns || 6;
  state.turnsLeft = state.turnMax;
  state.turnPlayCount = 0;
  state.turn = "player";
  state.lastAction = null;
  render();
}

function disturbHands() {
  state.debuff = true;
  const cards = [...state.playerHand, ...state.aiHand].filter((c) => c.type === "number");
  cards.forEach((c) => { c.offset = 0; });
  const offsets = [];
  const pairCount = Math.floor(cards.length / 2);
  const magnitudes = [1, 2, 3, 4];
  for (let i = 0; i < pairCount; i++) {
    const m = magnitudes[Math.floor(Math.random() * magnitudes.length)];
    offsets.push(m, -m);
  }
  if (cards.length % 2) offsets.push(Math.random() < .5 ? 5 : -5);
  const mixed = shuffled(offsets);
  shuffled(cards).forEach((card, i) => { card.offset = mixed[i]; });
  addLog("小数点写歪了：双方手里的数字牌全部发生扰动。 ");

  if (state.role === "unlucky") {
    const count = state.completed >= 2 ? 2 : 1;
    let drawn = 0;
    for (let i = 0; i < count; i++) if (drawOne("player")) drawn += 1;
    if (drawn) addLog(`倒霉蛋触发：你摸到 ${drawn} 张未被扰动的整数牌。`);
  }
}

function endGame(win, reason) {
  clearTimeout(aiTimer);
  state.gameOver = { win, reason };
  state.turn = "locked";
  state.modal = { type: "end" };
  render();
}

function scheduleAi() {
  clearTimeout(aiTimer);
  aiTimer = setTimeout(aiAct, 620);
}

function numberOptions(card) { return Array.isArray(card.value) ? card.value : [card.value]; }

function aiAct() {
  if (state.turn !== "ai" || state.gameOver || state.modal) return;
  const total = fieldTotal();
  const diff = state.target - total;

  // 先找能直接完成的数字牌。
  for (let i = 0; i < state.aiHand.length; i++) {
    const card = state.aiHand[i];
    if (card.type !== "number") continue;
    for (const base of numberOptions(card)) {
      const value = base * 10 + (card.offset || 0);
      if (total + value === state.target && aiWouldMeetRequirement(base)) return playNumber("ai", i, base, "ai");
    }
  }

  // 修正一步能完成时直接用。
  const adjustIndex = state.aiHand.findIndex((c) => c.action === "adjust");
  if (adjustIndex >= 0) {
    for (let i = 0; i < state.field.length; i++) {
      for (const delta of [-10, 10]) {
        if (total + delta === state.target && genericRequirementAfterModifier()) return aiUseModifier(adjustIndex, "adjust", i, delta);
      }
    }
  }
  const eraseIndex = currentQuestion().req === "noEraser" ? -1 : state.aiHand.findIndex((c) => c.action === "erase");
  if (eraseIndex >= 0) {
    const idx = state.field.findIndex((c) => total - c.current === state.target);
    if (idx >= 0 && genericRequirementAfterModifier(idx)) return aiUseModifier(eraseIndex, "erase", idx);
  }
  const reverseIndex = state.aiHand.findIndex((c) => c.action === "reverse");
  if (reverseIndex >= 0) {
    const idx = state.field.findIndex((c) => total - 2 * c.current === state.target && c.current !== 0);
    if (idx >= 0 && genericRequirementAfterModifier()) return aiUseModifier(reverseIndex, "reverse", idx);
  }

  // 低于目标时，出不超过差值的最大牌；高于目标时先找负数。
  const candidates = [];
  state.aiHand.forEach((card, index) => {
    if (card.type !== "number") return;
    numberOptions(card).forEach((base) => candidates.push({ index, base, value: base * 10 + (card.offset || 0) }));
  });
  const useful = diff >= 0
    ? candidates.filter((c) => c.value <= diff && c.value >= 0).sort((a, b) => b.value - a.value)
    : candidates.filter((c) => c.value < 0 && total + c.value >= state.target).sort((a, b) => a.value - b.value);
  if (useful.length) return playNumber("ai", useful[0].index, useful[0].base, "ai");

  if (state.aiHand.length < 5 && drawOne("ai")) {
    state.lastAction = { kind: "draw", owner: "ai" };
    addLog("AI 同桌觉得手里没答案，抽了 1 张牌。 ");
    return finishPlay("ai", true);
  }

  const safe = candidates.filter((c) => state.aiHand[c.index].name !== "胡说的 8").sort((a, b) => Math.abs(a.value - diff) - Math.abs(b.value - diff));
  if (safe.length) return playNumber("ai", safe[0].index, safe[0].base, "ai");
  state.lastAction = { kind: "skip", owner: "ai" };
  addLog("AI 同桌盯着黑板看了半天，决定先不说话。 ");
  finishPlay("ai", true);
}

function aiWouldMeetRequirement(base) {
  const q = currentQuestion();
  if (q.req === "lastOdd") return Math.abs(base) % 2 === 1;
  if (q.req === "both") return state.field.some((c) => c.owner === "player");
  if (q.req === "minNumbers") return state.field.length + 1 >= q.count;
  if (q.req === "discard") return state.playerHand.length > 0;
  if (q.req === "exactly4") return state.field.length + 1 === 4;
  return true;
}

function genericRequirementAfterModifier(erasedIndex = -1) {
  const q = currentQuestion();
  if (q.req === "lastOdd") return false;
  const field = state.field.filter((_, i) => i !== erasedIndex);
  if (q.req === "both") return field.some((c) => c.owner === "player") && field.some((c) => c.owner === "ai");
  if (q.req === "minNumbers") return field.length >= q.count;
  if (q.req === "discard") return state.playerHand.length > 0;
  if (q.req === "exactly4") return field.length === 4;
  return true;
}

function aiUseModifier(handIndex, action, fieldIndex, delta = 0) {
  const card = state.aiHand.splice(handIndex, 1)[0];
  const target = state.field[fieldIndex];
  if (action === "adjust") target.current += delta;
  if (action === "reverse") target.current *= -1;
  if (action === "erase") discardCard(state.field.splice(fieldIndex, 1)[0]);
  discardCard(card);
  markEffectAnimation(card, "ai");
  state.lastAction = { kind: "modifier", owner: "ai" };
  addLog(`AI 同桌使用“${card.name}”，把答案往 ${formatTenths(state.target)} 拉了一点。`);
  finishPlay("ai");
}

function modalChoice(value) {
  const modal = state.modal;
  if (!modal) return;
  if (modal.type === "intro") {
    state.modal = null;
    addLog("你先手。可以连续出 3 张，也可以随时把粉笔交给同桌。 ");
    return render();
  }
  if (modal.type === "numberChoice") {
    state.modal = null;
    return playNumber(modal.source, modal.index, Number(value), "player");
  }
  if (modal.type === "adjustTarget" || modal.type === "abilityAdjust") {
    const [index, delta] = value.split(":").map(Number);
    const target = state.field[index];
    if (!target) return;
    target.current += delta;
    if (modal.type === "adjustTarget") {
      const used = removeSourceCard(modal.source, modal.index);
      markEffectAnimation(used, "player");
      discardCard(used);
      addLog(`你用“看错了”把“${target.name}”改成 ${formatTenths(target.current)}。`);
    } else {
      state.roleUses += 1;
      addLog(`心算怪物把“${target.name}”心算成 ${formatTenths(target.current)}。`);
    }
    state.modal = null;
    state.lastAction = { kind: modal.type === "adjustTarget" ? "modifier" : "ability", owner: "player" };
    return finishPlay("player");
  }
  if (modal.type === "fieldTarget") {
    const fieldIndex = Number(value);
    const target = state.field[fieldIndex];
    if (!target) return;
    const used = removeSourceCard(modal.source, modal.index);
    markEffectAnimation(used, "player");
    if (modal.card.action === "erase") {
      discardCard(state.field.splice(fieldIndex, 1)[0]);
      addLog(`你擦掉了“${target.name}”。`);
    } else {
      target.current *= -1;
      addLog(`你把“${target.name}”反向理解成 ${formatTenths(target.current)}。`);
    }
    discardCard(used);
    state.modal = null;
    state.lastAction = { kind: "modifier", owner: "player" };
    return finishPlay("player");
  }
  if (modal.type === "deckChoice") {
    const chosenIndex = Number(value);
    const chosen = modal.cards[chosenIndex];
    modal.cards.filter((_, i) => i !== chosenIndex).reverse().forEach((c) => state.deck.unshift(c));
    chosen.offset = 0;
    state.playerHand.push(chosen);
    if (modal.origin === "ability") state.roleUses += 1;
    state.modal = null;
    state.lastAction = { kind: modal.origin === "ability" ? "ability" : "skill", owner: "player" };
    addLog(`你从牌堆顶挑走了“${chosen.name}”。`);
    return finishPlay("player");
  }
  if (modal.type === "recycle") {
    const id = Number(value);
    const idx = state.discard.findIndex((c) => c.id === id);
    if (idx >= 0) state.playerHand.push(state.discard.splice(idx, 1)[0]);
    state.modal = null;
    state.lastAction = { kind: "skill", owner: "player" };
    addLog("你从祖传草稿纸里抢救回一张牌。 ");
    return finishPlay("player");
  }
  if (modal.type === "reward") return applyReward(value);
}

function cardMarkup(card, source, index, compact = false) {
  const disabled = state.turn !== "player" || !!state.modal || !!state.gameOver || state.animating;
  const typeLabel = card.type === "number" ? "数字牌" : card.type === "modifier" ? "修正牌" : "技能牌";
  let value = "";
  if (card.type === "number") {
    if (Array.isArray(card.value)) value = card.value.join("/") + (card.offset ? ` ${card.offset > 0 ? "+" : ""}${formatTenths(card.offset)}` : "");
    else value = formatTenths(handValue(card));
  } else value = card.type === "modifier" ? "修" : "技";
  return `<button class="card ${card.type} ${compact ? "public" : ""}" data-card-source="${source}" data-card-index="${index}" ${disabled ? "disabled" : ""} aria-label="打出${card.name}">
    ${card.offset ? `<span class="decimal-tag">${card.offset > 0 ? "+" : ""}${formatTenths(card.offset)}</span>` : ""}
    <span class="card-type">${typeLabel}</span>
    <span class="card-value">${value}</span>
    <span class="card-name">${card.name}</span>
    <span class="card-effect">${card.effect || ""}</span>
  </button>`;
}

function miniCardMarkup(card) {
  const value = card.type === "number" ? (Array.isArray(card.value) ? card.value.join("/") : formatTenths(handValue(card))) : (card.type === "modifier" ? "修" : "技");
  return `<div class="mini-card"><span><small>${card.type === "number" ? "数字" : card.type === "modifier" ? "修正" : "技能"}</small><br>${card.name}</span><b>${value}</b></div>`;
}

function modalMarkup() {
  const modal = state.modal;
  if (!modal) return "";
  if (modal.type === "end") {
    const { win, reason } = state.gameOver;
    return `<div class="modal-backdrop"><div class="modal end-modal">
      <div class="eyebrow">本局结算</div>
      <div class="end-grade ${win ? "win" : ""}">${win ? "放学" : "重修"}</div>
      <h2>${win ? "整数之主暂时闭嘴了" : "过程分：0"}</h2>
      <p>${reason}你完成了 ${state.completed}/5 道题，最终错误值 ${state.error}/6。</p>
      <div class="choice-grid"><button class="choice-btn" data-restart="same">再用这个角色</button><button class="choice-btn" data-restart="roles">重新选角色</button></div>
    </div></div>`;
  }
  let title = "选择";
  let intro = "这次操作不能反悔。";
  let choices = [];
  if (modal.type === "intro") {
    title = "先看黑板，再出牌";
    intro = "你先手，每回合最多连续打 3 张，再把粉笔交给 AI；AI 每回合最多打 2 张。让场上总数刚好等于金色目标，差一点也不算。";
    choices = [{ value: "start", label: "知道了，开始做题" }];
  } else if (modal.type === "numberChoice") {
    title = `“${modal.card.name}”算多少？`;
    intro = "小数扰动会在选定基础值后加上。";
    choices = modal.options.map((v) => ({ value: v, label: formatTenths(v * 10 + (modal.card.offset || 0)) }));
  } else if (modal.type === "adjustTarget" || modal.type === "abilityAdjust") {
    title = modal.type === "adjustTarget" ? "改哪一个数字？" : "心算哪一个数字？";
    intro = "±1 不会改变牌的小数部分。";
    state.field.forEach((c, i) => {
      choices.push({ value: `${i}:-10`, label: `${c.name} → ${formatTenths(c.current - 10)}` });
      choices.push({ value: `${i}:10`, label: `${c.name} → ${formatTenths(c.current + 10)}` });
    });
  } else if (modal.type === "fieldTarget") {
    title = modal.card.action === "erase" ? "擦掉哪张牌？" : "反转哪张牌？";
    intro = modal.card.effect;
    choices = modal.valid.map(({ c, i }) => ({ value: i, label: `${c.name}（${formatTenths(c.current)}）` }));
  } else if (modal.type === "deckChoice") {
    title = modal.title;
    intro = "从这三张里拿走一张，其余放回牌堆顶。";
    choices = modal.cards.map((c, i) => ({ value: i, label: `${c.name}${c.type === "number" ? `（${formatTenths(baseValue(c) * 10)}）` : ""}` }));
  } else if (modal.type === "recycle") {
    title = "祖传草稿纸";
    intro = "拿回一张最近用过的牌。";
    choices = modal.cards.map((c) => ({ value: c.id, label: c.name }));
  } else if (modal.type === "reward") {
    title = "答对了，偷偷拿个奖励";
    intro = state.completed === 2 ? "角色能力也升级了。整数之主还没发现。" : "选一个，准备下一题。";
    choices = modal.choices.map((c) => ({ value: c.id, label: `${c.title}｜${c.text}` }));
  }
  return `<div class="modal-backdrop"><div class="modal"><h2>${title}</h2><p>${intro}</p><div class="choice-grid">${choices.map((c) => `<button class="choice-btn" data-modal-choice="${c.value}">${c.label}</button>`).join("")}</div></div></div>`;
}

function renderLanding() {
  app.innerHTML = `<main class="landing"><div class="landing-inner">
    <div class="eyebrow">整数之主 · 补习班内部试玩</div>
    <h1>过程分也没有</h1>
    <p class="lead">你和 AI 同桌必须把手牌刚好凑成黑板上的数字。你每回合可以连打 3 张，超过目标也能继续救；答错以后，小数点会开始在你们手里乱跑。</p>
    <div class="role-grid">
      ${Object.entries(ROLES).map(([id, role], i) => `<button class="role-card" data-role="${id}"><span class="role-no">0${i + 1}</span><h2>${role.name}</h2><p>${role.tagline}</p><strong>${role.ability}</strong><p>“${role.quote}”</p></button>`).join("")}
    </div>
  </div></main>`;
}

function renderGame() {
  const q = currentQuestion();
  const total = fieldTotal();
  const role = ROLES[state.role];
  const maxUses = state.completed >= 2 && state.role === "mind" ? 2 : 1;
  const abilityDisabled = state.turn !== "player" || state.roleUses >= maxUses || !!state.modal || !!state.gameOver || state.animating;
  app.innerHTML = `<div class="shell">
    <header class="topbar">
      <div class="brand"><h1>过程分也没有</h1><small>整数之主补习班</small></div>
      <div class="status-strip">
        <span class="status-pill">题目 ${state.completed + 1}/5</span>
        <span class="status-pill">牌库 ${state.deck.length}</span>
        <span class="status-pill ${state.error >= 4 ? "danger" : ""}">错误值 ${state.error}/6</span>
      </div>
    </header>
    <main class="game-layout">
      <section class="panel side-panel">
        <div class="panel-title"><h2>AI 同桌 · 明牌</h2><span class="turn-dot ${state.turn === "ai" ? "active" : ""}"></span></div>
        <div class="ai-hand">${state.aiHand.map(miniCardMarkup).join("") || "<p>同桌手里没牌了。</p>"}</div>
      </section>

      <section class="chalkboard">
        <div class="oracle-row">
          <div><div class="oracle-label">神谕 ${String(state.questionIndex + 1).padStart(2, "0")}</div><h2>${q.name}</h2><p class="requirement">${q.requirement}</p></div>
          <div class="action-counter"><strong>${state.turnsLeft}</strong><span>个出牌回合</span><small>${state.turn === "player" ? `本回合 ${state.turnPlayCount}/3 张` : `AI 本回合 ${state.turnPlayCount}/2 张`}</small></div>
        </div>
        <div class="turn-banner ${state.turn === "ai" ? "ai-turn" : ""}">${state.turn === "ai" ? "AI 同桌正在出牌…" : `轮到你 · 还能连出 ${Math.max(0, 3 - state.turnPlayCount)} 张`}</div>
        ${state.floatingCard ? `<div class="effect-flight ${state.floatingCard.owner}"><span>${state.floatingCard.type === "skill" ? "技能" : "修正"}</span><strong>${state.floatingCard.name}</strong></div>` : ""}
        <div class="equation ${total === state.target ? "exact" : ""}"><span class="sum">${formatTenths(total)}</span><span class="equals">/</span><span class="target">${formatTenths(state.target)}</span></div>
        <div class="field-label"><span>黑板上的答案</span><span>黄边：你 · 蓝边：AI</span></div>
        <div class="field">${state.field.length ? state.field.map((c) => `<div class="field-card ${c.owner} ${c.id === state.justPlayedId ? "just-played" : ""}"><div class="value">${formatTenths(c.current)}</div><small>${c.name}</small></div>`).join("") : `<div class="field-empty">还没人敢先写</div>`}</div>
        <div class="public-area"><div class="public-title">讲台上的公共牌 · 你可以直接使用</div><div class="public-cards">${state.publicCards.map((c, i) => cardMarkup(c, "public", i, true)).join("")}</div></div>
      </section>

      <section class="panel side-panel">
        <div class="panel-title"><h2>课堂状态</h2><span class="turn-dot ${state.turn === "player" ? "active" : ""}"></span></div>
        <div class="debuff-box ${state.debuff ? "" : "inactive"}"><h3>${state.debuff ? "小数点写歪了" : "暂时没有 Debuff"}</h3><p>${state.debuff ? "每次失败后，双方当前手牌会被重新加入成对的小数扰动。" : "第一次答错以后，整数之主会开始动你们的小数点。"}</p></div>
        <div class="panel-title"><h2>行动记录</h2></div>
        <div class="log-list">${state.logs.map((log) => `<div class="log-item">${log}</div>`).join("")}</div>
      </section>
    </main>

    <section class="panel hand-panel">
      <div class="hand-header"><h2>${role.name} · 本回合 ${state.turnPlayCount}/3</h2><div class="hand-actions">
        <button class="ability-btn" data-action="ability" ${abilityDisabled ? "disabled" : ""}>${state.role === "unlucky" ? "被动能力" : `角色能力 ${state.roleUses}/${maxUses}`}</button>
        <button class="text-btn" data-action="draw" ${state.turn !== "player" || state.playerHand.length >= 5 || !!state.modal || state.animating ? "disabled" : ""}>抽 1 张</button>
        <button class="text-btn end-turn-btn" data-action="end-turn" ${state.turn !== "player" || !!state.modal || state.animating ? "disabled" : ""}>交给同桌</button>
      </div></div>
      <div class="hand">${state.playerHand.map((c, i) => cardMarkup(c, "player", i)).join("")}</div>
    </section>
    ${state.toast ? `<div class="toast">${state.toast}</div>` : ""}
    ${modalMarkup()}
  </div>`;
}

function render() {
  if (state.screen === "landing") renderLanding();
  else renderGame();
}

app.addEventListener("click", (event) => {
  const roleButton = event.target.closest("[data-role]");
  if (roleButton) return startGame(roleButton.dataset.role);
  const cardButton = event.target.closest("[data-card-source]");
  if (cardButton) return playSelectedCard(cardButton.dataset.cardSource, Number(cardButton.dataset.cardIndex));
  const action = event.target.closest("[data-action]")?.dataset.action;
  if (action === "draw") return playerDraw();
  if (action === "end-turn") return playerEndTurn();
  if (action === "ability") return useAbility();
  const modalButton = event.target.closest("[data-modal-choice]");
  if (modalButton) return modalChoice(modalButton.dataset.modalChoice);
  const restart = event.target.closest("[data-restart]")?.dataset.restart;
  if (restart === "same") return startGame(state.role);
  if (restart === "roles") { state = { screen: "landing", toast: "" }; return render(); }
});

render();
