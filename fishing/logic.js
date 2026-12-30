// Pure game rules (no DOM) so they can be tested with node.
(function (root) {
  const COSTS = [50, 120, 250];
  function newFish(rnd) {
    const kg = +(0.3 + Math.pow(rnd(), 2) * 2.7).toFixed(2);
    return { kg, cm: Math.round(36 * Math.cbrt(kg)), dist: 8 + rnd() * 8, stamina: 1, run: 0, next: 0 };
  }
  // tension 0..1+, sim mode: line snaps at 1 for 0.4s; slack below .05 for 2.5s loses the hook.
  function step(s, dt, reeling, gear, sim, rnd) {
    const f = s.fish;
    f.next -= dt;
    if (f.next <= 0) {
      f.run = f.run > 0 ? 0 : (0.5 + rnd() * 0.5) * f.stamina;
      f.next = f.run > 0 ? 0.8 + rnd() * 1.4 : 1 + rnd() * 2;
    }
    const pull = f.run * (0.45 + f.kg / 6);
    const target = (reeling ? 0.45 : 0.12) + pull * (reeling ? 1.1 : 0.7) - gear.rod * 0.05 - gear.line * 0.04;
    s.tension += (Math.max(0, target) - s.tension) * Math.min(1, dt * 4);
    if (reeling) f.dist -= dt * (1.5 + gear.reel * 0.45) * (1 - Math.min(0.85, pull));
    f.dist += dt * pull * 1.6;
    f.dist = Math.min(f.dist, 20);
    f.stamina = Math.max(0.15, f.stamina - dt * (0.03 + s.tension * 0.07 + gear.rod * 0.008));
    s.over = s.tension >= 1 ? s.over + dt : 0;
    s.slack = s.tension < 0.08 ? s.slack + dt : 0;
    if (!sim) s.tension = Math.min(s.tension, 0.97);
    if (sim && s.over > 0.4) return "snap";
    if (sim && s.slack > 2.5) return "off";
    if (f.dist <= 1) return "land";
    return "fight";
  }
  const reward = (f) => Math.round(20 + f.kg * 30);
  function buy(save, part) {
    const lv = save.gear[part];
    if (lv >= COSTS.length || save.coins < COSTS[lv]) return false;
    save.coins -= COSTS[lv];
    save.gear[part]++;
    return true;
  }
  const api = { COSTS, newFish, step, reward, buy };
  if (typeof module !== "undefined") module.exports = api;
  else root.Fish = api;
})(this);
