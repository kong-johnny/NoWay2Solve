const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const source = fs.readFileSync(require("node:path").join(__dirname, "game.js"), "utf8");
const fakeApp = { innerHTML: "", addEventListener() {} };
const context = vm.createContext({
  console,
  setTimeout: () => 0,
  clearTimeout() {},
  document: { querySelector: () => fakeApp },
});

vm.runInContext(`${source}
  globalThis.__smoke = () => {
    const deck = makeDeck();
    if (deck.length !== 50) throw new Error('牌库数量应为 50');
    startGame('mind');
    if (state.modal?.type !== 'intro') throw new Error('选完角色后应显示核心规则说明');
    state.modal = null;
    if (state.playerHand.length !== 5 || state.aiHand.length !== 5) throw new Error('开局手牌错误');
    if (state.publicCards.length !== 2) throw new Error('公共牌应为 2 张');
    if (state.questions.length !== 5) throw new Error('一局应为 5 道题');
    state.playerHand = [
      { id: 9001, type: 'number', name: '测试 5', value: 5, offset: 0 },
      { id: 9002, type: 'number', name: '测试 3', value: 3, offset: 0 },
    ];
    state.aiHand = [
      { id: 9003, type: 'number', name: '测试 7', value: 7, offset: 0 },
      { id: 9004, type: 'number', name: '测试 2', value: 2, offset: 0 },
    ];
    disturbHands();
    const offsets = [...state.playerHand, ...state.aiHand].map(c => c.offset);
    if (offsets.some(v => v === 0)) throw new Error('扰动后不应仍为整数');
    if (offsets.reduce((a, b) => a + b, 0) !== 0) throw new Error('偶数张手牌的扰动应正负抵消');
    if (formatTenths(52) !== '5.2' || formatTenths(-8) !== '-0.8') throw new Error('小数显示错误');
    state.target = 9990;
    state.field = [];
    state.turn = 'player';
    state.turnsLeft = 6;
    state.turnPlayCount = 0;
    state.playerHand = [1, 2, 3].map((value, i) => ({ id: 9100 + i, type: 'number', name: '连打测试', value, offset: 0 }));
    playNumber('player', 0, 1, 'player');
    if (state.turn !== 'player' || state.turnPlayCount !== 1) throw new Error('玩家第一张后应能继续出牌');
    playNumber('player', 0, 2, 'player');
    if (state.turn !== 'player' || state.turnPlayCount !== 2) throw new Error('玩家第二张后应能继续出牌');
    playNumber('player', 0, 3, 'player');
    if (state.turn !== 'ai' || state.turnsLeft !== 5) throw new Error('玩家第三张后应自动交给 AI');
    return { deck: deck.length, questions: state.questions.length, offsets };
  };
`, context);

const result = context.__smoke();
assert.equal(result.deck, 50);
assert.equal(result.questions, 5);
console.log(`smoke ok: deck=${result.deck}, questions=${result.questions}, offsets=${result.offsets.join(",")}`);
