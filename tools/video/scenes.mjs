// What each demo video shows. `cap(id, text)`: the caption, read out from say/<id>.mp3.
const shopTick = '(dt)=>{window.__bot.tick(dt,0.8);return false}';

export const SAY = {
  k1: 'Fargo Kuryer: Toshkent ko‘chalarida kuryer bo‘ling.',
  k2: 'Buyurtma taklifi keladi. Qabul qiling.',
  k3: 'Navigator yo‘lni ko‘rsatadi. Do‘konga haydang.',
  k4: 'Mashinadan tushib, posilkani oling.',
  k5: 'Endi mijozga boramiz. Qoidalarga rioya qiling.',
  k6: 'Eshikni taqillating va posilkani topshiring.',
  k7: 'Posilka yetkazildi, pul ishladingiz!',
  d1: 'Depo plyus: o‘z do‘koningizni boshqaring.',
  d2: 'Do‘konga kiring va uni oching.',
  d3: 'Kuryer yangi posilkalar olib keladi. Qabul qiling.',
  d4: 'Posilkalarni javonga joylang.',
  d5: 'Mijoz kodini aytadi. Kerakli javondan posilkani toping.',
  d6: 'Har bir posilka uchun haq olasiz.',
  d7: 'Mijozlar non, suv va gazak ham oladi. Hisoblang va qaytim bering.',
  d8: 'Tugagan mahsulotni to‘ldiring va foyda qiling!',
};
const show = { d1: SAY.d1.replace('Depo plyus', 'Depo+') };
const say = (r, id) => r.cap(id, show[id] ?? SAY[id]);

export const SCENES = {
  depo: {
    file: 'depo-plus-demo', color: '#ff6501', bottom: 118,
    async play(r) {
      await r.card('Depo+', 'Do‘kon egasi o‘yini');
      say(r, 'd1');
      await r.frames(3.4);
      await r.page.evaluate(async () => {
        document.querySelector('.role-market .btn-primary').click();
        window.__bot = (await import('/src/lab/shopbot.ts')).shopBot(window.__mk);
      });
      await r.card('');
      await say(r, 'd2');
      const done = new Set();
      const once = async (id, js) => { if (!done.has(id) && (await r.page.evaluate(js))) { done.add(id); return true; } return false; };
      let free = r.t + 3.2;
      const steps = [
        ['d3', '__mk.visitors.some(v=>v.kind==="courier"&&v.ready)'], ['d4', '!!__mk.held&&!__mk.held.wanted'],
        ['d5', '__mk.queue[0]?.ready&&__mk.queue[0].kind==="pickup"'], ['d6', '__mk.st.parcels>0'],
        ['d7', '__mk.queue[0]?.ready&&__mk.queue[0].kind==="buy"&&!!__mk.queue[0].cart.length'], ['d8', '__mk.actions.some(a=>a.id.startsWith("fill"))&&__mk.time>20'],
      ];
      while (r.t < 95 && !(done.size === steps.length && r.t > free + 4)) {
        await r.frames(0.25, shopTick);
        if (r.t < free) continue;
        await r.cap('', '');
        for (const [id, js] of steps) if (await once(id, js)) { await say(r, id); free = r.t + 4.2; break; }
      }
      await r.cap('', '');
      await r.card('Depo+', 'simulator.tezbor.uz');
      await r.frames(2.5);
    },
  },
  kuryer: {
    file: 'fargo-kuryer-demo', color: '#b3121d', bottom: 205,
    state: '(()=>{const g=__sim.g,j=g.jobs.job,t=g.target;return [j?.phase,g.mode,"car",g.car.x|0,g.car.z|0,g.car.kmh|0,"to",t?.x|0,t?.z|0,"r",t?.r,"foot",g.foot.x|0,g.foot.z|0,[...document.querySelectorAll(".hud-actions button")].map(b=>b.textContent).join("/")].join(" ")})()',
    async play(r) {
      const ev = (f, a) => r.page.evaluate(f, a);
      await r.card('Fargo Kuryer', 'Toshkent ko‘chalarida');
      say(r, 'k1');
      await r.frames(3.6);
      await ev(async () => {
        (await import('/src/shared/store.ts')).save().courier.tutorialDone = true;
        [...document.querySelectorAll('button')].find((b) => /Smenani boshlash/.test(b.textContent))?.click();
        const g = window.__sim.g;
        g.gameOver = () => {}; g.places.outOfFuel = async () => {}; g.crash = () => {}; g.traffic.collide = () => null; g.peds.hitBy = () => null; g.cameraFine = () => {}; g.services.pullOver = () => {};
        g.car.kmhLimit = 0;
        window.__offer = () => { const J = g.jobs; let best = null; for (let i = 0; i < 60; i++) { const o = J.makeExpress(); if (!o || o.locked || o.parcels.length !== 1 || o.parcels[0].depo) continue; const f = o.from.front, p = o.parcels[0]; p.home = true; p.mood = 'nice'; const near = Math.hypot(f.cx - g.car.x, f.cz - g.car.z); if (!best || near < best[0]) best = [near, o]; } return best[1]; };
        window.__pilot = (await import('/src/lab/bot.ts')).pilot;
      });
      await r.card('');
      await r.frames(1.5);
      await ev(() => { window.__o = window.__offer(); window.__sim.g.jobs.ring(window.__o); });
      await say(r, 'k2');
      await r.frames(3.4);
      await ev(() => { const g = window.__sim.g; if (!g.jobs.job) g.jobs.accept(window.__o); window.__pilot(g); });
      await say(r, 'k3');
      const drive = async (sec, id) => {
        const arrived = '()=>{const g=__sim.g;g.fuel=Math.max(g.fuel,.5);g.energy=90;return g.atTarget()}';
        const stop = () => ev(() => { const g = window.__sim.g; g.input.update = () => { g.input.drive.throttle = 0; g.input.drive.brake = g.car.v > 0.4 ? 1 : 0; g.input.drive.steer = 0; }; });
        const got = await r.frames(sec, '()=>{const g=__sim.g;g.fuel=Math.max(g.fuel,.5);g.energy=90;return Math.hypot(g.car.x-g.target.x,g.car.z-g.target.z)<g.target.r-2}');
        await r.cap('', '');
        if (!got) { // the way is long: cut to the last stretch
          await ev(() => { window.__sim.toTarget(); window.__sim.g.car.v = 0; });
        }
        await stop();
        await r.frames(5, arrived);
        void id;
      };
      const walk = '()=>{const g=__sim.g,J=g.jobs,m=g.input.move;g.input.update=()=>{};const w=g.input.drive;w.throttle=w.brake=w.steer=0;m.x=m.y=0;if(g.mode!=="foot"||J.flow||g.blocking)return false;const to=J.door??g.car,f=g.foot;const dx=to.x-f.x,dz=to.z-f.z,d=Math.hypot(dx,dz)||1;const s=Math.min(d,2.3/24);if(d>(J.door?1.1:2.4)){f.x+=dx/d*s;f.z+=dz/d*s;}return false}';
      const press = () => ev(() => { const g = window.__sim.g; const w = [...document.querySelectorAll('.sheet-wrap:not(.out) .btn')].filter((b) => !b.disabled); if (w.length) { (w.find((b) => /btn-go|btn-primary/.test(b.className)) ?? w[0]).click(); return true; } const b = !g.jobs.flow && document.querySelector('.hud-actions .btn:not(:disabled), .hud-actions button:not(:disabled)'); if (b) { b.click(); return true; } return false; });
      const until = async (cond, sec) => { const end = r.t + sec; let next = r.t + 1; while (r.t < end && !(await ev(cond))) { await r.frames(0.25, walk); if (r.t > next && (await press())) next = r.t + 1.1; } };
      await drive(16);
      await say(r, 'k4');
      await until('__sim.g.jobs.job?.phase==="toDrop"', 26);
      if (!(await ev('__sim.g.jobs.job?.phase==="toDrop"&&!!__sim.g.target'))) throw new Error('not back in the car: ' + (await ev('__sim.g.jobs.job?.phase+" "+__sim.g.mode+" "+Math.hypot(__sim.g.car.x-__sim.g.foot.x,__sim.g.car.z-__sim.g.foot.z)')));
      await ev(() => window.__pilot(window.__sim.g));
      await say(r, 'k5');
      await drive(18);
      await say(r, 'k6');
      await until('!__sim.g.jobs.job||__sim.g.jobs.job.phase==="walkBack"', 34);
      if (!(await ev('!__sim.g.jobs.job||__sim.g.jobs.job.phase==="walkBack"'))) throw new Error('not delivered');
      await say(r, 'k7');
      await r.frames(4, walk);
      await r.cap('', '');
      await r.card('Fargo Kuryer', 'simulator.tezbor.uz');
      await r.frames(2.5);
    },
  },
};
