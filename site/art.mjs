// Stitched pictures for the page headers. Each is 50 stitches wide, drawn once at build time as plain SVG.
const COLS = 50;
const glyph = (rows, x0) => (x, y) => (rows[y]?.[x - x0] === "#" ? "w" : rows[y]?.[x - x0] === "+" ? "g" : rows[y]?.[x - x0] === "-" ? "r" : "");
const any = (...fs) => (x, y) => fs.reduce((a, f) => a || f(x, y), "");
const bit = (sha, i) => (parseInt(sha[i % 40], 16) >> (i % 4)) & 1;

export function art(pick, label, rows = 12) {
  const paths = {};
  for (let y = 0; y < rows; y++) for (let x = 0; x < COLS; x++) {
    const c = pick(x, y) || "f";
    paths[c] = (paths[c] ?? "") + `M${x * 9 + (y % 2 ? 5 : 2)} ${y * 11 + 5}h4`;
  }
  return `<svg class="art" viewBox="0 0 455 ${rows * 11}" role="img" aria-label="${label}">${Object.entries(paths).map(([c, d]) => `<path class="${c}" d="${d}"/>`).join("")}</svg>`;
}

const Q = ["", "  ######", " ##    ##", "       ##", "      ##", "    ###", "    ##", "", "    ##", "    ##"];
const SHIELD = ["       ##", "   ##########", " ##############", " ##############", " ##########++##", " #########++###", " ##++####++####", "  ##++##++####", "   ##++++####", "    ##++####", "      ####", "       ##"];
const FILE = ["", " ###########", " ##        ###", " ##  ###   ####", " ##          ##", " ##  ######  ##", " ##          ##", " ##  ++++++  ##", " ##          ##", " ##############", " ##############"];
const FOUR = ["", "##    ##", "##    ##", "##    ##", "##    ##", "########", "########", "      ##", "      ##", "      ##"];
const ZERO = ["", " ######", "##    ##", "##    ##", "##    --", "##    ", "##    --", "##    ##", "##    ##", " ######"];
const LINES = [0, 22, 30, 38, 26, 34, 18, 30, 24, 12, 0, 0];

export const steps = art((x, y) => { const k = Math.floor(x / 10); return x % 10 < 9 && (y === 1 + k * 2 || y === 2 + k * 2) ? (k === 4 ? "g" : "w") : ""; }, "Five steps, the last one in green");
export const verdicts = (exits) => art((x, y) => { const k = Math.floor((x - 1) / 8); return y > 1 && y < 10 && k >= 0 && k < exits.length && (x - 1) % 8 < 6 ? (exits[k] ? "r" : "g") : ""; }, "Six changes: one blocked in red, five passed in green");
export const threads = (fixes) => art((x, y) => (bit(fixes[y % fixes.length].sha, x) ? "w" : ""), "Twelve recent bug fixes, one per row, stitched from their commit IDs");
export const replay = (changes) => art((x, y) => { const c = changes[y * COLS + x]; return !c ? "" : c.wrong ? "r" : c.blocked ? "g" : "n"; }, `${changes.length} stitches, one for each change. Blocked changes are coloured.`, Math.ceil(changes.length / COLS)).replace("art", "art results");
export const file = art(glyph(FILE, 32), "A single file");
export const removed = art((x, y) => (x > 3 && x < 4 + LINES[y] ? (y === 5 ? "r" : "w") : ""), "Lines of code with one line pulled out in red");
export const shield = art(glyph(SHIELD, 32), "A shield");
export const ways = art((x, y) => { const k = Math.floor(y / 2); return y % 2 === 0 && k < 5 && x > 3 + k * 3 && x < 46 ? (k === 4 ? "g" : "w") : ""; }, "Five ways side by side");
export const timeline = art((x, y) => (x === 6 ? "w" : [1, 5, 9].includes(y) && x > 4 && x < 9 ? "g" : [1, 2, 5, 6, 9].includes(y) && x > 11 && x < 36 - (y % 3) * 6 ? "w" : ""), "Entries along a line");
export const questions = art(any(glyph(Q, 10), glyph(Q, 24), glyph(Q, 38)), "Three question marks");
export const patch = art((x, y) => (x > 24 && x < 43 && y > 1 && y < 10 ? (x === 25 || x === 42 || y === 2 || y === 9 ? "g" : "w") : ""), "A mended patch on plain cloth");
export const lost = art(any(glyph(FOUR, 8), glyph(ZERO, 21), glyph(FOUR, 34)), "The number 404 with a gap in the thread");
