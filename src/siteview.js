// Stub until Task 7: funding, the site clock and a way back to the title.
// drawSite returns update(doc), which redraws only the parts that show time.
const pad = n => String(n).padStart(2, '0');
const clock = t => { const m = Math.floor(t % 86_400_000 / 60_000); return { day: Math.floor(t / 86_400_000) + 1, time: `${pad(Math.floor(m / 60))}:${pad(m % 60)}` }; };

export function drawSite(root, ctx) {
  const el = (tag, attrs) => Object.assign(document.createElement(tag), attrs);
  const funding = el('p', { className: 'hud' }), time = el('p', { className: 'hud' });
  const update = doc => { funding.textContent = ctx.t('siteFunding', { n: doc.site.funding }); time.textContent = ctx.t('siteClock', clock(doc.site.t)); };
  update(ctx.doc);
  root.replaceChildren(funding, time, el('button', { type: 'button', textContent: ctx.t('back'), onclick: ctx.menu }));
  return update;
}
