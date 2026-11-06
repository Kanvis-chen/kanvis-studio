// Kanvis Video Copyright (c) 2026 Kanvis Chen MIT License - https://opensource.org/licenses/MIT
import { getMotionCatalogItem } from "./motion-protocol.js";

const esc = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
const hash = (value: string) => [...value].reduce((total, char) => (total * 33 + char.charCodeAt(0)) >>> 0, 5381);
const n = (value: unknown, fallback: number) => Number.isFinite(Number(value)) ? Number(value) : fallback;

export type MotionSvgInput = { componentId: string; props?: Record<string, unknown>; frame?: number; width?: number; height?: number };

/** Frame-deterministic, dependency-free renderer shared by editor preview and final HTML export. */
export function renderMotionComponentSvg(input: MotionSvgInput): string {
  const item = getMotionCatalogItem(input.componentId);
  const props = { ...(item?.defaultProps ?? {}), ...(input.props ?? {}) };
  const width = Math.max(160, n(input.width, 760));
  const height = Math.max(90, n(input.height, 360));
  const frame = Math.max(0, n(input.frame, 0));
  const seed = hash(input.componentId);
  const accent = esc(props.accentColor ?? `hsl(${seed % 360} 82% 62%)`);
  const secondary = `hsl(${(seed + 84) % 360} 78% 62%)`;
  const title = esc(props.title ?? item?.name ?? input.componentId);
  const subtitle = esc(props.subtitle ?? item?.description ?? "");
  const value = esc(props.value ?? "87%");
  const items = [props.item1, props.item2, props.item3].map((entry, index) => esc(entry ?? `要点${index + 1}`));
  const category = item?.category ?? "text";
  const progress = Math.max(.06, Math.min(1, frame / 28));
  const pulse = .82 + Math.sin((frame + seed % 17) / 8) * .12;
  const common = `<defs><linearGradient id="g${seed}" x1="0" x2="1"><stop stop-color="${accent}"/><stop offset="1" stop-color="${secondary}"/></linearGradient><filter id="glow${seed}"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><rect width="100%" height="100%" rx="24" fill="#07101d" fill-opacity="${Math.max(0, Math.min(1, n(props.backgroundOpacity, .82)))}"/><rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="23" fill="none" stroke="${accent}" stroke-opacity=".28"/>`;
  let body = "";
  if (category === "metric") {
    const bars = Array.from({ length: 12 }, (_, index) => `<rect x="${42 + index * ((width - 84) / 12)}" y="${height - 42 - ((seed >> index % 8) % 70 + 22) * progress}" width="${Math.max(4, (width - 110) / 17)}" height="${((seed >> index % 8) % 70 + 22) * progress}" rx="4" fill="url(#g${seed})" opacity="${.38 + index / 24}"/>`).join("");
    body = `<text x="42" y="54" fill="${accent}" font-size="17" font-weight="800" letter-spacing="3">${title}</text><text x="42" y="${height * .5}" fill="#fff" font-size="${Math.min(88, height * .25)}" font-weight="900">${value}</text><text x="42" y="${height * .63}" fill="#b9c9d8" font-size="17">${subtitle}</text>${bars}`;
  } else if (category === "chart") {
    const points = Array.from({ length: 7 }, (_, index) => `${42 + index * ((width - 84) / 6)},${height - 48 - (((seed >> index) % 55) + 18) * progress * (height / 150)}`).join(" ");
    body = `<text x="42" y="52" fill="#fff" font-size="30" font-weight="850">${title}</text><text x="${width - 42}" y="52" text-anchor="end" fill="${accent}" font-size="24" font-weight="800">${value}</text><polyline points="${points}" fill="none" stroke="url(#g${seed})" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" filter="url(#glow${seed})"/><path d="M42 ${height - 36}H${width - 42}" stroke="${accent}" stroke-opacity=".2"/>`;
  } else if (category === "structure") {
    body = `<text x="42" y="52" fill="${accent}" font-size="16" font-weight="800" letter-spacing="3">${title}</text>${items.map((text, index) => { const boxWidth = (width - 120) / 3; const x = 34 + index * (boxWidth + 26); return `<g transform="translate(${x} ${height * .34}) scale(${Math.min(1, progress * 1.5 - index * .12)})"><rect width="${boxWidth}" height="${height * .42}" rx="18" fill="${index === 1 ? secondary : accent}" fill-opacity=".13" stroke="${index === 1 ? secondary : accent}" stroke-opacity=".55"/><circle cx="28" cy="30" r="16" fill="${accent}"/><text x="28" y="36" text-anchor="middle" fill="#07101d" font-size="16" font-weight="900">${index + 1}</text><text x="${boxWidth / 2}" y="${height * .25}" text-anchor="middle" fill="#fff" font-size="17" font-weight="750">${text}</text></g>${index < 2 ? `<path d="M${x + boxWidth + 4} ${height * .55}h18" stroke="${accent}" stroke-width="3"/>` : ""}`; }).join("")}`;
  } else if (category === "media") {
    body = `<rect x="30" y="28" width="${width - 60}" height="${height - 86}" rx="18" fill="url(#g${seed})" fill-opacity=".12" stroke="${accent}" stroke-opacity=".5"/><path d="M30 ${28 + ((frame * 3 + seed) % Math.max(1, height - 90))}H${width - 30}" stroke="${accent}" stroke-width="2" filter="url(#glow${seed})"/><circle cx="${width * .66}" cy="${height * .42}" r="${Math.min(width, height) * .16 * pulse}" fill="none" stroke="${accent}" stroke-width="4"/><text x="50" y="${height - 28}" fill="#fff" font-size="22" font-weight="800">${title}</text><text x="${width - 50}" y="${height - 28}" text-anchor="end" fill="${accent}" font-size="15">${subtitle}</text>`;
  } else if (category === "interface") {
    body = `<circle cx="28" cy="28" r="5" fill="#ff5f57"/><circle cx="46" cy="28" r="5" fill="#febc2e"/><circle cx="64" cy="28" r="5" fill="#28c840"/><path d="M0 48H${width}" stroke="${accent}" stroke-opacity=".22"/><text x="86" y="34" fill="#cbd8e5" font-size="14">${title}</text>${items.map((text, index) => `<text x="42" y="${92 + index * 54}" fill="${index === 0 ? accent : index === 1 ? secondary : "#8ef0b0"}" font-family="monospace" font-size="19"><tspan fill="#617283">0${index + 1}</tspan>  ${text}${index === 2 ? `<tspan opacity="${pulse}">▋</tspan>` : ""}</text>`).join("")}`;
  } else if (category === "spatial") {
    const size = Math.min(width, height) * .5 * pulse;
    body = `<path d="${Array.from({ length: 10 }, (_, i) => `M${i * width / 9} 0V${height}M0 ${i * height / 9}H${width}`).join("")}" stroke="${accent}" stroke-opacity=".08"/><rect x="${(width - size) / 2}" y="${(height - size) / 2}" width="${size}" height="${size}" rx="${seed % 2 ? size / 2 : 22}" fill="none" stroke="${accent}" stroke-width="3" filter="url(#glow${seed})"/><circle cx="${width / 2}" cy="${height / 2}" r="8" fill="${accent}"/><text x="34" y="44" fill="#fff" font-size="23" font-weight="850">${title}</text><text x="${width - 34}" y="${height - 28}" text-anchor="end" fill="${accent}" font-size="24" font-weight="850">${value}</text>`;
  } else if (category === "brand") {
    const wipe = Math.min(width, width * progress);
    body = `<rect width="${wipe}" height="100%" fill="url(#g${seed})" opacity=".08"/><g transform="translate(${width / 2} ${height / 2}) scale(${pulse})"><text y="-8" text-anchor="middle" fill="#fff" font-size="${Math.min(60, height * .18)}" font-weight="900">${title}</text><text y="34" text-anchor="middle" fill="${accent}" font-size="17" letter-spacing="4">${subtitle}</text><path d="M-80 54H80" stroke="url(#g${seed})" stroke-width="5"/></g>`;
  } else {
    const offset = (1 - progress) * 42;
    body = `<g transform="translate(42 ${height * .36 + offset})" opacity="${progress}"><text fill="${accent}" font-size="16" font-weight="800" letter-spacing="4">${subtitle}</text><rect y="18" width="${110 * progress}" height="5" rx="3" fill="url(#g${seed})"/><text y="${Math.min(94, height * .3)}" fill="#fff" font-size="${Math.min(60, height * .2)}" font-weight="900">${input.componentId === "QuestionCard" ? "Q. " : ""}${title}</text>${input.componentId === "BulletStack" ? items.map((text, index) => `<text y="${135 + index * 30}" fill="#c8d6e3" font-size="18"><tspan fill="${accent}">0${index + 1}</tspan>  ${text}</text>`).join("") : ""}</g>`;
  }
  return `<svg data-kanvis-motion="${esc(input.componentId)}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="${title}" style="width:100%;height:100%;display:block">${common}${body}</svg>`;
}

