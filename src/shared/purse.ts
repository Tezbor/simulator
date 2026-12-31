// Money from outside the player's own game: a promo code, and what players give each other (server/src/purse.ts keeps count).
import { btn, h } from './dom';
import { addTable, som, t } from './i18n';
import { LIVE, deviceId, keepMine, mine, news, onCrowd, tell } from './count';
import { gift } from './friends';
import { persist, save } from './store';
import { sfx } from './audio';
import { sheet, toast, type Sheet, type SheetOpts } from './ui';

addTable({
  'pu.none': ['Bunaqa kod yo‘q', 'Такого кода нет', 'There is no such code'],
  'pu.used': ['Bu kodni allaqachon ishlatib bo‘lishgan', 'Этот код уже использовали', 'Somebody has already used this code'],
  'pu.mine': ['Bu kodni ishlatib bo‘lgansiz', 'Вы уже использовали этот код', 'You have already used this code'],
  'pu.late': ['Bu kodning muddati tugagan', 'Срок этого кода истёк', 'This code is over'],
  'pu.wait': ['Juda ko‘p urinish. Birozdan keyin yozing', 'Слишком много попыток. Попробуйте позже', 'Too many tries. Try again later'],
  'pu.soon': ['Hozir ulanib bo‘lmadi. Yana urinib ko‘ring', 'Нет связи. Попробуйте ещё раз', 'No connection right now. Try once more'],
  'pu.got': ['Promokod ishladi! Hamyonga +{0}', 'Промокод сработал! В кошелёк +{0}', 'The promo code worked! +{0} in the wallet'],
  'pu.give': ['Pul berish', 'Дать денег', 'Give money'],
  'pu.to': ['{0} ga qancha berasiz?', 'Сколько дать игроку {0}?', 'How much for {0}?'],
  'pu.have': ['Hamyoningizda {0}. Kuniga {1} gacha berish mumkin.', 'У вас {0}. В день можно отдать до {1}.', 'You have {0}. You can give up to {1} a day.'],
  'pu.other': ['Boshqa summa', 'Другая сумма', 'Another sum'],
  'pu.send': ['{0} yuborish', 'Отправить {0}', 'Send {0}'],
  'pu.sent': ['{0}: {1} yuborildi', '{0}: отправлено {1}', '{0}: {1} sent'],
  'pu.from': ['{0} sizga {1} yubordi!', '{0} прислал(а) вам {1}!', '{0} has sent you {1}!'],
  'pu.few': ['Pul berish uchun avval 10 ta posilka yetkazing', 'Чтобы давать деньги, сначала доставьте 10 посылок', 'Deliver 10 parcels before you give money away'],
  'pu.day': ['Bugungi limit tugadi. Yana {0} berish mumkin', 'Дневной лимит. Осталось {0}', 'That is over the daily limit. {0} left today'],
  'pu.full': ['Unga juda ko‘p sovg‘a kelgan, hali olmagan', 'У него уже много неполученных подарков', 'Too many gifts are waiting for them already'],
  'pu.poor': ['Hamyonda buncha pul yo‘q', 'Столько денег нет в кошельке', 'There is not that much in the wallet'],
  'pu.name': ['Avval ism tanlang', 'Сначала выберите имя', 'Choose a name first'],
  'pu.who': ['Bu o‘yinchi topilmadi', 'Этот игрок не найден', 'This player was not found'],
  'pu.sum': ['Kamida {0}', 'Не меньше {0}', 'At least {0}'],
});
export const DAY = 500_000_000, LEAST = 10_000;

async function ask<T>(x: Record<string, unknown>): Promise<T | null> {
  if (!LIVE) return null;
  try { const r = await fetch(LIVE + '/purse', { method: 'POST', body: JSON.stringify({ i: deviceId(), ...x }) }); return r.ok ? ((await r.json()) as T) : null; } catch { return null; }
}

/** A word that is no cheat: perhaps it is a promo code. */
export async function promo(text: string): Promise<{ ok: boolean; say: string }> {
  const code = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 5) return { ok: false, say: t('pu.none') };
  const r = await ask<{ did: string; n?: number }>({ do: 'code', code }), paid = mine().codes ?? [];
  if (!r) return { ok: false, say: t('pu.soon') };
  // the money came through the net once before and was lost on the way: then it is paid now
  if (r.did !== 'ok' && !(r.did === 'mine' && !paid.includes(code))) return { ok: false, say: t(['none', 'used', 'mine', 'late', 'wait', 'soon'].includes(r.did) ? 'pu.' + r.did : 'pu.soon') };
  keepMine({ codes: [...paid, code] });
  gift(r.n ?? 0, t('pu.got', som(r.n ?? 0)));
  persist();
  return { ok: true, say: t('pu.got', som(r.n ?? 0)) };
}

type Open = (c: (Node | string)[], o: SheetOpts) => Sheet;
/** Whoever is running a game takes the money out of its purse; otherwise it comes from the courier's. */
let spend: (n: number) => void = (n) => { save().courier.money -= n; };
export function onSpend(f: (n: number) => void): () => void { const was = spend; spend = f; return () => { if (spend === f) spend = was; }; }

/** How much for him? */
export function give(open: Open, ref: string, name: string): void {
  const have = (): number => Math.max(0, Math.floor(save().courier.money));
  let sum = 0, busy = false;
  const say = h('p', { class: 'cheat-say', role: 'status' }), inp = h('input', { class: 'name-own pu-in', inputmode: 'numeric', autocomplete: 'off', placeholder: t('pu.other'), 'aria-label': t('pu.other'), maxlength: '13' }) as HTMLInputElement;
  const go = btn('', () => void send(), 'btn btn-go btn-lg btn-block');
  const opts = [100_000, 1_000_000, 5_000_000, 20_000_000, 100_000_000].filter((n, i) => i < 2 || n <= have());
  const row = h('div', { class: 'pu-row' }, ...opts.map((n) => btn(som(n), () => { sfx.tap(); inp.value = ''; put(n); }, 'btn btn-sm')));
  const put = (n: number): void => {
    sum = n; go.disabled = n < LEAST || n > have();
    go.textContent = t('pu.send', som(n));
    say.textContent = n > have() ? t('pu.poor') : ''; say.className = 'cheat-say bad';
    [...row.children].forEach((b, i) => b.classList.toggle('on', opts[i] === n));
  };
  inp.addEventListener('input', () => { const n = Number(inp.value.replace(/\D/g, '')) || 0; inp.value = n ? n.toLocaleString('ru-RU').replace(/\u00a0/g, ' ') : ''; put(n); });
  const send = async (): Promise<void> => {
    if (busy || sum < LEAST || sum > have()) return;
    busy = true; go.disabled = true;
    const n = sum, r = await ask<{ did: string; left?: number }>({ do: 'give', to: ref, sum: n });
    busy = false;
    if (r?.did === 'ok') { spend(n); persist(); sfx.cash(); toast(t('pu.sent', name, som(n)), 'good', 4200); s.close(); return; }
    sfx.bad(); put(sum);
    say.textContent = r?.did === 'day' ? t('pu.day', som(r.left ?? 0)) : r?.did === 'sum' ? t('pu.sum', som(LEAST)) : t(r && ['few', 'full', 'name', 'who'].includes(r.did) ? 'pu.' + r.did : 'pu.soon');
  };
  put(Math.min(100_000, have()));
  const s = open([h('p', { class: 'sheet-text' }, t('pu.have', som(have()), som(DAY))), row, inp, say, go], { title: t('pu.to', name), dismissable: true, cls: 'pu-sheet' });
}

let taking = false;
/** Fetches what others have sent. What was paid is told the server afterwards, so that nothing is lost and nothing comes twice. */
export async function fetchGifts(): Promise<void> {
  if (taking) return;
  taking = true;
  try {
    const had = mine().had ?? [], r = await ask<{ gifts?: { id: string; name: string; n: number }[] }>({ do: 'take', had });
    if (!r?.gifts) return;
    const fresh = r.gifts.filter((g) => !had.includes(g.id));
    keepMine({ had: [...had, ...fresh.map((g) => g.id)].slice(-80) });
    for (const g of fresh) gift(g.n, t('pu.from', g.name, som(g.n)));
    if (fresh.length) { persist(); await ask({ do: 'take', had: fresh.map((g) => g.id) }); }
  } finally { taking = false; }
}
export function startPurse(): void { if (LIVE) onCrowd(() => { if (news.gift > 0) void fetchGifts(); }); }
export const askGifts = (): void => tell(0);
