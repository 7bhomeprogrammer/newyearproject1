import sharp from "sharp";

const ornamentShapes = {
  "red-ball": `<path d="M-3-10v-4h6v4" fill="#e1c66c"/><circle cy="1" r="10" fill="url(#red)"/><ellipse cx="-3" cy="-2" rx="2" ry="3" fill="#fff" opacity=".65"/>`,
  "blue-ball": `<path d="M-3-10v-4h6v4" fill="#e1c66c"/><circle cy="1" r="10" fill="url(#blue)"/><ellipse cx="-3" cy="-2" rx="2" ry="3" fill="#fff" opacity=".65"/>`,
  "gold-ball": `<path d="M-3-10v-4h6v4" fill="#e1c66c"/><circle cy="1" r="10" fill="url(#gold)"/><ellipse cx="-3" cy="-2" rx="2" ry="3" fill="#fff" opacity=".65"/>`,
  "silver-ball": `<path d="M-3-10v-4h6v4" fill="#e1c66c"/><circle cy="1" r="10" fill="url(#silver)"/><ellipse cx="-3" cy="-2" rx="2" ry="3" fill="#fff" opacity=".7"/>`,
  star: `<path d="M0-12 3.5-4 12-3.5 5.5 2 7.5 11 0 6.5-7.5 11-5.5 2-12-3.5-3.5-4z" fill="#f3ce61" stroke="#fff1a9" stroke-width="1.5"/>`,
  snowflake: `<g stroke="#e9f7ff" stroke-width="2.5" stroke-linecap="round"><path d="M0-12v24M-10.4-6l20.8 12M-10.4 6l20.8-12"/><path d="M0-12l-3 3m3-3 3 3M0 12l-3-3m3 3 3-3M-10-6l4 1m-4-1 1 4M10 6l-4-1m4 1-1-4M-10 6l4-1m-4 1 1-4M10-6l-4 1m4-1-1 4"/></g>`,
  bell: `<path d="M0-13c-5 0-8 4-8 9v5l-3 4h22l-3-4v-5c0-5-3-9-8-9z" fill="url(#gold)" stroke="#ffe6a0" stroke-width="1.5"/><path d="M-4-14h8" stroke="#f8dfa0" stroke-width="3"/><circle cy="7" r="2.4" fill="#fff0a8"/>`,
  "candy-cane": `<path d="M-5 12V-5a9 9 0 0 1 18 0v5" fill="none" stroke="#fff7e8" stroke-width="9" stroke-linecap="round"/><path d="M-5 12V-5a9 9 0 0 1 18 0v5" fill="none" stroke="#d8423b" stroke-width="9" stroke-linecap="round" stroke-dasharray="4 7"/>`,
  gift: `<path d="M-12-4h24v17h-24z" fill="#c93639" stroke="#ffe1a0" stroke-width="1.2"/><path d="M-3-4v17M-12 1h24" stroke="#f8d77b" stroke-width="3"/><path d="M0-4c-9-1-8-8-4-8 3 0 4 5 4 8zm0 0c9-1 8-8 4-8-3 0-4 5-4 8z" fill="#eacb6d"/>`,
  gingerbread: `<path d="M-2-9c-1-6 7-7 8-2 0 2-1 3-2 4 5 0 8 4 7 9l-2 8H5l-1-5h-8l-1 5h-6l-2-8c-1-5 2-9 7-9-2-1-3-2-3-4 0-4 6-5 7 2z" fill="#a96434" stroke="#f4d2a0" stroke-width="1.5"/><circle cx="-5" cy="0" r="1.3" fill="#fff4d8"/><circle cx="5" cy="0" r="1.3" fill="#fff4d8"/><path d="M-3 5q3 3 6 0" fill="none" stroke="#fff4d8" stroke-width="1.4"/>`,
  bow: `<path d="M0 0c-4-11-16-13-15-5 0 4 7 7 15 5zm0 0c4-11 16-13 15-5 0 4-7 7-15 5z" fill="#d94745" stroke="#ffb1a0" stroke-width="1.2"/><circle r="4" fill="#e9c66e"/>`,
  holly: `<path d="M-2 2C-13 0-13-8-7-8l3 2c-2-7 5-10 8-4l1 3c5-5 11 0 7 6l-3 5-6 2z" fill="#16804a" stroke="#80c98b" stroke-width="1.3"/><path d="M-8-5l5 4M5-7 1-2m8-1-5 4" stroke="#b8e4a6" stroke-width="1"/><circle cx="-3" cy="5" r="3" fill="#e53935" stroke="#ffd0ad"/><circle cx="3" cy="7" r="3" fill="#c91f35" stroke="#ffd0ad"/><circle cx="6" cy="2" r="3" fill="#ed4b3f" stroke="#ffd0ad"/>`,
  "snow-globe": `<path d="M-5 7h10l3 5h-16z" fill="#bf8d43" stroke="#f5d889" stroke-width="1.2"/><circle cy="-1" r="10" fill="#9de4f4" fill-opacity=".26" stroke="#e0fbff" stroke-width="1.5"/><path d="M-7 4q6-5 13 0v3h-13z" fill="#f8ffff"/><path d="M-2 3l2-4 2 4z" fill="#e4f7ff"/><circle cx="-5" cy="-4" r="1" fill="#fff"/><circle cx="5" cy="-5" r=".8" fill="#fff"/>`,
  penguin: `<ellipse cy="2" rx="8.5" ry="11" fill="#26394a" stroke="#b9dbe5" stroke-width="1.2"/><ellipse cy="4" rx="5.5" ry="7.5" fill="#f4fbff"/><circle cx="-3" cy="-2" r="1.1" fill="#fff"/><circle cx="3" cy="-2" r="1.1" fill="#fff"/><path d="M-2 1l2-2 2 2-2 2z" fill="#ffb02e"/><path d="M-4 12h3m2 0h3" stroke="#ffb02e" stroke-width="2" stroke-linecap="round"/>`,
  fox: `<path d="M-9-3l1-9 6 5q2-1 4 0l6-5 1 9q3 7-4 12H-5q-7-5-4-12z" fill="#e97932" stroke="#ffd1a0" stroke-width="1.2"/><path d="M-7 1q7-4 14 0v5q-7 5-14 0z" fill="#fff1d7"/><circle cx="-3" cy="-1" r="1" fill="#301b19"/><circle cx="3" cy="-1" r="1" fill="#301b19"/><path d="M-1 3h2l-1 2z" fill="#301b19"/>`,
  "star-comet": `<path d="M-13 8 2-7 5-3l8-1-3 7 4 5-8-1-4 7-3-7z" fill="#f5d06a" stroke="#fff4ba" stroke-width="1.3"/><path d="M-11 9l8-5m-11 1 6-4" stroke="#fff0a5" stroke-width="2" stroke-linecap="round" opacity=".8"/>`,
  "pine-sprig": `<path d="M-12 9 10-10M-7 5l-1-7m4 4 4-7m-1 4 7-2M-3 1l-7-2m11-2 2 7m-5-2 7 1m-12 4 1 6" fill="none" stroke="#4caa65" stroke-width="2" stroke-linecap="round"/><circle cx="-12" cy="9" r="2" fill="#d9b866"/>`,
  "double-bells": `<path d="M-7-7c-4 0-6 3-6 7v3l-2 3h16l-2-3V0c0-4-2-7-6-7zM7-5c-4 0-6 3-6 7v2l-1 2h15l-2-2V2c0-4-2-7-6-7z" fill="url(#gold)" stroke="#fff0b0" stroke-width="1.2"/><path d="M-9-9h4M5-7h4" stroke="#fff0b0" stroke-width="2"/><circle cx="-7" cy="7" r="1.5" fill="#fff0a8"/><circle cx="7" cy="7" r="1.5" fill="#fff0a8"/><path d="M0-11v-3" stroke="#d94745" stroke-width="2"/>`,
  peppermint: `<circle r="10" fill="#fff8e9" stroke="#e64a4b" stroke-width="2"/><path d="M-7-7l14 14m-17-4L4 9m2-18 5 5M-9 5l5 4m3-18 3 3" stroke="#e64a4b" stroke-width="3"/><circle r="2" fill="#fff"/>`,
  "gingerbread-house": `<path d="M-11-2 0-11 11-2v13h-22z" fill="#a96338" stroke="#f5d6a5" stroke-width="1.4"/><path d="M-13-2 0-13 13-2" fill="#fff1d8" stroke="#f4c975" stroke-width="2"/><rect x="-3" y="3" width="6" height="8" rx="2" fill="#6b3829"/><rect x="-8" y="0" width="4" height="4" fill="#9ee8f5" stroke="#fff"/><rect x="4" y="0" width="4" height="4" fill="#9ee8f5" stroke="#fff"/><circle cx="-6" cy="-4" r="1" fill="#e54b44"/><circle cx="6" cy="-4" r="1" fill="#e54b44"/>`,
  "ice-crystal": `<path d="M0-13 3-5 10-10 7-2 14 0 7 3 10 10 3 6 0 14-3 6-10 10-7 3-14 0-7-2-10-10-3-5z" fill="#9be7f5" stroke="#e8ffff" stroke-width="1.5"/><path d="M0-8v16M-8-4l16 8m-16 0 16-8" stroke="#fff" stroke-width="1.2" opacity=".85"/>`,
  "striped-ball": `<path d="M-3-10v-4h6v4" fill="#e1c66c"/><circle cy="1" r="10" fill="#da4b51" stroke="#ffe0a2" stroke-width="1.2"/><path d="M-8-5q8 5 16 0M-9 2q9 5 18 0M-7 8q7 4 14 0" fill="none" stroke="#fff1cf" stroke-width="2"/><ellipse cx="-3" cy="-2.5" rx="2" ry="3" fill="#fff" opacity=".55"/>`,
  wreath: `<circle r="9" fill="none" stroke="#287d47" stroke-width="5"/><path d="M-7-5q-7-2-5-7 8 0 8 6m8 11q7 2 5 7-8 0-8-6M6-6q2-7 9-5 0 8-6 8M-6 6q-2 7-9 5 0-8 6-8" fill="#3ba45b" stroke="#8bd28c" stroke-width="1"/><circle cx="-4" cy="-7" r="2" fill="#e94a42"/><circle cx="7" cy="3" r="2" fill="#e94a42"/><circle cx="-7" cy="5" r="2" fill="#f6ce63"/>`,
  "snow-angel": `<path d="M0-2Q-13-15-13-5q0 5 9 8l-5 8h18L4 3q9-3 9-8Q13-15 0-2z" fill="#eefaff" stroke="#a9d9f3" stroke-width="1.3"/><circle cy="-6" r="4" fill="#ffe5b6" stroke="#fff3d4"/><path d="M-8 10h16" stroke="#a9d9f3" stroke-width="2"/><path d="M0-14v-2m-5 4-2-2m12 2 2-2" stroke="#f9d56e" stroke-width="1.4"/>`,
  "tiny-train": `<rect x="-11" y="-3" width="16" height="10" rx="2" fill="#d9433d" stroke="#ffd790" stroke-width="1.2"/><rect x="5" y="0" width="7" height="7" rx="1" fill="#3c8f68" stroke="#c7edb5"/><rect x="-6" y="-8" width="5" height="6" fill="#c9433f" stroke="#ffd790"/><circle cx="-6" cy="8" r="2.5" fill="#374151" stroke="#f4d37e"/><circle cx="7" cy="8" r="2.5" fill="#374151" stroke="#f4d37e"/><path d="M-10-10h8m-2-3 2 3-2 3" fill="none" stroke="#dcecf2" stroke-width="1.3"/>`,
  cocoa: `<path d="M-10-5h16v13q0 3-3 3h-10q-3 0-3-3z" fill="#c16b42" stroke="#f7d8a1" stroke-width="1.3"/><path d="M6-2h3q5 0 3 5-1 3-6 3" fill="none" stroke="#f7d8a1" stroke-width="2"/><path d="M-8-3h12" stroke="#5b2c20" stroke-width="3"/><path d="M-4-8q-3-3 0-6m5 6q-3-3 0-6" fill="none" stroke="#e5f7ff" stroke-width="1.3" stroke-linecap="round"/><circle cx="-5" cy="-4" r="1.2" fill="#fff2c4"/>`
};

function ornamentSvg(ornament) {
  const x = Number(ornament.x);
  const y = Number(ornament.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return "";
  const shape = ornamentShapes[ornament.kind] || ornamentShapes["red-ball"];
  return `<g transform="translate(${x} ${y})" filter="url(#shadow)">${shape}</g>`;
}

export async function renderTreePng(ornaments) {
  const svg = Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="720" height="900" viewBox="0 0 360 450">
      <defs>
        <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#193729"/><stop offset="1" stop-color="#0b1813"/></linearGradient>
        <linearGradient id="pine" x1=".2" y1="0" x2=".8" y2="1"><stop stop-color="#368053"/><stop offset=".48" stop-color="#1b5b39"/><stop offset="1" stop-color="#0d3827"/></linearGradient>
        <linearGradient id="branch"><stop stop-color="#83bd75"/><stop offset="1" stop-color="#275a37"/></linearGradient>
        <linearGradient id="trunk"><stop stop-color="#633a20"/><stop offset=".5" stop-color="#a36b37"/><stop offset="1" stop-color="#4f2e1c"/></linearGradient>
        <radialGradient id="red" cx=".28" cy=".2"><stop stop-color="#ffb99f"/><stop offset=".38" stop-color="#e24b43"/><stop offset="1" stop-color="#761b1c"/></radialGradient>
        <radialGradient id="blue" cx=".28" cy=".2"><stop stop-color="#d5f3ff"/><stop offset=".4" stop-color="#4b9ed0"/><stop offset="1" stop-color="#183f68"/></radialGradient>
        <radialGradient id="gold" cx=".28" cy=".2"><stop stop-color="#fff7c0"/><stop offset=".42" stop-color="#ebc755"/><stop offset="1" stop-color="#95611c"/></radialGradient>
        <radialGradient id="silver" cx=".28" cy=".2"><stop stop-color="#fff"/><stop offset=".45" stop-color="#c5d4d7"/><stop offset="1" stop-color="#5a6b70"/></radialGradient>
        <filter id="shadow" x="-.7" y="-.7" width="2.4" height="2.4"><feDropShadow dx="0" dy="2" stdDeviation="1.4" flood-color="#020805" flood-opacity=".65"/></filter>
      </defs>
      <rect width="360" height="450" rx="20" fill="url(#sky)"/>
      <g fill="#e8f4e7" opacity=".55"><circle cx="42" cy="82" r="1.7"/><circle cx="307" cy="70" r="1.3"/><circle cx="80" cy="163" r="1"/><circle cx="284" cy="129" r="1.5"/><circle cx="50" cy="243" r="1"/><circle cx="322" cy="214" r="1.8"/><circle cx="94" cy="45" r="1.2"/></g>
      <ellipse cx="180" cy="388" rx="120" ry="17" fill="#07110d" opacity=".66"/>
      <path d="M163 296h34v83h-34z" fill="url(#trunk)"/>
      <path d="M180 47 137 112h19l-52 65h24l-56 70h34l-57 71h262l-57-71h34l-56-70h24l-52-65h19z" fill="url(#pine)" stroke="#8ab66e" stroke-opacity=".4" stroke-width="2"/>
      <g fill="none" stroke="url(#branch)" stroke-width="5" stroke-linecap="round" opacity=".72"><path d="M142 116q36 28 76 0"/><path d="M113 181q67 42 134 0"/><path d="M83 250q96 53 194 0"/><path d="M61 320q119 54 238 0"/></g>
      <g fill="none" stroke="#d9bf68" stroke-opacity=".85" stroke-width="2"><path d="M143 131q38 34 74 0"/><path d="M116 198q64 46 128 0"/><path d="M86 267q94 56 188 0"/></g>
      <g fill="#ffe89a"><circle cx="145" cy="145" r="3"/><circle cx="180" cy="157" r="3"/><circle cx="215" cy="143" r="3"/><circle cx="122" cy="213" r="3"/><circle cx="165" cy="229" r="3"/><circle cx="207" cy="224" r="3"/><circle cx="242" cy="207" r="3"/><circle cx="96" cy="283" r="3"/><circle cx="142" cy="299" r="3"/><circle cx="187" cy="307" r="3"/><circle cx="233" cy="293" r="3"/><circle cx="267" cy="277" r="3"/></g>
      <path d="M180 20 185 33 199 34 189 42 192 55 180 48 168 55 171 42 161 34 175 33z" fill="#f3ce61" stroke="#fff1a9" stroke-width="2" filter="url(#shadow)"/>
      ${ornaments.map(ornamentSvg).join("")}
    </svg>
  `);
  return sharp(svg).png().toBuffer();
}
