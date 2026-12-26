// The screen between the hub and a 3D game while its cars and pictures arrive.
import { h } from './dom';
import { t } from './i18n';

export interface Boot { set(k: number): void; done(): void }

export function bootScreen(root: HTMLElement, tip?: string): Boot {
  const bar = h('i'), el = h('div', { class: 'boot boot-load' }, h('div', { class: 'boot-spin' }), h('p', null, t('ui.loading')), h('div', { class: 'boot-bar' }, bar), tip ? h('p', { class: 'boot-tip' }, tip) : null);
  root.appendChild(el);
  return {
    set(k) { bar.style.width = Math.round(Math.max(0, Math.min(1, k)) * 100) + '%'; },
    done() { el.classList.add('boot-out'); setTimeout(() => el.remove(), 450); },
  };
}
