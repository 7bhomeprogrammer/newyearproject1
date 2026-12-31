const tg = window.Telegram?.WebApp;
tg?.expand();
tg?.ready();

const headers = {
  "content-type": "application/json",
  "x-telegram-init-data": tg?.initData || ""
};
const state = {
  data: null,
  selectedKind: "red-ball",
  selectedOrnamentId: null,
  activityTimer: null
};

const decorations = [
  { kind: "red-ball", label: "Красный шар", icon: "ball red" },
  { kind: "blue-ball", label: "Синий шар", icon: "ball blue" },
  { kind: "gold-ball", label: "Золотой шар", icon: "ball gold" },
  { kind: "silver-ball", label: "Серебряный шар", icon: "ball silver" },
  { kind: "star", label: "Звезда", icon: "star" },
  { kind: "snowflake", label: "Снежинка", icon: "flake", text: "❄" },
  { kind: "bell", label: "Колокольчик", icon: "bell" },
  { kind: "candy-cane", label: "Леденец", icon: "candy" },
  { kind: "gift", label: "Подарок", icon: "gift" },
  { kind: "gingerbread", label: "Пряник", icon: "ginger" },
  { kind: "bow", label: "Бант", icon: "bow", text: "✿" },
  { kind: "emerald-ball", label: "Изумрудный шар", icon: "ball emerald", text: "🟢" },
  { kind: "purple-ball", label: "Фиолетовый шар", icon: "ball purple", text: "🟣" },
  { kind: "icicle", label: "Сосулька", icon: "icicle", text: "🧊" },
  { kind: "snowman", label: "Снеговик", icon: "snowman", text: "⛄" },
  { kind: "cone", label: "Шишка", icon: "cone", text: "🌲" },
  { kind: "angel", label: "Ангел", icon: "angel", text: "👼" },
  { kind: "lantern", label: "Фонарик", icon: "lantern", text: "🏮" },
  { kind: "rose-ball", label: "Розовый шар", icon: "ball rose", text: "🩷" },
  { kind: "turquoise-ball", label: "Бирюзовый шар", icon: "ball turquoise", text: "🩵" },
  { kind: "candle", label: "Свеча", icon: "candle", text: "🕯️" },
  { kind: "sock", label: "Носок", icon: "sock", text: "🧦" },
  { kind: "mitten", label: "Варежка", icon: "mitten", text: "🧤" },
  { kind: "deer", label: "Олень", icon: "deer", text: "🦌" },
  { kind: "moon", label: "Месяц", icon: "moon", text: "🌙" },
  { kind: "heart", label: "Сердечко", icon: "heart", text: "❤️" },
  { kind: "cookie", label: "Печенье", icon: "cookie", text: "🍪" },
  { kind: "crown", label: "Корона", icon: "crown", text: "👑" },
  { kind: "santa", label: "Дед Мороз", icon: "santa", text: "🎅" },
  { kind: "snow-maiden", label: "Снегурочка", icon: "snow-maiden", text: "🧝‍♀️" },
  { kind: "golden-deer", label: "Золотой олень", icon: "golden-deer", text: "🦌" },
  { kind: "sleigh", label: "Волшебные сани", icon: "sleigh", text: "🛷" },
  { kind: "crystal-ball", label: "Хрустальный шар", icon: "crystal-ball", text: "🔮" },
  { kind: "polar-bear", label: "Северный мишка", icon: "polar-bear", text: "🐻‍❄️" },
  { kind: "holly", label: "Остролист", icon: "emoji", text: "🌿" },
  { kind: "snow-globe", label: "Снежный шар", icon: "emoji", text: "🔮" },
  { kind: "penguin", label: "Пингвин", icon: "emoji", text: "🐧" },
  { kind: "fox", label: "Лисёнок", icon: "emoji", text: "🦊" },
  { kind: "star-comet", label: "Звезда-комета", icon: "emoji", text: "☄️" },
  { kind: "pine-sprig", label: "Веточка ели", icon: "emoji", text: "🌲" },
  { kind: "double-bells", label: "Бубенцы", icon: "emoji", text: "🔔" },
  { kind: "peppermint", label: "Мятная конфета", icon: "emoji", text: "🍬" },
  { kind: "gingerbread-house", label: "Пряничный домик", icon: "emoji", text: "🏠" },
  { kind: "ice-crystal", label: "Ледяной кристалл", icon: "emoji", text: "💎" },
  { kind: "striped-ball", label: "Полосатый шар", icon: "emoji", text: "🟠" },
  { kind: "wreath", label: "Рождественский венок", icon: "emoji", text: "🎀" },
  { kind: "snow-angel", label: "Снежный ангел", icon: "emoji", text: "👼" },
  { kind: "tiny-train", label: "Новогодний поезд", icon: "emoji", text: "🚂" },
  { kind: "cocoa", label: "Какао", icon: "emoji", text: "☕" }
];
const decorationLabels = Object.fromEntries(decorations.map((item) => [item.kind, item.label]));

async function api(url, method = "POST", body) {
  const options = { method, headers };
  if (body !== undefined) options.body = JSON.stringify(body);
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || data.error || `Request failed (${response.status})`);
    error.code = data.error;
    throw error;
  }
  return data;
}

function showNotice(message, isError = false) {
  const notice = document.getElementById("notice");
  notice.textContent = message;
  notice.hidden = !message;
  notice.classList.toggle("error", isError);
}

function displayError(error) {
  showNotice(error.message, true);
  if (error.code === "BLOCKED") {
    document.getElementById("status").textContent = "Доступ ограничен";
    document.getElementById("game-view").hidden = true;
    document.getElementById("registration-view").hidden = true;
  } else if (error.code === "REGISTRATION_CLOSED") {
    document.getElementById("status").textContent = "Регистрация закрыта";
    document.getElementById("registration-view").hidden = true;
  }
}

function starPath(cx, cy, outer, inner) {
  return Array.from({ length: 10 }, (_, index) => {
    const radius = index % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + index * Math.PI / 5;
    return `${index === 0 ? "M" : "L"}${cx + Math.cos(angle) * radius} ${cy + Math.sin(angle) * radius}`;
  }).join(" ") + " Z";
}

function ornamentSvg(ornament) {
  const x = Number(ornament.x);
  const y = Number(ornament.y);
  const id = Number(ornament.id);
  const shapes = {
    "red-ball": `<path d="M-3 -10v-4h6v4" fill="#e1c66c" stroke="#fff0b0" stroke-width="1"/><circle cy="1" r="10" fill="url(#red-ball-gradient)" stroke="#ffb5a0" stroke-width="1"/><ellipse cx="-3.5" cy="-2.5" rx="2.3" ry="3.5" fill="#fff" opacity=".58"/>`,
    "blue-ball": `<path d="M-3 -10v-4h6v4" fill="#d9c477" stroke="#fff0b0" stroke-width="1"/><circle cy="1" r="10" fill="url(#blue-ball-gradient)" stroke="#bce6ff" stroke-width="1"/><ellipse cx="-3.5" cy="-2.5" rx="2.3" ry="3.5" fill="#fff" opacity=".62"/>`,
    "gold-ball": `<path d="M-3 -10v-4h6v4" fill="#e5cb72" stroke="#fff0b0" stroke-width="1"/><circle cy="1" r="10" fill="url(#gold-ball-gradient)" stroke="#fff0a8" stroke-width="1"/><ellipse cx="-3.5" cy="-2.5" rx="2.3" ry="3.5" fill="#fff" opacity=".65"/>`,
    "silver-ball": `<path d="M-3 -10v-4h6v4" fill="#e8e2c7" stroke="#fff" stroke-width="1"/><circle cy="1" r="10" fill="url(#silver-ball-gradient)" stroke="#fff" stroke-width="1"/><ellipse cx="-3.5" cy="-2.5" rx="2.3" ry="3.5" fill="#fff" opacity=".7"/>`,
    star: `<path d="${starPath(0, 0, 11, 5)}" fill="url(#gold-star-gradient)" stroke="#fff0aa" stroke-width="1.2"/><circle cx="-2" cy="-2" r="1.4" fill="#fff" opacity=".7"/>`,
    snowflake: `<g stroke="#e5f7ff" stroke-width="2.5" stroke-linecap="round"><path d="M0 -12v24M-10.4 -6l20.8 12M-10.4 6l20.8 -12"/><path d="M0 -12l-3 3m3-3 3 3M0 12l-3-3m3 3 3-3M-10.4 -6l4 .3m-4-.3 1 4M10.4 6l-4-.3m4 .3-1-4M-10.4 6l4-.3m-4 .3 1-4M10.4 -6l-4 .3m4-.3-1 4"/></g>`,
    bell: `<path d="M0 -13c-5 0-8 4-8 9v5l-3 4h22l-3-4v-5c0-5-3-9-8-9z" fill="url(#gold-ball-gradient)" stroke="#ffe6a0" stroke-width="1.5"/><path d="M-4 -14h8" stroke="#f8dfa0" stroke-width="3" stroke-linecap="round"/><circle cy="7" r="2.4" fill="#fff0a8"/>`,
    "candy-cane": `<path d="M-5 12V-5a9 9 0 0 1 18 0v5" fill="none" stroke="#fff7e8" stroke-width="9" stroke-linecap="round"/><path d="M-5 12V-5a9 9 0 0 1 18 0v5" fill="none" stroke="#d8423b" stroke-width="9" stroke-linecap="round" stroke-dasharray="4 7"/>`,
    gift: `<path d="M-12 -4h24v17h-24z" fill="#c93639" stroke="#ffe1a0" stroke-width="1.2"/><path d="M-3 -4v17M-12 1h24" stroke="#f8d77b" stroke-width="3"/><path d="M0 -4c-9-1-8-8-4-8 3 0 4 5 4 8zm0 0c9-1 8-8 4-8-3 0-4 5-4 8z" fill="#eacb6d" stroke="#fff0b0" stroke-width=".8"/>`,
    gingerbread: `<path d="M-2-9c-1-6 7-7 8-2 0 2-1 3-2 4 5 0 8 4 7 9l-2 8H5l-1-5h-8l-1 5h-6l-2-8c-1-5 2-9 7-9-2-1-3-2-3-4 0-4 6-5 7 2z" fill="#a96434" stroke="#f4d2a0" stroke-width="1.5"/><circle cx="-5" cy="0" r="1.3" fill="#fff4d8"/><circle cx="5" cy="0" r="1.3" fill="#fff4d8"/><path d="M-3 5q3 3 6 0" fill="none" stroke="#fff4d8" stroke-width="1.4" stroke-linecap="round"/>`,
    bow: `<path d="M0 0c-4-11-16-13-15-5 0 4 7 7 15 5zm0 0c4-11 16-13 15-5 0 4-7 7-15 5z" fill="#d94745" stroke="#ffb1a0" stroke-width="1.2"/><circle r="4" fill="#e9c66e" stroke="#fff0a0" stroke-width="1"/>`,
    "emerald-ball": `<path d="M-3 -10v-4h6v4" fill="#e1c66c" stroke="#fff0b0" stroke-width="1"/><circle cy="1" r="10" fill="#10b981" stroke="#a7f3d0" stroke-width="1"/><ellipse cx="-3.5" cy="-2.5" rx="2.3" ry="3.5" fill="#fff" opacity=".6"/>`,
    "purple-ball": `<path d="M-3 -10v-4h6v4" fill="#e1c66c" stroke="#fff0b0" stroke-width="1"/><circle cy="1" r="10" fill="#8b5cf6" stroke="#ddd6fe" stroke-width="1"/><ellipse cx="-3.5" cy="-2.5" rx="2.3" ry="3.5" fill="#fff" opacity=".6"/>`,
    icicle: `<path d="M0 -13l5 4-2 11-3 10-3-10-2-11z" fill="#bae6fd" stroke="#ffffff" stroke-width="1.2" opacity=".92"/><path d="M-1 -9v14" stroke="#ffffff" stroke-width="1.2" opacity=".7"/>`,
    snowman: `<circle cy="5" r="7" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/><circle cy="-5" r="5" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/><circle cx="-1.8" cy="-6" r=".8" fill="#1e293b"/><circle cx="1.8" cy="-6" r=".8" fill="#1e293b"/><path d="M0 -4.5l3 1-3 1z" fill="#f97316"/><path d="M-4 -10h8v-3h-8z" fill="#dc2626"/>`,
    cone: `<ellipse cy="1" rx="7" ry="10" fill="#78350f" stroke="#d97706" stroke-width="1.2"/><path d="M-5 -4l10 3M-6 1l12 3M-4 6l8 2" stroke="#b45309" stroke-width="1.4" stroke-linecap="round"/>`,
    angel: `<path d="M-8 2c-4-4-2-9 3-6l5 4 5-4c5-3 7 2 3 6z" fill="#fef3c7" stroke="#fde68a" stroke-width="1"/><circle cy="-5" r="4" fill="#fde68a"/><ellipse cy="-10" rx="5" ry="1.5" fill="none" stroke="#fbbf24" stroke-width="1.2"/>`,
    lantern: `<path d="M-6 -6h12v14H-6z" fill="#f59e0b" stroke="#fef08a" stroke-width="1.3" rx="2"/><path d="M-8 -6h16M-7 8h14M0 -11v5" stroke="#78350f" stroke-width="2" stroke-linecap="round"/><rect x="-3" y="-3" width="6" height="8" fill="#fef9c3" opacity=".85"/>`,
    "rose-ball": `<path d="M-3 -10v-4h6v4" fill="#e1c66c" stroke="#fff0b0" stroke-width="1"/><circle cy="1" r="10" fill="#ec4899" stroke="#fbcfe8" stroke-width="1"/><ellipse cx="-3.5" cy="-2.5" rx="2.3" ry="3.5" fill="#fff" opacity=".6"/>`,
    "turquoise-ball": `<path d="M-3 -10v-4h6v4" fill="#e1c66c" stroke="#fff0b0" stroke-width="1"/><circle cy="1" r="10" fill="#06b6d4" stroke="#cffafe" stroke-width="1"/><ellipse cx="-3.5" cy="-2.5" rx="2.3" ry="3.5" fill="#fff" opacity=".6"/>`,
    candle: `<rect x="-4" y="-3" width="8" height="14" rx="1.5" fill="#fef3c7" stroke="#fde68a" stroke-width="1"/><path d="M0 -3v-3" stroke="#78350f" stroke-width="1.2"/><path d="M0 -12c2.5 3 2.5 6 0 6s-2.5-3 0-6z" fill="#f97316" stroke="#fde047" stroke-width=".8"/>`,
    sock: `<path d="M-4 -10h8v11c0 4 4 5 4 8s-3 3-6 2l-6-2c-3-1-3-5 0-6v-13z" fill="#dc2626" stroke="#fca5a5" stroke-width="1.2"/><rect x="-5" y="-11" width="10" height="4" rx="1.5" fill="#f8fafc"/>`,
    mitten: `<path d="M-5 -8a5 5 0 0 1 10 0v9c0 3-2 5-5 5s-5-2-5-5v-9zm5 2l4-2c2 0 2 3 0 4l-4 2" fill="#2563eb" stroke="#93c5fd" stroke-width="1.2"/><rect x="-6" y="4" width="12" height="3.5" rx="1.5" fill="#f8fafc"/>`,
    deer: `<circle cy="2" r="6.5" fill="#92400e" stroke="#d97706" stroke-width="1"/><path d="M-3 -4l-4-6m4 6l-1-6m4 6l4-6m-4 6l1-6" stroke="#78350f" stroke-width="1.5" stroke-linecap="round"/><circle cy="3.5" r="2" fill="#ef4444"/><circle cx="-2.2" cy="0" r=".9" fill="#fff"/><circle cx="2.2" cy="0" r=".9" fill="#fff"/>`,
    moon: `<path d="M3 -10a10 10 0 1 0 0 20 8 8 0 0 1 0-20z" fill="#fde047" stroke="#fef9c3" stroke-width="1.2"/>`,
    heart: `<path d="M0 9C-8 4-11-2-7-6c3-3 6-1 7 2 1-3 4-5 7-2 4 4 1 10-7 15z" fill="#e11d48" stroke="#fda4af" stroke-width="1.2"/>`,
    cookie: `<circle cy="0" r="9" fill="#b45309" stroke="#fcd34d" stroke-width="1.2"/><circle cx="-3" cy="-3" r="1.3" fill="#451a03"/><circle cx="3" cy="-2" r="1.3" fill="#451a03"/><circle cx="-2" cy="3" r="1.3" fill="#451a03"/><circle cx="3" cy="4" r="1.3" fill="#451a03"/>`,
    crown: `<path d="M-9 6l-2-10 6 4 5-6 5 6 6-4-2 10z" fill="#f59e0b" stroke="#fef08a" stroke-width="1.2"/><circle cx="-5" cy="-4" r="1.2" fill="#ef4444"/><circle cx="0" cy="-6" r="1.4" fill="#3b82f6"/><circle cx="5" cy="-4" r="1.2" fill="#10b981"/>`,
    santa: `<circle cy="4" r="7" fill="#dc2626" stroke="#fca5a5" stroke-width="1"/><circle cy="-4" r="5" fill="#fde68a"/><path d="M-5 -6c2-5 8-5 10 0z" fill="#dc2626"/><circle cx="0" cy="-10" r="2" fill="#fff"/><path d="M-4 -1c2 4 6 4 8 0z" fill="#fff"/>`,
    "snow-maiden": `<path d="M-6 10l3-10h6l3 10z" fill="#38bdf8" stroke="#bae6fd" stroke-width="1"/><circle cy="-4" r="4.5" fill="#fef3c7"/><path d="M-5 -6l5-4 5 4z" fill="#0284c7" stroke="#e0f2fe" stroke-width="1"/>`,
    "golden-deer": `<circle cy="2" r="6.5" fill="#f59e0b" stroke="#fef08a" stroke-width="1.2"/><path d="M-3 -4l-4-6m4 6l-1-6m4 6l4-6m-4 6l1-6" stroke="#d97706" stroke-width="1.6" stroke-linecap="round"/><circle cy="3.5" r="1.8" fill="#fef08a"/>`,
    sleigh: `<path d="M-9 3h16l3-5h-14z" fill="#b91c1c" stroke="#fca5a5" stroke-width="1.2"/><path d="M-11 7h22c2 0 3-2 2-3" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linecap="round"/>`,
    "crystal-ball": `<circle cy="0" r="9.5" fill="#a855f7" stroke="#f3e8ff" stroke-width="1.3" opacity=".9"/><ellipse cx="-3" cy="-3" rx="2.5" ry="3.5" fill="#fff" opacity=".65"/><rect x="-5" y="8" width="10" height="3" rx="1" fill="#f59e0b"/>`,
    "polar-bear": `<circle cy="3" r="6.5" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/><circle cy="-4" r="4.5" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/><circle cx="-3.5" cy="-7.5" r="1.6" fill="#f8fafc"/><circle cx="3.5" cy="-7.5" r="1.6" fill="#f8fafc"/><circle cx="0" cy="-3.5" r="1" fill="#0f172a"/>`,
    holly: `<path d="M-2 2C-13 0-13-8-7-8l3 2c-2-7 5-10 8-4l1 3c5-5 11 0 7 6l-3 5-6 2z" fill="#16804a" stroke="#80c98b" stroke-width="1.3"/><path d="M-8-5l5 4M5-7 1-2m8-1-5 4" stroke="#b8e4a6" stroke-width="1"/><circle cx="-3" cy="5" r="3" fill="#e53935" stroke="#ffd0ad"/><circle cx="3" cy="7" r="3" fill="#c91f35" stroke="#ffd0ad"/><circle cx="6" cy="2" r="3" fill="#ed4b3f" stroke="#ffd0ad"/>`,
    "snow-globe": `<path d="M-5 7h10l3 5h-16z" fill="#bf8d43" stroke="#f5d889" stroke-width="1.2"/><circle cy="-1" r="10" fill="#9de4f4" fill-opacity=".26" stroke="#e0fbff" stroke-width="1.5"/><path d="M-7 4q6-5 13 0v3h-13z" fill="#f8ffff"/><path d="M-2 3l2-4 2 4z" fill="#e4f7ff"/><circle cx="-5" cy="-4" r="1" fill="#fff"/><circle cx="5" cy="-5" r=".8" fill="#fff"/>`,
    penguin: `<ellipse cy="2" rx="8.5" ry="11" fill="#26394a" stroke="#b9dbe5" stroke-width="1.2"/><ellipse cy="4" rx="5.5" ry="7.5" fill="#f4fbff"/><circle cx="-3" cy="-2" r="1.1" fill="#fff"/><circle cx="3" cy="-2" r="1.1" fill="#fff"/><path d="M-2 1l2-2 2 2-2 2z" fill="#ffb02e"/><path d="M-4 12h3m2 0h3" stroke="#ffb02e" stroke-width="2" stroke-linecap="round"/>`,
    fox: `<path d="M-9-3l1-9 6 5q2-1 4 0l6-5 1 9q3 7-4 12H-5q-7-5-4-12z" fill="#e97932" stroke="#ffd1a0" stroke-width="1.2"/><path d="M-7 1q7-4 14 0v5q-7 5-14 0z" fill="#fff1d7"/><circle cx="-3" cy="-1" r="1" fill="#301b19"/><circle cx="3" cy="-1" r="1" fill="#301b19"/><path d="M-1 3h2l-1 2z" fill="#301b19"/>`,
    "star-comet": `<path d="M-13 8 2-7 5-3l8-1-3 7 4 5-8-1-4 7-3-7z" fill="#f5d06a" stroke="#fff4ba" stroke-width="1.3"/><path d="M-11 9l8-5m-11 1 6-4" stroke="#fff0a5" stroke-width="2" stroke-linecap="round" opacity=".8"/>`,
    "pine-sprig": `<path d="M-12 9 10-10M-7 5l-1-7m4 4 4-7m-1 4 7-2M-3 1l-7-2m11-2 2 7m-5-2 7 1m-12 4 1 6" fill="none" stroke="#4caa65" stroke-width="2" stroke-linecap="round"/><circle cx="-12" cy="9" r="2" fill="#d9b866"/>`,
    "double-bells": `<path d="M-7-7c-4 0-6 3-6 7v3l-2 3h16l-2-3V0c0-4-2-7-6-7zM7-5c-4 0-6 3-6 7v2l-1 2h15l-2-2V2c0-4-2-7-6-7z" fill="url(#gold-ball-gradient)" stroke="#fff0b0" stroke-width="1.2"/><path d="M-9-9h4M5-7h4" stroke="#fff0b0" stroke-width="2"/><circle cx="-7" cy="7" r="1.5" fill="#fff0a8"/><circle cx="7" cy="7" r="1.5" fill="#fff0a8"/><path d="M0-11v-3" stroke="#d94745" stroke-width="2"/>`,
    peppermint: `<circle r="10" fill="#fff8e9" stroke="#e64a4b" stroke-width="2"/><path d="M-7-7l14 14m-17-4L4 9m2-18 5 5M-9 5l5 4m3-18 3 3" stroke="#e64a4b" stroke-width="3"/><circle r="2" fill="#fff"/>`,
    "gingerbread-house": `<path d="M-11-2 0-11 11-2v13h-22z" fill="#a96338" stroke="#f5d6a5" stroke-width="1.4"/><path d="M-13-2 0-13 13-2" fill="#fff1d8" stroke="#f4c975" stroke-width="2"/><rect x="-3" y="3" width="6" height="8" rx="2" fill="#6b3829"/><rect x="-8" y="0" width="4" height="4" fill="#9ee8f5" stroke="#fff"/><rect x="4" y="0" width="4" height="4" fill="#9ee8f5" stroke="#fff"/><circle cx="-6" cy="-4" r="1" fill="#e54b44"/><circle cx="6" cy="-4" r="1" fill="#e54b44"/>`,
    "ice-crystal": `<path d="M0-13 3-5 10-10 7-2 14 0 7 3 10 10 3 6 0 14-3 6-10 10-7 3-14 0-7-2-10-10-3-5z" fill="#9be7f5" stroke="#e8ffff" stroke-width="1.5"/><path d="M0-8v16M-8-4l16 8m-16 0 16-8" stroke="#fff" stroke-width="1.2" opacity=".85"/>`,
    "striped-ball": `<path d="M-3-10v-4h6v4" fill="#e1c66c" stroke="#fff0b0" stroke-width="1"/><circle cy="1" r="10" fill="#da4b51" stroke="#ffe0a2" stroke-width="1.2"/><path d="M-8-5q8 5 16 0M-9 2q9 5 18 0M-7 8q7 4 14 0" fill="none" stroke="#fff1cf" stroke-width="2"/><ellipse cx="-3" cy="-2.5" rx="2" ry="3" fill="#fff" opacity=".55"/>`,
    wreath: `<circle r="9" fill="none" stroke="#287d47" stroke-width="5"/><path d="M-7-5q-7-2-5-7 8 0 8 6m8 11q7 2 5 7-8 0-8-6M6-6q2-7 9-5 0 8-6 8M-6 6q-2 7-9 5 0-8 6-8" fill="#3ba45b" stroke="#8bd28c" stroke-width="1"/><circle cx="-4" cy="-7" r="2" fill="#e94a42"/><circle cx="7" cy="3" r="2" fill="#e94a42"/><circle cx="-7" cy="5" r="2" fill="#f6ce63"/>`,
    "snow-angel": `<path d="M0-2Q-13-15-13-5q0 5 9 8l-5 8h18L4 3q9-3 9-8Q13-15 0-2z" fill="#eefaff" stroke="#a9d9f3" stroke-width="1.3"/><circle cy="-6" r="4" fill="#ffe5b6" stroke="#fff3d4"/><path d="M-8 10h16" stroke="#a9d9f3" stroke-width="2"/><path d="M0-14v-2m-5 4-2-2m12 2 2-2" stroke="#f9d56e" stroke-width="1.4"/>`,
    "tiny-train": `<rect x="-11" y="-3" width="16" height="10" rx="2" fill="#d9433d" stroke="#ffd790" stroke-width="1.2"/><rect x="5" y="0" width="7" height="7" rx="1" fill="#3c8f68" stroke="#c7edb5"/><rect x="-6" y="-8" width="5" height="6" fill="#c9433f" stroke="#ffd790"/><circle cx="-6" cy="8" r="2.5" fill="#374151" stroke="#f4d37e"/><circle cx="7" cy="8" r="2.5" fill="#374151" stroke="#f4d37e"/><path d="M-10-10h8m-2-3 2 3-2 3" fill="none" stroke="#dcecf2" stroke-width="1.3"/>`,
    cocoa: `<path d="M-10-5h16v13q0 3-3 3h-10q-3 0-3-3z" fill="#c16b42" stroke="#f7d8a1" stroke-width="1.3"/><path d="M6-2h3q5 0 3 5-1 3-6 3" fill="none" stroke="#f7d8a1" stroke-width="2"/><path d="M-8-3h12" stroke="#5b2c20" stroke-width="3"/><path d="M-4-8q-3-3 0-6m5 6q-3-3 0-6" fill="none" stroke="#e5f7ff" stroke-width="1.3" stroke-linecap="round"/><circle cx="-5" cy="-4" r="1.2" fill="#fff2c4"/>`
  };
  const shape = shapes[ornament.kind] || shapes["red-ball"];
  const selected = id === Number(state.selectedOrnamentId);
  return `<g transform="translate(${x} ${y})" data-ornament-id="${id}" tabindex="0" role="button" aria-label="Выбрать: ${escapeHtml(decorationLabels[ornament.kind] || "украшение")}">
    ${selected ? `<circle r="17" fill="#f3de87" fill-opacity=".12" stroke="#f3de87" stroke-width="2" stroke-dasharray="3 2"/>` : ""}
    <g filter="url(#ornament-shadow)">${shape}</g>
  </g>`;
}

const GARLAND_BULBS = [
  [145, 145], [180, 157], [215, 143],
  [122, 213], [165, 229], [207, 224], [242, 207],
  [96, 283], [142, 299], [187, 307], [233, 293], [267, 277]
];
const RAINBOW_COLORS = ["#ff6b6b", "#ffd93d", "#6bcb77", "#4d96ff", "#c77dff"];

function garlandLightsSvg(prefix, garlandMode) {
  if (garlandMode === "off") return "";
  const isRainbow = garlandMode === "rainbow";
  const twinkleClass = garlandMode === "twinkle" ? "garland-twinkle" : "";
  const glowCircles = GARLAND_BULBS.map(([cx, cy], idx) => {
    const color = isRainbow ? RAINBOW_COLORS[idx % RAINBOW_COLORS.length] : "#f3d87c";
    return `<circle cx="${cx}" cy="${cy}" r="5.5" fill="${color}"/>`;
  }).join("");
  const bulbCircles = GARLAND_BULBS.map(([cx, cy], idx) => {
    const color = isRainbow ? RAINBOW_COLORS[idx % RAINBOW_COLORS.length] : "#ffe89a";
    return `<circle cx="${cx}" cy="${cy}" r="2.5" fill="${color}"/>`;
  }).join("");
  return `
    <g filter="url(#${prefix}-glow)" opacity=".55" class="${twinkleClass}">${glowCircles}</g>
    <g class="${twinkleClass}">${bulbCircles}</g>
  `;
}

function renderTree(element, ornaments = [], garlandMode = "warm") {
  const prefix = element.id;
  const star = starPath(180, 39, 19, 8.5);
  element.innerHTML = `
    <defs>
      <linearGradient id="${prefix}-sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#0d231b"/><stop offset=".55" stop-color="#132e23"/><stop offset="1" stop-color="#08120e"/></linearGradient>
      <radialGradient id="${prefix}-aurora" cx=".5" cy=".25" r=".65"><stop stop-color="#2e7a56" stop-opacity=".38"/><stop offset="1" stop-color="#08120e" stop-opacity="0"/></radialGradient>
      <linearGradient id="${prefix}-pine-dark" x1=".2" y1="0" x2=".8" y2="1"><stop stop-color="#1d5235"/><stop offset="1" stop-color="#0a291a"/></linearGradient>
      <linearGradient id="${prefix}-pine" x1=".2" y1="0" x2=".8" y2="1"><stop stop-color="#3a8b5a"/><stop offset=".5" stop-color="#1e633e"/><stop offset="1" stop-color="#0d3a26"/></linearGradient>
      <linearGradient id="${prefix}-snow" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffffff" stop-opacity=".9"/><stop offset="1" stop-color="#b8d8d0" stop-opacity=".45"/></linearGradient>
      <linearGradient id="${prefix}-trunk" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#4b2a16"/><stop offset=".45" stop-color="#8b562b"/><stop offset="1" stop-color="#3d2112"/></linearGradient>
      <linearGradient id="${prefix}-gold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff8c4"/><stop offset=".45" stop-color="#e8c152"/><stop offset="1" stop-color="#a66c20"/></linearGradient>
      <radialGradient id="red-ball-gradient" cx=".28" cy=".2"><stop stop-color="#ffb99f"/><stop offset=".38" stop-color="#e24b43"/><stop offset="1" stop-color="#761b1c"/></radialGradient>
      <radialGradient id="blue-ball-gradient" cx=".28" cy=".2"><stop stop-color="#d5f3ff"/><stop offset=".4" stop-color="#4b9ed0"/><stop offset="1" stop-color="#183f68"/></radialGradient>
      <radialGradient id="gold-ball-gradient" cx=".28" cy=".2"><stop stop-color="#fff7c0"/><stop offset=".42" stop-color="#ebc755"/><stop offset="1" stop-color="#95611c"/></radialGradient>
      <radialGradient id="silver-ball-gradient" cx=".28" cy=".2"><stop stop-color="#fff"/><stop offset=".45" stop-color="#c5d4d7"/><stop offset="1" stop-color="#5a6b70"/></radialGradient>
      <linearGradient id="gold-star-gradient" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff6b8"/><stop offset=".5" stop-color="#f0ca55"/><stop offset="1" stop-color="#b87520"/></linearGradient>
      <filter id="ornament-shadow" x="-.7" y="-.7" width="2.4" height="2.4"><feDropShadow dx="0" dy="2" stdDeviation="1.6" flood-color="#020805" flood-opacity=".7"/></filter>
      <filter id="${prefix}-tier-shadow" x="-.2" y="-.2" width="1.4" height="1.4"><feDropShadow dx="0" dy="5" stdDeviation="3.5" flood-color="#030c08" flood-opacity=".65"/></filter>
      <filter id="${prefix}-glow"><feGaussianBlur stdDeviation="4.5"/></filter>
    </defs>
    <rect width="360" height="450" rx="20" fill="url(#${prefix}-sky)"/>
    <rect width="360" height="450" rx="20" fill="url(#${prefix}-aurora)"/>
    <g fill="#f5e6b3" opacity=".16" filter="url(#${prefix}-glow)"><circle cx="62" cy="95" r="10"/><circle cx="302" cy="110" r="14"/><circle cx="48" cy="260" r="12"/><circle cx="318" cy="245" r="9"/></g>
    <g fill="#e8f4e7" opacity=".6"><circle cx="42" cy="82" r="1.7"/><circle cx="307" cy="70" r="1.3"/><circle cx="80" cy="163" r="1"/><circle cx="284" cy="129" r="1.5"/><circle cx="50" cy="243" r="1"/><circle cx="322" cy="214" r="1.8"/><circle cx="94" cy="45" r="1.2"/><circle cx="263" cy="303" r="1"/></g>
    <ellipse cx="180" cy="388" rx="135" ry="20" fill="#07110d" opacity=".75"/>
    <ellipse cx="180" cy="380" rx="115" ry="15" fill="#e5f2ee" opacity=".18"/>
    <path d="M161 296h38v84h-38z" fill="url(#${prefix}-trunk)"/>
    <path d="M161 296h12v84h-12z" fill="#000" opacity=".2"/>
    <g filter="url(#${prefix}-tier-shadow)">
      <path d="M180 205 L48 320 Q180 345 312 320 Z" fill="url(#${prefix}-pine-dark)"/>
      <path d="M180 198 L56 312 Q180 335 304 312 Z" fill="url(#${prefix}-pine)"/>
      <path d="M72 308 Q110 318 140 312 Q180 324 220 312 Q250 318 288 308" fill="none" stroke="url(#${prefix}-snow)" stroke-width="4" stroke-linecap="round"/>

      <path d="M180 142 L74 248 Q180 272 286 248 Z" fill="url(#${prefix}-pine-dark)"/>
      <path d="M180 136 L82 241 Q180 263 278 241 Z" fill="url(#${prefix}-pine)"/>
      <path d="M96 238 Q135 248 180 245 Q225 248 264 238" fill="none" stroke="url(#${prefix}-snow)" stroke-width="3.5" stroke-linecap="round"/>

      <path d="M180 86 L104 179 Q180 200 256 179 Z" fill="url(#${prefix}-pine-dark)"/>
      <path d="M180 80 L111 173 Q180 192 249 173 Z" fill="url(#${prefix}-pine)"/>
      <path d="M122 170 Q150 179 180 177 Q210 179 238 170" fill="none" stroke="url(#${prefix}-snow)" stroke-width="3" stroke-linecap="round"/>

      <path d="M180 46 L137 116 Q180 132 223 116 Z" fill="url(#${prefix}-pine)"/>
      <path d="M145 113 Q162 120 180 119 Q198 120 215 113" fill="none" stroke="url(#${prefix}-snow)" stroke-width="2.5" stroke-linecap="round"/>
    </g>
    <g fill="none" stroke="#d9bf68" stroke-opacity=".85" stroke-width="2"><path d="M143 131q38 34 74 0"/><path d="M116 198q64 46 128 0"/><path d="M86 267q94 56 188 0"/></g>
    ${garlandLightsSvg(prefix, garlandMode)}
    <circle cx="180" cy="39" r="22" fill="#f5d36f" opacity=".22" filter="url(#${prefix}-glow)"/>
    <path d="${star}" fill="url(#${prefix}-gold)" stroke="#fff0a6" stroke-width="2" filter="url(#ornament-shadow)"/>
    <circle cx="174" cy="34" r="3" fill="#fff8d2" opacity=".8"/>
    <g fill="#eff7f0" opacity=".72"><circle cx="55" cy="355" r="2"/><circle cx="90" cy="375" r="1.5"/><circle cx="279" cy="366" r="2"/><circle cx="303" cy="348" r="1.2"/></g>
    ${ornaments.map(ornamentSvg).join("")}
  `;
}

function renderPalette() {
  const palette = document.getElementById("palette");
  palette.innerHTML = decorations.map((item) => `
    <button class="palette-item${item.kind === state.selectedKind ? " selected" : ""}" type="button" data-kind="${item.kind}" aria-label="${escapeHtml(item.label)}">
      <span class="palette-icon ${item.icon}">${item.text || ""}</span>
      <span class="palette-label">${escapeHtml(item.label)}</span>
    </button>
  `).join("");
  palette.querySelectorAll("[data-kind]").forEach((button) => {
    button.addEventListener("click", () => {
      state.selectedKind = button.dataset.kind;
      renderPalette();
      document.getElementById("tree-hint").textContent = `${decorationLabels[state.selectedKind]} выбрано — нажми на ветку, чтобы повесить.`;
    });
  });
  updateEditability();
}

function renderLeaderboard(leaderboard, ownRank) {
  const frameFinishes = {
    "gold-frame": ["#fff2b0", "#d59832"],
    "ice-frame": ["#e7fbff", "#53b9e8"],
    "fire-frame": ["#ffd18a", "#d94836"],
    "neon-frame": ["#f4c4ff", "#9d58dc"],
    "emerald-frame": ["#d0f7c4", "#2c9b68"],
    "diamond-frame": ["#e4f6ff", "#6a9fe8"],
    "rainbow-frame": ["#ff6470", "#ffcb55", "#63ce89", "#60b9ee", "#bd7bea"]
  };
  const list = document.getElementById("leaderboard-list");
  list.innerHTML = leaderboard?.top?.length
    ? leaderboard.top.map((entry) => {
      const frames = (Array.isArray(entry.frames) ? entry.frames : [])
        .filter((frame) => Object.prototype.hasOwnProperty.call(frameFinishes, frame));
      const frameColors = frames.flatMap((frame) => frameFinishes[frame]);
      const frameGradient = frameColors.length
        ? `linear-gradient(120deg, ${frameColors.map((color, index) => {
          const start = index * 100 / frameColors.length;
          const end = (index + 1) * 100 / frameColors.length;
          return `${color} ${start.toFixed(2)}% ${end.toFixed(2)}%`;
        }).join(", ")})`
        : "";
      return `
      <li class="leaderboard-row clickable ${frames.map((frame) => `frame-${frame}`).join(" ")}${frames.length ? " has-frame" : ""}"${frameGradient ? ` style="--frame-gradient:${frameGradient}"` : ""} data-user-id="${escapeHtml(entry.userId)}">
        <span class="rank-number">#${entry.rank}</span>
        <span class="rank-name">${escapeHtml(entry.username)}${entry.isVip ? `<span class="vip-badge" aria-label="VIP"><svg class="vip-crown-icon" viewBox="0 0 20 16" aria-hidden="true"><path d="M1.5 4 6 7.7 10 1.5l4 6.2L18.5 4 17 13H3z" fill="#f3c653" stroke="#7b4c12" stroke-width="1.2" stroke-linejoin="round"/><path d="M3 13h14v2H3z" fill="#b87922"/><path d="m3 5 3 2.4L10 2.5l4 4.9L17 5" fill="none" stroke="#fff1ae" stroke-width=".8" stroke-linecap="round"/><circle cx="6" cy="10" r="1" fill="#cf3d43"/><circle cx="10" cy="9" r="1.1" fill="#4a8fcb"/><circle cx="14" cy="10" r="1" fill="#39966c"/></svg><span>VIP</span></span>` : ""}</span>
        <span class="rank-points">${entry.points} бал.</span>
      </li>
    `;
    }).join("")
    : `<li class="muted small">Пока никто не зарегистрировался. Стань первым!</li>`;
  list.querySelectorAll("[data-user-id]").forEach((row) => {
    row.addEventListener("click", () => openClassmateTree(row.dataset.userId));
  });
  document.getElementById("my-rank").textContent = ownRank
    ? `Твоё место: #${ownRank.rank} · ${ownRank.points} баллов`
    : "Ты пока не в рейтинге.";
}

function updateEditability() {
  const data = state.data;
  const canEdit = Boolean(data?.editable && data.user && !data.isAdmin && data.ornaments.length < data.ornamentLimit);
  document.querySelectorAll(".palette-item").forEach((button) => {
    button.disabled = !canEdit;
  });
  const removeButton = document.getElementById("remove-ornament");
  removeButton.hidden = !state.selectedOrnamentId;
  removeButton.disabled = !canEdit;
  if (!data) return;
  const hint = document.getElementById("tree-hint");
  if (data.isAdmin) hint.textContent = "Для организатора игра доступна только участникам.";
  else if (!data.editable) hint.textContent = "Твои 3 дня закончились — ёлка доступна только для просмотра.";
  else if (state.selectedOrnamentId) hint.textContent = "Украшение выбрано. Нажми «Убрать выбранное», чтобы снять его.";
  else if (data.ornaments.length >= data.ornamentLimit) hint.textContent = "Все места для украшений заполнены.";
  else hint.textContent = `${decorationLabels[state.selectedKind]} выбрано — нажми на ветку, чтобы повесить.`;
}

function updateCountdown() {
  if (!state.data || state.data.isAdmin) return;
  const remaining = Math.max(0, state.data.deadlineAt - Date.now());
  if (remaining === 0) {
    document.getElementById("timer").textContent = "Время вышло";
    state.data.editable = false;
    stopActivityTracking();
    updateEditability();
    return;
  }
  const seconds = Math.floor(remaining / 1000);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  document.getElementById("timer").textContent = `Осталось ${days}д ${pad(hours)}:${pad(minutes)}:${pad(seconds % 60)}`;
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function showPage(pageId) {
  document.querySelectorAll(".app-page").forEach((page) => {
    page.hidden = page.id !== pageId;
  });
  document.querySelectorAll(".nav-button[data-page]").forEach((button) => {
    const active = button.dataset.page === pageId;
    button.classList.toggle("active", active);
    button.setAttribute("aria-current", active ? "page" : "false");
  });
  state.currentPage = pageId;
}

function renderGame(data) {
  state.data = data;
  document.getElementById("registration-view").hidden = true;
  document.getElementById("admin-message").hidden = true;
  document.getElementById("game-view").hidden = false;
  const fullName = [data.user.firstName, data.user.lastName].filter(Boolean).join(" ");
  document.getElementById("status").textContent = fullName ? `Привет, ${fullName}!` : "Твоя ёлка уже ждёт.";
  document.getElementById("self-points").hidden = false;
  document.getElementById("self-points").textContent = `${data.points} баллов`;
  document.getElementById("tree-title").textContent = data.user.username ? `Ёлка @${data.user.username}` : "Моя новогодняя ёлка";
  document.getElementById("ornament-count").textContent = `Украшений: ${data.ornaments.length} из ${data.ornamentLimit}`;
  document.getElementById("activity-points").textContent = `За время сегодня: ${data.activityPointsToday} / 240`;
  renderTree(document.getElementById("tree-canvas"), data.ornaments, data.user?.garlandMode || "warm");
  renderGarlandBar();
  renderLeaderboard(data.leaderboard, data.ownRank);
  renderPalette();
  updateCountdown();
  showPage("tree-page");
  showNotice(data.isWinner ? "🎉 Твоя ёлка победила! Проверь личные сообщения от бота." : "");
}

function renderRegistration(data) {
  state.data = data;
  document.getElementById("game-view").hidden = true;
  document.getElementById("admin-message").hidden = true;
  document.getElementById("self-points").hidden = true;
  document.getElementById("status").textContent = "Сначала зарегистрируйся";
  if (!data.registrationOpen) {
    document.getElementById("registration-view").hidden = true;
    showNotice("Регистрация закрыта. Попроси организатора открыть её снова.", true);
    return;
  }
  document.getElementById("registration-view").hidden = false;
  showNotice("");
}

async function renderAdminMessage() {
  document.getElementById("game-view").hidden = true;
  document.getElementById("registration-view").hidden = true;
  document.getElementById("admin-panel").hidden = false;
  document.getElementById("self-points").hidden = true;
  document.getElementById("status").textContent = "Организатор";
  showNotice("");
  try {
    await window.initAdminPanel();
  } catch (error) {
    document.getElementById("admin-panel").hidden = true;
    document.getElementById("admin-message").hidden = false;
    showNotice(error.message, true);
  }
}

function updateActivity(data) {
  if (!state.data || !data) return;
  state.data.points = data.points;
  if (Number.isFinite(data.activityMsToday)) state.data.activityMsToday = data.activityMsToday;
  if (Number.isFinite(data.activityPointsToday)) state.data.activityPointsToday = data.activityPointsToday;
  if (data.leaderboard) {
    state.data.leaderboard = data.leaderboard;
    state.data.ownRank = data.leaderboard.ownRank;
  }
  document.getElementById("self-points").textContent = `${state.data.points} баллов`;
  document.getElementById("activity-points").textContent = `За время сегодня: ${state.data.activityPointsToday} / 240`;
  renderLeaderboard(state.data.leaderboard, state.data.ownRank);
  if (data.awarded) showNotice(`+${data.awarded} балл за активность ✨`);
}

async function sendActivity(active) {
  if (!state.data || state.data.isAdmin || !state.data.user) return;
  try {
    const data = await api("/api/activity", "POST", { active });
    updateActivity(data);
  } catch (error) {
    displayError(error);
    if (error.code === "BLOCKED") stopActivityTracking(false);
  }
}

function startActivityTracking() {
  stopActivityTracking(false);
  if (!state.data || state.data.isAdmin || !state.data.user || !state.data.editable) return;
  sendActivity(true);
  state.activityTimer = window.setInterval(() => {
    if (document.visibilityState === "visible") sendActivity(true);
  }, 5000);
}

function stopActivityTracking(notifyServer = true) {
  if (state.activityTimer) {
    window.clearInterval(state.activityTimer);
    state.activityTimer = null;
  }
  if (notifyServer && state.data?.user && !state.data.isAdmin) sendActivity(false);
}

function isValidTreePosition(x, y) {
  const maxWidth = Math.min(140, 22 + (y - 50) * 0.45);
  return y >= 62 && y <= 340 && Math.abs(x - 180) <= maxWidth;
}

async function handleTreeClick(event) {
  if (!state.data?.editable || state.data.isAdmin) return;
  const ornamentTarget = event.target.closest?.("[data-ornament-id]");
  if (ornamentTarget) {
    state.selectedOrnamentId = Number(ornamentTarget.dataset.ornamentId);
    renderTree(document.getElementById("tree-canvas"), state.data.ornaments);
    updateEditability();
    return;
  }
  state.selectedOrnamentId = null;
  updateEditability();
  if (!state.selectedKind || state.data.ornaments.length >= state.data.ornamentLimit) return;

  const svg = document.getElementById("tree-canvas");
  const bounds = svg.getBoundingClientRect();
  const x = (event.clientX - bounds.left) * 360 / bounds.width;
  const y = (event.clientY - bounds.top) * 450 / bounds.height;
  if (!isValidTreePosition(x, y)) {
    showNotice("Нажми на саму ёлку, чтобы разместить украшение.", true);
    return;
  }
  try {
    const result = await api("/api/ornaments", "POST", { kind: state.selectedKind, x, y });
    state.data.points = result.points;
    state.data.ornaments = [...state.data.ornaments, result.ornament];
    document.getElementById("self-points").textContent = `${result.points} баллов`;
    document.getElementById("ornament-count").textContent = `Украшений: ${result.ornamentCount} из ${state.data.ornamentLimit}`;
    renderTree(svg, state.data.ornaments);
    updateEditability();
    showNotice(`${decorationLabels[state.selectedKind]} добавлено! +1 балл ✨`);
    const refreshed = await api("/api/me", "POST", {});
    renderGame(refreshed);
  } catch (error) {
    displayError(error);
  }
}

async function removeSelectedOrnament() {
  if (!state.selectedOrnamentId || !state.data?.editable) return;
  try {
    const result = await api(`/api/ornaments/${state.selectedOrnamentId}`, "DELETE");
    state.selectedOrnamentId = null;
    state.data.points = result.points;
    state.data.ornaments = result.ornaments;
    document.getElementById("self-points").textContent = `${result.points} баллов`;
    document.getElementById("ornament-count").textContent = `Украшений: ${result.ornaments.length} из ${state.data.ornamentLimit}`;
    renderTree(document.getElementById("tree-canvas"), result.ornaments);
    updateEditability();
    const refreshed = await api("/api/me", "POST", {});
    renderGame(refreshed);
    showNotice("Украшение снято, его балл убран.");
  } catch (error) {
    displayError(error);
  }
}

async function submitRegistration(event) {
  event.preventDefault();
  const button = document.getElementById("register-button");
  const form = event.currentTarget;
  const values = new FormData(form);
  button.disabled = true;
  try {
    const result = await api("/api/register", "POST", {
      firstName: values.get("firstName"),
      lastName: values.get("lastName")
    });
    const data = await api("/api/me", "POST", {});
    renderGame(data);
    startActivityTracking();
    showNotice(result.keyboardError
      ? "Регистрация сохранена, но бот не смог прислать клавиатуру. Вернись в чат и нажми /start."
      : "Регистрация готова! Ты получил 20 стартовых баллов 🎄");
  } catch (error) {
    displayError(error);
  } finally {
    button.disabled = false;
  }
}

function escapeHtml(value) {
  const element = document.createElement("span");
  element.textContent = String(value ?? "");
  return element.innerHTML;
}

async function init() {
  document.getElementById("registration-form").addEventListener("submit", submitRegistration);
  document.getElementById("tree-canvas").addEventListener("click", handleTreeClick);
  document.getElementById("remove-ornament").addEventListener("click", removeSelectedOrnament);
  document.querySelectorAll(".nav-button[data-page]").forEach((button) => {
    button.addEventListener("click", () => showPage(button.dataset.page));
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") stopActivityTracking(true);
    else startActivityTracking();
  });
  window.addEventListener("pagehide", () => stopActivityTracking(true));

  try {
    const data = await api("/api/me", "POST", {});
    if (data.isAdmin) await renderAdminMessage();
    else if (data.needsRegistration) renderRegistration(data);
    else {
      renderGame(data);
      startActivityTracking();
      window.setInterval(updateCountdown, 1000);
    }
  } catch (error) {
    displayError(error);
  }
}

function renderGarlandBar() {
  const mode = state.data?.user?.garlandMode || "warm";
  document.querySelectorAll("[data-garland]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.garland === mode);
  });
}

document.querySelectorAll("[data-garland]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const mode = btn.dataset.garland;
    if (!state.data?.user) return;
    try {
      const res = await api("/api/garland", "POST", { mode });
      state.data.user.garlandMode = res.garlandMode;
      renderGarlandBar();
      renderTree(document.getElementById("tree-canvas"), state.data.ornaments, res.garlandMode);
    } catch (error) {
      displayError(error);
    }
  });
});

let viewingUserId = null;

async function openClassmateTree(targetUserId) {
  try {
    const tree = await api(`/api/tree/${encodeURIComponent(targetUserId)}`, "GET");
    viewingUserId = tree.userId;
    document.getElementById("classmate-name").textContent = `${tree.username} · ${tree.points} бал.`;
    document.getElementById("classmate-likes").textContent = `Огоньков: ${tree.likesCount}`;
    const likeBtn = document.getElementById("like-classmate-tree");
    likeBtn.hidden = tree.isOwn;
    likeBtn.disabled = tree.likedByMe;
    likeBtn.textContent = tree.likedByMe ? "❤️ Огонёк подарен" : "❤️ Подарить огонёк (+1 балл)";
    renderTree(document.getElementById("classmate-tree-canvas"), tree.ornaments, tree.garlandMode);
    document.getElementById("classmate-modal").hidden = false;
  } catch (error) {
    displayError(error);
  }
}

document.getElementById("close-classmate-modal").addEventListener("click", () => {
  document.getElementById("classmate-modal").hidden = true;
  viewingUserId = null;
});

document.getElementById("like-classmate-tree").addEventListener("click", async () => {
  if (!viewingUserId) return;
  const likeBtn = document.getElementById("like-classmate-tree");
  likeBtn.disabled = true;
  try {
    const res = await api(`/api/tree/${encodeURIComponent(viewingUserId)}/like`, "POST");
    document.getElementById("classmate-likes").textContent = `Огоньков: ${res.likesCount}`;
    likeBtn.textContent = "❤️ Огонёк подарен";
    if (res.leaderboard) {
      state.data.leaderboard = res.leaderboard;
      renderLeaderboard(res.leaderboard, state.data.ownRank);
    }
  } catch (error) {
    likeBtn.disabled = false;
    displayError(error);
  }
});

init();

(() => {
  const bonusBtn = document.getElementById("daily-bonus-btn");
  const pointsPill = document.getElementById("self-points");
  if (bonusBtn && pointsPill) {
    const syncVisibility = () => {
      bonusBtn.hidden = pointsPill.hidden;
    };
    const observer = new MutationObserver(syncVisibility);
    observer.observe(pointsPill, { attributes: true, attributeFilter: ["hidden"] });
    syncVisibility();

    bonusBtn.addEventListener("click", async () => {
      bonusBtn.disabled = true;
      try {
        const initData = window.Telegram?.WebApp?.initData || "";
        const res = await fetch("/api/daily-bonus", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-telegram-init-data": initData }
        });
        const data = await res.json();
        if (data.claimed) {
          pointsPill.textContent = `${data.points} баллов`;
          bonusBtn.textContent = "✓ Бонус получен";
        } else {
          bonusBtn.textContent = "⏳ Уже получен";
        }
      } catch {
        bonusBtn.disabled = false;
      }
    });
  }

  const canvas = document.getElementById("snow-canvas");
  if (canvas) {
    const ctx = canvas.getContext("2d");
    const flakes = Array.from({ length: 18 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 1.2 + Math.random() * 2.2,
      speed: 0.7 + Math.random() * 1.2,
      drift: (Math.random() - 0.5) * 0.5
    }));
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);
    let lastFrame = 0;
    const tick = (now) => {
      requestAnimationFrame(tick);
      if (now - lastFrame < 40) return;
      lastFrame = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
      ctx.beginPath();
      for (const f of flakes) {
        f.y += f.speed;
        f.x += f.drift;
        if (f.y > canvas.height) {
          f.y = -4;
          f.x = Math.random() * canvas.width;
        }
        if (f.x > canvas.width) f.x = 0;
        if (f.x < 0) f.x = canvas.width;
        ctx.moveTo(f.x, f.y);
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      }
      ctx.fill();
    };
    requestAnimationFrame(tick);
  }
})();

(() => {
  const shopItems = [
    { id: "santa", type: "ornament", price: 150, name: "🎅 Дед Мороз", rarity: "Легендарный" },
    { id: "snow-maiden", type: "ornament", price: 75, name: "🧝‍♀️ Снегурочка", rarity: "Эпический" },
    { id: "golden-deer", type: "ornament", price: 50, name: "🦌 Золотой олень", rarity: "Редкий" },
    { id: "sleigh", type: "ornament", price: 40, name: "🛷 Волшебные сани", rarity: "Редкий" },
    { id: "crystal-ball", type: "ornament", price: 35, name: "🔮 Хрустальный шар", rarity: "Редкий" },
    { id: "polar-bear", type: "ornament", price: 25, name: "🐻‍❄️ Северный мишка", rarity: "Необычный" },
    { id: "gold-frame", type: "frame", price: 100, name: "🟨 Золотая рамка", rarity: "Легендарная" },
    { id: "ice-frame", type: "frame", price: 50, name: "🟦 Ледяная рамка", rarity: "Редкая" },
    { id: "fire-frame", type: "frame", price: 30, name: "🟥 Огненная рамка", rarity: "Необычная" },
    { id: "neon-frame", type: "frame", price: 20, name: "🟪 Неоновая рамка", rarity: "Обычная" },
    { id: "emerald-frame", type: "frame", price: 150, name: "💚 Изумрудная рамка", rarity: "Редкая" },
    { id: "diamond-frame", type: "frame", price: 300, name: "💎 Алмазная рамка", rarity: "Эпическая" },
    { id: "rainbow-frame", type: "frame", price: 500, name: "🌈 Радужная рамка", rarity: "Мифическая" },
    { id: "vip-badge", type: "badge", price: 2100, name: "👑 VIP значок", rarity: "Мифический" }
  ];

  const shopList = document.getElementById("shop-list");
  if (!shopList) return;

  const renderShop = () => {
    shopList.innerHTML = shopItems.map((item) => `
      <div class="shop-row" style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.08)">
        <div>
          <div style="font-weight:700">${item.name}</div>
          <div style="font-size:12px;opacity:.75">${item.rarity} · ${item.price} б.</div>
        </div>
        <button class="garland-btn shop-buy-btn" type="button" data-item-id="${item.id}">Купить</button>
      </div>
    `).join("");

    shopList.querySelectorAll(".shop-buy-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const itemId = btn.dataset.itemId;
        btn.disabled = true;
        try {
          const initData = window.Telegram?.WebApp?.initData || "";
          const res = await fetch("/api/shop/buy", {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-telegram-init-data": initData },
            body: JSON.stringify({ itemId })
          });
          const data = await res.json();
          if (res.ok) {
            const pill = document.getElementById("self-points");
            if (pill) pill.textContent = `${data.points} баллов`;
            btn.textContent = "✓ Куплено";
          } else {
            alert(data.message || "Ошибка покупки");
            btn.disabled = false;
          }
        } catch {
          btn.disabled = false;
        }
      });
    });
  };

  renderShop();
})();

(() => {
  const starsPacks = [
    { id: "pack_50", points: 50, stars: 5 },
    { id: "pack_100", points: 100, stars: 10 },
    { id: "pack_200", points: 200, stars: 15 },
    { id: "pack_300", points: 300, stars: 20 },
    { id: "pack_500", points: 500, stars: 30 },
    { id: "pack_700", points: 700, stars: 40 },
    { id: "pack_1000", points: 1000, stars: 50 }
  ];

  const starsList = document.getElementById("stars-list");
  if (!starsList) return;

  starsList.innerHTML = starsPacks.map((p) => `
    <div class="stars-card">
      <div class="stars-card-pts">+${p.points} б.</div>
      <button class="stars-buy-btn" type="button" data-pack-id="${p.id}">⭐ ${p.stars} Stars</button>
    </div>
  `).join("");

  starsList.querySelectorAll(".stars-buy-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        const initData = window.Telegram?.WebApp?.initData || "";
        const res = await fetch("/api/stars/invoice", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-telegram-init-data": initData },
          body: JSON.stringify({ packId: btn.dataset.packId })
        });
        const data = await res.json();
        if (res.ok && data.invoiceUrl && window.Telegram?.WebApp?.openInvoice) {
          window.Telegram.WebApp.openInvoice(data.invoiceUrl, (status) => {
            btn.disabled = false;
            if (status === "paid") {
              window.location.reload();
            }
          });
        } else {
          alert(data.message || "Открой игру в Telegram, чтобы оплатить Stars.");
          btn.disabled = false;
        }
      } catch {
        btn.disabled = false;
      }
    });
  });
})();

(() => {
  const countdownEl = document.getElementById("ny-countdown");
  if (countdownEl) {
    const updateCountdown = () => {
      const now = new Date();
      const nextYear = new Date(now.getFullYear() + 1, 0, 1, 0, 0, 0);
      const diff = Math.max(0, nextYear - now);
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      countdownEl.textContent = `⏳ До Нового года: ${d}д ${h}ч ${m}м ${s}с`;
    };
    updateCountdown();
    setInterval(updateCountdown, 1000);
  }

  const spinBtn = document.getElementById("wheel-spin-btn");
  const wheelResult = document.getElementById("wheel-result");
  const wheelDisc = document.getElementById("wheel-disc");
  if (spinBtn && wheelResult) {
    spinBtn.addEventListener("click", async () => {
      spinBtn.disabled = true;
      wheelResult.textContent = "🎡 Крутим...";
      try {
        const initData = window.Telegram?.WebApp?.initData || "";
        const res = await fetch("/api/wheel/spin", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-telegram-init-data": initData }
        });
        const data = await res.json();
        if (data.claimed) {
          const angleMap = { 1: 315, 5: 225, 10: 135, 50: 45 };
          const targetDeg = 1440 + (angleMap[data.prize] ?? 315);
          if (wheelDisc) wheelDisc.style.transform = `rotate(${targetDeg}deg)`;
          setTimeout(() => {
            const pill = document.getElementById("self-points");
            if (pill) pill.textContent = `${data.points} баллов`;
            wheelResult.textContent = `🎉 Выпало: +${data.prize} б.!`;
            spinBtn.textContent = "✓ Получено на сегодня";
          }, 3300);
        } else {
          wheelResult.textContent = "⏳ Колесо уже крутили сегодня. Приходи завтра!";
          spinBtn.textContent = "⏳ Завтра";
        }
      } catch {
        wheelResult.textContent = "Ошибка, попробуй ещё раз.";
        spinBtn.disabled = false;
      }
    });
  }
})();

(() => {
  const promoBtn = document.getElementById("promo-btn");
  const promoInput = document.getElementById("promo-input");
  const promoMsg = document.getElementById("promo-msg");
  if (promoBtn && promoInput && promoMsg) {
    promoBtn.addEventListener("click", async () => {
      const code = promoInput.value.trim();
      if (!code) return;
      promoBtn.disabled = true;
      try {
        const initData = window.Telegram?.WebApp?.initData || "";
        const res = await fetch("/api/promo/redeem", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-telegram-init-data": initData },
          body: JSON.stringify({ code })
        });
        const data = await res.json();
        if (res.ok) {
          const pill = document.getElementById("self-points");
          if (pill) pill.textContent = `${data.points} баллов`;
          promoMsg.textContent = `🎉 Промокод активирован! +${data.added} баллов.`;
          promoInput.value = "";
        } else {
          promoMsg.textContent = `❌ ${data.message || "Неверный промокод."}`;
        }
      } catch {
        promoMsg.textContent = "Ошибка сети.";
      } finally {
        promoBtn.disabled = false;
      }
    });
  }

  const startSnowflakeEvent = () => {
    const endAt = Date.now() + 20000;
    const spawner = setInterval(() => {
      if (Date.now() > endAt) {
        clearInterval(spawner);
        return;
      }
      const flake = document.createElement("button");
      flake.type = "button";
      flake.textContent = "❄️";
      flake.style.cssText = `
        position: fixed;
        top: -40px;
        left: ${10 + Math.random() * 80}vw;
        z-index: 9999;
        font-size: 32px;
        background: radial-gradient(circle, rgba(250,204,21,0.45), transparent 70%);
        border: 0;
        cursor: pointer;
        padding: 6px;
        transition: transform 4.5s linear, top 4.5s linear;
      `;
      document.body.appendChild(flake);
      requestAnimationFrame(() => {
        flake.style.top = "105vh";
        flake.style.transform = `rotate(${Math.random() > 0.5 ? 180 : -180}deg)`;
      });
      flake.addEventListener("click", async () => {
        flake.remove();
        try {
          const initData = window.Telegram?.WebApp?.initData || "";
          const res = await fetch("/api/snowflake/catch", {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-telegram-init-data": initData }
          });
          const data = await res.json();
          if (res.ok) {
            const pill = document.getElementById("self-points");
            if (pill) pill.textContent = `${data.points} баллов`;
          }
        } catch {}
      }, { once: true });
      setTimeout(() => flake.remove(), 4600);
    }, 900);
  };

  const scheduleNextEvent = () => {
    const delay = 40000 + Math.random() * 45000;
    setTimeout(() => {
      startSnowflakeEvent();
      scheduleNextEvent();
    }, delay);
  };
  scheduleNextEvent();
})();

(() => {
  const reelsEl = document.getElementById("casino-reels");
  const msgEl = document.getElementById("casino-msg");
  const betBtns = document.querySelectorAll(".casino-bet-btn");
  if (!reelsEl || !msgEl || !betBtns.length) return;

  betBtns.forEach((btn) => {
    btn.addEventListener("click", async () => {
      const bet = Number(btn.dataset.bet);
      betBtns.forEach((b) => (b.disabled = true));
      msgEl.textContent = "🎰 Крутим барабаны...";
      try {
        const initData = window.Telegram?.WebApp?.initData || "";
        const res = await fetch("/api/casino/spin", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-telegram-init-data": initData },
          body: JSON.stringify({ bet })
        });
        const data = await res.json();
        if (res.ok) {
          reelsEl.innerHTML = data.reels.map((s) => `<span class="wheel-chip" style="padding:10px 14px">${s}</span>`).join("");
          const pill = document.getElementById("self-points");
          if (pill) pill.textContent = `${data.points} баллов`;
          msgEl.textContent = data.win > 0
            ? `🎉 Выигрыш: +${data.win} б.! (баланс: ${data.points} б.)`
            : `💨 Мимо (-${bet} б.). Баланс: ${data.points} б.`;
        } else {
          msgEl.textContent = `❌ ${data.message || "Ошибка"}`;
        }
      } catch {
        msgEl.textContent = "Ошибка сети.";
      } finally {
        betBtns.forEach((b) => (b.disabled = false));
      }
    });
  });
})();
