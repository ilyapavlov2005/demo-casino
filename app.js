// Состояние
const STATE = {
  points: 100, // стартовый баланс очков
  lastBonusAt: null,
  history: [],
  selected: { roulette: null, dice: null }
};

// Хелперы
const el = (id) => document.getElementById(id);
const qs = (sel, root=document) => root.querySelector(sel);
const qsa = (sel, root=document) => Array.from(root.querySelectorAll(sel));

const addHistory = (text) => {
  STATE.history.unshift({ text, at: new Date().toISOString() });
  STATE.history = STATE.history.slice(0, 60);
  renderHistory();
  save();
};
const setPoints = (v) => {
  STATE.points = Math.max(0, Math.round(v));
  el("points").textContent = STATE.points;
  save();
};

// Persist
function load(){
  const raw = localStorage.getItem("demoCasinoV2");
  if (!raw) return;
  try { Object.assign(STATE, JSON.parse(raw)); } catch {}
}
function save(){
  localStorage.setItem("demoCasinoV2", JSON.stringify(STATE));
}

// Инициализация
load();
document.addEventListener("DOMContentLoaded", () => {
  // Баланс и история
  el("points").textContent = STATE.points;
  renderHistory();

  // Навигация
  qsa(".nav-btn, .hero-actions .btn, .card.mini .link").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      const target = btn.dataset.target;
      if (!target) return;
      qsa(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.target === target));
      qsa(".view").forEach(v => v.classList.remove("active"));
      el(target).classList.add("active");
    });
  });

  // Бонус
  el("dailyBonus").addEventListener("click", () => {
    const now = Date.now();
    const last = STATE.lastBonusAt ? new Date(STATE.lastBonusAt).getTime() : 0;
    const dayMs = 24 * 60 * 60 * 1000;
    if (now - last < dayMs) {
      const remaining = Math.ceil((dayMs - (now - last)) / (60 * 60 * 1000));
      addHistory(`Бонус уже получен. Осталось ~${remaining} ч.`);
      return;
    }
    const bonus = 150;
    setPoints(STATE.points + bonus);
    STATE.lastBonusAt = new Date().toISOString();
    addHistory(`Ежедневный бонус: +${bonus} очков`);
  });

  // Сброс
  el("resetPoints").addEventListener("click", () => {
    setPoints(100);
    addHistory("Баланс очков сброшен к 100");
  });

  // Очистка истории
  el("clearHistory").addEventListener("click", () => {
    STATE.history = [];
    renderHistory();
    save();
  });

  // Слоты
  el("spinSlots").addEventListener("click", () => {
    const bet = parseInt(el("slotsBet").value, 10);
    if (!validBet(bet)) return;
    if (STATE.points < bet) return notify(el("slotsResult"), "Недостаточно очков", "neutral");

    setPoints(STATE.points - bet);

    const symbols = ["🍒","🍋","⭐","🍀","💎","🔔"];
    const r1 = pick(symbols);
    const r2 = pick(symbols);
    const r3 = pick(symbols);

    // Анимация барабанов
    ["reel1","reel2","reel3"].forEach((id, i) => {
      const reel = el(id);
      reel.classList.remove("spin");
      void reel.offsetWidth; // перезапуск анимации
      setTimeout(() => {
        reel.textContent = [r1, r2, r3][i];
        reel.classList.add("spin");
      }, i * 120);
    });

    const match2 = (r1 === r2 || r2 === r3 || r1 === r3);
    const match3 = (r1 === r2 && r2 === r3);

    let win = 0;
    if (match3) win = bet * 8;
    else if (match2) win = bet * 2;

    setPoints(STATE.points + win);

    const text = match3
      ? `Три совпадения! Выигрыш +${win} очков`
      : match2
      ? `Два совпадения! Выигрыш +${win} очков`
      : `Нет совпадений. Проигрыш ${bet} очков`;

    notify(el("slotsResult"), text, win > 0 ? "win" : "lose");
    addHistory(`Слоты: ${r1} | ${r2} | ${r3} — ${text}`);
  });

  // Рулетка — выбор ставки
  qsa("#roulette .chip").forEach((c) => {
    c.addEventListener("click", () => {
      qsa("#roulette .chip").forEach(x => x.classList.remove("active"));
      c.classList.add("active");
      STATE.selected.roulette = c.dataset.bet; // e.g., color:red
    });
  });

  // Рулетка — спин
  el("spinRoulette").addEventListener("click", () => {
    const bet = parseInt(el("rouletteBet").value, 10);
    if (!validBet(bet)) return;
    if (!STATE.selected.roulette) return notify(el("rouletteResult"), "Выберите тип ставки", "neutral");
    if (STATE.points < bet) return notify(el("rouletteResult"), "Недостаточно очков", "neutral");

    setPoints(STATE.points - bet);

    // Анимация колеса
    const wheel = qs(".wheel");
    const inner = el("wheelInner");
    wheel.classList.remove("spin"); inner.classList.remove("spin");
    void wheel.offsetWidth; void inner.offsetWidth;
    wheel.classList.add("spin"); inner.classList.add("spin");

    // Результат
    const number = Math.floor(Math.random() * 37); // 0..36
    const color = rouletteColor(number); // red/black/green

    el("rouletteNumber").textContent = number;
    el("rouletteColor").textContent = color === "red" ? "Красное" : color === "black" ? "Черное" : "Зеленое";

    const win = checkRouletteWin(number, color, STATE.selected.roulette);
    const payout = win ? Math.round(bet * roulettePayout(STATE.selected.roulette)) : 0;
    setPoints(STATE.points + payout);

    const text = win
      ? `Победа! Выигрыш +${payout} очков (число: ${number})`
      : `Мимо. Проигрыш ${bet} очков (число: ${number})`;

    notify(el("rouletteResult"), text, win ? "win" : "lose");
    addHistory(`Рулетка: ${number} (${color}) — ${text}`);
  });

  // Кости — выбор диапазона
  qsa("#dice .chip").forEach((c) => {
    c.addEventListener("click", () => {
      qsa("#dice .chip").forEach(x => x.classList.remove("active"));
      c.classList.add("active");
      STATE.selected.dice = c.dataset.bet; // sum:low|mid|high
    });
  });

  // Кости — бросок
  el("rollDice").addEventListener("click", () => {
    const bet = parseInt(el("diceBet").value, 10);
    if (!validBet(bet)) return;
    if (!STATE.selected.dice) return notify(el("diceResult"), "Выберите диапазон суммы", "neutral");
    if (STATE.points < bet) return notify(el("diceResult"), "Недостаточно очков", "neutral");

    setPoints(STATE.points - bet);

    const d1 = randInt(1, 6);
    const d2 = randInt(1, 6);
    const sum = d1 + d2;

    // Анимация кубиков
    const die1 = el("dice1"), die2 = el("dice2");
    [die1, die2].forEach(d => { d.classList.remove("flash"); void d.offsetWidth; d.classList.add("flash"); });

    el("dice1").textContent = dieSymbol(d1);
    el("dice2").textContent = dieSymbol(d2);
    el("diceSum").textContent = sum;

    const win = checkDiceWin(sum, STATE.selected.dice);
    const payout = win ? Math.round(bet * dicePayout(STATE.selected.dice)) : 0;
    setPoints(STATE.points + payout);

    const text = win
      ? `Победа! Сумма ${sum}. Выигрыш +${payout} очков`
      : `Мимо. Сумма ${sum}. Проигрыш ${bet} очков`;

    notify(el("diceResult"), text, win ? "win" : "lose");
    addHistory(`Кости: ${d1} + ${d2} = ${sum} — ${text}`);
  });
});

// История
function renderHistory(){
  const list = el("historyList");
  list.innerHTML = "";
  STATE.history.forEach((h) => {
    const li = document.createElement("li");
    const d = new Date(h.at);
    li.textContent = `${d.toLocaleString()} — ${h.text}`;
    list.appendChild(li);
  });
}

// Утилиты
function validBet(bet){ return !(Number.isNaN(bet) || bet < 1); }
function notify(target, text, type="neutral"){
  target.textContent = text;
  target.className = `result ${type}`;
}
function pick(arr){ return arr[Math.floor(Math.random() * arr.length)]; }
function randInt(min,max){ return Math.floor(Math.random()*(max-min+1))+min; }
function dieSymbol(n){ return ["⚀","⚁","⚂","⚃","⚄","⚅"][n-1]; }

// Рулетка
function rouletteColor(n){
  if (n === 0) return "green";
  const reds = new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
  return reds.has(n) ? "red" : "black";
}
function checkRouletteWin(number, color, betSel){
  const [type, value] = betSel.split(":");
  if (type === "color") return value === color;
  if (type === "parity"){
    if (number === 0) return false;
    const even = number % 2 === 0;
    return (value === "even" && even) || (value === "odd" && !even);
  }
  if (type === "range"){
    if (value === "low") return number >= 1 && number <= 18;
    if (value === "high") return number >= 19 && number <= 36;
  }
  return false;
}
function roulettePayout(){ return 2; } // 1:1 для всех простых ставок

// Кости
function checkDiceWin(sum, betSel){
  const [, value] = betSel.split(":");
  if (value === "low") return sum >= 2 && sum <= 6;
  if (value === "mid") return sum >= 7 && sum <= 9;
  if (value === "high") return sum >= 10 && sum <= 12;
  return false;
}
function dicePayout(betSel){
  const [, value] = betSel.split(":");
  return value === "mid" ? 2.2 : 1.8;
}

