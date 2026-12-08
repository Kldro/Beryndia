/* Beryndia's training courtyard. Geometry, materials, and lighting are procedural. */

const TAU = Math.PI * 2;
const NEAR = .055;
const FAR = 96;
const FOV_SCALE = 1 / Math.tan(62 * Math.PI / 360);
const SUN = [-.44, .79, -.42];
const AMBER = '#f4c174';
const FOG = '#837b77';
const SHADE = '#1b1b27';
const colors = new Map();
const weaponMeshes = new WeakMap();
let courtyardMesh;
let targetMesh;

const boxFaces = [
  [0, 1, 2, 3, [0, -1, 0]], [4, 7, 6, 5, [0, 1, 0]],
  [0, 4, 5, 1, [0, 0, -1]], [3, 2, 6, 7, [0, 0, 1]],
  [0, 3, 7, 4, [-1, 0, 0]], [1, 5, 6, 2, [1, 0, 0]],
];

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function rgb(value) {
  if (Array.isArray(value)) return value;
  const hex = /^#[\da-f]{6}$/i.test(value) ? value : AMBER;
  if (!colors.has(hex)) {
    colors.set(hex, [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16) / 255));
  }
  return colors.get(hex);
}

function mix(left, right, weight) {
  const from = rgb(left);
  const to = rgb(right);
  return from.map((channel, index) => channel + (to[index] - channel) * weight);
}

function lit(color, normal) {
  const sun = Math.max(0, normal[0] * SUN[0] + normal[1] * SUN[1] + normal[2] * SUN[2]);
  const face = .66 + sun * .36;
  return rgb(color).map((channel, index) => Math.min(1, channel * face + (.034 + (index === 2 ? .018 : 0)) * (1 - sun)));
}

function vertex(mesh, point, color, alpha) {
  mesh.push(point[0], point[1], point[2], color[0], color[1], color[2], alpha);
}

function triangle(mesh, a, b, c, color, alpha = 1) {
  const tint = rgb(color);
  vertex(mesh, a, tint, alpha);
  vertex(mesh, b, tint, alpha);
  vertex(mesh, c, tint, alpha);
}

function quad(mesh, a, b, c, d, color, alpha = 1) {
  triangle(mesh, a, b, c, color, alpha);
  triangle(mesh, a, c, d, color, alpha);
}

function box(mesh, x0, y0, z0, x1, y1, z1, color, alpha = 1, emissive = false, hiddenFaces = 0) {
  const points = [
    [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
    [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1],
  ];
  for (const [index, [a, b, c, d, normal]] of boxFaces.entries()) {
    if (hiddenFaces & (1 << index)) continue;
    quad(mesh, points[a], points[b], points[c], points[d], emissive ? color : lit(color, normal), alpha);
  }
}

function flatRing(mesh, x, y, z, outer, inner, color, alpha = 1, segments = 40) {
  const point = (angle, radius) => [x + Math.cos(angle) * radius, y, z + Math.sin(angle) * radius];
  for (let segment = 0; segment < segments; segment++) {
    const a = segment / segments * TAU;
    const b = (segment + 1) / segments * TAU;
    quad(mesh, point(a, inner), point(a, outer), point(b, outer), point(b, inner), color, alpha);
  }
}

function column(mesh, x, z, y0, y1, lower, upper, color, sides = 8) {
  for (let index = 0; index < sides; index++) {
    const a = (index + .5) / sides * TAU;
    const b = (index + 1.5) / sides * TAU;
    const middle = (a + b) / 2;
    const lowerA = [x + Math.cos(a) * lower, y0, z + Math.sin(a) * lower];
    const lowerB = [x + Math.cos(b) * lower, y0, z + Math.sin(b) * lower];
    const upperA = [x + Math.cos(a) * upper, y1, z + Math.sin(a) * upper];
    const upperB = [x + Math.cos(b) * upper, y1, z + Math.sin(b) * upper];
    quad(mesh, lowerA, lowerB, upperB, upperA, lit(color, [Math.cos(middle), .08, Math.sin(middle)]));
    triangle(mesh, upperA, upperB, [x, y1, z], lit(color, [0, 1, 0]));
  }
}

function signDisc(mesh, x, y, z, radius, color, sides = 16) {
  for (let side = 0; side < sides; side++) {
    const a = side * TAU / sides;
    const b = (side + 1) * TAU / sides;
    triangle(mesh, [x, y, z], [x + radius * Math.cos(a), y + radius * Math.sin(a), z],
      [x + radius * Math.cos(b), y + radius * Math.sin(b), z], color);
  }
}

function seed(a, b) {
  const hash = Math.imul(a + 17, 741103597) ^ Math.imul(b + 19, 1597334677);
  const spread = Math.imul(hash ^ (hash >>> 13), 19349663) >>> 0;
  return spread / 4294967295;
}

function courtyardFloor(mesh) {
  const clay = '#998673';
  const joint = '#514842';
  box(mesh, -44, -.25, -43, 44, -.07, 49, '#4e584e');
  box(mesh, -12.2, -.08, -6.2, 12.2, -.028, 22.1, joint);
  for (let row = 0; row < 20; row++) {
    for (let col = 0; col < 16; col++) {
      const x = -12 + col * 1.5;
      const z = -6 + row * 1.4;
      const edge = col < 2 || col > 13 || row < 1 || row > 17;
      const shadeA = edge ? '#9f9984' : '#c6b39a';
      const shadeB = edge ? '#566264' : '#807063';
      const stone = mix(edge ? shadeB : clay, shadeA, .12 + seed(col, row) * .46);
      box(mesh, x + .021, -.065, z + .021, x + 1.479, 0, z + 1.379, stone);
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 9.3;
    box(mesh, x - .063, 0, -5.98, x + .063, .013, 21.98, '#b19d78');
    box(mesh, x + side * .18 - .028, 0, -5.98, x + side * .18 + .028, .011, 21.98, '#584f45');
  }
  const ink = '#635c57';
  const brass = '#d2ae6b';
  for (const [outer, inner, color, segments] of [[3.12, 3.02, brass, 48], [2.91, 2.875, ink, 48], [1.85, 1.805, brass, 40]]) {
    flatRing(mesh, 0, .006, 3.1, outer, inner, color, 1, segments);
  }
  for (let notch = 0; notch < 12; notch++) {
    const angle = notch / 12 * TAU;
    const point = (radius, offset = 0) => [Math.cos(angle + offset) * radius, .009, 3.1 + Math.sin(angle + offset) * radius];
    const cardinal = notch % 3 === 0;
    triangle(mesh, point(2.06), point(2.86, -.019), point(2.86, .019), cardinal ? '#b3a17c' : '#82745e');
    if (cardinal) triangle(mesh, point(2.3), point(1.87, -.055), point(1.87, .055), '#877361');
  }
}

function stoneCoping(mesh, x, z, width, depth, y, stone = '#9e836b') {
  box(mesh, x - width / 2, y, z - depth / 2, x + width / 2, y + .15, z + depth / 2, stone);
  box(mesh, x - width / 2 + .055, y + .15, z - depth / 2 + .058,
    x + width / 2 - .055, y + .25, z + depth / 2 - .058, mix(stone, '#ccb48d', .25));
}

function sideWall(mesh, side) {
  const x = side * 12.48;
  const baseY = 2.46;
  box(mesh, x - .5, -.1, -6.5, x + .5, .35, 22.5, '#625449');
  box(mesh, x - .38, .26, -6.48, x + .38, baseY, 22.48, '#635248');
  for (let row = 0; row < 5; row++) {
    const y = .33 + .416 * row;
    for (let unit = 0; unit < 21; unit++) {
      const z = -6.45 + unit * 1.43 - (row % 2 ? .715 : 0);
      const from = Math.max(-6.4, z + .018);
      const to = Math.min(22.4, z + 1.41);
      if (from >= to) continue;
      const color = mix('#93745e', '#b0987b', seed(side * unit, row) * .68);
      box(mesh, x - .433, y, from, x + .433, y + .393, to, color);
    }
  }
  box(mesh, x - .57, 2.36, -6.5, x + .57, 2.54, 22.5, '#ad9273');
  for (let post = 0; post <= 7; post++) {
    const z = -5.95 + post * 4;
    box(mesh, x - .65, -.1, z - .36, x + .65, 3.29, z + .36, '#8b715e');
    box(mesh, x - .74, .05, z - .45, x + .74, .26, z + .45, '#aa8868');
    stoneCoping(mesh, x, z, 1.48, 1.06, 3.21);
    if (post < 7) {
      for (const offset of [1.15, 2.8]) {
        box(mesh, x - .39, 2.46, z + offset - .38, x + .39, 2.94, z + offset + .38, '#967d67');
      }
    }
  }
}

function tower(mesh, x, z) {
  box(mesh, x - 2.3, -.1, z - 1.83, x + 2.3, 6.92, z + 1.83, '#7d6558');
  box(mesh, x - 2.44, .06, z - 1.96, x + 2.44, .37, z + 1.96, '#ac8a6e');
  for (let row = 0; row < 13; row++) {
    const y = .39 + row * .493;
    const offset = row % 2 ? .49 : 0;
    for (let index = 0; index < 5; index++) {
      const x0 = Math.max(x - 2.26, x - 2.25 + index * 1.05 - offset + .02);
      const x1 = Math.min(x + 2.26, x - 2.25 + index * 1.05 - offset + 1.03);
      const stone = mix('#956f59', '#cab297', seed(row, Math.round(x) + index) * .39);
      box(mesh, x0, y, z - 1.9, x1, y + .466, z - 1.80, stone);
    }
  }
  box(mesh, x - 2.36, 4.94, z - 1.95, x + 2.36, 5.12, z + 1.95, '#b28f73');
  box(mesh, x - .28, 5.4, z - 1.93, x + .28, 6.47, z - 1.89, '#302c2e');
  box(mesh, x - .40, 5.33, z - 1.99, x + .40, 5.43, z - 1.88, '#a2836a');
  box(mesh, x - 2.43, 6.87, z - 1.97, x + 2.43, 7.1, z + 1.97, '#514a48');
  for (let course = 0; course < 6; course++) {
    const width = 2.62 - .32 * course;
    const depth = 2.12 - .265 * course;
    const y = 7.1 + .23 * course;
    const slate = mix('#35474e', '#6c797a', .18 + .12 * (course % 2));
    box(mesh, x - width, y, z - depth, x + width, y + .25, z + depth, slate);
  }
  column(mesh, x, z, 8.48, 8.84, .23, .065, '#b99360', 6);
}

function arch(mesh) {
  const z = 21.6;
  box(mesh, -6.6, 0, z, -2.38, 4.92, z + 1.2, '#866b59');
  box(mesh, 2.38, 0, z, 6.6, 4.92, z + 1.2, '#866b59');
  box(mesh, -6.67, 5.02, z - .14, 6.67, 5.24, z + 1.32, '#b09070');
  box(mesh, -6.5, 5.24, z, 6.5, 5.67, z + 1.2, '#8a705d');
  box(mesh, -6.68, 5.67, z - .14, 6.68, 5.84, z + 1.32, '#645851');
  for (const side of [-1, 1]) {
    const x = side * 2.72;
    box(mesh, x - .34, -.02, z - .38, x + .34, 2.76, z + .93, '#a38265');
    stoneCoping(mesh, x, z + .29, .88, 1.55, 2.53, '#a98b6e');
    box(mesh, x - .40, 0, z - .44, x + .40, .32, z + .99, '#a58971');
  }
  const front = z - .31;
  const back = z + 1.19;
  const centerY = 2.72;
  const shape = (r, angle, depth) => [Math.cos(angle) * r, centerY + Math.sin(angle) * r, depth];
  for (let block = 0; block < 13; block++) {
    const begin = block * Math.PI / 13 + .008;
    const end = (block + 1) * Math.PI / 13 - .008;
    const inner = 2.36;
    const outer = block === 6 ? 2.93 : 2.83;
    const tint = mix('#a38166', '#cfb699', seed(block, 10) * .52);
    const a = shape(inner, begin, front);
    const b = shape(inner, end, front);
    const c = shape(outer, end, front);
    const d = shape(outer, begin, front);
    quad(mesh, a, b, c, d, lit(tint, [0, 0, -1]));
    quad(mesh, a, shape(inner, begin, back), shape(inner, end, back), b, lit(tint, [0, -.8, .15]));
    if (block < 6 || block > 6) {
      const ceiling = block < 6 ? 5.3 : 5.29;
      quad(mesh, c, d, [d[0], ceiling, z + .04], [c[0], ceiling, z + .04], '#846d60');
    }
  }
  box(mesh, -2.34, -.07, z + 1.2, 2.34, -.01, z + 7.4, '#877161');
}

function lantern(mesh, x, y, z) {
  box(mesh, x - .23, y - .09, z - .14, x + .23, y + .008, z + .14, '#3b3025');
  box(mesh, x - .20, y + .46, z - .16, x + .20, y + .54, z + .16, '#493725');
  box(mesh, x - .155, y + .025, z - .105, x + .155, y + .445, z + .105, '#ef9f51', 1, true);
  box(mesh, x - .093, y + .095, z - .11, x + .093, y + .38, z + .11, '#ffd995', 1, true);
  for (const edge of [-1, 1]) {
    box(mesh, x + edge * .175 - .023, y, z - .135, x + edge * .175 + .023, y + .47, z + .135, '#533827');
  }
  box(mesh, x - .182, y + .19, z - .142, x + .182, y + .221, z + .142, '#644832');
}

function pennant(mesh, x, z, top, color) {
  const corners = [[x - .62, top, z], [x + .62, top, z], [x + .62, top - 2.1, z], [x, top - 2.46, z], [x - .62, top - 2.1, z]];
  quad(mesh, corners[0], corners[1], corners[2], corners[4], color);
  triangle(mesh, corners[4], corners[2], corners[3], mix(color, '#141d29', .18));
  box(mesh, x - .79, top, z - .044, x + .79, top + .073, z + .061, '#c09d6a');
  const edge = '#c9a36c';
  for (const direction of [-1, 1]) {
    const outer = x + direction * .57;
    const inner = outer - direction * .031;
    quad(mesh, [outer, top - .07, z - .005], [inner, top - .07, z - .005],
      [inner, top - 2.1, z - .005], [outer, top - 2.08, z - .005], edge);
  }
  triangle(mesh, [x, top - .61, z - .005], [x + .32, top - 1.11, z - .005], [x, top - 1.47, z - .005], edge);
  triangle(mesh, [x, top - .61, z - .005], [x, top - 1.47, z - .005], [x - .32, top - 1.11, z - .005], '#e0bd86');
  signDisc(mesh, x, top - 1.08, z - .013, .16, '#365353', 8);
}

function pavilion(mesh, x, z) {
  const side = Math.sign(x);
  const center = x + side * .85;
  for (const dx of [-1.67, 1.67]) {
    for (const dz of [-1.76, 1.76]) {
      box(mesh, center + dx - .24, -.06, z + dz - .24, center + dx + .24, 4.68, z + dz + .24, '#604c40');
      box(mesh, center + dx - .29, 3.8, z + dz - .29, center + dx + .29, 4.1, z + dz + .29, '#a58664');
    }
  }
  box(mesh, center - 2.26, 4.52, z - 2.4, center + 2.26, 4.8, z + 2.4, '#594f47');
  for (let course = 0; course < 5; course++) {
    const depth = 2.51 - course * .39;
    box(mesh, center - 2.46, 4.79 + course * .23, z - depth, center + 2.46,
      5.05 + course * .23, z + depth, mix('#2b3d40', '#5e6e6e', (course % 2) * .19));
  }
}

function courtyardFir(mesh, x, z, height) {
  box(mesh, x - .19, -.12, z - .18, x + .19, height * .77, z + .18, '#5d5040');
  for (let tier = 0; tier < 5; tier++) {
    const width = (1.19 - tier * .21) * height / 5.4;
    const y = height * (.39 + tier * .122);
    const foliage = mix('#254f4b', '#687763', tier * .09 + seed(Math.round(z), tier) * .17);
    box(mesh, x - width, y, z - width * .72, x + width, y + height * .14, z + width * .72, foliage);
  }
}

function ridge(mesh, z, height, color, offset) {
  const peakWidth = z > 40 ? 12 : 9;
  for (let index = 0; index < 88; index++) {
    const x0 = -66 + index * 1.5;
    const x1 = x0 + 1.5;
    const segment = Math.floor((index + offset) / peakWidth);
    const phase = (index + offset) % peakWidth / peakWidth;
    const summit = .33 + seed(segment, offset) * .31;
    const profile = Math.min(phase / summit, (1 - phase) / (1 - summit));
    const peak = .47 + seed(segment, offset + 3) * .36;
    const level = Math.round(height * (.31 + peak * profile + .09 * seed(index, offset + 1)) / .68) * .68;
    const tint = mix(color, '#828591', .05 + seed(index, offset + 2) * .13);
    quad(mesh, [x0, -4, z], [x1, -4, z], [x1, level, z], [x0, level, z], tint);
    quad(mesh, [x0, level, z], [x1, level, z], [x1, level, z + 1.2], [x0, level, z + 1.2], mix(tint, '#a19ea0', .15));
  }
}

function courtyard() {
  const mesh = [];
  courtyardFloor(mesh);
  for (const side of [-1, 1]) {
    sideWall(mesh, side);
    tower(mesh, 7.1 * side, 24.1);
    pavilion(mesh, 14.95 * side, 8.6);
    courtyardFir(mesh, 15.85 * side, 1.7, side > 0 ? 5.8 : 6.7);
    courtyardFir(mesh, side > 0 ? 16.2 : -16.6, side > 0 ? 17.6 : 19.4, side > 0 ? 6.8 : 5.7);
    courtyardFir(mesh, side > 0 ? 18.6 : -19.8, side > 0 ? 19.6 : 21.1, side > 0 ? 7.4 : 7.9);
    pennant(mesh, side * 4.25, 21.47, 4.77, side === 1 ? '#426368' : '#594651');
    lantern(mesh, side * 2.77, 1.95, 21.08);
    for (const z of [-2.45, 9.4, 16.4]) {
      const x = side * 11.96;
      box(mesh, x - .24, 0, z - .31, x + .24, 1.38, z + .31, '#63574a');
      stoneCoping(mesh, x, z, .55, .71, 1.31, '#8d775c');
      lantern(mesh, x, 1.58, z);
    }
  }
  box(mesh, -12.88, -.13, -6.58, 12.88, 2.12, -6.03, '#89725f');
  box(mesh, -12.88, 2.12, -6.7, 12.88, 2.3, -5.94, '#ad9072');
  for (let post = -3; post <= 3; post++) stoneCoping(mesh, post * 3.9, -6.16, 1.01, .84, 2.39);
  arch(mesh);
  ridge(mesh, 52, 13, '#474b5c', 3);
  ridge(mesh, 36, 7.8, '#505761', 6);
  return mesh;
}

function trainingDummy() {
  const mesh = [];
  const oak = '#906549';
  const straps = '#5a3e32';
  column(mesh, 0, 0, .00, .11, .34, .32, '#675249');
  column(mesh, 0, 0, .11, .19, .29, .23, '#ad7c4e');
  column(mesh, 0, .015, .17, .76, .106, .091, oak, 6);
  column(mesh, 0, .015, .26, .335, .119, .119, '#65483a', 8);
  box(mesh, -.27, .72, -.141, .27, 1.33, .141, '#8d4237');
  box(mesh, -.28, .74, -.15, .28, .83, .15, '#a6734d');
  box(mesh, -.28, 1.23, -.15, .28, 1.32, .15, '#b27f51');
  box(mesh, -.397, 1.13, -.113, .397, 1.25, .113, oak);
  box(mesh, -.385, .92, -.10, -.29, 1.2, .10, '#674b3b');
  box(mesh, .29, .92, -.10, .385, 1.2, .10, '#674b3b');
  box(mesh, -.36, 1.04, -.108, -.29, 1.11, .108, '#c69862');
  box(mesh, .29, 1.04, -.108, .36, 1.11, .108, '#c69862');
  column(mesh, 0, 0, 1.31, 1.43, .099, .098, straps);
  column(mesh, 0, 0, 1.40, 1.69, .158, .159, '#ad8156');
  column(mesh, 0, 0, 1.66, 1.735, .192, .185, '#635e53');
  column(mesh, 0, 0, 1.735, 1.8, .16, .104, '#9b8a6e');
  for (const facing of [-1, 1]) {
    const front = facing * .157;
    signDisc(mesh, 0, 1.031, front, .226, '#583126');
    signDisc(mesh, 0, 1.031, front + facing * .004, .204, '#d8a862');
    signDisc(mesh, 0, 1.031, front + facing * .008, .168, '#824238');
    signDisc(mesh, 0, 1.031, front + facing * .012, .132, '#e5c082');
    signDisc(mesh, 0, 1.031, front + facing * .016, .097, '#a04537');
    signDisc(mesh, 0, 1.031, front + facing * .020, .052, '#f2d67f', 10);
    box(mesh, -.109, 1.546, facing > 0 ? .135 : -.162, .109, 1.585, facing > 0 ? .162 : -.135, '#43342b');
    for (const eye of [-1, 1]) {
      const x = eye * .053;
      signDisc(mesh, x, 1.563, facing * .164, .013, '#f8c373', 6);
    }
  }
  return mesh;
}

function arenaFighter(accent) {
  const body = [];
  const arm = [];
  const leg = [];
  const cloth = mix('#233747', accent, .27);
  const trim = mix('#a78651', accent, .13);
  box(body, -.214, .73, -.13, .214, 1.31, .15, cloth);
  box(body, -.225, .69, -.15, .225, .79, .17, '#5b4738');
  box(body, -.088, .705, .173, .088, .78, .194, trim);
  box(body, -.19, 1.125, .118, .19, 1.29, .18, '#526777');
  box(body, -.12, 1.29, -.10, .12, 1.44, .11, '#394956');
  column(body, 0, 0, 1.39, 1.71, .154, .167, '#a8896a', 8);
  column(body, 0, -.005, 1.61, 1.78, .20, .17, '#324759', 8);
  column(body, 0, -.005, 1.78, 1.87, .17, .09, '#4c6774', 8);
  box(body, -.154, 1.592, .139, .154, 1.625, .181, trim);
  for (const side of [-1, 1]) {
    const x = .063 * side;
    box(body, x - .021, 1.546, .139, x + .021, 1.571, .159, '#1d2730');
    box(body, .202 * side - .071, 1.202, -.125, .202 * side + .071, 1.33, .133, '#657b81');
  }
  // A tasselled half-cloak and a brass back badge keep the silhouette legible from behind.
  const cloakLeft = [-.182, 1.29, -.154];
  const cloakRight = [.182, 1.29, -.154];
  const bottomLeft = [-.242, .58, -.248];
  const bottomRight = [.239, .68, -.232];
  quad(body, cloakLeft, cloakRight, bottomRight, bottomLeft, mix(cloth, '#171f2a', .34));
  quad(body, bottomLeft, bottomRight, [.236, .646, -.237], [-.238, .547, -.252], trim);
  const crest = [[0, 1.177, -.179], [.096, 1.074, -.193], [0, .939, -.207], [-.096, 1.061, -.193]];
  quad(body, ...crest, trim);
  quad(body, [0, 1.138, -.185], [.063, 1.064, -.198], [0, .982, -.205], [-.063, 1.062, -.197], '#343f4c');

  box(arm, -.081, -.344, -.088, .081, .055, .088, cloth);
  box(arm, -.121, -.128, -.108, .109, .045, .112, '#5c737a');
  box(arm, -.098, -.161, -.099, .091, -.125, .102, trim);
  box(arm, -.089, -.413, -.088, .091, -.31, .105, '#735c43');
  box(arm, -.071, -.463, -.059, .076, -.394, .083, '#a98366');

  box(leg, -.099, -.66, -.103, .099, .016, .097, '#344451');
  box(leg, -.109, -.421, .072, .109, -.308, .12, '#586b74');
  box(leg, -.103, -.698, -.099, .103, -.615, .121, '#735d47');
  box(leg, -.115, -.746, -.123, .115, -.667, .178, '#443d36');
  return { body, arm, leg };
}

function heldGear(weapon) {
  if (weaponMeshes.has(weapon)) return weaponMeshes.get(weapon);
  const mesh = [];
  const boxes = (Array.isArray(weapon) ? weapon : []).filter(parts => Array.isArray(parts) && parts.length >= 7 &&
    parts.slice(0, 6).every(Number.isFinite) && parts[3] > parts[0] && parts[4] > parts[1] && parts[5] > parts[2]);
  if (boxes.length) {
    const first = boxes[0];
    let minY = first[1];
    let maxY = first[4];
    for (const parts of boxes) {
      minY = Math.min(minY, parts[1]);
      maxY = Math.max(maxY, parts[4]);
    }
    const y = minY + .16 * (maxY - minY);
    const candidates = boxes.filter(parts => parts[1] <= y && parts[4] >= y);
    const stem = candidates.length ? candidates : boxes.filter(parts => parts[1] === minY);
    let x = 0;
    let z = 0;
    let weight = 0;
    for (const parts of stem) {
      const area = (parts[3] - parts[0]) * (parts[5] - parts[2]);
      x += (parts[0] + parts[3]) * .5 * area;
      z += (parts[2] + parts[5]) * .5 * area;
      weight += area;
    }
    x /= weight;
    z /= weight;
    // Matching opposite faces between adjacent cuboids are fully enclosed.
    const seams = new Map();
    const hiddenFaces = new Uint8Array(boxes.length);
    for (const [index, [x0, y0, z0, x1, y1, z1]] of boxes.entries()) {
      const faces = [
        ['y', y0, x0, x1, z0, z1], ['y', y1, x0, x1, z0, z1],
        ['z', z0, x0, x1, y0, y1], ['z', z1, x0, x1, y0, y1],
        ['x', x0, z0, z1, y0, y1], ['x', x1, z0, z1, y0, y1],
      ];
      for (const [side, face] of faces.entries()) {
        const key = face.join(',');
        const opposite = seams.get(key);
        if (opposite && (opposite.side ^ 1) === side) {
          hiddenFaces[index] |= 1 << side;
          hiddenFaces[opposite.index] |= 1 << opposite.side;
          seams.delete(key);
        } else {
          seams.set(key, { index, side });
        }
      }
    }
    for (const [index, [x0, y0, z0, x1, y1, z1, color]] of boxes.entries()) {
      box(mesh, x0 - x, y0 - y, z0 - z, x1 - x, y1 - y, z1 - z, color, 1, false, hiddenFaces[index]);
    }
  }
  const gearCount = mesh.length / 7;
  // The layered glove is drawn around the model's grip point in the first-person view.
  box(mesh, -.062, -.072, -.071, .098, .055, .078, '#967058');
  for (let joint = 0; joint < 3; joint++) {
    const y = -.043 + joint * .035;
    box(mesh, -.068, y, -.088, .052, y + .031, -.062, '#b18564');
  }
  box(mesh, .034, -.163, -.082, .184, -.045, .081, '#53423a');
  box(mesh, .053, -.212, -.085, .217, -.134, .089, '#846749');
  box(mesh, .070, -.35, -.085, .234, -.191, .083, '#2e4145');
  box(mesh, .092, -.51, -.096, .267, -.318, .095, '#344e50');
  box(mesh, .065, -.329, -.09, .236, -.291, .095, '#b39968');
  const result = { vertices: new Float32Array(mesh), gearCount };
  if (Array.isArray(weapon)) weaponMeshes.set(weapon, result);
  return result;
}

const effectStyles = ['arc', 'halo', 'spiral', 'pillar', 'burst', 'orb', 'bolt', 'slash', 'critical', 'slam'];
const radialEffects = new Set(['halo', 'pillar', 'spiral', 'burst', 'slam', 'critical']);
const effectMeshes = new Map();
const tint = intensity => [intensity, intensity, intensity];

function makeEffectMesh(style) {
  const mesh = [];
  const edge = tint(.77);
  const rest = tint(.27);
  const core = tint(1);

  if (style === 'arc' || style === 'slash') {
    const melee = style === 'slash';
    const point = (progress, inset) => {
      const angle = .87 - progress * (melee ? 2.92 : 3.42);
      const bulge = Math.sin(progress * Math.PI);
      const reach = 1 - inset * (.30 + .58 * bulge);
      return [Math.cos(angle) * reach, Math.sin(angle) * reach * .42, (bulge * .42 + .15) * (melee ? 1.2 : 1)];
    };
    for (let segment = 0; segment < 20; segment++) {
      const a = segment / 20;
      const b = (segment + 1) / 20;
      const alpha = .28 + .70 * Math.sin((a + b) / 2 * Math.PI);
      quad(mesh, point(a, 0), point(a, .12), point(b, .12), point(b, 0), edge, alpha);
      if (melee) quad(mesh, point(a, .013), point(a, .068), point(b, .068), point(b, .013), core, alpha);
      quad(mesh, point(a, .12), point(a, .36), point(b, .36), point(b, .12), rest, alpha * .57);
      if (segment % 3 === 1) {
        triangle(mesh, point(a, .4), point(b, .34), point(a + .07, .7), core, .54);
      }
    }
  } else if (style === 'halo' || style === 'pillar') {
    flatRing(mesh, 0, .012, 0, 1, .96, edge, .95, 36);
    flatRing(mesh, 0, .008, 0, .92, .88, rest, .56, 32);
    flatRing(mesh, 0, .01, 0, .69, .68, edge, .58, 32);
    for (let index = 0; index < 12; index++) {
      const angle = TAU * index / 12;
      const point = (offset, radius, y = .021) =>
        [Math.cos(angle + offset) * radius, y, Math.sin(angle + offset) * radius];
      triangle(mesh, point(-.05, .91), point(.05, .91), point(0, .73), core, .72);
      if (style === 'pillar' && index % 2 === 0) {
        const base = point(-.032, .85);
        const tip = point(0, .70, .97);
        const other = point(.032, .85);
        const center = point(0, .84, .48);
        vertex(mesh, base, rest, .78);
        vertex(mesh, other, rest, .78);
        vertex(mesh, tip, edge, .08);
        triangle(mesh, point(-.012, .84), center, point(.012, .84), core, .68);
      }
    }
  } else if (style === 'spiral') {
    flatRing(mesh, 0, .015, 0, .87, .83, rest, .62, 32);
    const spiral = (progress, turn, edgeOffset) => {
      const theta = progress * TAU * 1.45 + turn * Math.PI;
      const radius = 1 - .40 * progress;
      return [Math.cos(theta) * radius, .018 + progress * .92 + edgeOffset, Math.sin(theta) * radius];
    };
    for (let turn = 0; turn < 2; turn++) {
      for (let index = 0; index < 20; index++) {
        const a = index / 20;
        const b = (index + 1) / 20;
        quad(mesh, spiral(a, turn, 0), spiral(a, turn, .048), spiral(b, turn, .048), spiral(b, turn, 0),
          edge, .26 + .61 * Math.sin(((a + b) / 2) * Math.PI));
      }
    }
  } else if (style === 'slam') {
    flatRing(mesh, 0, .017, 0, 1, .948, core, .93, 40);
    flatRing(mesh, 0, .021, 0, .93, .865, edge, .68, 38);
    flatRing(mesh, 0, .028, 0, .535, .515, rest, .75, 28);
    for (let index = 0; index < 12; index++) {
      const theta = TAU * index / 12;
      const shard = (r, y, shift = 0) => [Math.cos(theta + shift) * r, y, Math.sin(theta + shift) * r];
      const ridge = .18 + seed(index, 27) * .63;
      triangle(mesh, shard(.44, .016, -.07), shard(.44, .016, .07), shard(.78, ridge), edge, .84);
      triangle(mesh, shard(.43, .018), shard(.78, ridge), shard(.9, .025, .02), core, .67);
      triangle(mesh, shard(.91, .019, -.09), shard(.96, .025, .1), shard(.97, .085 + ridge * .4), rest, .55);
    }
  } else if (style === 'critical') {
    for (let index = 0; index < 8; index++) {
      const angle = TAU * index / 8;
      const y = seed(index, 34) * .73 - .12;
      const ray = (r, rise, offset = 0) => [r * Math.cos(angle + offset), y + rise, r * Math.sin(angle + offset)];
      triangle(mesh, ray(.25, -.10, -.22), ray(.28, .02, .15), ray(.96, .23), core, .94);
      triangle(mesh, ray(.25, -.10, -.22), ray(.96, .23), ray(.47, .04), edge, .86);
      triangle(mesh, ray(.62, .4, .22), ray(.73, .48, .20), ray(.81, .57, .32), core, .65);
    }
  } else if (style === 'burst') {
    flatRing(mesh, 0, .024, 0, .83, .76, edge, .63, 28);
    for (let index = 0; index < 16; index++) {
      const theta = TAU * index / 16;
      const variance = seed(index, 71);
      const point = (offset, radius, y) => [Math.cos(theta + offset) * radius, y, Math.sin(theta + offset) * radius];
      const end = point(.042, .58 + variance * .38, .16 + variance * .61);
      triangle(mesh, point(-.08, .20, .10), point(.08, .20, .18), end, rest, .74);
      triangle(mesh, end, point(.058, .31, .24), point(.014, .37, .27), edge, .90);
    }
  } else {
    const front = [0, 0, 1.3];
    const back = [0, 0, style === 'bolt' ? -4.5 : -1.12];
    const corners = [[0, .8, 0], [.8, 0, 0], [0, -.8, 0], [-.8, 0, 0]];
    for (const [index, corner] of corners.entries()) {
      const next = corners[(index + 1) % corners.length];
      triangle(mesh, front, corner, next, edge, .93);
      triangle(mesh, back, next, corner, rest, .67);
    }
    box(mesh, -.27, -.27, -.27, .27, .27, .27, core, 1, true);
    if (style === 'orb') {
      flatRing(mesh, 0, 0, 0, 1.26, 1.16, edge, .72, 26);
      for (let index = 0; index < 14; index++) {
        const theta = TAU * index / 14;
        const tip = [Math.cos(theta) * 1.24, Math.sin(theta) * 1.24, 0];
        triangle(mesh, tip, [tip[0] * .9, tip[1] * .9, -.09], [tip[0] * .9, tip[1] * .9, .09], rest, .76);
      }
    }
  }
  return new Float32Array(mesh);
}

function effectMesh(style) {
  if (!effectMeshes.has(style)) effectMeshes.set(style, makeEffectMesh(style));
  return effectMeshes.get(style);
}

function createProgram(gl, vertexCode, fragmentCode) {
  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const error = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error('Arena shader did not compile: ' + error);
    }
    return shader;
  }
  const vertexShader = compile(gl.VERTEX_SHADER, vertexCode);
  let fragmentShader;
  let program;
  try {
    fragmentShader = compile(gl.FRAGMENT_SHADER, fragmentCode);
    program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Arena shaders could not link: ' + gl.getProgramInfoLog(program));
    return program;
  } catch (error) {
    if (program) gl.deleteProgram(program);
    throw error;
  } finally {
    gl.deleteShader(vertexShader);
    if (fragmentShader) gl.deleteShader(fragmentShader);
  }
}

const vertexShader = `
  attribute vec3 aPosition;
  attribute vec4 aColor;
  uniform mat4 uMatrix;
  uniform vec4 uTint;
  varying vec4 vColor;
  varying float vDepth;
  varying vec3 vSurface;
  void main() {
    gl_Position = uMatrix * vec4(aPosition, 1.0);
    vColor = vec4(mix(aColor.rgb, uTint.rgb, uTint.a), aColor.a);
    vDepth = gl_Position.w;
    vSurface = aPosition;
  }
`;

const fragmentShader = (materials = false) => `
  precision mediump float;
  uniform vec3 uFogColor;
  uniform vec2 uFogRange;
  varying vec4 vColor;
  varying float vDepth;
  ${materials ? `
  uniform float uTerrain;
  varying vec3 vSurface;
  float stoneCell(vec3 cell) {
    vec3 point = fract(cell * vec3(.1031, .1169, .0973));
    point += dot(point, point.yzx + 19.19);
    return fract((point.x + point.y) * point.z);
  }
  ` : ''}
  void main() {
    vec3 color = vColor.rgb;
    ${materials ? `
    if (uTerrain > .5) {
      vec3 position = vSurface + .021;
      float broad = stoneCell(floor(position * 5.)) - .5;
      float fleck = stoneCell(floor(position * 16.)) - .5;
      float closeDetail = 1. - smoothstep(5., 16., vDepth);
      float stone = 1. + broad * .18 * (1. - smoothstep(15., 33., vDepth)) + fleck * .22 * closeDetail;
      float rim = min(11.85 - abs(position.x), min(position.z + 5.95, 21.63 - position.z));
      float shade = smoothstep(0., 2.8, rim + position.y * .67);
      float lampZ = min(abs(position.z + 2.45), min(abs(position.z - 9.4), abs(position.z - 16.4)));
      vec3 sideLamp = vec3(abs(position.x) - 11.96, position.y - 1.83, lampZ);
      vec3 gateLamp = vec3(abs(position.x) - 2.77, position.y - 2.18, position.z - 21.08);
      float glow = 1. - smoothstep(.32, 3.15, min(length(sideLamp), length(gateLamp)));
      color = color * stone * mix(vec3(.80, .84, .92), vec3(1.), shade) + vec3(.20, .096, .027) * glow;
    }
    ` : ''}
    float fog = smoothstep(uFogRange.x, uFogRange.y, vDepth);
    gl_FragColor = vec4(mix(color, uFogColor, fog), vColor.a);
  }
`;

const skyVertex = `
  attribute vec2 aCorner;
  varying vec2 vCorner;
  void main() {
    gl_Position = vec4(aCorner, 1., 1.);
    vCorner = aCorner;
  }
`;

const effectVertex = `
  attribute vec3 aPosition;
  attribute vec4 aShade;
  attribute vec4 aPose;
  attribute vec4 aSize;
  attribute vec4 aPalette;
  uniform mat4 uMatrix;
  varying vec4 vColor;
  varying float vDepth;
  void main() {
    vec3 local = aPosition * vec3(aSize.x, aSize.y, aSize.x);
    float c = cos(aPose.w);
    float s = sin(aPose.w);
    float pitchC = cos(aSize.w);
    float pitchS = sin(aSize.w);
    float z = local.z * pitchC - local.y * pitchS;
    vec3 rotated = vec3(local.x * c + z * s,
      local.y * pitchC + local.z * pitchS, z * c - local.x * s);
    gl_Position = uMatrix * vec4(rotated + aPose.xyz, 1.0);
    vColor = vec4(mix(aPalette.rgb, vec3(1., .97, .89), aShade.r * .69), aShade.a * aSize.z);
    vDepth = gl_Position.w;
  }
`;

const skyFragment = `
  precision mediump float;
  uniform vec3 uForward;
  uniform vec3 uRight;
  uniform vec3 uUp;
  uniform vec2 uSpread;
  varying vec2 vCorner;
  void main() {
    vec3 ray = normalize(uForward + uRight * vCorner.x * uSpread.x + uUp * vCorner.y * uSpread.y);
    float height = smoothstep(-.15, .78, ray.y);
    vec3 sky = mix(vec3(.70,.55,.48), vec3(.17,.24,.32), height);
    float dusk = exp(-abs(ray.y-.08) * 6.9);
    sky = mix(sky, vec3(.75,.60,.53), dusk * .44);
    vec3 sunDirection = normalize(vec3(-.67,.26,.81));
    float sunAngle = max(0., dot(ray, sunDirection));
    sky += vec3(.20,.115,.053) * pow(sunAngle, 15.);
    sky += vec3(.30,.24,.12) * smoothstep(.9989,.99945,sunAngle);
    gl_FragColor = vec4(sky, 1.);
  }
`;

function perspective(aspect) {
  return new Float32Array([
    FOV_SCALE / aspect, 0, 0, 0,
    0, FOV_SCALE, 0, 0,
    0, 0, (FAR + NEAR) / (NEAR - FAR), -1,
    0, 0, (2 * FAR * NEAR) / (NEAR - FAR), 0,
  ]);
}

function multiply(left, right) {
  const output = new Float32Array(16);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      const offset = column * 4;
      output[offset + row] = left[row] * right[offset] + left[row + 4] * right[offset + 1] +
        left[row + 8] * right[offset + 2] + left[row + 12] * right[offset + 3];
    }
  }
  return output;
}

function camera(player) {
  const yaw = player.yaw || 0;
  const pitch = player.pitch || 0;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const p = Math.cos(pitch);
  const q = Math.sin(pitch);
  const right = [c, 0, -s];
  const up = [-s * q, p, -c * q];
  const forward = [s * p, q, c * p];
  const dot = direction => player.x * direction[0] + player.y * direction[1] + player.z * direction[2];
  return {
    right, up, forward,
    matrix: new Float32Array([
      right[0], up[0], -forward[0], 0,
      right[1], up[1], -forward[1], 0,
      right[2], up[2], -forward[2], 0,
      -dot(right), -dot(up), dot(forward), 1,
    ]),
  };
}

function usableAim(point) {
  return Number.isFinite(point?.x) && Number.isFinite(point.y) && Number.isFinite(point.z);
}

function sightCamera(x, y, z, focus) {
  const dx = focus.x - x;
  const dy = focus.y - y;
  const dz = focus.z - z;
  return camera({ x, y, z, yaw: Math.atan2(dx, dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) });
}

function cameraObstacle(player, offset, dummy) {
  const length = Math.hypot(offset.x, offset.z);
  const along = clamp(((dummy.x - player.x) * offset.x + (dummy.z - player.z) * offset.z) / (length * length), 0, 1);
  const separation = Math.hypot(player.x + offset.x * along - dummy.x, player.z + offset.z * along - dummy.z);
  const elevation = player.y + offset.y * along - dummy.y;
  const smooth = value => {
    const t = clamp(value, 0, 1);
    return t * t * (3 - 2 * t);
  };
  // A soft margin starts retracting before the boom crosses the dummy's silhouette.
  const influence = (1 - smooth((separation - .61) / .49)) *
    (1 - smooth((elevation - 1.90) / .52)) * smooth(along * 16);
  const distance = Math.sqrt(Math.max(0, .72 * .72 - separation * separation)) / length;
  return 1 - (1 - Math.max(0, along - distance - .042)) * influence;
}

function chaseOffset(player, dummy) {
  const yaw = player.yaw || 0;
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const pitch = player.pitch || 0;
  const distance = 3.92 - Math.abs(Math.sin(pitch)) * .55;
  const offset = {
    x: -sin * distance + cos * .86,
    y: clamp(.84 - 2.30 * Math.sin(pitch), -.32, 2.42),
    z: -cos * distance - sin * .86,
  };
  const limit = (position, travel, lower, upper) =>
    Math.abs(travel) < .00001 ? 1 : ((travel < 0 ? lower : upper) - position) / travel;
  const clearance = clamp(Math.min(
    limit(player.x, offset.x, -11.15, 11.15),
    limit(player.z, offset.z, -5.68, 21.22),
    limit(player.y, offset.y, .52, Infinity),
    cameraObstacle(player, offset, dummy),
  ), 0, 1);
  return { ...offset, clearance };
}

function chaseView(player, dummy, offset, length, aimPoint) {
  const pitch = player.pitch || 0;
  const yaw = player.yaw || 0;
  const horizontal = Math.cos(pitch);
  const forward = [Math.sin(yaw) * horizontal, Math.sin(pitch), Math.cos(yaw) * horizontal];
  const distance = clamp(
    (dummy.x - player.x) * forward[0] + (dummy.y + 1.04 - player.y) * forward[1] + (dummy.z - player.z) * forward[2],
    2.7, 16,
  );
  // Looking at the attack ray where the dummy stands keeps the centered sight usable from the shoulder.
  const focus = usableAim(aimPoint) ? aimPoint : {
    x: player.x + forward[0] * distance,
    y: player.y + forward[1] * distance,
    z: player.z + forward[2] * distance,
  };
  return sightCamera(player.x + offset.x * length, player.y + offset.y * length, player.z + offset.z * length, focus);
}

const weaponMoves = {
  sweep: { side: -.94, lift: -.09, depth: .24, roll: 1.08, pitch: .47, readyLift: .08, arm: 1.67 },
  thrust: { side: -.43, lift: .14, depth: .41, roll: -.15, pitch: .68, readyLift: .04, arm: 1.37 },
  cast: { side: -.31, lift: .39, depth: .15, roll: -.44, pitch: .34, readyLift: .03, arm: .92 },
  slam: { side: -.55, lift: -.38, depth: .28, roll: .31, pitch: 1.2, readyLift: .61, arm: 1.95 },
};

function easePose(value, goal, delta, speed) {
  const next = value + (goal - value) * (1 - Math.exp(-delta * speed));
  return Math.abs(goal - next) < .001 ? goal : next;
}

function worldPose(x, y, z, yaw, height = 1) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return new Float32Array([
    cos, 0, -sin, 0,
    0, height, 0, 0,
    sin, 0, cos, 0,
    x, y, z, 1,
  ]);
}

function transform(x, y, z, lean, pitch, scale = 1) {
  const c = Math.cos(lean) * scale;
  const s = Math.sin(lean) * scale;
  const p = Math.cos(pitch);
  const q = Math.sin(pitch);
  return new Float32Array([
    c, s, 0, 0,
    -s * p, c * p, q * scale, 0,
    s * q, -c * q, p * scale, 0,
    x, y, z, 1,
  ]);
}

function meshBuffer(gl, vertices, usage = gl.STATIC_DRAW) {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertices instanceof Float32Array ? vertices : new Float32Array(vertices), usage);
  return { buffer, count: vertices.length / 7 };
}

/** Render the courtyard, procedural fighter, and normalized Beryndia weapon boxes. */
export function createArenaRenderer(canvas, weapon, accent) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, stencil: false });
  if (!gl) throw new Error('WebGL is unavailable for the training arena.');
  const world = createProgram(gl, vertexShader, fragmentShader(true));
  let sky;
  let effectsProgram;
  try {
    sky = createProgram(gl, skyVertex, skyFragment);
    effectsProgram = createProgram(gl, effectVertex, fragmentShader());
  } catch (error) {
    gl.deleteProgram(world);
    if (sky) gl.deleteProgram(sky);
    throw error;
  }

  const position = gl.getAttribLocation(world, 'aPosition');
  const color = gl.getAttribLocation(world, 'aColor');
  const matrix = gl.getUniformLocation(world, 'uMatrix');
  const tintUniform = gl.getUniformLocation(world, 'uTint');
  const terrainUniform = gl.getUniformLocation(world, 'uTerrain');
  const fog = gl.getUniformLocation(world, 'uFogRange');
  const fogColor = gl.getUniformLocation(world, 'uFogColor');
  const skyCorner = gl.getAttribLocation(sky, 'aCorner');
  const skyForward = gl.getUniformLocation(sky, 'uForward');
  const skyRight = gl.getUniformLocation(sky, 'uRight');
  const skyUp = gl.getUniformLocation(sky, 'uUp');
  const skySpread = gl.getUniformLocation(sky, 'uSpread');
  const effectPosition = gl.getAttribLocation(effectsProgram, 'aPosition');
  const effectShade = gl.getAttribLocation(effectsProgram, 'aShade');
  const effectInstance = ['aPose', 'aSize', 'aPalette'].map(name => gl.getAttribLocation(effectsProgram, name));
  const effectsMatrix = gl.getUniformLocation(effectsProgram, 'uMatrix');
  const effectsFog = gl.getUniformLocation(effectsProgram, 'uFogRange');
  const effectsFogColor = gl.getUniformLocation(effectsProgram, 'uFogColor');
  const instancing = gl.getExtension('ANGLE_instanced_arrays');
  const maxEffects = 64;
  const stride = 12;
  const pools = new Map(effectStyles.map(style => [style, {
    values: new Float32Array(maxEffects * stride), count: 0, mesh: meshBuffer(gl, effectMesh(style)),
  }]));
  const instances = instancing && gl.createBuffer();
  if (instances) {
    gl.bindBuffer(gl.ARRAY_BUFFER, instances);
    gl.bufferData(gl.ARRAY_BUFFER, maxEffects * stride * 4, gl.DYNAMIC_DRAW);
  }
  const terrain = meshBuffer(gl, courtyardMesh ||= new Float32Array(courtyard()));
  const dummyMesh = meshBuffer(gl, targetMesh ||= new Float32Array(trainingDummy()));
  const gear = heldGear(weapon);
  const weaponMesh = meshBuffer(gl, gear.vertices);
  const fighter = arenaFighter(accent);
  const fighterMeshes = {
    body: meshBuffer(gl, fighter.body), arm: meshBuffer(gl, fighter.arm), leg: meshBuffer(gl, fighter.leg),
  };
  const shadow = [];
  flatRing(shadow, 0, .013, 0, .46, .21, SHADE, .18, 24);
  flatRing(shadow, 0, .014, 0, .39, 0, SHADE, .27, 24);
  const shadowBuffer = meshBuffer(gl, shadow);
  const skyBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  const hit = mix(accent, '#ffe9c2', .48);
  const haze = rgb(FOG);
  const eyeSpace = camera({ x: 0, y: 0, z: 0 }).matrix;
  const clearTint = [0, 0, 0, 0];
  const hitTint = [...hit, 0];
  const resolutionLevels = [.62, .73, .86, 1];
  const view = canvas.ownerDocument.defaultView;
  const reducedMotion = view?.matchMedia?.('(prefers-reduced-motion: reduce)');
  let sizeDirty = true;
  let latestFrame;
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    sizeDirty = true;
    if (latestFrame) {
      lastDraw = 0;
      draw(latestFrame);
    }
  }) : null;
  observer?.observe(canvas);

  let disposed = false;
  let projection;
  let gunProjection;
  let restingPose;
  let cssWidth = 0;
  let cssHeight = 0;
  let effectiveWidth = 0;
  let effectiveHeight = 0;
  let aspect = 1;
  let resolution = resolutionLevels.length - 1;
  let lastDraw = 0;
  let slowFrames = 0;
  let fastFrames = 0;
  let chaseLength = 0;
  let lastFighter;
  let stepPhase = 0;
  let stepWeight = 0;
  let plungePose = 0;
  let sprintFov = 0;
  let swayX = 0;
  let swayY = 0;
  let midairHand = 0;
  let poseTime = 0;

  gl.clearDepth(1);
  gl.depthFunc(gl.LEQUAL);
  gl.enable(gl.DEPTH_TEST);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  function resize() {
    if (!observer || sizeDirty) {
      cssWidth = canvas.clientWidth;
      cssHeight = canvas.clientHeight;
      sizeDirty = false;
    }
    if (!cssWidth || !cssHeight) return false;
    const pixelRatio = clamp(view?.devicePixelRatio || 1, 1, 1.75);
    // One pixel budget keeps high-DPR windows from multiplying fragment work.
    const budget = Math.sqrt(1200000 / (cssWidth * cssHeight));
    const factor = Math.min(pixelRatio, budget, 2048 / cssWidth, 1536 / cssHeight) * resolutionLevels[resolution];
    const width = Math.max(1, Math.round(cssWidth * factor));
    const height = Math.max(1, Math.round(cssHeight * factor));
    const nextAspect = cssWidth / cssHeight;
    if (width === effectiveWidth && height === effectiveHeight && aspect === nextAspect) return true;
    effectiveWidth = width;
    effectiveHeight = height;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    aspect = nextAspect;
    projection = perspective(aspect);
    gunProjection = multiply(projection, eyeSpace);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    restingPose = undefined;
    return true;
  }

  function sampleRenderTime(time) {
    const elapsed = time - lastDraw;
    const prevDraw = lastDraw;
    lastDraw = time;
    if (!prevDraw || elapsed > 600) {
      slowFrames = fastFrames = 0;
      return;
    }
    slowFrames = elapsed > 31 ? slowFrames + 1 : Math.max(0, slowFrames - 2);
    fastFrames = elapsed < 19 ? fastFrames + 1 : 0;
    if (slowFrames >= 10 && resolution > 0) {
      resolution -= 1;
      slowFrames = fastFrames = 0;
    } else if (fastFrames >= 150 && resolution < resolutionLevels.length - 1) {
      resolution += 1;
      slowFrames = fastFrames = 0;
    }
  }

  function beginWorld() {
    gl.useProgram(world);
    gl.uniform3fv(fogColor, haze);
    gl.uniform2f(fog, 12, 60);
  }

  function drawSky(cameraBasis, scale) {
    gl.depthMask(false);
    gl.useProgram(sky);
    if (position !== skyCorner) gl.disableVertexAttribArray(position);
    if (color !== skyCorner) gl.disableVertexAttribArray(color);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
    gl.enableVertexAttribArray(skyCorner);
    gl.vertexAttribPointer(skyCorner, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(skyRight, cameraBasis.right);
    gl.uniform3fv(skyUp, cameraBasis.up);
    gl.uniform3fv(skyForward, cameraBasis.forward);
    gl.uniform2f(skySpread, aspect / scale, 1 / scale);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (skyCorner !== position && skyCorner !== color) gl.disableVertexAttribArray(skyCorner);
    gl.depthMask(true);
  }

  function drawMesh(mesh, transformMatrix, overlay = clearTint, count = mesh.count) {
    const terrainSurface = mesh === terrain;
    if (terrainSurface) gl.uniform1f(terrainUniform, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    gl.enableVertexAttribArray(position);
    gl.enableVertexAttribArray(color);
    gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 28, 0);
    gl.vertexAttribPointer(color, 4, gl.FLOAT, false, 28, 12);
    gl.uniformMatrix4fv(matrix, false, transformMatrix);
    gl.uniform4fv(tintUniform, overlay);
    gl.drawArrays(gl.TRIANGLES, 0, count);
    if (terrainSurface) gl.uniform1f(terrainUniform, 0);
  }

  function queueEffect(effect, gentle) {
    const life = clamp(effect.life, 0, 1);
    if (!(life > 0)) return false;
    const projectile = effect.kind === 'projectile';
    const style = pools.has(effect.style) ? effect.style :
      projectile ? 'bolt' : effect.kind === 'slash' ? 'arc' : 'halo';
    const pool = pools.get(style);
    if (pool.count >= maxEffects) return false;
    const progress = 1 - life;
    const radial = radialEffects.has(style);
    const radius = clamp(effect.radius || (projectile ? .22 : .8), .075, projectile ? .62 : 8);
    const grow = gentle || projectile ? 1 : style === 'slam' ? .48 + .61 * Math.sqrt(progress) :
      radial ? .79 + progress * .23 : .95 + progress * .05;
    const height = style === 'pillar' || style === 'spiral' ? Math.min(3.1, .8 + radius * .43) : radius;
    const yaw = (effect.yaw || 0) + (!gentle && style === 'spiral' ? progress * 1.45 : 0);
    const pitch = projectile && effect.vector ? Math.asin(clamp(effect.vector[1], -1, 1)) : 0;
    const palette = rgb(effect.color || accent);
    const edge = effect.secondary ? rgb(effect.secondary) : palette;
    const travel = projectile && effect.hitspec?.range > 0 ? 1 - clamp(effect.remaining / effect.hitspec.range, 0, 1) : progress;
    const blend = .08 + travel * .64;
    let offset = pool.count++ * stride;
    const values = pool.values;
    values[offset++] = effect.x;
    values[offset++] = radial && !projectile ? Math.max(.022, effect.y) : effect.y;
    values[offset++] = effect.z;
    values[offset++] = yaw;
    values[offset++] = radius * grow;
    values[offset++] = height * grow;
    values[offset++] = life * (gentle ? .7 : 1);
    values[offset++] = pitch;
    for (let channel = 0; channel < 3; channel++) {
      values[offset + channel] = palette[channel] + (edge[channel] - palette[channel]) * blend;
    }
    return true;
  }

  function drawSceneEffects(frame, worldCamera, gentle, showFighter) {
    for (const pool of pools.values()) pool.count = 0;
    const { dummy, effects = [] } = frame;
    let queued = 0;
    const strength = clamp(dummy.hit || 0, 0, 1);
    if (strength > 0 && queueEffect({
      style: 'halo', x: dummy.x, y: dummy.y + .027, z: dummy.z, yaw: 0,
      radius: .42 + (1 - strength) * .49, life: strength, color: hit,
    }, gentle)) queued++;
    for (let index = effects.length - 1; index >= 0 && queued < maxEffects; index--) {
      if (queueEffect(effects[index], gentle)) queued++;
    }

    gl.enable(gl.BLEND);
    gl.depthMask(false);
    beginWorld();
    drawMesh(shadowBuffer, multiply(worldCamera, transform(dummy.x, dummy.y, dummy.z, 0, 0)));
    if (showFighter) {
      const { x, z } = frame.player;
      drawMesh(shadowBuffer, multiply(worldCamera, transform(x, .008, z, 0, 0, .82)));
    }
    if (queued) {
      gl.useProgram(effectsProgram);
      gl.uniformMatrix4fv(effectsMatrix, false, worldCamera);
      gl.uniform3fv(effectsFogColor, haze);
      gl.uniform2f(effectsFog, 12, 47);
      for (const { mesh, values, count } of pools.values()) {
        if (!count) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
        gl.enableVertexAttribArray(effectPosition);
        gl.enableVertexAttribArray(effectShade);
        gl.vertexAttribPointer(effectPosition, 3, gl.FLOAT, false, 28, 0);
        gl.vertexAttribPointer(effectShade, 4, gl.FLOAT, false, 28, 12);
        if (instances) {
          gl.bindBuffer(gl.ARRAY_BUFFER, instances);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, values.subarray(0, count * stride));
          for (const [offset, location] of effectInstance.entries()) {
            gl.enableVertexAttribArray(location);
            gl.vertexAttribPointer(location, 4, gl.FLOAT, false, stride * 4, offset * 16);
            instancing.vertexAttribDivisorANGLE(location, 1);
          }
          instancing.drawArraysInstancedANGLE(gl.TRIANGLES, 0, mesh.count, count);
        } else {
          for (let index = 0; index < count; index++) {
            for (const [offset, location] of effectInstance.entries()) {
              const start = index * stride + offset * 4;
              gl.disableVertexAttribArray(location);
              gl.vertexAttrib4f(location, values[start], values[start + 1], values[start + 2], values[start + 3]);
            }
            gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
          }
        }
      }
      if (instances) {
        for (const location of effectInstance) {
          instancing.vertexAttribDivisorANGLE(location, 0);
          gl.disableVertexAttribArray(location);
        }
      }
      gl.disableVertexAttribArray(effectPosition);
      gl.disableVertexAttribArray(effectShade);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  function weaponPose(move, strike, windup, step, dip, landing, viewShift) {
    const reach = .98 + move.depth * strike + .29 * plungePose;
    const side = reach * aspect / FOV_SCALE * (.68 + move.side * strike - .22 * plungePose + step * .115 + swayX);
    const bottom = reach / FOV_SCALE * (-.74 + move.lift * strike + move.readyLift * windup - .04 * plungePose
      + dip * .12 + swayY + midairHand - landing * .17 - viewShift);
    const scale = clamp(.56 + .13 * aspect, .65, .82);
    return multiply(gunProjection, transform(side, bottom, reach,
      .27 + move.roll * strike - .28 * plungePose + step * .078 + swayX * .5,
      .34 + move.pitch * strike - .24 * windup + 1.05 * plungePose + dip * .11 - midairHand * .6, scale));
  }

  function cameraPose(frame, delta, gentle) {
    const third = frame.view === 'third';
    if (!third && !chaseLength) return { showFighter: false, weaponShift: 0 };
    const offset = chaseOffset(frame.player, frame.dummy);
    const goal = third ? offset.clearance : 0;
    if (gentle || frame.instantView) {
      chaseLength = goal;
    } else {
      chaseLength = easePose(chaseLength, goal, delta, 19);
      // Retract before touching masonry and ease out when the view has room.
      chaseLength = Math.min(chaseLength, offset.clearance);
      if (Math.abs(goal - chaseLength) < .008) chaseLength = goal;
    }
    const boom = Math.hypot(offset.x, offset.z);
    return {
      offset,
      showFighter: boom * chaseLength > .84,
      weaponShift: !gentle && (!third || boom * goal > .84) ? Math.min(1.1, boom * chaseLength * 1.3) : 0,
    };
  }

  function animateMovement({ player, plunging, instantView }, delta, gentle) {
    const previous = lastFighter;
    const distance = previous ? Math.hypot(player.x - previous.x, player.z - previous.z) : 0;
    const grounded = player.grounded ?? !(player.groundY > .02);
    const speed = player.horizontalSpeed ?? (player.moving === false ? 0 : distance / Math.max(delta, .008));
    const travel = clamp(speed / (player.crouch ? 1.3 : player.sprinting ? 5.61 : 4.32), 0, 1);
    const yaw = player.yaw || 0;
    const pitch = player.pitch || 0;
    lastFighter = { x: player.x, z: player.z, yaw, pitch };
    stepPhase = Number.isFinite(player.gait) ? player.gait : (stepPhase + Math.min(distance, .36) * 2.7) % TAU;
    const weight = gentle || !grounded ? 0 : travel * (player.crouch ? .45 : 1);
    const widening = gentle || !player.sprinting ? 0 : travel;
    const lift = gentle || grounded ? 0 : clamp(-(player.verticalSpeed || 0) * .018, -.13, .16);
    const plunge = plunging ? gentle ? .35 : 1 : 0;
    const turn = previous ? Math.atan2(Math.sin(yaw - previous.yaw), Math.cos(yaw - previous.yaw)) : 0;
    const tilt = previous ? pitch - previous.pitch : 0;
    const aimSpeed = .036 / Math.max(delta, .012);
    const still = gentle || instantView;
    stepWeight = still ? weight : easePose(stepWeight, weight, delta, 16);
    sprintFov = still ? widening : easePose(sprintFov, widening, delta, 9);
    midairHand = still ? lift : easePose(midairHand, lift, delta, 12);
    plungePose = still ? plunge : easePose(plungePose, plunge, delta, 32);
    swayX = still ? 0 : easePose(swayX, clamp(-turn * aimSpeed, -.14, .14), delta, 15);
    swayY = still ? 0 : easePose(swayY, clamp(-tilt * aimSpeed, -.12, .12), delta, 15);
  }

  function drawFighter(player, worldCamera, pace, move, strike, windup) {
    const y = Number.isFinite(player.groundY) ? player.groundY : Math.max(0, player.y - (player.crouch ? 1.28 : 1.62));
    const anchored = multiply(worldCamera, worldPose(player.x, y, player.z, player.yaw || 0, player.crouch ? .83 : 1));
    drawMesh(fighterMeshes.body, anchored);
    drawMesh(fighterMeshes.leg, multiply(anchored, transform(-.112, .746, .01, 0, pace)));
    drawMesh(fighterMeshes.leg, multiply(anchored, transform(.112, .746, .01, 0, -pace)));
    drawMesh(fighterMeshes.arm, multiply(anchored, transform(-.285, 1.24, .016, -.076, -pace * .78)));
    const pitch = -.45 - strike * move.arm - plungePose * .9 + pace * .20 + windup * .35;
    drawMesh(fighterMeshes.arm, multiply(anchored, transform(.29, 1.24, .027, 0, pitch)));
    if (gear.gearCount) {
      const gripY = 1.24 - .435 * Math.cos(pitch);
      const gripZ = .027 - .435 * Math.sin(pitch);
      const weaponWorld = multiply(anchored, transform(.30, gripY, gripZ, -.52 + strike * move.roll * 1.4,
        .21 + strike * move.pitch - plungePose * 1.15, .91));
      drawMesh(weaponMesh, weaponWorld, clearTint, gear.gearCount);
    }
  }

  function draw(frame) {
    latestFrame = frame;
    if (disposed || gl.isContextLost() || !resize()) return;
    const { player, dummy, swing, effects } = frame;
    const gentle = Boolean(reducedMotion?.matches);
    const time = performance.now();
    const delta = poseTime ? clamp((time - poseTime) / 1000, 0, .06) : .016;
    poseTime = time;
    animateMovement(frame, delta, gentle);
    const shot = cameraPose(frame, delta, gentle);
    const step = Math.sin(stepPhase) * stepWeight;
    const dip = (Math.cos(stepPhase * 2) * .5 - .5) * stepWeight;
    const landing = gentle ? 0 : clamp(player.landingStrength || 0, 0, 1);
    if (!swing && !dummy.hit && !effects?.length) {
      const pose = [player.x, player.y, player.z, player.yaw, player.pitch, dummy.x, dummy.y, dummy.z, chaseLength, step, dip,
        player.groundY, player.crouch, plungePose, sprintFov, swayX, swayY, midairHand, landing, shot.weaponShift,
        frame.aimPoint?.x, frame.aimPoint?.y, frame.aimPoint?.z];
      if (restingPose && pose.every((value, index) => value === restingPose[index])) {
        lastDraw = 0;
        return;
      }
      restingPose = pose;
    } else {
      restingPose = undefined;
    }
    sampleRenderTime(time);
    const cameraScale = FOV_SCALE / (1 + sprintFov * .125);
    projection[0] = cameraScale / aspect;
    projection[5] = cameraScale;
    let cameraBasis;
    if (chaseLength) {
      cameraBasis = chaseView(player, dummy, shot.offset, chaseLength, frame.aimPoint);
    } else if (usableAim(frame.aimPoint) && (step || dip || landing)) {
      const lateral = step * .022;
      cameraBasis = sightCamera(player.x + Math.cos(player.yaw) * lateral, player.y + dip * .029 - landing * .041,
        player.z - Math.sin(player.yaw) * lateral, frame.aimPoint);
    } else {
      cameraBasis = camera(player);
    }
    const worldCamera = multiply(projection, cameraBasis.matrix);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    beginWorld();
    drawMesh(terrain, worldCamera);

    const recoil = clamp(dummy.hit || 0, 0, 1);
    const wave = !gentle && recoil ? Math.sin((frame.now || 0) * 19) : 0;
    const dummyModel = transform(dummy.x, dummy.y, dummy.z + recoil * .035, recoil * .045 * wave, gentle ? 0 : recoil * .065);
    hitTint[3] = recoil * (gentle ? .23 : .48);
    drawMesh(dummyMesh, multiply(worldCamera, dummyModel), hitTint);
    const move = weaponMoves[frame.swingStyle] || weaponMoves.sweep;
    const progress = 1 - clamp(swing || 0, 0, 1);
    const strike = (progress < .40 ? Math.sin(progress / .40 * Math.PI / 2) :
      Math.cos((progress - .40) / .60 * Math.PI / 2) ** 2) * (gentle ? .27 : 1);
    const windup = progress < .40 && !gentle ? Math.sin(progress / .40 * Math.PI) * (1 - strike) : 0;
    const pace = step * (player.sprinting ? .72 : .51);
    if (shot.showFighter) drawFighter(player, worldCamera, pace, move, strike, windup);
    drawSky(cameraBasis, cameraScale);
    drawSceneEffects(frame, worldCamera, gentle, shot.showFighter);

    // Render the held model in camera space, clear of world clipping.
    if (!shot.showFighter) {
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(world);
      gl.uniform2f(fog, 16, 40);
      drawMesh(weaponMesh, weaponPose(move, strike, windup, step, dip, landing, shot.weaponShift));
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    observer?.disconnect();
    latestFrame = undefined;
    for (const mesh of [terrain, dummyMesh, weaponMesh, shadowBuffer]) gl.deleteBuffer(mesh.buffer);
    for (const mesh of Object.values(fighterMeshes)) gl.deleteBuffer(mesh.buffer);
    for (const { mesh } of pools.values()) gl.deleteBuffer(mesh.buffer);
    if (instances) gl.deleteBuffer(instances);
    gl.deleteBuffer(skyBuffer);
    gl.deleteProgram(world);
    gl.deleteProgram(sky);
    gl.deleteProgram(effectsProgram);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  return { draw, dispose };
}
