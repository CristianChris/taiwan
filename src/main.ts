import 'leaflet/dist/leaflet.css';
import './style.css';
import L from 'leaflet';
import { about, RATINGS_CHECKED } from './about';
import { DRONE, DRONE_LABEL, DRONE_CHECKED } from './drone';
import { PARKING, PARKING_CHECKED } from './parking';
import { MASSAGE, MASSAGE_CHECKED } from './massage';
import { trip, flights, places, tips, type Leg, type Stop, type Stay, type Day, type Mode } from './trip';
import { versions } from './versions';
import drivesData from './drives.json';
import routesData from './routes.generated.json';
import { lang, LANGS, setLang, tr, t, locale } from './i18n';

interface Drive {
  id: string;
  versions?: string[];
  day: string;
  label: string;
  from: [number, number];
  to: [number, number];
  roads: string;
  km: number;
  time: string;
}
interface Route {
  line: [number, number][];
  km: number;
  min: number;
  gvia: [number, number][];
}
const allDrives = drivesData as unknown as Drive[];

// ── One plan (formerly "Plan 2"): car from the airport, Taipei on the last day ──
const ver = versions[0];
const days: Day[] = ver.days;
const drives: Drive[] = allDrives.filter((d) => !d.versions || d.versions.includes(ver.id));
const routes = routesData as unknown as Record<string, Route>;

function navUrl(d: Drive) {
  const ll = (p: [number, number]) => `${p[0]},${p[1]}`;
  const via = routes[d.id]?.gvia ?? [];
  return (
    `https://www.google.com/maps/dir/?api=1&origin=${ll(d.from)}&destination=${ll(d.to)}&travelmode=driving` +
    (via.length ? `&waypoints=${encodeURIComponent(via.map(ll).join('|'))}` : '')
  );
}

function driveMeta(d: Drive) {
  const r = routes[d.id];
  if (!r) return `${d.km} km · ${esc(d.time)}`;
  const tt = t;
  const t2 = r.min >= 60 ? `${Math.floor(r.min / 60)}h${String(r.min % 60).padStart(2, '0')}` : `${r.min} min`;
  return `${r.km} km · ≈${t2}${tt(' (mountain roads often take longer)', ' (pe drumurile de munte durează adesea mai mult)')}`;
}

function driveHtml(d: Drive) {
  const i = days.findIndex((x) => x.date === d.day);
  const color = DAY_COLORS[i % DAY_COLORS.length];
  return `
    <article class="drive" style="border-left-color:${color}">
      <div class="drive-top"><strong>🚗 ${esc(d.label)}</strong><span class="muted">${t('Day', 'Ziua', 'День')} ${i + 1}</span></div>
      <div class="drive-meta">${driveMeta(d)}</div>
      <p>${esc(d.roads)}</p>
      <a class="btn" href="${navUrl(d)}" target="_blank" rel="noopener">${t('Navigate in Google Maps ↗', 'Navigare în Google Maps ↗', 'Маршрут в Google Maps ↗')}</a>
    </article>`;
}

const app = document.getElementById('app')!;

const MODE_ICON: Record<Mode, string> = {
  flight: '✈️',
  mrt: '🚇',
  train: '🚆',
  hsr: '🚄',
  bus: '🚌',
  walk: '🚶',
  taxi: '🚕',
  boat: '⛴️',
  car: '🚗',
};

const DAY_COLORS = ['#c8102e', '#2f7d4f', '#1f6fb2', '#b7791f', '#7b3fa0'];

/** escape for HTML, translating content text when Romanian is on */
const esc = (s: string) => escRaw(tr(s));
const escRaw = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const mapUrl = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q + (/[一-鿿]/.test(q) ? '' : ', Taiwan'))}`;
const dirUrl = (from: string, to: string, mode = 'transit') =>
  `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(from + ', Taiwan')}&destination=${encodeURIComponent(to + ', Taiwan')}&travelmode=${mode}`;

// ── Dates (trip runs in Taiwan time, UTC+8) ──
function taiwanToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date());
}
function fmtDay(iso: string, opts: Intl.DateTimeFormatOptions) {
  return new Date(iso + 'T12:00:00+08:00').toLocaleDateString(locale(), { timeZone: 'Asia/Taipei', ...opts });
}
/** Current time in Taiwan as minutes since midnight */
function taiwanMinutes(): number {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false })
    .format(new Date())
    .split(':')
    .map(Number);
  return (h % 24) * 60 + m;
}
const stopMinutes = (t: string) => {
  const m = t.match(/(\d{1,2}):(\d{2})/);
  return m ? +m[1] * 60 + +m[2] : null;
};
/** Index of the stop happening now (last stop that has started), only on the trip day itself */
function currentStopIndex(day: Day): number {
  if (day.date !== taiwanToday()) return -1;
  const now = taiwanMinutes();
  let idx = 0;
  day.stops.forEach((s, i) => {
    const m = stopMinutes(s.time);
    if (m !== null && m <= now) idx = i;
  });
  return idx;
}
function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}

function countdown(): string {
  const today = taiwanToday();
  if (today < trip.start) {
    const n = daysBetween(today, trip.start);
    return n === 1 ? t('Tomorrow! ✈️', 'Mâine! ✈️', 'Завтра! ✈️') : t(`${n} days to go`, `încă ${n} zile`, `осталось дней: ${n}`);
  }
  if (today > trip.end) return t('Trip complete 🎉', 'Excursie încheiată 🎉', 'Поездка завершена 🎉');
  const i = days.findIndex((d) => d.date === today);
  return t(`Day ${i + 1} of ${days.length} — enjoy!`, `Ziua ${i + 1} din ${days.length} — distracție plăcută!`, `День ${i + 1} из ${days.length} — приятного отдыха!`);
}

// ── Routing: #plan/<date> | #explore | #tips ──
type View = { name: 'plan'; date: string } | { name: 'about'; date: string; i: number } | { name: 'map' } | { name: 'explore' } | { name: 'tips' };

function defaultDay() {
  const t = taiwanToday();
  return days.some((d) => d.date === t) ? t : days[0].date;
}

function parseHash(): View {
  const [name, arg, arg2] = location.hash.replace(/^#\/?/, '').split('/');
  if (name === 'about') {
    const d = days.find((x) => x.date === arg);
    const i = Number(arg2);
    if (d && d.stops[i]) return { name: 'about', date: arg, i };
  }
  if (name === 'explore') return { name: 'explore' };
  if (name === 'map') return { name: 'map' };
  if (name === 'tips') return { name: 'tips' };
  const date = days.some((d) => d.date === arg) ? arg : defaultDay();
  return { name: 'plan', date };
}

// ── Render pieces ──
function legHtml(leg: Leg) {
  const dir =
    leg.from && leg.to
      ? `<a class="btn btn-ghost" href="${dirUrl(leg.from, leg.to, leg.mode === 'car' || leg.mode === 'taxi' ? 'driving' : leg.mode === 'walk' ? 'walking' : 'transit')}" target="_blank" rel="noopener">${t('Directions ↗', 'Indicații ↗', 'Маршрут ↗')}</a>`
      : '';
  return `
    <div class="leg">
      <span class="leg-icon" aria-hidden="true">${MODE_ICON[leg.mode]}</span>
      <div class="leg-body">
        <div class="leg-how">${esc(leg.how)}</div>
        <div class="leg-meta">${esc(leg.duration)}${leg.cost ? ` · ${esc(leg.cost)}` : ''}</div>
      </div>
      ${dir}
    </div>`;
}

/** Pin number for each stop of a day (1, 2, 3… for stops with a map pin, null otherwise) */
const fmtCount = (n: number) => n.toLocaleString('en-US');
const reviewsUrl = (a: { name: string; q?: string }) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a.q ?? a.name.replace(/\s*\(.*\)$/, ''))}`;
function ratingHtml(map?: string, big = false) {
  const a = map ? about[map] : undefined;
  if (!a?.rating) return '';
  const full = Math.round(a.rating);
  const stars = '★★★★★'.slice(0, full) + '☆☆☆☆☆'.slice(0, 5 - full);
  return `<a class="rating${big ? ' rating-big' : ''}" href="${reviewsUrl(a)}" target="_blank" rel="noopener" title="${t('Google reviews, checked', 'Recenzii Google, verificate', 'Отзывы Google, проверено')} ${RATINGS_CHECKED}">
    <span class="rating-num">${a.rating.toFixed(1)}</span><span class="stars" aria-hidden="true">${stars}</span><span class="rating-count">(${fmtCount(a.reviews ?? 0)}) Google ↗</span></a>`;
}

function stopNumbers(day: Day): (number | null)[] {
  let n = 0;
  return day.stops.map((s) => (s.at ? ++n : null));
}

function imagesHtml(s: Stop) {
  if (!s.images?.length) return '';
  return `<div class="photos">${s.images
    .map(
      (im) =>
        `<figure><a href="${esc(im.src)}" target="_blank" rel="noopener"><img src="${esc(im.src)}" alt="${esc(im.caption)}" loading="lazy" /></a><figcaption>${esc(im.caption)}</figcaption></figure>`,
    )
    .join('')}</div>`;
}

function droneHtml(map?: string, long = false) {
  const d = map ? DRONE[map] : undefined;
  if (!d) return '';
  const n = d.refs?.length ?? 0;
  return `<div class="drone is-${d.status}"><strong>${esc(DRONE_LABEL[d.status])}</strong>${long ? ` — ${esc(d.note)}` : n ? ` · 📹 ${t(`${n} drone videos in About`, `${n} filmări cu drona în Detalii`, `видео с дрона в «Подробнее»: ${n}`)}` : ''}</div>`;
}

/** Thumbnails of other people's drone videos from the spot (opens on YouTube) */
function droneRefsHtml(map?: string) {
  const refs = map ? DRONE[map]?.refs : undefined;
  if (!refs?.length) return '';
  return `<h4 class="refs-title">📹 ${t('What others filmed here with a drone', 'Ce au filmat alții aici cu drona', 'Что здесь сняли другие с дрона')}</h4>
    <div class="drone-refs">${refs
      .map(
        (r) => `<a class="drone-ref" href="https://www.youtube.com/watch?v=${r.yt}" target="_blank" rel="noopener">
        <span class="thumb"><img src="https://i.ytimg.com/vi/${r.yt}/hqdefault.jpg" alt="" loading="lazy" /><span class="play">▶</span></span>
        <span class="ref-title">${escRaw(r.title)}</span><span class="ref-src">YouTube ↗</span></a>`,
      )
      .join('')}</div>
    <div class="about-note">${t('Videos by other YouTube creators, shown for reference. Rules may have changed since they were filmed.', 'Filmări ale altor creatori de pe YouTube, doar ca referință. Regulile s-ar putea să se fi schimbat de atunci.', 'Видео других авторов с YouTube, только для примера. С тех пор правила могли измениться.')}</div>`;
}

function parkNav(at: L.LatLngTuple) {
  return `https://www.google.com/maps/dir/?api=1&destination=${at[0]},${at[1]}`;
}

function parkingHtml(map?: string, long = false) {
  const p = map ? PARKING[map] : undefined;
  if (!p) return '';
  if (!long)
    return `<div class="parking"><span class="p-icon">P</span><span>${esc(p.name)} · ${esc(p.price)}</span></div>`;
  return `<div class="parking is-long"><span class="p-icon">P</span><div><strong>${esc(p.name)}</strong>
    <div>💰 ${esc(p.price)}</div><div>💳 ${esc(p.pay)}</div>${p.note ? `<div class="muted">${esc(p.note)}</div>` : ''}
    <a class="btn" href="${parkNav(p.at)}" target="_blank" rel="noopener">🚗 ${t('Navigate to parking ↗', 'Navigare spre parcare ↗', 'Маршрут до парковки ↗')}</a></div></div>`;
}

function massageHtml(date: string) {
  const list = MASSAGE.filter((x) => x.day === date);
  if (!list.length) return '';
  return `<section class="massage"><h3>💆 ${t('Massage ideas today', 'Idei de masaj azi', 'Где сделать массаж сегодня')}</h3><ul>${list
    .map(
      (x) => `<li><a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(x.q)}" target="_blank" rel="noopener"><strong>${esc(x.name)}</strong></a>${
        x.rating ? ` <span class="muted small">${x.rating.toFixed(1)}★ (${x.reviews!.toLocaleString('en')})</span>` : ''
      }<br><span class="small">${esc(x.note)}</span></li>`,
    )
    .join('')}</ul><div class="about-note">${t(
    `💆 pins on the map. Google ratings checked ${MASSAGE_CHECKED}. A 60-minute foot or body massage is usually about NT$800–1,500; call or message ahead, Saturdays get busy.`,
    `💆 pe hartă. Note Google verificate ${MASSAGE_CHECKED}. Un masaj de 60 de minute la picioare sau corp costă de obicei ≈NT$800–1.500; sunați sau scrieți dinainte, sâmbăta e aglomerat.`, `💆 — метки на карте. Рейтинги Google проверены ${MASSAGE_CHECKED}. Массаж ног или тела на 60 минут обычно стоит ≈NT$800–1 500; позвоните или напишите заранее, по субботам много людей.`,
  )}</div></section>`;
}

function stayHtml(st: Stay) {
  const badge = st.booked
    ? `<span class="badge badge-booked">${t('booked', 'rezervat', 'забронировано')}</span>`
    : `<span class="badge badge-guess">${t('to book', 'de rezervat', 'забронировать')}</span>`;
  return `
    <section class="stay">
      <div class="stay-kicker">🏨 ${t('Tonight', 'Diseară', 'Ночёвка')}</div>
      <h3>${esc(st.name)} ${badge}</h3>
      ${st.booked ? ratingHtml(st.map) : ''}
      ${
        st.checkIn || st.checkOut
          ? `<div class="stay-times">${st.checkIn ? `<span>🔑 ${t('Check-in from', 'Check-in de la', 'Заселение с')} <strong>${esc(st.checkIn)}</strong></span>` : ''}${
              st.checkOut ? `<span>🧳 ${t('Check-out by', 'Check-out până la', 'Выезд до')} <strong>${esc(st.checkOut)}</strong></span>` : ''
            }${st.timesGuess ? `<span class="muted small">${t('(usual times, check your booking)', '(ore obișnuite, verificați rezervarea)', '(обычное время, проверьте бронь)')}</span>` : ''}</div>`
          : ''
      }
      ${st.address ? `<div class="small muted">${esc(st.address)}</div>` : ''}
      <p class="muted">${esc(st.note)}</p>
      <div class="stop-actions"><a class="btn" href="${mapUrl(st.map)}" target="_blank" rel="noopener">📍 ${t('Map', 'Hartă', 'Карта')}</a></div>
    </section>`;
}

function stopHtml(s: Stop, i: number, now: boolean, num: number | null = null, color = '', date = '') {
  const badges = [
    now ? `<span class="badge badge-now">${t('now', 'acum', 'сейчас')}</span>` : '',
    s.optional ? `<span class="badge badge-opt">${t('optional', 'opțional', 'по желанию')}</span>` : '',
    s.guess ? `<span class="badge badge-guess" title="${t('An assumption — please check', 'O presupunere — verificați', 'Предположение — проверьте')}">${t('guess', 'estimare', 'примерно')}</span>` : '',
    s.booked ? `<span class="badge badge-booked">${t('booked', 'rezervat', 'забронировано')}</span>` : '',
  ].join('');
  return `
    <div class="stop-wrap" id="stop-${i}">
    ${s.getThere ? legHtml(s.getThere) : ''}
    <article class="stop is-link${now ? ' is-now' : ''}${s.optional ? ' is-optional' : ''}" data-about="#about/${date}/${i}" tabindex="0" role="link" aria-label="${t('About', 'Despre', 'Подробнее')} ${esc(s.title)}">
      <div class="stop-time">${num ? `<span class="stop-num" style="background:${color}" title="${t('Pin', 'Punctul', 'Метка')} ${num} ${t('on the map', 'pe hartă', 'на карте')}">${num}</span>` : ''}${esc(s.time)}</div>
      <div class="stop-main">
        <h3>${esc(s.title)} ${badges}</h3>
        ${ratingHtml(s.map)}
        ${droneHtml(s.map)}
        ${parkingHtml(s.map)}
        <p>${esc(s.details)}</p>
        ${s.tips?.length ? `<ul class="stop-tips">${s.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
        <div class="stop-actions">
          ${s.map ? `<a class="btn" href="${mapUrl(s.map)}" target="_blank" rel="noopener">📍 ${t('Map', 'Hartă', 'Карта')}</a>` : ''}
          <a class="btn btn-ghost" href="#about/${date}/${i}">${s.images?.length ? t('📷 Photos & about ›', '📷 Poze și detalii ›', '📷 Фото и подробности ›') : t('About ›', 'Detalii ›', 'Подробнее ›')}</a>
        </div>
      </div>
    </article>
    </div>`;
}

function aboutView(date: string, i: number) {
  const di = days.findIndex((d) => d.date === date);
  const day = days[di];
  const s = day.stops[i];
  const a = s.map ? about[s.map] : undefined;
  const num = stopNumbers(day)[i];
  const color = DAY_COLORS[di % DAY_COLORS.length];
  const tips = [...(a?.good ?? []), ...(s.tips ?? [])];
  const prev = i > 0 ? `<a class="btn btn-ghost" href="#about/${date}/${i - 1}">‹ ${t('Previous', 'Anterior', 'Назад')}</a>` : '<span></span>';
  const next = i < day.stops.length - 1 ? `<a class="btn btn-ghost" href="#about/${date}/${i + 1}">${t('Next', 'Următor', 'Далее')} ›</a>` : '<span></span>';
  return `
    <section class="about">
      <a class="back" href="#plan/${date}" data-back="${i}">‹ ${t('Back to Day', 'Înapoi la Ziua', 'Назад ко дню')} ${di + 1}</a>
      <div class="eyebrow">${num ? `<span class="stop-num" style="background:${color}">${num}</span>` : ''}${t('Day', 'Ziua', 'День')} ${di + 1} · ${esc(fmtDay(date, { weekday: 'short', day: 'numeric', month: 'short' }))} · ${esc(s.time)}</div>
      <h2>${esc(a?.name ?? s.title)}</h2>
      ${a?.name && a.name !== s.title ? `<div class="about-sub">${esc(s.title)}</div>` : ''}
      ${ratingHtml(s.map, true)}
      ${a?.rating ? `<div class="about-note">${t(`Google rating checked ${RATINGS_CHECKED}. Tap it to read the reviews.`, `Nota Google verificată ${RATINGS_CHECKED}. Atingeți-o pentru recenzii.`, `Рейтинг Google проверен ${RATINGS_CHECKED}. Нажмите, чтобы прочитать отзывы.`)}</div>` : ''}
      ${a ? `<h3>${t('About', 'Despre', 'Подробнее')}</h3><p>${esc(a.about)}</p>` : ''}
      ${DRONE[s.map ?? ''] ? `<h3>${t('Drone', 'Dronă', 'Дрон')}</h3>${droneHtml(s.map, true)}${
        DRONE[s.map ?? '']!.status !== 'no'
          ? `<div class="stop-actions"><a class="btn" href="https://drone.caa.gov.tw/" target="_blank" rel="noopener">🗺️ ${t('Open the CAA drone map ↗', 'Deschide harta de drone CAA ↗', 'Открыть карту дронов CAA ↗')}</a></div>`
          : ''
      }${droneRefsHtml(s.map)}<div class="about-note">${t(`Checked ${DRONE_CHECKED}. Always check the CAA drone map on the day — see Tips → Drone rules.`, `Verificat ${DRONE_CHECKED}. Verificați mereu harta de drone CAA în ziua respectivă — vezi Sfaturi → Reguli pentru dronă.`, `Проверено ${DRONE_CHECKED}. Всегда смотрите карту дронов CAA в тот же день — см. Советы → Правила для дрона.`)}</div>` : ''}
      ${PARKING[s.map ?? ''] ? `<h3>${t('Parking', 'Parcare', 'Парковка')}</h3>${parkingHtml(s.map, true)}<div class="about-note">${t(`Car park found ${PARKING_CHECKED}. Prices marked “about” are typical rates: check the sign at the gate. See Tips → Parking.`, `Parcare găsită ${PARKING_CHECKED}. Prețurile marcate „≈” sunt tarife obișnuite: verificați panoul de la intrare. Vezi Sfaturi → Parcare.`, `Парковка найдена ${PARKING_CHECKED}. Цены со знаком «≈» — обычные тарифы: проверьте табличку на въезде. См. Советы → Парковка.`)}</div>` : ''}
      <h3>${t('In your plan', 'În planul vostru', 'В вашем плане')}</h3>
      <p>${esc(s.details)}</p>
      ${s.getThere ? `<h3>${t('Getting there', 'Cum ajungeți', 'Как добраться')}</h3>${legHtml(s.getThere)}` : ''}
      ${s.images?.length ? `<h3>${t('Photos', 'Poze', 'Фото')}</h3>${imagesHtml(s)}` : ''}
      ${tips.length ? `<h3>${t('Good to know', 'Bine de știut', 'Полезно знать')}</h3><ul class="stop-tips">${tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      ${s.at ? `<div id="aboutmap" class="day-map"></div>` : ''}
      <div class="stop-actions">
        ${s.map ? `<a class="btn" href="${mapUrl(s.map)}" target="_blank" rel="noopener">📍 Google Maps</a>` : ''}
        ${a?.rating ? `<a class="btn btn-ghost" href="${reviewsUrl(a)}" target="_blank" rel="noopener">⭐ ${t('Reviews ↗', 'Recenzii ↗', 'Отзывы ↗')}</a>` : ''}
      </div>
      <div class="about-nav">${prev}${next}</div>
    </section>`;
}

function initAboutMap(date: string, i: number) {
  const el = document.getElementById('aboutmap');
  const di = days.findIndex((d) => d.date === date);
  const s = days[di]?.stops[i];
  if (!el || !s?.at) return;
  const m = L.map(el, { zoomControl: true });
  leafletMap = m;
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; OpenStreetMap contributors' }).addTo(m);
  const num = stopNumbers(days[di])[i];
  L.marker(s.at, {
    icon: L.divIcon({ className: 'num-pin', html: `<span style="background:${DAY_COLORS[di % DAY_COLORS.length]}">${num ?? ''}</span>`, iconSize: [0, 0] }),
  }).addTo(m);
  m.setView(s.at, 15);
}

function planView(date: string) {
  const day = days.find((d) => d.date === date)!;
  const idx = days.indexOf(day);
  const today = taiwanToday();
  const nowIdx = currentStopIndex(day);
  const chips = days
    .map(
      (d, i) => `
      <a class="chip${d.date === date ? ' is-active' : ''}${d.date === today ? ' is-today' : ''}" href="#plan/${d.date}">
        <span class="chip-day">${t('Day', 'Ziua', 'День')} ${i + 1}</span>
        <span class="chip-date">${fmtDay(d.date, { weekday: 'short', day: 'numeric' })}</span>
      </a>`,
    )
    .join('');

  const flightCard =
    idx === 0 || idx === days.length - 1
      ? (() => {
          const f = idx === 0 ? flights[0] : flights[1];
          return `
        <div class="flight">
          <div class="flight-code">✈️ ${esc(f.airline)} ${esc(f.code)}</div>
          <div class="flight-route">${esc(f.from)} → ${esc(f.to)}</div>
          <div class="flight-times">${t('Departs', 'Pleacă', 'Вылет')} ${esc(f.depart)} · ${t('Arrives', 'Sosește', 'Прилёт')} ${esc(f.arrive)}</div>
          ${f.note ? `<div class="flight-note">${esc(f.note)}</div>` : ''}
        </div>`;
        })()
      : '';

  return `
    <nav class="chips" aria-label="${t('Days', 'Zile', 'Дни')}">${chips}</nav>
    <section class="day">
      <header class="day-head">
        <div class="day-kicker">${t('Day', 'Ziua', 'День')} ${idx + 1} · ${fmtDay(day.date, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        <h2>${esc(day.title)}</h2>
        <div class="day-area">${esc(day.area)}</div>
        <p class="day-summary">${esc(day.summary)}</p>
        ${day.heads_up ? `<div class="callout">💡 ${esc(day.heads_up)}</div>` : ''}
      </header>
      ${flightCard}
      <div id="daymap" class="day-map" role="region" aria-label="${t('Map of day', 'Harta zilei', 'Карта дня')} ${idx + 1}"></div>
      <div class="map-legend"><span class="p-icon">P</span> ${t('Blue P = where to park the car. Tap it for the price, how to pay and directions.', 'P albastru = unde parcați mașina. Atingeți-l pentru preț, plată și direcții.', 'Синяя P = где оставить машину. Нажмите, чтобы узнать цену, способ оплаты и маршрут.')}${MASSAGE.some((x) => x.day === day.date) ? t(' 💆 = massage idea.', ' 💆 = idee de masaj.', ' 💆 = массаж.') : ''} ${t('Zoom in where pins overlap.', 'Măriți harta unde punctele se suprapun.', 'Приблизьте карту, где метки накладываются.')}</div>
      <div class="timeline">${(() => {
        const nums = stopNumbers(day);
        const c = DAY_COLORS[idx % DAY_COLORS.length];
        return day.stops.map((s, i) => stopHtml(s, i, i === nowIdx, nums[i], c, day.date)).join('');
      })()}</div>
      ${massageHtml(day.date)}
      ${day.stay ? stayHtml(day.stay) : ''}
      ${
        day.alternatives?.length
          ? `<section class="alts"><h3>${t('Swap-in ideas', 'Variante de schimb', 'Чем можно заменить')}</h3><ul>${day.alternatives.map((a) => `<li>${esc(a)}</li>`).join('')}</ul></section>`
          : ''
      }
      <div class="pager">
        ${idx > 0 ? `<a class="btn btn-ghost" href="#plan/${days[idx - 1].date}">← ${t('Day', 'Ziua', 'День')} ${idx}</a>` : '<span></span>'}
        ${idx < days.length - 1 ? `<a class="btn btn-ghost" href="#plan/${days[idx + 1].date}">${t('Day', 'Ziua', 'День')} ${idx + 2} →</a>` : ''}
      </div>
    </section>`;
}

let exploreFilter = 'All';
/** Which day of the current plan visits this place (matched by its map search), or -1 */
function planDayOf(map: string) {
  return days.findIndex((d) => d.stops.some((s) => s.map === map));
}
function exploreView() {
  const kinds = ['All', 'Planned', 'Extra ideas', ...new Set(places.map((p) => p.kind))];
  const list = places.filter((p) =>
    exploreFilter === 'All'
      ? true
      : exploreFilter === 'Planned'
        ? planDayOf(p.map) >= 0
        : exploreFilter === 'Extra ideas'
          ? planDayOf(p.map) < 0
          : p.kind === exploreFilter,
  );
  return `
    <section class="page">
      <h2>${t('Things to do', 'Ce putem face', 'Чем заняться')}</h2>
      <p class="muted">${t('Everything in the plan, plus extra ideas if you have spare time or want to swap something out.', 'Tot ce e în plan, plus idei în plus dacă aveți timp liber sau vreți să schimbați ceva.', 'Всё, что есть в плане, плюс идеи на случай, если останется время или захочется что-то заменить.')}</p>
      <div class="filters">
        ${kinds.map((k) => `<button class="filter${k === exploreFilter ? ' is-active' : ''}" data-filter="${escRaw(k)}">${k === 'All' ? t('All', 'Toate', 'Все') : k === 'Planned' ? t('Planned', 'În plan', 'В плане') : k === 'Extra ideas' ? t('Extra ideas', 'Idei în plus', 'Доп. идеи') : esc(k)}</button>`).join('')}
      </div>
      <div class="cards">
        ${list
          .map((p) => {
            const di = planDayOf(p.map);
            return `
            <article class="card">
              <div class="card-top">
                <span class="badge">${esc(p.kind)}</span>
                ${di >= 0 ? `<a class="badge badge-day" href="#plan/${p.day}">${t('Day', 'Ziua', 'День')} ${di + 1}</a>` : `<span class="badge badge-idea">${t('Extra idea', 'Idee în plus', 'Доп. идея')}</span>`}
              </div>
              <h3>${esc(p.name)}</h3>
              <p>${esc(p.why)}</p>
              <div class="card-foot">
                <span class="muted">${esc(p.area)} · ${esc(p.time)}</span>
                <a class="btn" href="${mapUrl(p.map)}" target="_blank" rel="noopener">📍 ${t('Map', 'Hartă', 'Карта')}</a>
              </div>
            </article>`;
          })
          .join('')}
      </div>
    </section>`;
}

function tipsView() {
  return `
    <section class="page">
      <h2>${t('Good to know', 'Bine de știut', 'Полезно знать')}</h2>
      <section class="tip">
        <h3><span aria-hidden="true">🏨</span> ${t('Where you sleep', 'Unde dormiți', 'Где вы ночуете')}</h3>
        <ul>${days
          .filter((d) => d.stay)
          .map(
            (d) =>
              `<li><a href="#plan/${d.date}"><strong>${fmtDay(d.date, { weekday: 'short', day: 'numeric', month: 'short' })}</strong></a> · ${esc(d.stay!.name)}${d.stay!.checkIn ? ` <span class="muted small">(${t('in', 'check-in', 'заселение')} ${esc(d.stay!.checkIn)} · ${t('out', 'check-out', 'выезд')} ${esc(d.stay!.checkOut ?? '')})</span>` : ''} ${d.stay!.booked ? `<span class="badge badge-booked">${t('booked', 'rezervat', 'забронировано')}</span>` : `<span class="badge badge-guess">${t('to book', 'de rezervat', 'забронировать')}</span>`}</li>`,
          )
          .join('')}</ul>
      </section>
      <div class="flights">
        ${flights
          .map(
            (f) => `
          <div class="flight">
            <div class="flight-code">✈️ ${esc(f.airline)} ${esc(f.code)}</div>
            <div class="flight-route">${esc(f.from)} → ${esc(f.to)}</div>
            <div class="flight-times">${t('Departs', 'Pleacă', 'Вылет')} ${esc(f.depart)} · ${t('Arrives', 'Sosește', 'Прилёт')} ${esc(f.arrive)}</div>
            ${f.note ? `<div class="flight-note">${esc(f.note)}</div>` : ''}
          </div>`,
          )
          .join('')}
      </div>
      ${tips
        .map(
          (t) => `
        <section class="tip">
          <h3><span aria-hidden="true">${t.icon}</span> ${esc(t.title)}</h3>
          <ul>${t.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
        </section>`,
        )
        .join('')}
      <p class="muted small">${t('Times, prices and opening hours marked ≈ are estimates — double-check on Google Maps before you go.', 'Orele, prețurile și programele marcate cu ≈ sunt estimări — verificați pe Google Maps înainte să mergeți.', 'Время, цены и часы работы со знаком ≈ — примерные. Перепроверьте в Google Maps перед поездкой.')}</p>
    </section>`;
}


// ── Map tab: every stop with coordinates, one colour per day, lines = order of the day ──
let leafletMap: L.Map | null = null;
let mapDay = 'all';

function mapView() {
  const chips = [
    `<button class="filter${mapDay === 'all' ? ' is-active' : ''}" data-mapday="all">${t('All days', 'Toate zilele', 'Все дни')}</button>`,
    ...days.map(
      (d, i) =>
        `<button class="filter${mapDay === d.date ? ' is-active' : ''}" data-mapday="${d.date}"><span class="dot" style="background:${DAY_COLORS[i % DAY_COLORS.length]}"></span>${t('Day', 'Ziua', 'День')} ${i + 1}</button>`,
    ),
  ].join('');
  return `
    <section class="page map-page">
      <div class="filters">${chips}</div>
      <div id="map" role="region" aria-label="${t('Map of the trip', 'Harta excursiei', 'Карта поездки')}"></div>
      <p class="muted small">${t('Solid lines are the driving routes on real roads. Dashed lines just connect the other stops in order (train, MRT, walking). Tap a pin or a route for details.', 'Liniile continue sunt traseele cu mașina pe drumuri reale. Liniile punctate doar leagă celelalte opriri în ordine (tren, metrou, pe jos). Atingeți un punct sau un traseu pentru detalii.', 'Сплошные линии — маршруты на машине по реальным дорогам. Пунктир просто соединяет остальные остановки по порядку (поезд, метро, пешком). Нажмите на метку или маршрут, чтобы узнать подробности.')}</p>
      ${(() => {
        const list = drives.filter((d) => mapDay === 'all' || d.day === mapDay);
        return list.length ? `<h3 class="drives-title">${t('Driving routes', 'Trasee cu mașina', 'Маршруты на машине')}</h3><div class="drives">${list.map(driveHtml).join('')}</div>` : '';
      })()}
    </section>`;
}

function initMap(id = 'map', only = mapDay) {
  const el = document.getElementById(id);
  if (!el) return;
  const m = L.map(el, { zoomControl: true, attributionControl: true });
  leafletMap = m;
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(m);

  const bounds: L.LatLngTuple[] = [];
  days.forEach((d, i) => {
    if (only !== 'all' && only !== d.date) return;
    const color = DAY_COLORS[i % DAY_COLORS.length];
    // start the line where the previous day ended, so travel between days shows too
    const prevEnd = i > 0 && only === 'all' ? [...days[i - 1].stops].reverse().find((s) => s.at)?.at : undefined;
    const path: L.LatLngTuple[] = prevEnd ? [prevEnd] : [];
    const nums = stopNumbers(d);
    // one pin per place per day; stops at the same place share it ("2·3")
    const pins = new Map<string, { at: L.LatLngTuple; nums: number[]; labels: string[] }>();
    d.stops.forEach((s, si) => {
      if (!s.at) return;
      const last = path[path.length - 1];
      if (!last || last[0] !== s.at[0] || last[1] !== s.at[1]) path.push(s.at);
      bounds.push(s.at);
      const key = s.at.join(',');
      const label = `<strong>${nums[si]}. ${t('Day', 'Ziua', 'День')} ${i + 1} · ${esc(s.time)}</strong><br>${esc(s.title)}<br>
        <a href="#plan/${d.date}">${t('Open day', 'Deschide ziua', 'Открыть день')}</a>${s.map ? ` · <a href="${mapUrl(s.map)}" target="_blank" rel="noopener">Google Maps ↗</a>` : ''}`;
      const pin = pins.get(key) ?? { at: s.at, nums: [], labels: [] };
      pin.nums.push(nums[si]!);
      pin.labels.push(label);
      pins.set(key, pin);
    });
    pins.forEach((p) => {
      const text = p.nums.join('·');
      L.marker(p.at, {
        icon: L.divIcon({
          className: 'num-pin',
          html: `<span style="background:${color}">${text}</span>`,
          iconSize: [0, 0],
        }),
        zIndexOffset: (days.length - i) * 100,
      })
        .addTo(m)
        .bindPopup(p.labels.join('<hr>'));
    });
    // a blue "P" where to leave the car, one per car park per day
    const parks = new Map<string, { at: L.LatLngTuple; name: string; price: string; pay: string; for: string[] }>();
    d.stops.forEach((s, si) => {
      const p = s.map ? PARKING[s.map] : undefined;
      if (!p) return;
      // thin blue link from the stop to its car park
      if (only !== 'all' && s.at && (s.at[0] !== p.at[0] || s.at[1] !== p.at[1]))
        L.polyline([s.at, p.at], { color: '#1f6fd1', weight: 2, opacity: 0.9, dashArray: '2 4' }).addTo(m);
      const key = p.at.join(',');
      const e = parks.get(key) ?? { at: p.at, name: p.name, price: p.price, pay: p.pay, for: [] };
      e.for.push(`${nums[si] ?? ''}. ${tr(s.title)}`);
      parks.set(key, e);
    });
    parks.forEach((p) => {
      if (only === 'all') return; // keep the big map clean: parking shows on each day's map
      // the car park's exact spot: a small dot kept under the numbered pins
      L.marker(p.at, {
        icon: L.divIcon({ className: 'park-pin', html: '<i></i>', iconSize: [0, 0] }),
        zIndexOffset: -1000,
        interactive: false,
      }).addTo(m);
      L.marker(p.at, {
        icon: L.divIcon({ className: 'park-pin', html: '<span>P</span>', iconSize: [0, 0] }),
        zIndexOffset: 5000, // always on top, so it is never hidden under a numbered pin
      })
        .addTo(m)
        .bindPopup(
          `<strong>🅿️ ${esc(p.name)}</strong><br>${t('For', 'Pentru', 'Для')}: ${p.for.map(escRaw).join(', ')}<br>💰 ${esc(p.price)}<br>💳 ${esc(p.pay)}<br><a href="${parkNav(p.at)}" target="_blank" rel="noopener">${t('Navigate to parking ↗', 'Navigare spre parcare ↗', 'Маршрут до парковки ↗')}</a>`,
        );
      bounds.push(p.at);
    });
    MASSAGE.filter((x) => x.day === d.date).forEach((x) => {
      L.marker(x.at, {
        icon: L.divIcon({ className: 'spa-pin', html: '<span>💆</span>', iconSize: [0, 0] }),
        zIndexOffset: -800, // under the numbered stop pins
      })
        .addTo(m)
        .bindPopup(
          `<strong>💆 ${esc(x.name)}</strong>${x.rating ? `<br>${x.rating.toFixed(1)}★ (${x.reviews!.toLocaleString('en')})` : ''}<br>${esc(x.note)}<br><a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(x.q)}" target="_blank" rel="noopener">Google Maps ↗</a>`,
        );
      if (only !== 'all') bounds.push(x.at);
    });
    if (path.length > 1) L.polyline(path, { color, weight: 3, opacity: 0.8, dashArray: '6 6' }).addTo(m);
  });
  drives.forEach((d) => {
    if (only !== 'all' && only !== d.day) return;
    const r = routes[d.id];
    if (!r) return;
    const i = days.findIndex((x) => x.date === d.day);
    L.polyline(r.line, { color: '#fff', weight: 8, opacity: 0.9 }).addTo(m);
    L.polyline(r.line, { color: DAY_COLORS[i % DAY_COLORS.length], weight: 5, opacity: 1 })
      .addTo(m)
      .bindPopup(
        `<strong>🚗 ${esc(d.label)}</strong><br>${driveMeta(d)}<br>${esc(d.roads)}<br><a href="${navUrl(d)}" target="_blank" rel="noopener">${t('Navigate in Google Maps ↗', 'Navigare în Google Maps ↗', 'Маршрут в Google Maps ↗')}</a>`,
      );
    r.line.forEach((p) => bounds.push(p));
  });
  if (bounds.length) m.fitBounds(bounds, { padding: [24, 24] });
  else m.setView([23.7, 121], 7);
}

function render() {
  const view = parseHash();
  if (leafletMap) {
    leafletMap.remove();
    leafletMap = null;
  }
  const body =
    view.name === 'plan' ? planView(view.date) : view.name === 'about' ? aboutView(view.date, view.i) : view.name === 'map' ? mapView() : view.name === 'explore' ? exploreView() : tipsView();
  app.innerHTML = `
    <header class="top">
      <div>
        <h1>🇹🇼 ${esc(trip.title)}</h1>
        <div class="sub">${esc(trip.subtitle)}</div>
      </div>
      <div class="top-right">
        <div class="count">${countdown()}</div>
        <div class="lang" role="group" aria-label="Language / Limba / Язык">
          ${LANGS.map((l) => `<button data-lang="${l}" class="${lang === l ? 'is-active' : ''}" aria-pressed="${lang === l}">${l.toUpperCase()}</button>`).join('')}
        </div>
      </div>
    </header>
    <main>${body}</main>
    <nav class="tabs" aria-label="${t('Sections', 'Secțiuni', 'Разделы')}">
      <a href="#plan/${view.name === 'plan' || view.name === 'about' ? view.date : defaultDay()}" class="${view.name === 'plan' || view.name === 'about' ? 'is-active' : ''}"><span>🗓️</span>${t('Plan', 'Plan', 'План')}</a>
      <a href="#map" class="${view.name === 'map' ? 'is-active' : ''}"><span>🗺️</span>${t('Map', 'Hartă', 'Карта')}</a>
      <a href="#explore" class="${view.name === 'explore' ? 'is-active' : ''}"><span>📍</span>${t('Explore', 'Explorează', 'Места')}</a>
      <a href="#tips" class="${view.name === 'tips' ? 'is-active' : ''}"><span>💡</span>${t('Tips', 'Sfaturi', 'Советы')}</a>
    </nav>`;
  app.querySelector('.chip.is-active')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  if (view.name === 'map') initMap();
  if (view.name === 'plan') initMap('daymap', view.date);
  if (view.name === 'about') initAboutMap(view.date, view.i);
}

/** Plan for today opens at the stop happening now; everything else opens at the top. */
let returnTo: { date: string; i: number } | null = null;
function scrollToNow() {
  const view = parseHash();
  if (view.name === 'about') return window.scrollTo(0, 0);
  if (view.name === 'plan' && returnTo?.date === view.date) {
    const el = document.getElementById(`stop-${returnTo.i}`);
    returnTo = null;
    if (el) {
      const chips = document.querySelector('.chips') as HTMLElement | null;
      return window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - (chips?.offsetHeight ?? 0) - 12 });
    }
  }
  returnTo = null;
  const day = view.name === 'plan' ? days.find((d) => d.date === view.date) : undefined;
  const i = day ? currentStopIndex(day) : -1;
  const el = i > 0 ? document.getElementById(`stop-${i}`) : null;
  if (!el) return window.scrollTo(0, 0);
  const chips = document.querySelector('.chips') as HTMLElement | null;
  window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - (chips?.offsetHeight ?? 0) - 12 });
}

app.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const lb = t.closest<HTMLButtonElement>('[data-lang]');
  if (lb) {
    setLang(LANGS.find((l) => l === lb.dataset.lang) ?? 'en');
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
    return;
  }
  const md = t.closest<HTMLButtonElement>('[data-mapday]');
  if (md) {
    mapDay = md.dataset.mapday!;
    render();
    return;
  }
  const card = t.closest<HTMLElement>('[data-about]');
  if (card && !t.closest('a, button')) {
    location.hash = card.dataset.about!;
    return;
  }
  const f = t.closest<HTMLButtonElement>('.filter');
  if (f) {
    exploreFilter = f.dataset.filter!;
    render();
  }
});

window.addEventListener('hashchange', (e) => {
  const old = new URL(e.oldURL).hash.match(/^#about\/([\d-]+)\/(\d+)/);
  if (old) returnTo = { date: old[1], i: Number(old[2]) };
  render();
  scrollToNow();
});
render();
scrollToNow();

app.addEventListener('keydown', (e) => {
  const card = (e.target as HTMLElement).closest<HTMLElement>('[data-about]');
  if (card && e.key === 'Enter' && e.target === card) location.hash = card.dataset.about!;
});
