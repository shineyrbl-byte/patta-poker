// Texas Hold'em, no limit. A card is 0..51: rank = card >> 2 (0 is a two, 12 an ace), suit = card & 3.
export const RANKS = '23456789TJQKA', SUITS = '♣♦♥♠', SMALL = 10, BIG = 20, STACK = 1000;
export const deck = (rand = Math.random) => { const d = Array.from({ length: 52 }, (_, i) => i); for (let i = 51; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; };
export const HANDS = ['High card', 'One pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
const straight = (mask) => { for (let h = 12; h >= 4; h--) if (((mask >> (h - 4)) & 31) === 31) return h; return (mask & 0b1000000001111) === 0b1000000001111 ? 3 : -1; };
// Best five of up to seven cards, as one number: bigger wins.
export function rank(cards) {
  const n = Array(13).fill(0), suit = [0, 0, 0, 0], sn = [0, 0, 0, 0]; let all = 0; for (const c of cards) { n[c >> 2]++; suit[c & 3] |= 1 << (c >> 2); sn[c & 3]++; all |= 1 << (c >> 2); }
  const pack = (cat, ks) => { let v = cat; for (let i = 0; i < 5; i++) v = v * 13 + (ks[i] ?? 0); return v; }, tops = (mask, k) => { const o = []; for (let r = 12; r >= 0 && o.length < k; r--) if (mask & (1 << r)) o.push(r); return o; };
  const f = sn.findIndex((x) => x >= 5); if (f >= 0) { const s = straight(suit[f]); if (s >= 0) return pack(8, [s]); }
  const of = (k) => { const o = []; for (let r = 12; r >= 0; r--) if (n[r] === k) o.push(r); return o; }, q = of(4), t = of(3), p = of(2), but = (...x) => x.reduce((m, r) => m & ~(1 << r), all);
  if (q.length) return pack(7, [q[0], ...tops(but(q[0]), 1)]); if (t.length > 1 || (t.length && p.length)) return pack(6, [t[0], Math.max(t[1] ?? -1, p[0] ?? -1)]); if (f >= 0) return pack(5, tops(suit[f], 5)); const s = straight(all); if (s >= 0) return pack(4, [s]);
  if (t.length) return pack(3, [t[0], ...tops(but(t[0]), 2)]); if (p.length > 1) return pack(2, [p[0], p[1], ...tops(but(p[0], p[1]), 1)]); if (p.length) return pack(1, [p[0], ...tops(but(p[0]), 3)]); return pack(0, tops(all, 5));
}
export const handName = (cards) => HANDS[Math.floor(rank(cards) / 13 ** 5)];
export const newTable = (names, rand = Math.random) => ({ rand, seats: names.map((name) => ({ name, chips: STACK, cards: [], bet: 0, put: 0, folded: true, acted: false, last: '' })), dealer: -1, board: [], street: null, turn: -1, high: 0, raise: BIG, results: null });
const next = (t, i, ok) => { for (let k = 1; k <= t.seats.length; k++) { const j = (i + k) % t.seats.length; if (ok(t.seats[j])) return j; } return -1; };
const pay = (s, n) => { const x = Math.min(n, s.chips); s.chips -= x; s.bet += x; s.put += x; return x; };
export const pot = (t) => t.seats.reduce((n, s) => n + s.put, 0), live = (t) => t.seats.filter((s) => !s.folded);
export function deal(t) {
  for (const s of t.seats) Object.assign(s, { cards: [], bet: 0, put: 0, folded: s.chips <= 0, acted: false, last: '' }); const inn = (s) => !s.folded; if (live(t).length < 2) throw new Error('Two players need chips.');
  t.deck = deck(t.rand); t.board = []; t.street = 'preflop'; t.results = null; t.dealer = next(t, t.dealer, inn); for (let k = 0; k < 2; k++) for (const s of t.seats) if (!s.folded) s.cards.push(t.deck.pop());
  const sb = live(t).length === 2 ? t.dealer : next(t, t.dealer, inn), bb = next(t, sb, inn); pay(t.seats[sb], SMALL); pay(t.seats[bb], BIG); t.seats[sb].last = 'Small blind'; t.seats[bb].last = 'Big blind'; t.high = BIG; t.raise = BIG; t.turn = bb; advance(t); return t;
}
export const options = (t) => { const s = t.seats[t.turn], call = Math.min(s.chips, t.high - s.bet), max = s.bet + s.chips; const others = t.seats.some((o) => o !== s && !o.folded && o.chips > 0); return { call, canRaise: max > t.high && others && !s.acted, min: Math.min(max, t.high + t.raise), max }; };
export function act(t, kind, to) {
  const s = t.seats[t.turn], o = options(t); if (t.turn < 0) throw new Error('Nobody can act now.');
  if (kind === 'fold') { s.folded = true; s.last = 'Fold'; } else if (kind === 'call') { const n = pay(s, o.call); s.last = !n ? 'Check' : s.chips ? `Call ${n}` : 'All in'; }
  else if (kind === 'raise') { if (!o.canRaise) throw new Error('You cannot raise now.'); const goal = Math.max(o.min, Math.min(o.max, Math.round(to))), by = goal - t.high, bet = t.high === 0; pay(s, goal - s.bet); if (by >= t.raise) { t.raise = by; for (const x of t.seats) x.acted = false; } t.high = goal; s.last = s.chips ? `${bet ? 'Bet' : 'Raise to'} ${goal}` : 'All in'; } else throw new Error('Unknown move.');
  s.acted = true; advance(t); return t;
}
// A short all-in does not reopen raising, but others must still call it.
const owes = (t) => (s) => !s.folded && s.chips > 0 && (!s.acted || s.bet < t.high);
function advance(t) {
  if (live(t).length === 1) return settle(t); const i = next(t, t.turn, owes(t)), able = live(t).filter((s) => s.chips > 0); if (i >= 0 && !(able.length === 1 && able[0].bet >= t.high)) { t.turn = i; return; }
  if (t.street === 'river') return settle(t); t.street = { preflop: 'flop', flop: 'turn', turn: 'river' }[t.street]; t.deck.pop(); t.board.push(...t.deck.splice(-(t.street === 'flop' ? 3 : 1))); for (const s of t.seats) { s.bet = 0; s.acted = false; if (!s.folded && s.chips) s.last = ''; } t.high = 0; t.raise = BIG; t.turn = t.dealer; advance(t);
}
function settle(t) {
  t.turn = -1; const l = live(t), show = l.length > 1, score = new Map(l.map((s) => [s, show ? rank([...s.cards, ...t.board]) : 1])), won = new Map(); let left = t.seats.map((s) => s.put);
  while (left.some((x) => x > 0)) { const min = Math.min(...left.filter((x) => x > 0)), inn = t.seats.filter((_, i) => left[i] > 0), sum = min * inn.length, best = Math.max(...inn.filter((s) => score.has(s)).map((s) => score.get(s)), -1), w = inn.filter((s) => score.get(s) === best); left = left.map((x) => Math.max(0, x - min)); if (!w.length) { const b = Math.max(...score.values()), e = l.filter((s) => score.get(s) === b); share(e, sum); } else share(w, sum); }
  function share(w, sum) { w.forEach((s, i) => { const n = Math.floor(sum / w.length) + (i < sum % w.length ? 1 : 0); won.set(s, (won.get(s) ?? 0) + n); }); }
  for (const [s, n] of won) s.chips += n; t.street = 'done'; t.results = { show, won: t.seats.map((s) => won.get(s) ?? 0), names: t.seats.map((s) => (show && !s.folded ? handName([...s.cards, ...t.board]) : null)) };
}
// How often these cards win against random hands.
export function equity(cards, board, foes, rand = Math.random, runs = 260) {
  const used = new Set([...cards, ...board]), rest = Array.from({ length: 52 }, (_, i) => i).filter((c) => !used.has(c)); let w = 0;
  for (let r = 0; r < runs; r++) { const need = 5 - board.length + foes * 2; for (let i = 0; i < need; i++) { const j = i + Math.floor(rand() * (rest.length - i)); [rest[i], rest[j]] = [rest[j], rest[i]]; } const b = [...board, ...rest.slice(0, 5 - board.length)], me = rank([...cards, ...b]); let best = 1, ties = 1; for (let f = 0; f < foes; f++) { const k = 5 - board.length + f * 2, v = rank([rest[k], rest[k + 1], ...b]); if (v > me) { best = 0; break; } if (v === me) ties++; } w += best / ties; } return w / runs;
}
// The computer players only see their own cards.
export function think(t, style) {
  const s = t.seats[t.turn], o = options(t), foes = live(t).length - 1, e = equity(s.cards, t.board, foes, t.rand), p = pot(t), odds = o.call / (p + o.call || 1), fair = 1 / (foes + 1), r = t.rand(), size = (f) => t.high + Math.max(t.raise, Math.round((p * f) / 10) * 10);
  if (o.canRaise && (e > fair * (2.05 - style.push * 0.7) ? r < 0.35 + style.push * 0.55 : r < style.bluff * (o.call ? 0.4 : 1))) return ['raise', e > 0.85 && r < 0.2 ? o.max : size(0.4 + style.push * 0.6)];
  if (!o.call) return ['call']; const fear = o.call / (s.chips + 1) > 0.5 ? 0.09 : 0; return e > odds + fear + 0.05 - style.loose * 0.1 ? ['call'] : ['fold'];
}
