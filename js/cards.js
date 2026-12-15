/* Card data for the 72-card base deck. Change numbers here; nothing else needs touching
   unless you change what an ability does (see engine.js). */
(function (root) {
  var COLORS = {
    R: { name: 'Red' }, O: { name: 'Orange' }, Y: { name: 'Yellow' },
    G: { name: 'Green' }, B: { name: 'Blue' }, P: { name: 'Purple' }
  };
  // colors: one copy of the unit is made per letter.
  var UNITS = {
    ace:      { name: 'Ace',      colors: 'YGBP',   power: 2, gold: 1, text: '+3 against units of its own color.' },
    archer:   { name: 'Archer',   colors: 'OG',     power: 2, gold: 2, text: 'Can defend any of your villages. +2 when defending one she does not live in.' },
    assassin: { name: 'Assassin', colors: 'RP',     power: 1, gold: 3, text: 'Hired from your hand to attack, he always wins.' },
    builder:  { name: 'Builder',  colors: 'ROYGBP', power: 1, gold: 3, text: 'Lets you add buildings to this village.' },
    dragon:   { name: 'Dragon',   colors: 'RO',     power: 5, gold: 2, text: 'No ability. Just very strong.' },
    farmer:   { name: 'Farmer',   colors: 'ROYGBP', power: 1, gold: 3, text: 'Lets you add animals to this village.' },
    goblin:   { name: 'Goblin',   colors: 'RYB',    power: 2, gold: 1, text: '+2 against whoever holds the High Score card.' },
    golem:    { name: 'Golem',    colors: 'GB',     power: 2, gold: 2, text: '+2 when defending. +1 for each Builder in this village.' },
    hero:     { name: 'Hero',     colors: 'YG',     power: 3, gold: 2, text: '+2 while you hold the Low Score card.' },
    joker:    { name: 'Joker',    colors: 'GP',     power: 2, gold: 1, text: 'In his battles the lowest power wins, and ties go to the defender.' },
    king:     { name: 'King',     colors: 'YG',     power: 0, gold: 0, text: 'Doubles the gold of this village.' },
    knight:   { name: 'Knight',   colors: 'YGBP',   power: 2, gold: 1, text: '+1 when defending. +3 against Dragons.' },
    merchant: { name: 'Merchant', colors: 'OY',     power: 0, gold: 3, text: 'As your action, swap a hand card with any player. They cannot refuse.' },
    orc:      { name: 'Orc',      colors: 'RO',     power: 2, gold: 2, text: 'When attacking, power equals the number of units in the target village.' },
    priest:   { name: 'Priest',   colors: 'RO',     power: 0, gold: 0, dyn: true, text: 'Worth 1 gold for every card in your graveyard.' },
    princess: { name: 'Princess', colors: 'YGBP',   power: 0, gold: 5, text: 'No ability. Worth guarding.' },
    scout:    { name: 'Scout',    colors: 'ROP',    power: 1, gold: 1, text: 'Win or lose, your opponent reveals their hand and discards a random card.' },
    thief:    { name: 'Thief',    colors: 'YBP',    power: 1, gold: 1, text: 'Win or lose, steal a random card from your opponent’s hand.' },
    warrior:  { name: 'Warrior',  colors: 'ROB',    power: 2, gold: 1, text: '+1 when attacking. His reward can be destroying a building.' },
    wizard:   { name: 'Wizard',   colors: 'ROBP',   power: 4, gold: 2, text: '−3 against units of his own color.' }
  };
  var ANIMALS = {
    bunny:   { name: 'Bunny',   count: 2, gold: 1, text: 'Destroy any time: one player skips the action on their next turn.' },
    chicken: { name: 'Chicken', count: 2, gold: 1, text: 'Destroy any time: draw 2 cards from the deck.' },
    pig:     { name: 'Pig',     count: 2, gold: 1, text: 'Destroy as you send a unit from this village to battle: +2 power.' },
    sheep:   { name: 'Sheep',   count: 1, gold: 1, text: 'Destroy when a unit from this village loses: it comes home safe.' }
  };
  var BUILDINGS = {
    castle: { name: 'Castle', count: 1, gold: 4, text: '+1 to defending units from this village.' },
    inn:    { name: 'Inn',    count: 2, gold: 3, text: 'Houses one unit of another color. You can take it back on a later turn.' },
    tavern: { name: 'Tavern', count: 1, gold: 3, text: 'For your draw, take any one card from the discard pile instead.' },
    tower:  { name: 'Tower',  count: 1, gold: 3, text: 'Units hired to attack this village arrive face up.' }
  };
  var CARDS = []; // index = card id
  Object.keys(UNITS).forEach(function (k) {
    UNITS[k].colors.split('').forEach(function (c) { CARDS.push({ id: CARDS.length, k: k, c: c, type: 'unit', def: UNITS[k] }); });
  });
  [['animal', ANIMALS], ['building', BUILDINGS]].forEach(function (g) {
    Object.keys(g[1]).forEach(function (k) {
      for (var i = 0; i < g[1][k].count; i++) CARDS.push({ id: CARDS.length, k: k, c: null, type: g[0], def: g[1][k] });
    });
  });
  var api = { COLORS: COLORS, CARDS: CARDS };
  if (typeof module !== 'undefined') module.exports = api; else root.VCards = api;
})(this);
