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
let nightmareMesh;
let targetMesh;
let targetFrontMesh;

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

function dummyFrontMarker() {
  const mesh = [];
  quad(mesh, [-.095, .027, .60], [.095, .027, .60], [.095, .027, .82], [-.095, .027, .82], '#a98653');
  triangle(mesh, [-.24, .027, .80], [.24, .027, .80], [0, .027, 1.09], '#d2a66c');
  return mesh;
}

function nightmareGround() {
  const mesh = [];
  box(mesh, -55, -.7, -58, 55, -.04, 63, '#15121d');
  for (let row = 0; row < 22; row++) {
    for (let col = 0; col < 20; col++) {
      const x = -22 + col * 2.2;
      const z = -13 + row * 2.15;
      const stone = mix('#302934', '#62545f', seed(row, col) * .68);
      box(mesh, x + .023, -.09, z + .023, x + 2.17, 0, z + 2.12, stone);
      if (seed(col, row) > .82) {
        quad(mesh, [x + .1, .003, z + .3], [x + 1.3, .003, z + .84], [x + 2.1, .003, z + 1.82],
          [x + 1.38, .003, z + .78], '#8b3f46');
      }
    }
  }
  flatRing(mesh, 0, .008, 6, 9.2, 9.08, '#954a51', 1, 64);
  flatRing(mesh, 0, .009, 6, 7.6, 7.56, '#784251', 1, 64);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const x = side * (22.3 + 1.4 * seed(i, side));
      const z = -10 + i * 5.4;
      const top = 4.4 + 10.8 * seed(i, 71);
      for (let layer = 0; layer < top; layer += .8) {
        const taper = 1.1 - .52 * layer / top + .28 * seed(i * 22 + Math.floor(layer * 10), side);
        const sway = side * .09 * layer;
        box(mesh, x + sway - taper, layer, z - taper, x + sway + taper, layer + .76, z + taper,
          mix('#211924', '#51404d', .25 + seed(i, Math.floor(layer * 10)) * .55));
      }
      if (i % 2 === 0) {
        box(mesh, x - side * .9 - .17, 2.1, z - .16, x - side * .9 + .17, 2.83, z + .16, '#e27861', 1, true);
      }
    }
  }
  for (let arch = 0; arch < 3; arch++) {
    const z = 35 + arch * 7;
    const radius = 6.7 - arch * .65;
    for (const side of [-1, 1]) {
      box(mesh, side * radius - 1.1, 0, z - 1.08, side * radius + 1.1, 7, z + 1.08, '#382b39');
      for (let layer = 0; layer < 7; layer++) {
        box(mesh, side * radius - 1.17, layer + .78, z - 1.14, side * radius + 1.17, layer + .87, z + 1.14, '#513b48');
      }
    }
    for (let part = 0; part < 15; part++) {
      const angle = part * Math.PI / 14;
      if (arch === 0 && part === 5) continue;
      const x = Math.cos(angle) * radius;
      const y = 6.6 + Math.sin(angle) * radius;
      box(mesh, x - 1.02, y - .73, z - 1.04, x + 1.02, y + .73, z + 1.04, '#46353f');
    }
  }
  ridge(mesh, 55, 18, '#211827', 9);
  ridge(mesh, 44, 11, '#302332', 13);
  return mesh;
}

function arenaFighter(accent, rival = false) {
  const body = [];
  const arm = [];
  const leg = [];
  const cloth = mix(rival ? '#462535' : '#233747', accent, rival ? .48 : .27);
  const trim = mix(rival ? '#be7b64' : '#a78651', accent, .13);
  const plate = rival ? '#7a464e' : '#526777';
  box(body, -.214, .73, -.13, .214, 1.31, .15, cloth);
  box(body, -.225, .69, -.15, .225, .79, .17, '#5b4738');
  box(body, -.088, .705, .173, .088, .78, .194, trim);
  box(body, -.19, 1.125, .118, .19, 1.29, .18, plate);
  box(body, -.12, 1.29, -.10, .12, 1.44, .11, '#394956');
  column(body, 0, 0, 1.39, 1.71, .154, .167, '#a8896a', 8);
  column(body, 0, -.005, 1.61, 1.78, .20, .17, rival ? '#4e2d39' : '#324759', 8);
  column(body, 0, -.005, 1.78, 1.87, .17, .09, rival ? '#a5625d' : '#4c6774', 8);
  box(body, -.154, 1.592, .139, .154, 1.625, .181, trim);
  for (const side of [-1, 1]) {
    const x = .063 * side;
    box(body, x - .021, 1.546, .139, x + .021, 1.571, .159, '#1d2730');
    box(body, .202 * side - .071, 1.202, -.125, .202 * side + .071, 1.33, .133, rival ? plate : '#657b81');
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
const warpColors = {
  behind: ['#e0bafb', '#865eb2'],
  front: ['#ffdc9a', '#b88444'],
  blink: ['#bde8ee', '#6099a9'],
  swap: ['#b9edc9', '#658f77'],
  realm: ['#fdc2bd', '#b66f83'],
};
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
  uniform float uOpacity;
  varying vec4 vColor;
  varying float vDepth;
  varying vec3 vSurface;
  void main() {
    gl_Position = uMatrix * vec4(aPosition, 1.0);
    vColor = vec4(mix(aColor.rgb, uTint.rgb, uTint.a), aColor.a * uOpacity);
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

// Nontransparent pixels from the supplied dro/888.png, using its stepX/stepY of 4.
const altairGlyph = (
  '4c300e0330cb50300e001c124434050048ca483400003aff4c34091022ff50341d242cff543420202ae4403808082e21' +
  '443806044dec483810180dff4c38888d91ff5038131b32f95438100f5bff583800005503403c0d0229a14c3c323136e6' +
  '503c24231fff543c08081465583c080548f35c3c0b093ede4c40a89ca0dc50403b3128f95840150f1db95c40000758ff' +
  '60400d1249f950443f393bf95844151e25ff5c44010646ff6044130c44295048403634f8584820201efe5c48000446ff' +
  '6048070449ff504c36322fee544c0b0015e2584c262133ce5c4c373d6c9a604c060257f244501d3468ff48500f1110d0' +
  '4c501f1d20ff5050161f1aff54501c2222ff58502c2f34ff5c50000014f7605008002e63405400000001445413337cff' +
  '4854000812ff4c54020532ff50545f69a6ff5454646488ff5854070713ff5c54383852ff60540d0538ec44581b333dff' +
  '4858121824ff4c58080c3cff5058030768ff5458262b3fff585830404fff5c5802066aff60580f002c23405c00002e16' +
  '445c1b3488ff485c0f1b2bff4c5c090a0fff505c1b1b3dff545c62697bff585c0a0e58ff5c5c1016317e4060222e60ff' +
  '4460000e11ff4860050a0eff4c60000005ff5060333b48ff54602e394fff586007051beb5c60000024074864000102ff' +
  '4c64181c28ff5064131a24ff5464000361ff5864b8c4ffff5c64afaef2fa4868030107ad4c6824292dff50681c2141ff' +
  '5468050b6dff5868b9bfffff4c6c0d1017ff506c5e6770ff546c000b65ff586cb7b6f2ff4c70211f24ff507029304cff' +
  '5470031277ff587000001e224c7400000cff5074090f25ff547400166eff58740c0024154c78151922ff50780b0f2cff' +
  '5478062077ff4c7c00000009507c07153aff547cb5c2ffff508002134bff5480bebefaff4c8400002008508401115cff' +
  '5484080033414c88010d61ff50881f308cff4c8c072488ff508ca8b1ecff4c90adc7ffff5090c6bfebff4c94bbcaf5ff' +
  '50940c0018154c9800001c09'
).match(/.{12}/g).map(pixel => {
  const [x, y, red, green, blue, alpha] = pixel.match(/../g).map(value => parseInt(value, 16));
  return [(82 - x) * .06, (90.5 - y) * .06, [red / 255, green / 255, blue / 255], alpha / 255];
});

// Static EquationEffect points in the supplied 데비드활도츠PPW2 at .2 block intervals.
const davidSigilColors = ["#00a33a", "#00f383", "#24ff31", "#24ff9a", "#6bff74", "#91ffd5", "#94ff9a", "#b8ffff", "#c6c6c6", "#d1ffd3", "#d6ffd9", "#e2ffd5"];
const davidSigil = (
  '404006404106414206424306434404444504454604454704454804444904444a04434b04434c04424d04' +
  '424e04414f044050044051044152044253044354044355044256044157044058043f58043e57043d5704' +
  '3c57043d56023c56023b56023b55023a55023955023855023e5a0a3f5a0a405a0a415a0a42590a43580a' +
  '44580a45570a3c590a3b590a3a590a39590a38580a37580a36580a3a5b0a395b0a385b0a375c0a365c0a' +
  '355c0a345c0a345a0a335a0a325a0a315a0a305a0a435600445500455500465400475300475200465100' +
  '465000464f00454e00454d00454c00444b00444f0044500043510042520043490b424a0b414b0b414c0b' +
  '454405454305464205474105484105494105494105444101434101424203403f06413e06423d06433c04' +
  '443b04453a04453904453804443704443604433504433404423304423204413104403004402f04412e04' +
  '422d04432c04432b04422a044129044028043f28043e29043d29043c29043d2a023c2a023b2a023b2b02' +
  '3a2b02392b02382b023e260a3f260a40260a41260a42270a43280a44280a45290a3c270a3b270a3a270a' +
  '39270a38280a37280a36280a3a250a39250a38250a37240a36240a35240a34240a34260a33260a32260a' +
  '31260a30260a432a00442b00452b00462c00472d00472e00462f00463000463100453200453300453400' +
  '443500443100443000432f00422e0043370b42360b41350b41340b453c05453d05463e05473f05483f05' +
  '493f05493f05443f01433f01423e03514007514007'
).match(/.{6}/g).map(point => {
  const [forward, side, color] = point.match(/../g).map(value => parseInt(value, 16));
  return [(forward - 64) / 5, (side - 64) / 5, davidSigilColors[color]];
});

const particleVertex = `
  attribute vec3 aPosition;
  attribute vec4 aColor;
  attribute float aDiameter;
  attribute float aSprite;
  uniform mat4 uMatrix;
  uniform float uPixelsPerBlock;
  varying vec4 vColor;
  varying float vSprite;
  void main() {
    gl_Position = uMatrix * vec4(aPosition, 1.);
    gl_PointSize = clamp(abs(aDiameter) * uPixelsPerBlock / max(.38, gl_Position.w), 1.5, 44.);
    vColor = vec4(aColor.rgb, aColor.a * (1. - smoothstep(18., 47., gl_Position.w)));
    vSprite = aDiameter < 0. && aSprite < .5 ? 1. : aSprite;
  }
`;

const particleFragment = `
  precision mediump float;
  varying vec4 vColor;
  varying float vSprite;
  void main() {
    vec2 pixel = (floor(gl_PointCoord * 7.) + .5) / 7. - .5;
    vec2 extent = abs(pixel);
    vec3 color = vColor.rgb;
    float alpha = 1.;
    if (vSprite > 4.5) {
      float lobes = length(vec2(extent.x - .18, pixel.y + .13));
      float point = extent.x * .85 + pixel.y;
      alpha = max((1. - step(.23, lobes)) * step(pixel.y, .05),
        (1. - step(.36, point)) * (1. - step(.29, extent.x)) * step(-.10, pixel.y));
    } else if (vSprite > 3.5) {
      float burst = length(pixel);
      alpha = 1. - smoothstep(.30, .57, burst);
      color *= .81 + .19 * (1. - step(.33, burst));
    } else if (vSprite > 2.5) {
      alpha = (1. - step(.28, length(pixel * vec2(1.7, .68)))) * step(-.44, pixel.y);
      color = mix(color, vec3(1.), .27 * step(pixel.x, -.06) * step(pixel.y, .13));
    } else if (vSprite > 1.5) {
      alpha = (1. - step(.14, min(extent.x, extent.y))) * (1. - step(.46, extent.x + extent.y));
      color = mix(color, vec3(1.), .30 * (1. - step(.19, extent.x + extent.y)));
    } else if (vSprite > .5) {
      alpha = 1. - smoothstep(.17, .58, length(pixel));
    }
    gl_FragColor = vec4(color, vColor.a * alpha);
  }
`;

const particleSprite = { smoke: 1, spark: 2, droplet: 3, explosion: 4, heart: 5 };

const vanillaParticleStyles = {
  reddust: ['#de3129', .12], redstone: ['#de3129', .12],
  spell: ['#d4d9dc', .10], instantspell: ['#edf6ff', .15, particleSprite.spark],
  witchmagic: ['#892fd4', .15, particleSprite.spark], totem: ['#e5d663', .14, particleSprite.spark],
  happyvillager: ['#73db30', .15, particleSprite.spark], crit: ['#ffe3ae', .18, particleSprite.spark],
  endrod: ['#fffdf2', .145, particleSprite.spark], cloud: ['#eceef1', .38, particleSprite.smoke],
  smoke: ['#34383b', .28, particleSprite.smoke], smokelarge: ['#42454c', .64, particleSprite.smoke],
  explosionnormal: ['#d1d2d6', .35, particleSprite.explosion],
  explosionlarge: ['#f1eeee', .65, particleSprite.explosion],
  explosionhuge: ['#f4f1e8', .92, particleSprite.explosion],
  dripwater: ['#3192ff', .17, particleSprite.droplet], waterwake: ['#52b5ff', .15, particleSprite.droplet],
  driplava: ['#ff7b18', .14, particleSprite.droplet], lava: ['#ff7619', .18, particleSprite.droplet],
  heart: ['#f2638a', .18, particleSprite.heart],
};

const vanillaParticleAliases = {
  spellinstant: 'instantspell', smokenormal: 'smoke', largesmoke: 'smokelarge',
  explode: 'explosionnormal', largeexplode: 'explosionlarge', hugeexplosion: 'explosionhuge',
};

const blockParticleColors = {
  1: '#85888e', '1_4': '#a5a7a7', '1_6': '#84868a', 3: '#865d40', '17_0': '#6f5138',
  '18_0': '#42762f', '35_14': '#9c2421', 152: '#ae1512', '152_0': '#ae1512', '252_11': '#2d2d86',
};

function drawVanillaParticles(effect, gentle, point) {
  const { vanillaParticle: particle, vector, x, y, z } = effect;
  const identifier = particle.name?.toLowerCase() || '';
  const block = identifier.match(/^block(?:dust|crack)_(\d+(?:_\d+)?)$/);
  const compact = identifier.replaceAll('_', '');
  const name = Object.hasOwn(vanillaParticleAliases, compact) ? vanillaParticleAliases[compact] : compact;
  const style = Object.hasOwn(vanillaParticleStyles, name) ? vanillaParticleStyles[name] : vanillaParticleStyles.spell;
  const [color, size, sprite = 0] = block ? [blockParticleColors[block[1]] || '#8d887c', .15]
    : style;
  const count = Math.min(vector ? 40 : 80, Math.max(1, particle.count || 1));
  const horizontal = particle.horizontal ?? .08;
  const vertical = particle.vertical ?? horizontal;
  const life = clamp(effect.life ?? 1, 0, 1);
  const age = (effect.duration || 0) * (1 - life);
  const traveled = Math.max(0, (effect.hitspec?.range || 0) - (effect.remaining || 0));
  // Sampled projectiles already leave emitters at their actual turn points.
  const tail = vector && !effect.sampleInterval && effect.kind !== 'projectile-trail'
    ? Math.min(traveled, count * .105, .45 + (effect.speed || 1) * .07) : 0;
  const trailStep = tail / Math.max(1, count - 1);
  const spread = (particle.speed || 0) * age * 3;
  const diameter = particle.size ?? size;
  const cloud = sprite === particleSprite.smoke || sprite === particleSprite.explosion;
  const droplet = sprite === particleSprite.droplet;
  const drift = gentle ? 0 : age * age;
  const fall = droplet || block ? -drift * (droplet ? 1.5 : 1) : cloud ? drift * .5 : 0;
  function distribution(index, channel) {
    const size = Math.sqrt(-2 * Math.log(Math.max(.001, seed(index, channel))));
    return clamp(size * Math.cos(Math.PI * 2 * seed(index, channel + 1)), -2.8, 2.8);
  }
  for (let index = 0; index < count; index += gentle ? 2 : 1) {
    const offset = trailStep * index;
    const px = x - (vector?.[0] || 0) * offset + distribution(index, 71) * (horizontal + spread);
    const py = y - (vector?.[1] || 0) * offset + distribution(index, 79) * (vertical + spread) + fall;
    const pz = z - (vector?.[2] || 0) * offset + distribution(index, 89) * (horizontal + spread);
    const tint = name === 'totem' && index % 2 ? '#79b44e' : particle.color || color;
    const opacity = life * (.92 - (tail ? .61 : .40) * index / count);
    const scale = 1 + (cloud ? age * .65 : 0) - (tail && index > 0 ? .26 * index / count : 0);
    point(px, py, pz, tint, opacity, diameter * scale, sprite);
  }
}

function drawLandingParticles(effect, gentle, point) {
  const { x, y, z, radius, color, secondary = color, life } = effect;
  const age = 1 - life;
  const edge = radius * (gentle ? .6 : .40 + .54 * Math.sqrt(age));
  for (let index = 0; index < 18; index += gentle ? 3 : 1) {
    const angle = TAU * index / 18 + seed(index, 37) * .17;
    const distance = edge * (.83 + seed(index, 81) * .17);
    const height = gentle ? .08 : .09 + Math.sin(age * Math.PI) * (.15 + seed(index, 129) * .38);
    point(x + Math.cos(angle) * distance, y + height, z + Math.sin(angle) * distance,
      index % 3 ? secondary : color, life * .78, index % 3 ? .105 : .16, index % 3 ? 0 : particleSprite.spark);
  }
}

function drawWarpPath(effect, gentle, point) {
  const { x, y, z, end, color, life } = effect;
  const dx = end.x - x;
  const dy = end.y - y;
  const dz = end.z - z;
  const length = Math.hypot(dx, dy, dz);
  const count = Math.max(10, Math.min(108, Math.ceil(length * (gentle ? 6 : 14))));
  for (let index = 0; index <= count; index++) {
    const t = index / count;
    const kink = gentle ? 0 : Math.sin(index * .77) * .11;
    point(x + t * dx + kink * dz / length, y + t * dy + kink, z + t * dz - kink * dx / length,
      color, life * .82, index % 5 ? .092 : .14);
  }
}

function drawHitLink({ x, y, z, end, spacing, color, life }, gentle, point) {
  const dx = end.x - x;
  const dy = end.y - y;
  const dz = end.z - z;
  const length = Math.hypot(dx, dy, dz);
  if (length < spacing) return;
  const stride = spacing * (gentle ? 2 : 1) / length;
  for (let t = 0; t <= 1; t += stride) {
    point(x + t * dx, y + t * dy, z + t * dz, color, life * .95, .13);
  }
}

function drawEigengardeParticles(effect, gentle, point) {
  const { x, y, z, yaw, duration, life, pattern } = effect;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const tick = Math.floor(duration * (1 - life) * 20);
  const fade = Math.min(1, life * 4);
  function emit(count, color, size, coords) {
    // EffectLib advances t for every particle, with a new batch each server tick.
    const head = (tick + 1) * count - 1;
    for (let index = 0; index < count * 2; index += gentle ? 3 : 1) {
      const t = head - index;
      if (t < 0) break;
      const [forward, height, side] = coords(t);
      point(x + sin * forward - cos * side, y + height, z + cos * forward + sin * side,
        color, fade * (1 - .67 * index / (count * 2)), size);
    }
  }
  if (pattern === 'eigengarde-thrust') {
    emit(25, '#6997f3', .113, t => [.1 * t + .5, 1.3, 0]);
    emit(30, '#c1d4fa', .1, t => [.1 * t + .5, 1.6, 0]);
    emit(30, '#c1d4fa', .1, t => [.1 * t + .5, 1.4, 0]);
    emit(30, '#c4a6ff', .11, t => [.1 * t + .5, 1.3, 0]);
    emit(20, '#34383b', -.28, t => [.2 * t, 1 + Math.sin(.2 * t), -Math.cos(.2 * t)]);
    return;
  }
  if (pattern.startsWith('eigengarde-finish-')) {
    const flat = pattern === 'eigengarde-finish-flat';
    const rise = pattern === 'eigengarde-finish-rise';
    const radii = rise ? [3.5, 3.3, 3.1] : [3.7, 3.6, 3.5];
    const counts = rise ? [25, 25, 20] : flat ? [40, 25, 40] : [40, 40, 40];
    const colors = ['#6997f3', '#0b0733', '#000000'];
    for (let layer = 0; layer < radii.length; layer++) {
      emit(counts[layer], colors[layer], .13, t => [
        radii[layer] * Math.sin(.04 * t),
        (flat ? 1.4 : (rise ? 1.3 : .5) + 3 * Math.sin(.03 * t + 1)) + Math.sin(.2 * t) * (seed(t, 55) - .5),
        radii[layer] * Math.cos(.04 * t) + (rise ? 0 : .6),
      ]);
    }
    return;
  }
  const mirrored = ['eigengarde-sweep-back', 'eigengarde-sweep-low', 'eigengarde-sweep-overhead'].includes(pattern);
  const sign = mirrored ? -1 : 1;
  const elevation = pattern === 'eigengarde-sweep-low' ? .55 : pattern === 'eigengarde-sweep-upper' ? 3.55
    : pattern === 'eigengarde-sweep-overhead' ? 4.55 : 1.55;
  emit(25, '#000000', .13, t => [
    3.75 * Math.sin(.04 * t),
    1.5 + Math.cos(.04 * t) * (elevation + .8 * (seed(t, 49) - .5)),
    sign * 3.75 * Math.cos(.04 * t),
  ]);
  emit(35, '#0a386e', .16, t => [
    5 * Math.sin(.04 * t) + Math.sin(.2 * t) * (seed(t, 51) - .5),
    1.5 + Math.cos(.04 * t) * (elevation + .5 * (seed(t, 53) - .5)),
    sign * 5 * Math.cos(.04 * t) + Math.sin(.2 * t) * (seed(t, 57) - .5),
  ]);
  function smoke(t) {
    const angle = .2 * t;
    const wave = Math.sin(angle);
    const arc = Math.cos(angle);
    return [wave * (4.5 + seed(t, 37) - .5),
      1.25 + wave * (seed(t, 39) - .5) + arc * (elevation + seed(t, 41) - .5),
      arc * (sign * 4.5 + seed(t, 43) - .5)];
  }
  emit(7, '#eceef1', -.38, smoke);
  emit(7, '#42454c', -.64, smoke);
}

function drawDraphanonParticles(effect, gentle, point) {
  const { x, y, z, yaw, life, duration, pattern, mirrored } = effect;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const tick = Math.floor(duration * (1 - life) * 20);
  const step = gentle ? 3 : 2;
  const sign = mirrored ? -1 : 1;
  const colors = ['#c70900', '#ad0800', '#610400'];
  function local(forward, height, side, color, alpha, scale) {
    point(x + sin * forward + cos * side, y + height, z + cos * forward - sin * side, color, alpha, scale);
  }
  if (pattern === 'draphanon-bleed') {
    for (let index = 0; index < 45; index += step) {
      const radians = .03 * (tick * 10 - index);
      const alpha = (1 - index / 50) * Math.min(1, life * 4);
      local(Math.cos(radians), 1, Math.sin(radians), '#cc3d3d', alpha, .11);
      local(-Math.cos(radians), 1, -Math.sin(radians), '#353132', alpha, -.29);
    }
    return;
  }
  const basic = pattern === 'draphanon-claw';
  const fog = pattern === 'draphanon-fog-claw';
  const width = fog ? 3 : 5;
  const spread = [ .7, .5, .4 ];
  const offsets = [ -1, -.3, .2 ];
  for (let layer = 0; layer < 3; layer++) {
    for (let index = 0; index < 25; index += step) {
      const t = tick * 25 - 12 + index;
      const angle = t * (basic ? .05 : .028);
      const wave = Math.sin(angle);
      const arc = Math.cos(angle);
      const height = basic ? (.5 + layer) * (arc + 1) : .5 * wave - arc + 1.25 + .5 * layer;
      for (let shade = 0; shade < (basic ? 3 : 2); shade++) {
        const jitter = seed(t + layer, 11 + shade);
        const side = basic ? 4 * wave + offsets[shade] + spread[shade] * jitter
          : width * wave * (1 + (.2 - shade * .05) * jitter) + (fog ? -1.5 : 0) + shade * .3;
        local((basic ? 4 : width) * arc * (fog ? -1 : sign), height, side, colors[basic ? shade : 2 - shade], life, .14);
      }
    }
  }
}

function drawParticleTrail(effect, gentle, point) {
  const { x, y, z, vector, particleTrail } = effect;
  if (!vector || particleTrail === 'hidden') return;
  if (particleTrail === 'mystelia-moon-shot' || particleTrail === 'mystelia-meteor') {
    drawMysteliaTrail(effect, gentle, point);
    return;
  }
  if (particleTrail === 'ceris-combat-orb' || particleTrail === 'ceris-healing-orb') {
    const healing = particleTrail === 'ceris-healing-orb';
    const travel = (effect.hitspec.range || 0) - effect.remaining;
    const spin = travel * .27;
    const opacity = effect.life ?? 1;
    // A fifteen-point EffectLib sphere with the companion witch or heart particles.
    for (let index = 0; index < 15; index += gentle ? 2 : 1) {
      const height = 1 - 2 * (index + .5) / 15;
      const radius = Math.sqrt(1 - height * height);
      const angle = index * 2.39996 + spin;
      const px = x + radius * Math.cos(angle);
      const pz = z + radius * Math.sin(angle);
      point(px, y + height, pz, healing ? '#00d8ff' : '#100918', .94 * opacity, .145);
      if (index % 3 === 0) {
        point(px + .03, y + height + .03, pz, healing ? '#b0f4ff' : '#a364ce', .8 * opacity, .075);
      }
    }
    for (let index = 0; index < 4; index++) {
      const angle = index * 1.57 - spin * 2;
      const px = x + .47 * Math.cos(angle);
      const py = y + .33 * Math.sin(angle * 1.6);
      const pz = z + .47 * Math.sin(angle);
      if (healing) {
        point(px - .045, py + .032, pz, '#ff7cae', .92 * opacity, .10);
        point(px + .045, py + .032, pz, '#ff7cae', .92 * opacity, .10);
        point(px, py - .042, pz, '#ff95b7', .88 * opacity, .088);
      } else {
        point(px, py, pz, '#a353d2', .78 * opacity, -.25);
      }
    }
    return;
  }
  if (particleTrail === 'hidden') return;
  const white = particleTrail === 'david-white-arrow';
  const powered = particleTrail === 'david-powered-arrow';
  const color = effect.particleColor || (white ? '#eeeeee' : '#81de4b');
  const traveled = Math.max(0, (effect.hitspec?.range || 0) - (effect.remaining || 0));
  // The white shot has five red-dust points spaced .2 blocks apart. The green shot draws EquationEffect along its forward axis.
  const points = white ? 5 : gentle ? 9 : 15;
  for (let index = points - 1; index >= 0; index--) {
    const offset = white ? -index * .2 : 2 * Math.sin(index);
    const depth = Math.max(-traveled, offset);
    point(x + vector[0] * depth, y + vector[1] * depth, z + vector[2] * depth, color, .90, white ? .12 : .105);
  }
  const flecks = powered ? 14 : white ? 5 : 3;
  for (let index = 0; index < flecks; index++) {
    const depth = -Math.min(traveled, .3 + index * .28);
    const side = (seed(index, 7) - .5) * .55;
    const rise = (seed(index, 9) - .5) * .55;
    const tint = powered ? (index % 2 ? '#b978e9' : '#6834b3') : white ? (index % 2 ? '#b9e455' : '#ffc357') : '#dad9d2';
    point(x + vector[0] * depth + vector[2] * side, y + vector[1] * depth + rise,
      z + vector[2] * depth - vector[0] * side, tint, .74 - index / flecks * .39, .10);
  }
}

function drawNaelingParticles(pattern, age, life, gentle, point) {
  const tick = Math.floor(age * 20);
  const step = gentle ? 3 : 2;
  const opacity = Math.min(1, 4 * life);
  const cyan = '#2cf2ff';
  const pale = '#93edf3';
  const flip = pattern.endsWith('-left') ? -1 : 1;
  if (pattern === 'naeling-cleanse' || pattern === 'naeling-ready') {
    const cleanse = pattern === 'naeling-cleanse';
    for (let index = 0; index < 24; index += step) {
      const t = tick * 10 - index;
      const alpha = opacity * (1 - index / 30);
      if (cleanse) {
        const bend = .08 * t;
        for (const sign of [-1, 1]) {
          point(sign * Math.sin(bend), 1 + Math.cos(bend), sign * Math.cos(bend), sign > 0 ? '#00d8ff' : '#5cd1e5', alpha, .13);
        }
      } else {
        const burst = Math.sin(.5 * t) * (seed(t, 14) - .5);
        point(2 * burst, burst + .1, 2 * burst, index % 3 ? cyan : '#f3f9ff', alpha * .8, index % 3 ? .095 : -.25);
      }
    }
  } else if (pattern === 'naeling-dash-cloud' || pattern === 'naeling-sr-contact') {
    for (let index = 0; index < 28; index += gentle ? 2 : 1) {
      const spread = pattern === 'naeling-sr-contact' ? 1.1 : age * 5;
      point((seed(index, 23) - .5) * spread, (seed(index, 29) - .5) * spread, (seed(index, 38) - .5) * spread,
        index % 3 ? '#e1f8ff' : cyan, life, index % 3 ? .11 : -.46);
    }
  } else if (pattern === 'naeling-charge') {
    for (let index = 0; index < 38; index += step) {
      const t = Math.max(0, tick * 14 + index - 24);
      const angle = .2 * t;
      const radius = Math.sqrt(.1 * t);
      point(radius * Math.sin(angle) + 1.2, .1, -radius * Math.cos(angle) + .05, index % 2 ? cyan : pale, opacity, .12);
    }
  } else if (pattern === 'naeling-dragon-body' || pattern === 'naeling-dragon-head') {
    const body = pattern === 'naeling-dragon-body';
    const colors = ['#0091ff', '#57b5fd', '#89ccff'];
    const head = Math.min(15, tick) * 10;
    for (let index = 0; index < 35 && index <= head; index += step) {
      const t = head - index;
      const alpha = opacity * (1 - index / 40);
      if (body) {
        for (let layer = 0; layer < 15; layer += 2) {
          point(.2 * t - 10, 6 * Math.sin(.1 * t) + 1 + .2 * layer, .5 * Math.cos(.1 * t) + .1,
            colors[Math.floor(layer / 5)], alpha, .135);
        }
      } else {
        point(.2 * t - 10, 6 * Math.sin(.1 * t) + 2, 3 * Math.cos(.1 * t) + .1, '#99cfff', alpha, .16);
      }
    }
  } else if (pattern.startsWith('naeling-dragon-')) {
    const colors = ['#0091ff', '#4ab1ff', '#a4d8ff'];
    const head = Math.min(10, tick) * 3;
    for (let index = 0; index < 20 && index <= head; index += step) {
      const t = head - index;
      const angle = .3 * t;
      for (let layer = 0; layer < colors.length; layer++) {
        point(.4 * t + 2, 1 + .5 * Math.sin(angle), flip * ((2 + .2 * layer) * Math.cos(angle) + .1),
          colors[layer], opacity * (1 - index / 25), .14);
      }
    }
  } else {
    const thrust = pattern === 'naeling-thrust';
    const boost = pattern.startsWith('naeling-boost-');
    const final = pattern.startsWith('naeling-final-');
    const head = thrust ? Math.min(2, tick) * 20 : Math.min(5, tick) * 5;
    for (let index = 0; index <= Math.max(12, head) && index < 35; index += step) {
      const angle = (thrust ? .4 : final ? .1 : .2) * index;
      const wave = Math.sin(angle);
      const cross = Math.cos(angle);
      const jitter = seed(index, 63) - .5;
      const forward = .5 + wave * jitter * (final ? 4 : 1.5) + (thrust ? .4 * index : (boost ? 2.9 : final ? 3.9 : 5.9) * wave);
      const y = .7 + (thrust ? .9 * wave : (boost || final ? 1 : .5) * cross);
      const side = flip * (cross * (thrust ? .7 : boost ? 2.7 : 3.7) + wave * jitter);
      point(forward, y, side, cyan, life * .92, .135);
      point(forward - .2, y, side - .2 * flip, pale, life, .1);
      if (index % 3 === 0) point(forward, y + .1, side + .15, '#e8fbff', life * .7, index % 2 ? .09 : -.28);
    }
  }
}

const altairDust = '#266fff';
const altairDarkDust = '#1c50b6';
const altairLapis = '#22519c';
const endRod = '#fff9e9';
const spellSmoke = '#44434a';
const spellExplosion = '#bcbcc1';

// EffectLib advances t for each particle, with separate counters for each equation.
function altairRay(color, count, size, rate, linear, offset, rise, side, spread = 1) {
  return { color, count, size, rate, offset: [offset, 1, 0], linear, sin: [0, rise, 0], cos: [0, 0, side], spread: [0, spread, spread] };
}

function altairLift(color, count, size, rate, duration, radius, side, spread = 2.5) {
  return { color, count, size, rate, duration, offset: [side, side ? .5 : 0, 0], sin: [0, radius, 0],
    cos: [0, 0, -radius], spread: [spread, spread, spread] };
}

function altairSweep(side) {
  const layer = (color, count, size, rate, duration, rise, spread = 4.5) => ({ color, count, size, rate, duration,
    offset: [-1, 1, 0], sin: [7.5, 0, 0], cos: [0, rise, side * 4.2], spread: [spread, 0, spread] });
  return [layer(altairDarkDust, 15, .12, .05, .3, 2.5), layer(altairDust, 15, .12, .05, .3, 1),
    layer(altairLapis, 15, .13, .075, .2, 1), layer(spellSmoke, 15, -.5, .15, .2, 1),
    { ...layer(spellExplosion, 2, -.8, 1, .2, 1, 0), offset: [0, 1, 0] }];
}

const altairShotBurst = {
  color: spellExplosion, count: 6, size: -.8, rate: 5, duration: .02, offset: [-3, 1, 0],
  linear: 5, sin: [0, .1, 0], cos: [0, 0, .1], spread: [10, 10, 10],
};

const altairEquations = {
  'altair-left-first': [altairRay(altairDust, 10, .12, .2, .2, -1, 1.5, 1.5),
    altairRay(altairDust, 19, .12, .2, .2, 1, .5, -.5), altairRay(altairDarkDust, 15, .12, .2, .2, 1, .9, .9),
    altairRay(altairDust, 40, .12, .2, .2, -3, .1, .1), altairRay(altairLapis, 40, .13, .2, .2, -3, .1, .1),
    altairRay(endRod, 20, .088, .4, .4, -3, .1, .1), { ...altairShotBurst, count: 4 }],
  'altair-left-second': altairSweep(1),
  'altair-left-third': altairSweep(-1),
  'altair-ascend': [altairLift(altairDarkDust, 15, .12, .05, .2, 5.5, 0),
    altairLift(altairDust, 15, .12, .05, .2, 5.5, 0), altairLift(altairLapis, 15, .13, .075, .15, 5.5, 0),
    altairLift(endRod, 15, .087, .15, .3, 5.5, 0),
    { ...altairLift(spellExplosion, 3, -.8, 1, .2, 7.5, 0, 0), cos: [0, 0, -4.2] },
    ...[-1.5, 1.5].flatMap(side => [altairLift(altairDust, 15, .12, .05, .45, 4.5, side),
      altairLift(spellSmoke, 15, -.55, .3, .15, 4.5, side)])],
  'altair-shift-cut': [altairRay(endRod, 10, .088, .2, .2, -3, 2, 2), altairRay(spellSmoke, 10, -.5, .2, .2, -3, -2, -2),
    ...[-1, 1].flatMap(side => [altairRay(altairDust, 11, .12, .2, .2, -1, 1.5, side * 1.5),
      altairRay(altairDust, 24, .12, .2, .2, 1, .5, side * .5), altairRay(altairDarkDust, 19, .12, .2, .2, 1, .9, side * .9)]),
    altairRay(altairDust, 50, .12, .2, .2, -3, .1, .1), altairRay(altairLapis, 50, .13, .2, .2, -3, .1, .1), altairShotBurst],
};

function drawAltairEquations(effect, equations, age, gentle, point) {
  const yaw = effect.yaw - (effect.pattern === 'altair-ascend' ? Math.PI / 2 : 0);
  const pitch = effect.pattern === 'altair-shift-cut' ? effect.pitch : 0;
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);
  const tick = Math.floor(age * 20);
  for (const [layer, equation] of equations.entries()) {
    const { count, duration = .1, color, size, rate, linear = 0, offset, sin, cos, spread } = equation;
    const end = Math.min(tick, Math.max(0, Math.round(duration * 20) - 1));
    for (let step = end; step >= 0 && tick - step < 4; step--) {
      const alpha = .92 - (tick - step) * .22;
      for (let index = 0; index < count; index += gentle ? 4 : 2) {
        const t = step * count + index;
        const wave = Math.sin(rate * t);
        const cross = Math.cos(rate * t);
        const at = axis => offset[axis] + sin[axis] * wave + cos[axis] * cross
          + spread[axis] * wave * (seed(t + layer * 257, axis + 106) - .5);
        const along = at(0) + linear * t;
        const up = at(1);
        const side = -at(2);
        const forward = along * cosPitch - up * sinPitch;
        const rise = along * sinPitch + up * cosPitch;
        point(effect.x + sinYaw * forward + cosYaw * side, effect.y + rise,
          effect.z + cosYaw * forward - sinYaw * side, color, alpha, size);
      }
    }
  }
}

const kaelicGreen = '#cefbc9';
const kaelicIce = '#d4f4fa';

function drawKaelicParticles(pattern, age, life, gentle, point) {
  const alpha = Math.min(1, life * 4);
  const tick = Math.floor(age * 20);
  if (pattern === 'kaelic-wings') {
    for (let index = 0; index < 32; index += gentle ? 2 : 1) {
      const t = tick * 3 - index;
      if (t < 0) continue;
      const bend = Math.sin(.5 * t);
      const bendSquared = bend * bend;
      const opacity = alpha * (1 - index / 35);
      for (const sign of [-1, 1]) {
        const color = sign > 0 ? kaelicGreen : kaelicIce;
        point(-.2, 1 - .3 * Math.sin(t), sign * (.4 + .2 * Math.sin(t)), color, opacity, .093);
        point(-.2, 1.5 + .9 * bend, sign * (1.8 - bendSquared), color, opacity, .108);
        point(-.2, 2.3 + .5 * bendSquared, sign * (2.45 + 2 * bend), color, opacity, .105);
        point(-.2, 1.8 + 1.9 * bendSquared, sign * (2.45 + 2.5 * bend), color, opacity, .116);
        point(-.5, 1.8 + 1.9 * bendSquared * bendSquared, sign * 2.5 * bend, color, opacity, .108);
        point(-.5, 1.8 + 2.3 * bendSquared * bend, sign * 2.5 * bend, color, opacity, .095);
        const angle = .03 * (tick * 20 - index);
        point(sign * Math.sin(angle), 1, sign * Math.cos(angle), color, opacity, .077);
      }
    }
  } else if (pattern === 'kaelic-charge') {
    for (let index = 0; index < 24; index += gentle ? 2 : 1) {
      const t = tick * 5 + index;
      const jitter = seed(t, 15) - .5;
      const mist = index % 6 === 0;
      const stroke = Math.sin(.5 * t) * jitter;
      point(stroke, 1 + stroke, 2 * stroke, mist ? '#e8f0e6' : index % 2 === 0 ? kaelicGreen : '#f2fefa',
        alpha * .75, mist ? -.22 : .09);
    }
  } else if (pattern === 'kaelic-ultimate' || pattern === 'kaelic-ultimate-rise') {
    const rise = pattern === 'kaelic-ultimate-rise';
    const radius = rise ? 7 : 10;
    const head = tick * 40;
    for (let index = 0; index < 52; index += gentle ? 3 : 2) {
      const t = head - index;
      if (t < 0) break;
      const angle = .03 * t;
      const forward = radius * Math.sin(angle);
      const side = radius * Math.cos(angle);
      const height = .2 + (rise ? .1 * t : 0);
      const opacity = alpha * (1 - index / 65);
      point(forward, height, side, kaelicGreen, opacity, .126);
      point(-forward, height, -side, '#14b56f', opacity, .13);
    }
  }
}

// Translucent point masks sampled from the pack's 화살1.png and 수검.png.
const originIce = '#c8e9ff';
const originImagePalette = {
  l: originIce, b: '#7ac1ff', w: '#efffff', c: '#70e1f9', g: '#755013',
  h: '#ba8534', d: '#303932', m: '#7e7e5e',
};

function originImage(rows, side, height, spacingX, spacingY) {
  return rows.flatMap((row, y) => Array.from(row).flatMap((color, x) =>
    originImagePalette[color] ? [[side - x * spacingX, height - y * spacingY, originImagePalette[color]]] : []));
}

const originArrowImage = originImage([
  '.....ll..w..', '..l......l..', '..l......b..', '..l......l..', '..lll..lll..',
  '..lll..lwl..', '.....ll.....', '...l....l...', '...w.ll.....', '....wll.....',
  '....l..l....', '.....ll.....', '.....ww.....', '.....bl.....', '.....ww.....',
  ...Array(17).fill('......l.....'),
  '.l.l....l.l.', 'l...w..w...w', '..ll.ll.ll..', 'l..b.ll.l..l', '....llll....',
  '...llllll...', '....llll....', '....llll....', '....llll....', '....llll....',
  '.....ll.....', '.....ll.....', '.....ll.....',
], .3425, 1.295, .06, .06);

const originSwordImage = originImage([
  '......dd.......', '..c...gh....w..', '..wc..dd..cww..', '....b.dd.b..w..',
  '......dd.......', 'mc....dd.....ww', '.ddgddgggggdmm.', 'ddwmmgmbmhgmddc',
  '...wwcgdcwww.d.', '....wwccwww....', '..wwwmbcmwww...', '...wwcmmcww....',
  '....wwccww.....', '...wwwccwww....', '....cwcbww.....', '.....wmdwm.....',
  '.....cwww......', '......cw.......',
], 2.16, 3.32, .32, .48);

function drawOriginParticles(pattern, age, life, gentle, local) {
  const sword = pattern === 'origin-sword' || pattern === 'origin-sword-impact';
  if (pattern === 'origin-arrow' || pattern === 'origin-sword') {
    const image = sword ? originSwordImage : originArrowImage;
    const fade = Math.min(1, life * 2.3);
    for (let index = 0; index < image.length; index += gentle ? 2 : 1) {
      const [side, height, color] = image[index];
      local(sword ? 3 : 0, height + (sword ? 4 : 0), side, color, fade * .88, sword ? .23 : .085);
    }
    if (!sword) {
      const head = Math.min(159, (Math.floor(age * 20) + 1) * 40 - 1);
      for (let t = Math.max(0, head - 90); t <= head; t += gentle ? 8 : 4) {
        const drift = (seed(t, 121) - .5) * .25;
        local(drift, 12 - .08 * t, -drift, '#f15f5f', fade * .82, .14);
      }
    }
    return;
  }

  const particles = sword ? 50 : 17;
  const first = Math.max(0, Math.min(sword ? 14 : 11, Math.floor(age * 20)) * particles - 2 * particles);
  const last = Math.min((sword ? 15 : 12) * particles, (Math.floor(age * 20) + 1) * particles);
  const alpha = Math.min(1, life * 3) * .8;
  for (let t = first; t < last; t += gentle ? 5 : 2) {
    const radius = (sword ? 10 : 7) * Math.sin(.0025 * t);
    const angle = (sword ? .05 : .2) * t;
    const forward = radius * Math.sin(angle);
    const side = radius * Math.cos(angle);
    if (sword) {
      local(forward, .25, side, '#9b111e', alpha, .14);
      local(forward + .06, .27, side, '#ffffff', alpha, .10);
    } else {
      local(-forward, -.7, -side, '#ffffff', alpha, .12);
      local(forward, -.7, side, '#cdf4ff', alpha, .105);
    }
  }
}

// Source coordinates are sampled from EffectLib's equations before shipping.
const sourceCurvePoints = new Map();

function drawSourceCurves(effect, gentle, point) {
  const age = Math.max(0, (effect.duration || 0) * (1 - (effect.life ?? 1))) * 1000;
  const linger = 160;
  for (const curve of effect.curves) {
    const { points, color, size, perTick, period, yawOffset = 0, speed = 0 } = curve;
    if (!sourceCurvePoints.has(points)) {
      sourceCurvePoints.set(points, Float32Array.from(points.split(','), Number));
    }
    const path = sourceCurvePoints.get(points);
    const spacing = period * 50;
    const frameWidth = perTick * 3;
    const start = Math.max(0, Math.ceil((age - linger) / spacing));
    const end = Math.min(path.length / frameWidth - 1, Math.floor((age + 1e-4) / spacing));
    const yaw = curve.fixed ? 0 : effect.yaw + yawOffset * Math.PI / 180;
    const pitch = curve.orientPitch ? effect.pitch : 0;
    const cosYaw = Math.cos(yaw);
    const sinYaw = Math.sin(yaw);
    const cosPitch = Math.cos(pitch);
    const sinPitch = Math.sin(pitch);
    for (let frame = start; frame <= end; frame++) {
      const elapsed = Math.max(0, age - frame * spacing);
      const life = 1 - elapsed / linger;
      const drift = Math.min(2, speed) * elapsed / 320;
      for (let cursor = 0; cursor < frameWidth; cursor += gentle ? 6 : 3) {
        const index = frame * frameWidth + cursor;
        const forward = path[index];
        const up = path[index + 1];
        const side = path[index + 2];
        const planar = cosPitch * forward - sinPitch * up;
        const nudge = speed ? (seed(index, 53) - .5) * drift : 0;
        point(
          effect.x + sinYaw * planar + cosYaw * side + nudge,
          effect.y + sinPitch * forward + cosPitch * up + drift * .4,
          effect.z + cosYaw * planar - sinYaw * side - nudge,
          color, life * .9, size,
        );
      }
    }
  }
}

function drawMysteliaTrail(effect, gentle, point) {
  const { x, y, z, vector, yaw, life = 1, particleTrail } = effect;
  const meteor = particleTrail === 'mystelia-meteor';
  const spread = meteor ? 1.5 : 1;
  const angle = yaw || Math.atan2(vector[0], vector[2]);
  const sideX = Math.cos(angle);
  const sideZ = -Math.sin(angle);
  const thickness = Math.hypot(vector[0], vector[2]);
  const colors = meteor ? ['#22e8f6', '#e1feff', '#42454c'] : ['#a9d3fd', '#1fb4bf', '#e1feff', '#22e8f6'];
  const head = Math.floor((effect.hitspec.range - effect.remaining) * 9);
  for (let index = 0; index < (meteor ? 26 : 44); index += gentle ? 3 : 2) {
    const t = head + index;
    const phase = t * (meteor ? .1 : .05);
    const radius = spread * (.62 + seed(t, 17) * .38);
    const side = Math.cos(phase) * radius;
    const rise = Math.sin(phase) * radius;
    const depth = -(index / 44) * (meteor ? 1.8 : 1.1);
    const color = colors[index % colors.length];
    point(x + sideX * side + vector[0] * depth - vector[1] * Math.sin(angle) * rise,
      y + thickness * rise + vector[1] * depth,
      z + sideZ * side + vector[2] * depth - vector[1] * Math.cos(angle) * rise,
      color, life * .88, color === '#42454c' ? -.4 : .13);
  }
}

function drawRelicParticles(pattern, age, life, gentle, local) {
  const step = gentle ? 4 : 2;
  const alpha = Math.min(1, life * 3);
  const tick = Math.floor(age * 20);
  if (pattern.startsWith('lorvan-quake-')) {
    const reach = Number(pattern.slice('lorvan-quake-'.length));
    const head = (tick + 1) * 26;
    for (let t = Math.max(0, head - 76); t < head; t += step) {
      const radius = 10 * Math.cos(.005 * t);
      const forward = radius * Math.cos(.12 * t);
      const side = radius * Math.sin(.12 * t);
      local(forward, .15, side, '#745238', alpha, .17);
      local(-forward, .15, -side, '#c14508', alpha, .12);
    }
    if (age < .25) {
      const corner = reach - 2;
      for (const [forward, side] of [[reach, 0], [-reach, 0], [0, reach], [0, -reach],
        [corner, corner], [corner, -corner], [-corner, corner], [-corner, -corner]]) {
        for (let t = 1; t < 80; t += step * 2) {
          const radius = 3.3 * Math.sin(.002 * (150 - 2 * t));
          local(forward + radius * Math.sin(150 - t), .08 * t - .4 + age * .6,
            side + radius * Math.cos(150 - t), '#8e6846', 1 - age * 4, .16);
        }
      }
    }
    return;
  }
  if (pattern === 'mystelia-moon-sigil') {
    const count = gentle ? 48 : 94;
    for (let index = 0; index < count; index++) {
      const angle = index / count * Math.PI * 2 + age * .8;
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      local(2, 2 + 5 * sin, 5 * cos, '#a9faff', alpha, .135);
      local(2, 2 - 4 * sin, -4 * cos, '#e1feff', alpha, .12);
      local(2, 2 + 3 * sin ** 3, 3 * cos ** 3, '#e1feff', alpha, .12);
    }
    return;
  }
  if (pattern.startsWith('mystelia-impact-')) {
    const large = pattern.endsWith('-18');
    const count = large ? 65 : 45;
    for (let index = 0; index < count; index += gentle ? 2 : 1) {
      const angle = tick * .42 + index * 2.39996;
      const extent = (large ? 10 : 7) * Math.min(.8, age * 1.65);
      const spread = extent * (.28 + seed(index, 2) * .72);
      const height = .08 + spread * seed(index, 19) * .46;
      local(spread * Math.cos(angle), height, spread * Math.sin(angle),
        index % 4 ? '#c1c5cd' : '#42454c', life * .82, index % 4 ? -.57 : -.81);
      if (index % 3 === 0) local(spread * Math.cos(angle), .12, spread * Math.sin(angle), '#0a4486', alpha, .18);
    }
    return;
  }

  const thrust = pattern === 'valgarion-thrust';
  const shout = pattern === 'valgarion-shout';
  const count = shout ? 12 : thrust ? 40 : 70;
  const head = (tick + 1) * count;
  for (let t = Math.max(0, head - count * 2); t < head; t += step) {
    const curve = Math.sin(.004 * t);
    const turn = Math.cos(400 * t);
    const forward = shout ? .2 + .1 * t : .8 + (thrust ? -3 * Math.cos(.004 * t) * turn + .01 * t : 4 * Math.cos(.004 * t) * turn);
    const height = 2 + (shout ? -2 * curve * Math.sin(400 * t) : thrust ? 3 * curve * Math.sin(400 * t) : .2 * Math.sin(.02 * t) * Math.sin(200 * t));
    const side = (shout ? 2 : thrust ? 3 : -4) * curve * turn;
    local(forward, height, side - (shout ? .8 : 0), '#f7deac', alpha, .14);
    local(forward, height, -side - (shout ? .8 : 0), '#f6ac17', alpha, .13);
  }
}

function drawParticleImage({ x, y, z, yaw, life, duration, image }, gentle, point) {
  const { pixels, size, rotation, angularVelocity, forward = 0 } = image;
  const sine = Math.sin(image.fixed ? 0 : yaw);
  const cosine = Math.cos(image.fixed ? 0 : yaw);
  const opacity = Math.min(1, life * 2);
  const step = Math.floor(duration * (1 - life) / (.05 * (image.period || 1)));
  function orient(vector, angles) {
    const [a, b, c] = angles;
    const [vx, vy, vz] = vector;
    const firstY = vy * Math.cos(a) - vz * Math.sin(a);
    const firstZ = vy * Math.sin(a) + vz * Math.cos(a);
    const nextX = firstZ * Math.sin(b) + vx * Math.cos(b);
    return [nextX * Math.cos(c) - firstY * Math.sin(c), nextX * Math.sin(c) + firstY * Math.cos(c),
      firstZ * Math.cos(b) - vx * Math.sin(b)];
  }
  let across = [1, 0, 0];
  let vertical = [0, 1, 0];
  if (rotation) {
    across = orient(across, rotation);
    vertical = orient(vertical, rotation);
  }
  if (angularVelocity && step > 0) {
    const angle = angularVelocity.map(value => value * step);
    across = orient(across, angle);
    vertical = orient(vertical, angle);
  }
  for (let i = 0; i < pixels.length; i += gentle ? 6 : 3) {
    const horizontal = pixels[i];
    const height = pixels[i + 1];
    const side = across[0] * horizontal + vertical[0] * height;
    const depth = across[2] * horizontal + vertical[2] * height + forward;
    point(x + cosine * side + sine * depth, y + across[1] * horizontal + vertical[1] * height,
      z - sine * side + cosine * depth, pixels[i + 2], opacity, size);
  }
}

function drawSourceParticles(effect, gentle, point) {
  if (effect.image) {
    drawParticleImage(effect, gentle, point);
    return;
  }
  if (effect.curves) {
    drawSourceCurves(effect, gentle, point);
    return;
  }
  const life = clamp(effect.life ?? 1, 0, 1);
  if (!life) return;
  const age = Math.max(0, effect.age ?? (effect.duration || 0) * (1 - life));
  const yaw = effect.yaw || 0;
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const { x, y, z, pattern } = effect;
  function local(forward, height, side, color, alpha, diameter) {
    point(x + sin * forward + cos * side, y + height, z + cos * forward - sin * side, color, alpha, diameter);
  }

  if (pattern?.startsWith('lorvan-quake-') || pattern?.startsWith('mystelia-') || pattern?.startsWith('valgarion-')) {
    drawRelicParticles(pattern, age, life, gentle, local);
    return;
  }
  if (pattern?.startsWith('origin-')) {
    drawOriginParticles(pattern, age, life, gentle, local);
    return;
  }
  if (pattern?.startsWith('kaelic-')) {
    drawKaelicParticles(pattern, age, life, gentle, local);
    return;
  }
  if (pattern?.startsWith('naeling-')) {
    drawNaelingParticles(pattern, age, life, gentle, local);
    return;
  }
  if (pattern?.startsWith('floren-')) {
    const petals = pattern === 'floren-petals';
    const ascending = pattern === 'floren-ascending';
    const crossing = pattern === 'floren-crossing';
    const spinning = pattern === 'floren-spinning';
    const flip = effect.mirrored ? -1 : 1;
    const count = crossing ? 38 : petals ? 36 : 24;
    for (let i = 0; i < count; i += gentle ? 2 : 1) {
      const t = i + Math.min(2, age * 12) * 5;
      const angle = t * (ascending ? .132 : spinning ? .15 : .145);
      const forward = crossing ? -6.2 + .41 * t : petals ? 1.55 * Math.cos(-.3 * t) :
        (ascending ? 3.9 : spinning ? 3.5 : 3.7) * Math.sin(angle) + .25;
      const height = crossing ? 5.4 - .135 * t : petals ? 1.25 + .3 * Math.sin(t * .15) :
        ascending ? .35 + .115 * t : .8 + .24 * Math.sin(angle);
      const side = flip * (crossing ? 4.9 - .325 * t : petals ? 1.65 * Math.sin(-.3 * t) :
        (spinning ? 3.5 : 3.35) * Math.cos(angle));
      local(forward, height, side, petals ? '#ffdce7' : '#ff91b8', life * .94, petals ? .105 : .125);
      if (!petals) local(forward + .06, height + .09, side + .11, '#fff1f5', life * .82, .085);
    }
    return;
  }

  if (altairEquations[pattern]) {
    drawAltairEquations(effect, altairEquations[pattern], age, gentle, point);
  } else if (pattern === 'altair-draw') {
    const t = Math.min(59, Math.floor(age * 20)) * 30;
    for (let back = 0; back < 124 && back <= t; back += gentle ? 4 : 2) {
      const angle = .03 * (t - back);
      const opacity = Math.min(.9, life * 8) * (1 - back / 125);
      const dx = 7 * Math.sin(angle);
      const dz = 7 * Math.cos(angle);
      point(x + dx, y + .2, z + dz, '#0100ff', opacity, .126);
      point(x - dx, y + .2, z - dz, altairLapis, opacity, .137);
    }
  } else if (pattern === 'altair-field') {
    // EquationEffect increments t once per emitted particle and runs once per tick.
    const head = Math.floor(Math.min(age, 4) * 20) * 15;
    const dustFade = 1 - clamp((age - 4) / .29, 0, 1);
    for (let back = 0; back < 110 && back <= head && dustFade > 0; back += gentle ? 3 : 2) {
      const t = head - back;
      const orbit = .03 * t;
      const forward = 7 * Math.sin(orbit);
      const side = 7 * Math.cos(orbit);
      const height = -2 * Math.sin(.01 * t) + 3;
      const alpha = dustFade * (1 - back / 126);
      local(forward, height, side, '#1c50b6', alpha, .135);
      local(forward, height, -side, '#111318', alpha, .122);
    }
    const tick = Math.floor(age * 20);
    for (let back = 0; back < 16 && back <= tick; back += gentle ? 2 : 1) {
      const t = tick - back;
      const swing = Math.sin(.1 * t);
      const cross = Math.cos(.1 * t);
      const spread = swing * (seed(t, 19) - .5);
      const alpha = Math.min(.74, life * 4) * (1 - back / 17);
      local(5 * swing + spread, back * .021, 5 * cross + spread, '#36343b', alpha, -.55 - back * .026);
      local(-5 * swing + spread, cross + back * .021, -5 * cross + spread, '#35323a', alpha, -.58 - back * .025);
    }
    // The stationary carrier lifts the repeated ColoredImageEffect. Its second carrier starts at Y+3.5 on tick 55.
    const glyphFade = Math.min(1, life * 5);
    for (const [side, height, color, alpha] of altairGlyph) {
      local(-2, height - 2 + .5 * age, side, color, alpha * glyphFade, .145);
      if (age >= 2.75 && age <= 3.95) {
        const second = Math.min(1, (3.95 - age) * 9);
        local(-2, height + .5, side, color, alpha * second, .145);
      }
    }
  } else if (pattern === 'altair-burst' || pattern === 'altair-explosion') {
    const explosion = pattern === 'altair-explosion';
    for (let index = 0; index < 40; index += gentle ? 2 : 1) {
      const t = Math.floor(age * 20) * 40 + index;
      const side = -7 * Math.cos(explosion ? 3 * t : .03 * t);
      const forward = 7 * Math.sin(explosion ? 3 * t : .03 * t);
      local(forward, -2 * Math.sin(.01 * t) + 3, side, explosion ? '#bcbcc1' : '#111319', life * .78, explosion ? -.70 : .13);
    }
    for (let index = 0; index < 30; index += gentle ? 2 : 1) {
      const t = Math.floor(age * 20) * 15 + index;
      const angle = (index < 15 ? .075 : explosion ? .05 : .15) * t;
      const jitter = (seed(t, 32) - .5) * 7;
      local((7.5 + jitter) * Math.sin(angle) - 1, Math.cos(angle) + 1, -(7.5 + jitter) * Math.cos(angle),
        index < 15 ? '#266fff' : '#4d4b56', life * .8, index < 15 ? .16 : -.64);
    }
  } else if (pattern === 'david-buff') {
    for (let echo = 0; echo < 7; echo++) {
      const elapsed = age - echo * .05;
      if (elapsed < 0) continue;
      const angle = Math.PI * elapsed;
      const tick = Math.floor(elapsed * 20);
      for (const sign of [-1, 1]) {
        for (let index = 0; index < 6; index += gentle ? 2 : 1) {
          const forward = sign * Math.sin(angle) * 2 + (seed(tick + index, 41) - .5) * .6;
          const side = sign * Math.cos(angle) * 2 + (seed(tick + index, 57) - .5) * .6;
          local(forward, .2 + (seed(tick + index, 48) - .5) * .6, side, index < 3 ? '#70d04f' : '#fff9df',
            Math.min(1, life * 4) * (.9 - echo * .102), index < 3 ? .12 : .073);
        }
      }
    }
  } else if (pattern === 'david-muzzle') {
    for (let index = 0; index < 30; index += gentle ? 2 : 1) {
      local(1.5, .5 * Math.sin(index) + 1, .5 * Math.cos(index), '#81de4b', life, .085);
    }
  } else if (pattern === 'david-shift-left-sigil') {
    const alpha = Math.min(.88, life * 5);
    for (const [forward, side, color] of davidSigil) local(forward, 1.2, side, color, alpha, .13);
    for (let index = 0; index < 15; index++) {
      const wave = Math.sin(Math.floor(age * 20) * 15 + index);
      local(-2.8 + 2.1 * wave, 1.2, 2.1 * wave + 2.1, '#c6c6c6', alpha, .11);
      local(-2.8 - 2.1 * wave, 1.2, 2.1 * wave - 2.1, '#c6c6c6', alpha, .11);
      local(-.8 + 4 * wave, 1.2, 0, '#d1ffd3', alpha, .11);
    }
  } else if (pattern === 'david-ultimate-charge' || pattern === 'david-ultimate-orb') {
    const orb = pattern === 'david-ultimate-orb';
    const count = orb ? 6 : 36;
    const tick = Math.floor(age * 20);
    const alpha = Math.min(.9, life * 4);
    for (let index = 0; index < count * 3; index += gentle ? 2 : 1) {
      const t = Math.max(0, tick * count - index);
      const wave = Math.sin(.006 * t);
      const radius = wave * (orb ? .625 : 3.75);
      const angle = t * (orb ? 2.5 : 1.5);
      if (orb) {
        local(0, radius * Math.sin(angle), radius * Math.cos(angle), '#abf200', alpha, .11);
      } else {
        const forward = radius * Math.sin(angle);
        const side = radius * Math.cos(angle);
        local(forward, .1, side, '#1ddb16', alpha, .135);
        local(forward, .1, side, '#ffffff', alpha, .063);
      }
    }
  } else if (pattern === 'david-vortex') {
    const current = Math.floor(age * 2);
    for (let ring = Math.max(0, current - 1); ring <= current; ring++) {
      const elapsed = age - ring * .5;
      if (elapsed >= .8) continue;
      const radius = 10 - Math.floor(elapsed * 20) * .6;
      const alpha = Math.min(.87, life * 8) * (1 - elapsed / .95);
      for (let index = 0; index < 50; index += gentle ? 2 : 1) {
        const latitude = (index + .5) / 25 - 1;
        const angle = index * 2.39996 + ring * 1.03 + elapsed * .35;
        const flat = radius * Math.sqrt(1 - latitude * latitude);
        local(flat * Math.sin(angle), radius * latitude, flat * Math.cos(angle), '#cef279', alpha, .13);
        local(flat * Math.sin(angle + .13), radius * latitude, flat * Math.cos(angle + .13), '#ffffff', alpha, .082);
      }
    }
  } else if (pattern === 'david-dash' || pattern === 'david-powered-impact' || pattern === 'david-shift-impact') {
    const dash = pattern === 'david-dash';
    const shift = pattern === 'david-shift-impact';
    const count = dash ? 25 : shift ? 50 : 135;
    const horizontal = dash ? .6 : shift ? 2 : 3;
    const vertical = dash ? .7 : horizontal;
    for (let index = 0; index < count; index += gentle ? 2 : 1) {
      const smoke = dash ? !index : !shift && index >= 115;
      const radius = smoke ? horizontal : horizontal + age * (dash ? .65 : 1.1);
      const color = dash ? (index < 13 ? '#f6cc54' : '#79d54d') :
        index < (shift ? 20 : 35) ? '#ac6be2' : index < (shift ? 35 : 60) ? '#f5e6fb' : '#7249b4';
      local((seed(index, 71) * 2 - 1) * radius, (seed(index, 81) * 2 - 1) * vertical + (dash ? .4 : age * .38),
        (seed(index, 97) * 2 - 1) * radius, smoke ? '#d8d7d2' : color, life * .83, smoke ? -.91 : .10);
    }
  }
}

const skyFragment = `
  precision mediump float;
  uniform vec3 uForward;
  uniform vec3 uRight;
  uniform vec3 uUp;
  uniform vec2 uSpread;
  uniform float uNightmare;
  uniform float uNightmareVeil;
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
    vec3 night = mix(vec3(.23,.13,.19), vec3(.033,.031,.067), height);
    vec3 eclipseDirection = normalize(vec3(.08,.32,.94));
    float eclipse = length(ray - eclipseDirection);
    night += vec3(.34,.087,.073) * exp(-eclipse * 7.8);
    night += vec3(.59,.19,.105) * exp(-abs(eclipse-.109) * 148.);
    night *= mix(.32, 1., smoothstep(.102,.113,eclipse));
    float veil = sin(ray.x * 38. + sin(ray.z * 13.) * 2.8 + ray.y * 28.);
    night += dusk * max(0.,veil) * vec3(.049,.013,.019);
    night = mix(night, vec3(.081,.043,.069), uNightmareVeil * .78);
    sky = mix(sky, night, uNightmare);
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

function sightCamera(x, y, z, focus) {
  const dx = focus.x - x;
  const dy = focus.y - y;
  const dz = focus.z - z;
  return camera({ x, y, z, yaw: Math.atan2(dx, dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) });
}

function dummyOpacity(dummy, viewpoint) {
  const heightGap = Math.max(dummy.y - viewpoint.y, viewpoint.y - dummy.y - 1.8, 0);
  const separation = Math.hypot(viewpoint.x - dummy.x, viewpoint.z - dummy.z, heightGap);
  const fraction = clamp((separation - .42) / .64, 0, 1);
  return fraction * fraction * (3 - 2 * fraction);
}

function chaseOffset(player, nightmare) {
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
    limit(player.x, offset.x, nightmare ? -20.55 : -11.15, nightmare ? 20.55 : 11.15),
    limit(player.z, offset.z, nightmare ? -11.55 : -5.68, nightmare ? 32.55 : 21.22),
    limit(player.y, offset.y, .52, Infinity),
  ), 0, 1);
  return { ...offset, clearance };
}

function chaseView(player, dummy, eye) {
  const pitch = player.pitch || 0;
  const yaw = player.yaw || 0;
  const horizontal = Math.cos(pitch);
  const forward = [Math.sin(yaw) * horizontal, Math.sin(pitch), Math.cos(yaw) * horizontal];
  const distance = dummy.visible === false ? 6 : clamp(
    (dummy.x - player.x) * forward[0] + (dummy.y + 1.04 - player.y) * forward[1] + (dummy.z - player.z) * forward[2],
    2.7, 16,
  );
  // Focus on the attack ray at the dummy's depth without switching on contact.
  const focus = {
    x: player.x + forward[0] * distance,
    y: player.y + forward[1] * distance,
    z: player.z + forward[2] * distance,
  };
  return sightCamera(eye.x, eye.y, eye.z, focus);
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

function swingAmount(progress) {
  return progress < .40 ? Math.sin(progress / .40 * Math.PI / 2) :
    Math.cos((progress - .40) / .60 * Math.PI / 2) ** 2;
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

function uploadMesh(gl, mesh, vertices, usage = gl.STATIC_DRAW) {
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertices instanceof Float32Array ? vertices : new Float32Array(vertices), usage);
  mesh.count = vertices.length / 7;
  return mesh;
}

function meshBuffer(gl, vertices, usage) {
  return uploadMesh(gl, { buffer: gl.createBuffer() }, vertices, usage);
}

/** Render the courtyard, procedural fighter, and normalized Beryndia weapon boxes. */
export function createArenaRenderer(canvas, weapon, accent, opponents = []) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, stencil: false });
  if (!gl) throw new Error('WebGL is unavailable for the training arena.');
  const world = createProgram(gl, vertexShader, fragmentShader(true));
  let sky;
  let effectsProgram;
  let particleProgram;
  try {
    sky = createProgram(gl, skyVertex, skyFragment);
    effectsProgram = createProgram(gl, effectVertex, fragmentShader());
    particleProgram = createProgram(gl, particleVertex, particleFragment);
  } catch (error) {
    gl.deleteProgram(world);
    if (sky) gl.deleteProgram(sky);
    if (effectsProgram) gl.deleteProgram(effectsProgram);
    throw error;
  }

  const position = gl.getAttribLocation(world, 'aPosition');
  const color = gl.getAttribLocation(world, 'aColor');
  const matrix = gl.getUniformLocation(world, 'uMatrix');
  const tintUniform = gl.getUniformLocation(world, 'uTint');
  const opacityUniform = gl.getUniformLocation(world, 'uOpacity');
  const terrainUniform = gl.getUniformLocation(world, 'uTerrain');
  const fog = gl.getUniformLocation(world, 'uFogRange');
  const fogColor = gl.getUniformLocation(world, 'uFogColor');
  const skyCorner = gl.getAttribLocation(sky, 'aCorner');
  const skyForward = gl.getUniformLocation(sky, 'uForward');
  const skyRight = gl.getUniformLocation(sky, 'uRight');
  const skyUp = gl.getUniformLocation(sky, 'uUp');
  const skySpread = gl.getUniformLocation(sky, 'uSpread');
  const skyNightmare = gl.getUniformLocation(sky, 'uNightmare');
  const skyNightmareVeil = gl.getUniformLocation(sky, 'uNightmareVeil');
  const effectPosition = gl.getAttribLocation(effectsProgram, 'aPosition');
  const effectShade = gl.getAttribLocation(effectsProgram, 'aShade');
  const effectInstance = ['aPose', 'aSize', 'aPalette'].map(name => gl.getAttribLocation(effectsProgram, name));
  const effectsMatrix = gl.getUniformLocation(effectsProgram, 'uMatrix');
  const effectsFog = gl.getUniformLocation(effectsProgram, 'uFogRange');
  const effectsFogColor = gl.getUniformLocation(effectsProgram, 'uFogColor');
  const particlePosition = gl.getAttribLocation(particleProgram, 'aPosition');
  const particleColor = gl.getAttribLocation(particleProgram, 'aColor');
  const particleDiameter = gl.getAttribLocation(particleProgram, 'aDiameter');
  const particleSpriteAttribute = gl.getAttribLocation(particleProgram, 'aSprite');
  const particleMatrix = gl.getUniformLocation(particleProgram, 'uMatrix');
  const particleScale = gl.getUniformLocation(particleProgram, 'uPixelsPerBlock');
  const particleStride = 9;
  const particleStrideBytes = particleStride * Float32Array.BYTES_PER_ELEMENT;
  const maxParticles = 1600;
  const particleValues = new Float32Array(maxParticles * particleStride);
  const particleBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, particleBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, particleValues.byteLength, gl.DYNAMIC_DRAW);
  let particleCount = 0;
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
  let nightmareTerrain;
  const dummyMesh = meshBuffer(gl, targetMesh ||= new Float32Array(trainingDummy()));
  const facingMesh = meshBuffer(gl, targetFrontMesh ||= new Float32Array(dummyFrontMarker()));
  let heldModel = weapon;
  let heldAccent = accent;
  let gear = heldGear(weapon);
  const weaponMesh = meshBuffer(gl, gear.vertices);
  const fighter = arenaFighter(accent);
  const fighterMeshes = {
    body: meshBuffer(gl, fighter.body), arm: meshBuffer(gl, fighter.arm), leg: meshBuffer(gl, fighter.leg),
  };
  const rivalMeshes = opponents.length && Object.fromEntries(Object.entries(arenaFighter('#c45457', true))
    .map(([part, vertices]) => [part, meshBuffer(gl, vertices)]));
  const rivalWeapons = new Map(opponents.map(item => {
    const rivalGear = heldGear(item.model);
    return [item.key, { mesh: meshBuffer(gl, rivalGear.vertices), count: rivalGear.gearCount }];
  }));
  const shadow = [];
  flatRing(shadow, 0, .013, 0, .46, .21, SHADE, .18, 24);
  flatRing(shadow, 0, .014, 0, .39, 0, SHADE, .27, 24);
  const shadowBuffer = meshBuffer(gl, shadow);
  const skyBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  let hit = mix(accent, '#ffe9c2', .48);
  const haze = rgb(FOG);
  const nightmareHaze = rgb('#332432');
  const nightmareVeilHaze = rgb('#20121d');
  let wasInNightmare;
  let nightmareEnteredAt = -Infinity;
  const eyeSpace = camera({ x: 0, y: 0, z: 0 }).matrix;
  const clearTint = [0, 0, 0, 0];
  let hitTint = [...hit, 0];
  const allyTint = [.43, .90, .79, .3];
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

  function beginWorld(lighting) {
    gl.useProgram(world);
    gl.uniform3fv(fogColor, lighting.color);
    gl.uniform2f(fog, lighting.near, lighting.far);
  }

  function drawSky(cameraBasis, scale, nightmare, veil) {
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
    gl.uniform1f(skyNightmare, nightmare ? 1 : 0);
    gl.uniform1f(skyNightmareVeil, veil);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (skyCorner !== position && skyCorner !== color) gl.disableVertexAttribArray(skyCorner);
    gl.depthMask(true);
  }

  function drawMesh(mesh, transformMatrix, overlay = clearTint, count = mesh.count, opacity = 1) {
    const terrainSurface = mesh === terrain;
    if (terrainSurface) gl.uniform1f(terrainUniform, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    gl.enableVertexAttribArray(position);
    gl.enableVertexAttribArray(color);
    gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 28, 0);
    gl.vertexAttribPointer(color, 4, gl.FLOAT, false, 28, 12);
    gl.uniformMatrix4fv(matrix, false, transformMatrix);
    gl.uniform4fv(tintUniform, overlay);
    gl.uniform1f(opacityUniform, opacity);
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
    const palette = rgb(effect.color || heldAccent);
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

  function queueParticle(x, y, z, color, alpha, diameter, sprite = 0) {
    if (particleCount >= maxParticles || alpha < .03) return;
    const offset = particleCount++ * particleStride;
    const tint = rgb(color);
    particleValues[offset] = x;
    particleValues[offset + 1] = y;
    particleValues[offset + 2] = z;
    particleValues[offset + 3] = tint[0];
    particleValues[offset + 4] = tint[1];
    particleValues[offset + 5] = tint[2];
    particleValues[offset + 6] = alpha;
    particleValues[offset + 7] = diameter;
    particleValues[offset + 8] = sprite;
  }

  function queueWarpEcho(effect, gentle) {
    const { variant, phase, x, y, z, yaw = 0 } = effect;
    if (variant === 'realm' && phase === 'departure') return false;
    const life = clamp(effect.life, 0, 1);
    if (!(life > 0)) return false;
    const [color, secondary] = warpColors[variant] || warpColors.blink;
    const arrival = phase === 'arrival';
    const queued = queueEffect({ style: 'halo', x, y, z, yaw, radius: arrival ? .74 : .56,
      life: life * (arrival ? .82 : .54), color, secondary }, gentle);
    if (gentle) return queued;
    const directional = arrival && (variant === 'front' || variant === 'behind');
    const sparks = arrival ? 12 : 7;
    const radius = (arrival ? .49 : .37) + (1 - life) * .28;
    const bearing = yaw + (variant === 'behind' ? Math.PI : 0);
    for (let i = 0; i < sparks; i++) {
      const angle = bearing + (i / sparks - .5) * (directional ? Math.PI * 1.45 : TAU);
      const streak = seed(i, 39);
      queueParticle(x + Math.sin(angle) * radius, y + .09 + streak * .30 + (1 - life) * .33,
        z + Math.cos(angle) * radius, i % 3 ? color : secondary, life * (arrival ? .71 : .40), .075 + streak * .035);
    }
    return queued;
  }

  function drawParticles(worldCamera) {
    if (!particleCount) return;
    gl.useProgram(particleProgram);
    gl.uniformMatrix4fv(particleMatrix, false, worldCamera);
    gl.uniform1f(particleScale, gl.drawingBufferHeight * projection[5] * .5);
    gl.bindBuffer(gl.ARRAY_BUFFER, particleBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, particleValues.subarray(0, particleCount * particleStride));
    gl.enableVertexAttribArray(particlePosition);
    gl.enableVertexAttribArray(particleColor);
    gl.enableVertexAttribArray(particleDiameter);
    gl.enableVertexAttribArray(particleSpriteAttribute);
    gl.vertexAttribPointer(particlePosition, 3, gl.FLOAT, false, particleStrideBytes, 0);
    gl.vertexAttribPointer(particleColor, 4, gl.FLOAT, false, particleStrideBytes, 12);
    gl.vertexAttribPointer(particleDiameter, 1, gl.FLOAT, false, particleStrideBytes, 28);
    gl.vertexAttribPointer(particleSpriteAttribute, 1, gl.FLOAT, false, particleStrideBytes, 32);
    gl.drawArrays(gl.POINTS, 0, particleCount);
    gl.disableVertexAttribArray(particlePosition);
    gl.disableVertexAttribArray(particleColor);
    gl.disableVertexAttribArray(particleDiameter);
    gl.disableVertexAttribArray(particleSpriteAttribute);
  }

  function drawSceneEffects(frame, worldCamera, gentle, showFighter, targetOpacity, lighting) {
    for (const pool of pools.values()) pool.count = 0;
    particleCount = 0;
    const { dummy, effects = [] } = frame;
    const nightmare = frame.realm === 'nightmare';
    let queued = 0;
    const strength = dummy.visible === false ? 0 : clamp(dummy.hit || 0, 0, 1);
    if (strength > 0 && queueEffect({
      style: 'halo', x: dummy.x, y: dummy.y + .027, z: dummy.z, yaw: 0,
      radius: .42 + (1 - strength) * .49, life: strength, color: hit,
    }, gentle)) queued++;
    if (targetOpacity > 0 && dummy.stunned) {
      for (let i = 0; i < 12; i++) {
        const angle = (gentle ? 0 : frame.now * 3) + i / 12 * TAU;
        queueParticle(dummy.x + Math.cos(angle) * .36, dummy.y + 1.98 + .05 * (i % 2),
          dummy.z + Math.sin(angle) * .36, dummy.suspended ? '#bd97f0' : '#fff2a6', .94 * targetOpacity, .093);
      }
    }
    if (!frame.duel && frame.mode === 'healing' && queueEffect({
      style: 'halo', x: dummy.x, y: .028, z: dummy.z, yaw: 0,
      radius: .53, life: .76, color: '#81d6b7',
    }, gentle)) queued++;
    if (frame.duel?.telegraph && targetOpacity > 0 && queueEffect({
      style: 'halo', x: dummy.x, y: dummy.y + .03, z: dummy.z,
      radius: .94, life: gentle ? .81 : .76 + Math.sin(frame.now * 14) * .17, color: '#ffae72',
    }, gentle)) queued++;
    for (let index = effects.length - 1; index >= 0; index--) {
      const effect = effects[index];
      if (effect.realm && effect.realm !== frame.realm) continue;
      if (effect.kind === 'warp-echo') {
        if (queued < maxEffects && queueWarpEcho(effect, gentle)) queued++;
      } else if (effect.kind === 'warp-path') drawWarpPath(effect, gentle, queueParticle);
      else if (effect.kind === 'hit-link') drawHitLink(effect, gentle, queueParticle);
      else if (effect.vanillaParticle) drawVanillaParticles(effect, gentle, queueParticle);
      else if (effect.pattern?.startsWith('eigengarde-')) drawEigengardeParticles(effect, gentle, queueParticle);
      else if (effect.pattern?.startsWith('draphanon-')) drawDraphanonParticles(effect, gentle, queueParticle);
      else if (effect.kind === 'particles') drawSourceParticles(effect, gentle, queueParticle);
      else if (effect.particleTrail) drawParticleTrail(effect, gentle, queueParticle);
      else if (queued < maxEffects && queueEffect(effect, gentle)) {
        queued++;
        if (effect.kind === 'ring' && effect.style === 'slam' && effect.radius > 0) {
          drawLandingParticles(effect, gentle, queueParticle);
        }
      }
    }
    if (nightmare && !gentle) {
      for (let i = 0; i < 52; i++) {
        const drift = (seed(i, 6) + frame.now * (.11 + seed(i, 5) * .15)) % 1;
        const x = (seed(i, 93) - .5) * 46 + Math.sin(frame.now * .8 + i) * .8;
        const z = -11 + seed(i, 46) * 45;
        queueParticle(x, .12 + drift * 6, z, i % 3 ? '#bd655c' : '#eb996d', Math.sin(drift * Math.PI) * .52, .08);
      }
    }

    gl.enable(gl.BLEND);
    gl.depthMask(false);
    beginWorld(lighting);
    if (dummy.visible !== false) drawMesh(shadowBuffer, multiply(worldCamera, transform(dummy.x, .014, dummy.z, 0, 0)));
    if (showFighter) {
      const { x, z } = frame.player;
      drawMesh(shadowBuffer, multiply(worldCamera, transform(x, .008, z, 0, 0, .82)));
    }
    if (queued) {
      gl.useProgram(effectsProgram);
      gl.uniformMatrix4fv(effectsMatrix, false, worldCamera);
      gl.uniform3fv(effectsFogColor, lighting.color);
      gl.uniform2f(effectsFog, Math.min(12, lighting.near), Math.min(47, lighting.far));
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
    drawParticles(worldCamera);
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
    const offset = chaseOffset(frame.player, frame.realm === 'nightmare');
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

  function drawFighter(player, worldCamera, pace, move, strike, windup,
    { meshes = fighterMeshes, weapon = weaponMesh, count = gear.gearCount, tint = clearTint, opacity = 1, plunge = plungePose } = {}) {
    const y = Number.isFinite(player.groundY) ? player.groundY : Math.max(0, player.y - (player.crouch ? 1.28 : 1.62));
    const anchored = multiply(worldCamera, worldPose(player.x, y, player.z, player.yaw || 0, player.crouch ? .83 : 1));
    const { body, arm, leg } = meshes;
    drawMesh(body, anchored, tint, body.count, opacity);
    drawMesh(leg, multiply(anchored, transform(-.112, .746, .01, 0, pace)), tint, leg.count, opacity);
    drawMesh(leg, multiply(anchored, transform(.112, .746, .01, 0, -pace)), tint, leg.count, opacity);
    drawMesh(arm, multiply(anchored, transform(-.285, 1.24, .016, -.076, -pace * .78)), tint, arm.count, opacity);
    const pitch = -.45 - strike * move.arm - plunge * .9 + pace * .20 + windup * .35;
    drawMesh(arm, multiply(anchored, transform(.29, 1.24, .027, 0, pitch)), tint, arm.count, opacity);
    if (count) {
      const gripY = 1.24 - .435 * Math.cos(pitch);
      const gripZ = .027 - .435 * Math.sin(pitch);
      const weaponWorld = multiply(anchored, transform(.30, gripY, gripZ, -.52 + strike * move.roll * 1.4,
        .21 + strike * move.pitch - plunge * 1.15, .91));
      drawMesh(weapon, weaponWorld, clearTint, count, opacity);
    }
  }

  function drawDummy(frame, worldCamera, gentle, opacity = 1) {
    const { dummy } = frame;
    const yaw = dummy.yaw || 0;
    const recoil = clamp(dummy.hit || 0, 0, 1);
    if (rivalMeshes && frame.duel) {
      if (dummy.invisible) return;
      const move = weaponMoves[dummy.swingStyle] || weaponMoves.sweep;
      const progress = 1 - clamp(dummy.swing || 0, 0, 1);
      const strike = swingAmount(progress) * (gentle ? .27 : 1);
      const pace = !gentle && dummy.moving && dummy.grounded !== false
        ? Math.sin(dummy.gait || 0) * (dummy.sprinting ? .72 : .46) : 0;
      const { mesh, count } = rivalWeapons.get(dummy.key) || rivalWeapons.get(opponents[0].key);
      drawFighter({ ...dummy, groundY: dummy.y }, worldCamera, pace, move, strike, frame.duel.telegraph ? 1 : 0,
        { meshes: rivalMeshes, weapon: mesh, count, tint: [1, .76, .64, recoil * .5], opacity, plunge: 0 });
      return;
    }
    const wave = !gentle && recoil ? Math.sin((frame.now || 0) * 19) : 0;
    const lean = recoil * .045 * wave;
    const pitch = gentle ? 0 : recoil * .065;
    const pose = yaw ? multiply(worldPose(dummy.x, dummy.y, dummy.z, yaw), transform(0, 0, recoil * .035, lean, pitch)) :
      transform(dummy.x, dummy.y, dummy.z + recoil * .035, lean, pitch);
    hitTint[3] = recoil * (gentle ? .23 : .48);
    drawMesh(dummyMesh, multiply(worldCamera, pose), frame.mode === 'healing' ? allyTint : hitTint, dummyMesh.count, opacity);
  }

  function draw(frame) {
    latestFrame = frame;
    if (disposed || gl.isContextLost() || !resize()) return;
    const { player, dummy, swing, effects } = frame;
    const gentle = Boolean(reducedMotion?.matches);
    const cameraMotion = frame.cameraMotion !== false && !gentle;
    const nightmare = frame.realm === 'nightmare';
    if (nightmare && wasInNightmare === false) nightmareEnteredAt = frame.now;
    else if (!nightmare) nightmareEnteredAt = -Infinity;
    wasInNightmare = nightmare;
    // The source applies a 20-tick blindness effect ten ticks after the transfer.
    const veilAge = frame.now - nightmareEnteredAt - .5;
    const veil = !gentle && veilAge > 0 && veilAge < 1 ? Math.sin(veilAge * Math.PI) : 0;
    const lighting = nightmare ? {
      color: veil ? mix(nightmareHaze, nightmareVeilHaze, veil) : nightmareHaze,
      near: 13 - 10 * veil,
      far: 46 - 26 * veil,
    } : { color: haze, near: 12, far: 60 };
    const time = performance.now();
    const delta = poseTime ? clamp((time - poseTime) / 1000, 0, .06) : .016;
    poseTime = time;
    animateMovement(frame, delta, gentle);
    const shot = cameraPose(frame, delta, gentle);
    const step = frame.teleported ? 0 : Math.sin(stepPhase) * stepWeight;
    const dip = frame.teleported ? 0 : (Math.cos(stepPhase * 2) * .5 - .5) * stepWeight;
    const landing = gentle || frame.teleported ? 0 : clamp(player.landingStrength || 0, 0, 1);
    if (!swing && !dummy.hit && !effects?.length && (!nightmare || gentle)) {
      const pose = [player.x, player.y, player.z, player.yaw, player.pitch, dummy.x, dummy.y, dummy.z, chaseLength, step, dip,
        nightmare, frame.mode, dummy.yaw, dummy.visible, dummy.stunned, dummy.suspended,
        dummy.gait, dummy.swing, dummy.key, frame.duel?.telegraph, cameraMotion,
        player.groundY, player.crouch, plungePose, sprintFov, swayX, swayY, midairHand, landing, shot.weaponShift];
      if (restingPose && pose.every((value, index) => value === restingPose[index])) {
        lastDraw = 0;
        return;
      }
      restingPose = pose;
    } else {
      restingPose = undefined;
    }
    sampleRenderTime(time);
    const cameraScale = FOV_SCALE / (1 + (cameraMotion ? sprintFov * .125 : 0));
    projection[0] = cameraScale / aspect;
    projection[5] = cameraScale;
    const lateral = cameraMotion ? step * .022 : 0;
    const eye = chaseLength ? {
      x: player.x + shot.offset.x * chaseLength,
      y: player.y + shot.offset.y * chaseLength,
      z: player.z + shot.offset.z * chaseLength,
    } : {
      ...player,
      x: player.x + Math.cos(player.yaw || 0) * lateral,
      y: player.y + (cameraMotion ? dip * .029 - landing * .041 : 0),
      z: player.z - Math.sin(player.yaw || 0) * lateral,
    };
    const cameraBasis = chaseLength ? chaseView(player, dummy, eye) : camera(eye);
    const targetOpacity = dummy.visible === false ? 0 : Math.min(dummyOpacity(dummy, eye), shot.showFighter ? dummyOpacity(dummy, player) : 1);
    const worldCamera = multiply(projection, cameraBasis.matrix);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    beginWorld(lighting);
    const ground = nightmare ? (nightmareTerrain ||= meshBuffer(gl, nightmareMesh ||= new Float32Array(nightmareGround()))) : terrain;
    drawMesh(ground, worldCamera);

    if (targetOpacity === 1) drawDummy(frame, worldCamera, gentle);
    if (!frame.duel && dummy.visible !== false) drawMesh(facingMesh, multiply(worldCamera, worldPose(dummy.x, 0, dummy.z, dummy.yaw || 0)));
    const move = weaponMoves[frame.swingStyle] || weaponMoves.sweep;
    const progress = 1 - clamp(swing || 0, 0, 1);
    const strike = swingAmount(progress) * (gentle ? .27 : 1);
    const windup = progress < .40 && !gentle ? Math.sin(progress / .40 * Math.PI) * (1 - strike) : 0;
    const pace = step * (player.sprinting ? .72 : .51);
    if (shot.showFighter && !player.invisible) drawFighter(player, worldCamera, pace, move, strike, windup);
    drawSky(cameraBasis, cameraScale, nightmare, veil);
    if (targetOpacity > 0 && targetOpacity < 1) {
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      beginWorld(lighting);
      drawDummy(frame, worldCamera, gentle, targetOpacity);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    drawSceneEffects(frame, worldCamera, gentle, shot.showFighter && !player.invisible, targetOpacity, lighting);

    // Render the held model in camera space, clear of world clipping.
    if (!shot.showFighter) {
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(world);
      gl.uniform2f(fog, 16, 40);
      drawMesh(weaponMesh, weaponPose(move, strike, windup, step, dip, landing, shot.weaponShift));
    }
  }

  function setWeapon(model, nextAccent = heldAccent) {
    if (disposed || gl.isContextLost()) return false;
    if (model === heldModel && nextAccent === heldAccent) return true;
    if (model !== heldModel) {
      gear = heldGear(model);
      uploadMesh(gl, weaponMesh, gear.vertices);
      heldModel = model;
    }
    if (nextAccent !== heldAccent) {
      const nextFighter = arenaFighter(nextAccent);
      uploadMesh(gl, fighterMeshes.body, nextFighter.body);
      uploadMesh(gl, fighterMeshes.arm, nextFighter.arm);
      hit = mix(nextAccent, '#ffe9c2', .48);
      hitTint = [...hit, 0];
      heldAccent = nextAccent;
    }
    restingPose = undefined;
    if (latestFrame) draw(latestFrame);
    return true;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    observer?.disconnect();
    latestFrame = undefined;
    for (const mesh of [terrain, dummyMesh, facingMesh, weaponMesh, shadowBuffer]) gl.deleteBuffer(mesh.buffer);
    if (nightmareTerrain) gl.deleteBuffer(nightmareTerrain.buffer);
    for (const mesh of Object.values(fighterMeshes)) gl.deleteBuffer(mesh.buffer);
    if (rivalMeshes) for (const mesh of Object.values(rivalMeshes)) gl.deleteBuffer(mesh.buffer);
    for (const { mesh } of rivalWeapons.values()) gl.deleteBuffer(mesh.buffer);
    for (const { mesh } of pools.values()) gl.deleteBuffer(mesh.buffer);
    if (instances) gl.deleteBuffer(instances);
    gl.deleteBuffer(skyBuffer);
    gl.deleteBuffer(particleBuffer);
    gl.deleteProgram(world);
    gl.deleteProgram(sky);
    gl.deleteProgram(effectsProgram);
    gl.deleteProgram(particleProgram);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  return { draw, setWeapon, dispose };
}
