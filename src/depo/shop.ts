// "Punkt xodimi": choosing the point, the screen before a shift, the shift itself and the result.
import { btn, clear, h, pick, randInt, svg } from '../shared/dom';
import { reached } from '../shared/count';
import { num, som, t, tr } from '../shared/i18n';
import { persist, save } from '../shared/store';
import { sfx } from '../shared/audio';
import { invite } from '../shared/friends';
import { ICON, countUp } from '../shared/ui';
import { links } from '../shared/links';
import { DAYS, DISTRICTS, RANKS, districtOf, pointId, rankOf, rankProgress, rating, type Day } from './data';
import { I } from './art';
import { confetti } from './fx';
import { playShift, type ShiftResult } from './shift';
import { rankBadge, screen, starsRow, topBar, type Nav } from './ui';

export function mountShop(stage: HTMLElement, nav: Nav): () => void {
  let off: (() => void) | null = null;
  const d = save().depo;

  const swap = (make: () => () => void): void => {
    off?.();
    off = null;
    clear(stage);
    off = make();
  };

  const setup = (): void => swap(() => setupScreen(stage, d.pointName ? intro : nav.role, intro));
  const intro = (): void => swap(() => introScreen(stage, nav.role, setup, play));
  const play = (day: Day): void => swap(() => playShift(stage, day, { done: result, quit: intro }));
  const result = (r: ShiftResult): void => swap(() => resultScreen(stage, r, { again: intro, back: nav.role, customer: nav.customer }));

  if (d.pointName) intro();
  else setup();
  return () => {
    off?.();
    off = null;
  };
}

// ---- Where is your point? -------------------------------------------------------------------------

function setupScreen(stage: HTMLElement, back: () => void, done: () => void): () => void {
  const d = save().depo;
  return screen(stage, 'dp-setup', (root) => {
    root.append(
      topBar(back),
      h(
        'div',
        { class: 'dp-body' },
        h('span', { class: 'dp-kicker' }, t('dp.setup.kicker')),
        h('h1', null, t('dp.setup.title')),
        h('p', { class: 'dp-lead' }, t('dp.setup.sub')),
        h(
          'div',
          { class: 'district-grid' },
          DISTRICTS.map((x) =>
            btn(
              [h('b', null, tr(x.name)), h('span', null, x.code)],
              () => {
                d.pointName = pointId(x.code, randInt(3, 96));
                persist();
                sfx.ok();
                done();
              },
              'district' + (d.pointName.startsWith(x.code) ? ' on' : ''),
            ),
          ),
        ),
      ),
    );
  });
}

// ---- Before the shift -----------------------------------------------------------------------------

function introScreen(stage: HTMLElement, back: () => void, rename: () => void, start: (day: Day) => void): () => void {
  const d = save().depo;
  const day = !d.tutorialDone || d.shopShifts === 0 ? DAYS[0] : pick(DAYS);
  return screen(stage, 'dp-intro', (root) => {
    const r = rankOf(d.shopXp);
    const next = RANKS[r + 1];
    const bar = h('i');
    bar.style.width = Math.round(rankProgress(d.shopXp) * 100) + '%';
    root.append(
      topBar(back),
      h(
        'div',
        { class: 'dp-body' },
        h(
          'section',
          { class: 'dp-card point-card' },
          h(
            'div',
            { class: 'row-between' },
            h('div', null, h('span', { class: 'dp-kicker' }, t('dp.intro.point')), h('h1', null, d.pointName), h('p', { class: 'muted' }, tr(districtOf(d.pointName).name) + ' · ' + t('dp.role.owner'))),
            btn(t('dp.intro.change'), () => {
              sfx.tap();
              rename();
            }, 'dp-link'),
          ),
          h(
            'div',
            { class: 'rank-row' },
            rankBadge(r),
            h(
              'div',
              { class: 'grow' },
              h('div', { class: 'row-between' }, h('b', null, t('dp.rank', tr(RANKS[r].name))), h('span', { class: 'small muted' }, next ? t('dp.rank.left', next.xp - d.shopXp, tr(next.name)) : t('dp.rank.top'))),
              h('div', { class: 'dp-bar' }, bar),
              h('p', { class: 'small muted' }, next ? t('dp.rank.next', tr(next.name), tr(next.perk)) : tr(RANKS[r].perk)),
            ),
          ),
        ),
        h(
          'section',
          { class: 'dp-card day-card' },
          h('span', { class: 'ico', html: I.calendar }),
          h('div', { class: 'grow' }, h('b', null, t('dp.intro.today', tr(day.name))), h('span', null, tr(day.note))),
        ),
        h(
          'section',
          { class: 'how3' },
          h('div', null, h('span', { class: 'ico', html: I.truck }), h('b', null, t('dp.how.1')), h('span', null, t('dp.how.1s'))),
          h('div', null, h('span', { class: 'ico', html: I.box }), h('b', null, t('dp.how.2')), h('span', null, t('dp.how.2s'))),
          h('div', null, h('span', { class: 'ico', html: I.cash }), h('b', null, t('dp.how.3')), h('span', null, t('dp.how.3s'))),
        ),
        h('div', { class: 'dp-spacer' }),
        d.shopBest > 0
          ? h('p', { class: 'intro-best' }, h('span', { class: 'ico', html: I.trophy }), t('dp.intro.best', num(d.shopBest)), ' · ', h('span', { class: 'ico star', html: I.star }), rating(d.shopStars))
          : !d.tutorialDone
            ? h('p', { class: 'intro-best' }, t('dp.intro.first'))
            : null,
        btn([svg(ICON.play), t('dp.intro.start')], () => {
          sfx.ok();
          start(day);
        }, 'btn btn-primary btn-lg btn-block'),
      ),
    );
  });
}

// ---- After the shift ------------------------------------------------------------------------------

function resultScreen(
  stage: HTMLElement,
  r: ShiftResult,
  cb: { again: () => void; back: () => void; customer: () => void },
): () => void {
  const d = save().depo;
  const xpBefore = d.shopXp;
  const rankBefore = rankOf(xpBefore);
  // One rank per shift at most, so every new rank gets its own moment.
  const rawGain = Math.round((r.handed + r.sent) * r.stars * 1.6);
  const ceiling = RANKS[rankBefore + 2] ? RANKS[rankBefore + 2].xp - 1 - xpBefore : rawGain;
  const xpGain = Math.max(0, Math.min(rawGain, ceiling));
  const record = r.points > d.shopBest && d.shopBest > 0;
  d.shopXp += xpGain;
  d.shopShifts += 1;
  reached('depo', d.shopShifts >= 5 ? 5 : 4);
  d.shopBest = Math.max(d.shopBest, r.points);
  d.shopStars = d.shopShifts > 1 ? Math.round(((d.shopStars * (d.shopShifts - 1) + r.stars) / d.shopShifts) * 10) / 10 : r.stars;
  persist();
  const rankAfter = rankOf(d.shopXp);
  const up = rankAfter > rankBefore;

  return screen(stage, 'dp-result', (root, first) => {
    const next = RANKS[rankAfter + 1];
    const title = r.stars >= 4.5 ? t('dp.res.great') : r.stars >= 3.5 ? t('dp.res.good') : t('dp.res.ok');
    const elPoints = h('b', null, first ? '0' : num(r.points));
    const elMoney = h('b', null, first ? som(0) : som(r.money));
    const bar = h('i');
    bar.style.width = Math.round((up ? 0 : rankProgress(xpBefore)) * 100) + '%';
    const feeRow = (label: string, v: number, cls = ''): HTMLElement | null =>
      v ? h('div', { class: 'fee-row ' + cls }, h('span', null, label), h('b', null, (v > 0 ? '+' : '') + som(v))) : null;
    const fx = h('div', { class: 'dp-fx' });
    root.append(
      topBar(cb.back),
      h(
        'div',
        { class: 'dp-body' },
        h(
          'section',
          { class: 'dp-card res-hero' },
          h('span', { class: 'dp-kicker' }, t('dp.res.kicker', d.pointName)),
          h('h1', null, title),
          h('div', { class: 'res-stars' }, starsRow(r.stars, 'big' + (first ? ' anim' : '')), h('b', null, rating(r.stars))),
          h('div', { class: 'res-points' }, elPoints, h('span', null, t('dp.res.points')), record ? h('em', null, t('dp.res.record')) : null),
        ),
        h(
          'section',
          { class: 'res-grid' },
          h('div', { class: 'dp-stat' }, h('b', null, t('dp.pcs', r.handed)), h('span', null, t('dp.res.handed'))),
          h('div', { class: 'dp-stat' }, h('b', null, t('dp.pcs', r.sent)), h('span', null, t('dp.res.sent'))),
          h('div', { class: 'dp-stat' }, h('b', null, t('dp.sec', Math.round(r.avgWait))), h('span', null, t('dp.res.wait'))),
          h('div', { class: 'dp-stat' + (r.tillDiff ? ' bad' : ' good') }, h('b', null, r.tillDiff ? (r.tillDiff > 0 ? '+' : '') + som(r.tillDiff) : t('dp.till.none')), h('span', null, t('dp.res.till'))),
        ),
        h(
          'section',
          { class: 'dp-card res-money' },
          h('div', { class: 'row-between' }, h('span', { class: 'dp-kicker' }, t('dp.res.earned')), elMoney),
          feeRow(t('dp.res.fee.handout', r.handed), r.fees.handout),
          feeRow(t('dp.res.fee.cod', r.codCount), r.fees.cod),
          feeRow(t('dp.res.fee.send', r.sent), r.fees.send),
          feeRow(t('dp.res.fee.receive', r.received), r.fees.receive + r.fees.akt),
          feeRow(t('dp.res.fee.short'), Math.min(0, r.tillDiff), 'bad'),
          h('p', { class: 'small muted' }, t('dp.res.note')),
        ),
        h(
          'section',
          { class: 'dp-card rank-card' + (up ? ' up' : '') },
          h(
            'div',
            { class: 'rank-row' },
            rankBadge(rankAfter, up && first ? 'bounce' : ''),
            h(
              'div',
              { class: 'grow' },
              h('div', { class: 'row-between' }, h('b', null, up ? t('dp.res.rankUp', tr(RANKS[rankAfter].name)) : t('dp.rank', tr(RANKS[rankAfter].name))), h('span', { class: 'small xp' }, '+' + xpGain + ' XP')),
              h('div', { class: 'dp-bar' }, bar),
              h('p', { class: 'small muted' }, up ? t('dp.res.unlocked', tr(RANKS[rankAfter].perk)) : next ? t('dp.rank.next', tr(next.name), tr(next.perk)) : t('dp.rank.top')),
            ),
          ),
        ),
      ),
      // The call to action and the buttons stay on screen; the details above scroll on a small phone.
      h(
        'div',
        { class: 'res-foot' },
        h(
          'section',
          { class: 'cta-card' },
          h('b', null, t('dp.cta.title')),
          h('p', null, t('dp.cta.text')),
          h('a', { class: 'dp-btn dp-btn-dark', href: links.openPoint(), target: '_blank', rel: 'noopener' }, t('dp.cta.open'), h('span', { class: 'ico', html: I.arrow })),
        ),
        h(
          'div',
          { class: 'res-actions' },
          btn([svg(ICON.play), t('dp.res.again')], () => {
            sfx.ok();
            cb.again();
          }, 'btn btn-primary btn-lg btn-block'),
          h(
            'div',
            { class: 'res-two' },
            btn([svg(ICON.share), t('ui.share')], () => {
              sfx.tap();
              void invite(t('dp.res.share', d.pointName, r.handed, rating(r.stars)));
            }, 'btn'),
            btn(t('dp.res.customer'), () => {
              sfx.tap();
              cb.customer();
            }, 'btn'),
          ),
        ),
      ),
      fx,
    );
    window.setTimeout(() => {
      bar.style.width = Math.round(rankProgress(d.shopXp) * 100) + '%';
    }, 350);
    if (first) {
      countUp(elPoints, 0, r.points, (n) => num(n), 1100);
      countUp(elMoney, 0, r.money, som, 1300);
      window.setTimeout(() => {
        if (!root.isConnected) return;
        if (up || r.stars >= 4) {
          sfx.fanfare();
          confetti(fx, up ? 48 : 28);
        } else {
          sfx.ok();
        }
      }, 500);
    }
  });
}
