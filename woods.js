// The few animals of the wood: the owl, a fox and a deer, plus eyes in the dark. Server only.
// Products are never drawn as animals; they always appear with their own logo.
const K = '#0b1f19';
const W = '#ffffff';
let count = 0;
const uid = () => `s${(count += 1)}`;

// Shape helpers. Paths can be joined, so one silhouette may hold a head, ears and a body.
const circ = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const oval = (x, y, a, b) => `M${x - a} ${y}a${a} ${b} 0 1 0 ${2 * a} 0a${a} ${b} 0 1 0 ${-2 * a} 0Z`;
const p = (d, fill, more = '') => `<path d="${d}" fill="${fill}"${more}/>`;
const line = (d, stroke, width, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${more}/>`;
const flip = (inner) => `<g transform="matrix(-1 0 0 1 200 0)">${inner}</g>`;
const both = (inner) => inner + flip(inner);
// A filled silhouette with details clipped to it.
const form = (d, fill, inner = '') => {
  if (!inner) return p(d, fill);
  const id = uid();
  return `${p(d, fill)}<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${inner}</g>`;
};
// Light comes from the left, so the right half of every animal sits in shade.
const shade = (x = 100, strength = 0.13) => `<path d="M${x} -40H420V1200H${x}Z" fill="#061a2b" opacity="${strength}"/>`;
const range = (from, to, step) => { const list = []; for (let v = from; v < to; v += step) list.push(v); return list; };
// An eye: iris, then the pupil and glint that scripts turn toward the pointer. data-e is centre and reach.
// Most animals have dark eyes by day; at night the iris (.b) lights up in CSS.
const eye = (x, y, r, { ball = '#14100c', pupil = K, size = 0.6, slit = false } = {}) => {
  const inner = r * size;
  return `<g class="eye"><path class="b" d="${circ(x, y, r)}" fill="${ball}"/><g class="pu" data-e="${x},${y},${(r - inner).toFixed(1)}">${slit ? p(oval(x, y, inner * 0.45, r * 0.8), pupil) : p(circ(x, y, inner), pupil)}${p(circ(x + inner * 0.36, y - inner * 0.36, Math.max(1.4, inner * 0.32)), W)}</g></g>`;
};

// Rows of pointed or round feathers, scales or fur.
const rows = (from, to, step, width, colors, round) => range(from, to, step).map((y, i) => {
  const color = colors[i % colors.length];
  const shift = i % 2 ? width / 2 : 0;
  return range(-width + shift, 230, width).map((x) => p(round
    ? `M${x} ${y}h${width}v${step * 0.7}a${width / 2} ${width / 2} 0 0 1 ${-width} 0Z`
    : `M${x} ${y}h${width}v${step * 0.55}l${-width / 2} ${step * 0.95}l${-width / 2} ${-step * 0.95}Z`, color)).join('');
}).reverse().join('');

const DRAW = {
  barnowl: (h) => form(`M26 92C26 40 60 20 100 20C140 20 174 40 174 92C174 122 164 134 172 168L180 ${h}H20L28 168C36 134 26 122 26 92Z`, '#e09a46',
    rows(150, h + 20, 24, 34, ['#e09a46', '#c97f32'], true) + p(oval(100, 250, 50, 92), '#ffefcf') + range(178, h, 20).map((y, i) => range(66 + (i % 2) * 11, 140, 22).map((x) => p(circ(x, y, 2.8), '#a55c25')).join('')).join('') + shade())
    + form('M100 50C84 22 36 30 36 82C36 122 76 142 100 160C124 142 164 122 164 82C164 30 116 22 100 50Z', '#9a5423', '')
    + form('M100 58C86 32 44 38 44 82C44 118 80 134 100 150C120 134 156 118 156 82C156 38 114 32 100 58Z', '#fff5e2', shade(100, 0.1))
    + eye(73, 86, 17, { ball: '#3a2114', pupil: '#120a06', size: 0.62 }) + eye(127, 86, 17, { ball: '#3a2114', pupil: '#120a06', size: 0.62 })
    + p('M100 88L110 110L100 128L90 110Z', '#ffae72') + p('M100 88L110 110L100 128Z', '#e88745'),
  fox: (h) => form(`M36 ${h}C30 196 46 160 70 144H130C154 160 170 196 164 ${h}Z`, '#ee6f2a', p(`M66 144C74 200 88 230 100 250C112 230 126 200 134 144Z`, '#fff6e8') + shade())
    + both(p('M34 86C22 50 24 20 32 2C56 12 78 34 86 56Z', '#ee6f2a') + p('M28 32C27 20 29 10 32 2C44 7 54 14 63 23Z', '#2a1a14') + p('M42 70C36 50 36 34 40 24C54 32 66 44 72 58Z', '#ffd9b8'))
    + form('M26 90C44 56 72 46 100 46C128 46 156 56 174 90C160 124 124 148 100 170C76 148 40 124 26 90Z', '#ee6f2a', p('M26 90C54 92 82 108 100 158C118 108 146 92 174 90V180H26Z', '#fff6e8') + shade())
    + p('M88 150C88 142 112 142 112 150C112 160 104 166 100 168C96 166 88 160 88 150Z', K) + eye(68, 97, 11, { ball: '#f7b53a', size: 0.6 }) + eye(132, 97, 11, { ball: '#f7b53a', size: 0.6 }),
  deer: (h) => line('M80 46C70 20 48 24 40 2M66 24C56 26 48 20 46 28M120 46C130 20 152 24 160 2M134 24C144 26 152 20 154 28', '#8a5a34', 8) + p('M58 70C30 52 10 58 4 72C20 92 44 92 60 86Z', '#c17a42') + p('M142 70C170 52 190 58 196 72C180 92 156 92 140 86Z', '#a4632f') + p('M52 74C36 66 24 66 16 73C28 82 42 84 54 82Z M148 74C164 66 176 66 184 73C172 82 158 84 146 82Z', '#ffd9b8')
    + form(`M46 ${h}C40 200 58 160 76 132H124C142 160 160 200 154 ${h}Z`, '#d08a50', p(`${circ(66, 210, 5)}${circ(80, 190, 5)}${circ(134, 210, 5)}${circ(122, 188, 5)}${circ(74, 232, 5)}${circ(128, 234, 5)}`, '#fff0d8') + p(oval(100, 226, 20, 56), '#fff0d8') + shade())
    + form('M58 72C60 50 78 42 100 42C122 42 140 50 142 72C146 96 128 112 124 132C120 150 112 156 100 156C88 156 80 150 76 132C72 112 54 96 58 72Z', '#d08a50', p('M76 116C84 108 116 108 124 116V160H76Z', '#fff0d8') + shade()) + eye(72, 86, 10.5) + eye(128, 86, 10.5) + p(oval(100, 134, 13, 10), K),
};

// Bodies extend to any height, so an animal can always stand behind something.
const draw = (animal, height = 300) => `<svg class="cr" viewBox="0 0 200 ${height}" aria-hidden="true" focusable="false">${DRAW[animal](height)}</svg>`;

// A pair of eyes in the dark.
const GLOW = ['#ffd23d', '#d6f07a', '#ffb454', '#fff3c4', '#a9e6d8', '#ffd23d', '#ffb454'];
const lurking = (n) => `<svg class="lurk" viewBox="0 0 80 40" aria-hidden="true" focusable="false">${[22, 58].map((x) => eye(x, 20, 11 + (n % 3) * 1.5, { ball: GLOW[n % GLOW.length], size: 0.52 })).join('')}</svg>`;

// The name: the double o is a pair of watchful eyes.
const watcher = '<svg viewBox="0 0 20 20" focusable="false"><circle cx="10" cy="10" r="10" fill="currentColor"/><circle cx="10" cy="10" r="7.6" fill="#ffd23d"/><g class="pu" data-e="10,10,3"><circle cx="10" cy="10" r="4" fill="#0b1f19"/><circle cx="11.4" cy="8.6" r="1.3" fill="#fff"/></g></svg>';
const wordmark = () => `<span class="wm" aria-hidden="true">Plain T${watcher}${watcher}l Reviews</span>`;

module.exports = { draw, lurking, wordmark };
