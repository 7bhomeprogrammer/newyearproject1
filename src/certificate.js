import sharp from "sharp";

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function renderCertificate(name, { preview = false, role = "participant" } = {}) {
  const safeName = escapeXml(String(name).trim().slice(0, 120));
  if (!safeName) throw new TypeError("Certificate recipient name is required");
  if (role !== "participant" && role !== "organizer") throw new TypeError("Unsupported certificate role");

  const nameSize = safeName.length > 35 ? 56 : safeName.length > 22 ? 68 : 82;
  const recipientTitle = role === "organizer" ? "Уважаемый организатор, этот сертификат вручается" : "Дорогой участник, этот сертификат вручается";
  const awardReason = role === "organizer"
    ? "за организацию новогодней игры и создание праздничного настроения"
    : "за участие в новогодней игре и создание праздничного настроения";
  const previewMark = preview
    ? `<g transform="rotate(-12 1010 118)"><rect x="858" y="91" width="300" height="58" rx="8" fill="#6d2330" stroke="#f1c96b" stroke-width="2"/><text x="1008" y="130" text-anchor="middle" fill="#fff1c4" font-family="Arial,sans-serif" font-size="24" font-weight="700" letter-spacing="3">ПРЕДПРОСМОТР</text></g>`
    : "";
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="840" viewBox="0 0 1200 840">
      <defs>
        <linearGradient id="paper" x1="0" y1="0" x2="1" y2="1">
          <stop stop-color="#12382f"/><stop offset=".48" stop-color="#0b2824"/><stop offset="1" stop-color="#173d32"/>
        </linearGradient>
        <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
          <stop stop-color="#fff0b0"/><stop offset=".34" stop-color="#c9943b"/><stop offset=".66" stop-color="#f2d47e"/><stop offset="1" stop-color="#946523"/>
        </linearGradient>
        <radialGradient id="glow"><stop stop-color="#d7a94f" stop-opacity=".24"/><stop offset="1" stop-color="#d7a94f" stop-opacity="0"/></radialGradient>
        <pattern id="stars" width="76" height="76" patternUnits="userSpaceOnUse">
          <circle cx="12" cy="18" r="1.5" fill="#f3e4b7" opacity=".48"/>
          <circle cx="55" cy="53" r="1" fill="#f3e4b7" opacity=".35"/>
          <path d="M37 9v8m-4-4h8" stroke="#f3e4b7" stroke-width="1" opacity=".35"/>
        </pattern>
        <filter id="soft-shadow" x="-.2" y="-.2" width="1.4" height="1.5">
          <feDropShadow dx="0" dy="5" stdDeviation="7" flood-color="#020c09" flood-opacity=".55"/>
        </filter>
      </defs>
      <rect width="1200" height="840" fill="url(#paper)"/>
      <rect width="1200" height="840" fill="url(#stars)"/>
      <ellipse cx="600" cy="365" rx="520" ry="370" fill="url(#glow)"/>
      <rect x="25" y="25" width="1150" height="790" rx="34" fill="none" stroke="url(#gold)" stroke-width="8"/>
      <rect x="44" y="44" width="1112" height="752" rx="24" fill="none" stroke="#f4dfa0" stroke-opacity=".48" stroke-width="1.5"/>
      <path d="M70 160V70h90M1040 70h90v90M70 680v90h90M1040 770h90v-90" fill="none" stroke="url(#gold)" stroke-width="4" stroke-linecap="round"/>
      <g fill="#f1d27b" opacity=".9" font-family="Georgia,serif" text-anchor="middle">
        <text x="600" y="102" font-size="27" letter-spacing="7">НОВОГОДНЕЕ ПРАЗДНИЧНОЕ ПОЗДРАВЛЕНИЕ</text>
      </g>
      <path d="M420 128h360" stroke="url(#gold)" stroke-width="2"/>
      <g transform="translate(600 188)" filter="url(#soft-shadow)">
        <path d="M0-37 9-12 35-12 14 4 22 30 0 15-22 30-14 4-35-12-9-12Z" fill="url(#gold)" stroke="#fff0b0" stroke-width="2"/>
        <circle r="6" fill="#fff5ce"/>
      </g>
      <text x="600" y="280" text-anchor="middle" fill="#fff4d1" font-family="Georgia,serif" font-size="64" letter-spacing="6">С НОВЫМ ГОДОМ!</text>
      <text x="600" y="333" text-anchor="middle" fill="#d8c28c" font-family="Arial,sans-serif" font-size="23" letter-spacing="5">2027</text>
      <path d="M420 365h360" stroke="url(#gold)" stroke-width="2"/>
      <text x="600" y="418" text-anchor="middle" fill="#c8d8c8" font-family="Georgia,serif" font-size="25">${recipientTitle}</text>
      <text x="600" y="525" text-anchor="middle" fill="url(#gold)" font-family="Georgia,serif" font-size="${nameSize}" font-weight="700" filter="url(#soft-shadow)">${safeName}</text>
      <path d="M250 555h700" stroke="#d7b967" stroke-opacity=".68" stroke-width="2"/>
      <text x="600" y="605" text-anchor="middle" fill="#f0ead4" font-family="Georgia,serif" font-size="24">${awardReason}</text>
      <text x="600" y="650" text-anchor="middle" fill="#c9d8c8" font-family="Georgia,serif" font-size="21">Пусть 2027 год принесёт радость, удачу и исполнение желаний!</text>
      <g transform="translate(600 725)">
        <circle r="39" fill="#123329" stroke="url(#gold)" stroke-width="4"/>
        <circle r="30" fill="none" stroke="#f3d37e" stroke-opacity=".65" stroke-width="1.5"/>
        <text y="7" text-anchor="middle" fill="#f6df9e" font-family="Georgia,serif" font-size="21" font-weight="700">2027</text>
      </g>
      <text x="600" y="786" text-anchor="middle" fill="#d4c394" font-family="Arial,sans-serif" font-size="16" letter-spacing="3">С ТЕПЛОМ И ПОЗДРАВЛЕНИЯМИ</text>
      ${previewMark}
    </svg>`;

  return sharp(Buffer.from(svg)).png().toBuffer();
}
