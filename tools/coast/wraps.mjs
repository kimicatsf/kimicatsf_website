// Six wraps fitted to the unrolled sidepod chart in studio/pods.py.
// The letterbox over the intercooler spans x=1510…2990, y=544…952.
// Left and right shapes reverse, but the wordmark stays readable.
import { render, rect, group, cheek } from './vector.mjs';
import { FINISHES } from '../../coast/core/club.mjs';
import { randomStream } from '../../coast/core/math.mjs';

const fill = (d, color, opacity = 1) => `<path d="${d}" fill="${color}" opacity="${opacity}"/>`;
const stroke = (d, c, w, opacity = 1) =>
  `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" opacity="${opacity}" stroke-linejoin="round" stroke-linecap="round"/>`;
const dot = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const coat = (c) => rect(0, 0, 4400, 1100, c);
const low = (d, c) => fill(d + ' L4440 1130H-40Z', c);
const band = (d, c, width, y = 0) => group(0, y, stroke(d, c, width));

function sea([body, deep, milk, honey]) {
  const pale = '#C9E7D7',
    salt = '#58A999',
    kelp = '#256D64';
  const profile = 'M-40 860Q 655 810 979 701 C 1618 490 1864 538 2394 492 S 3290 193 4440 437';
  const tide = 'M-40 801 Q 874 777 1429 536 C 1927 319 2406 472 3110 392 S 3905 98 4440 126';
  const fin = 'M-40 736 C 755 757 905 430 1652 482 S 2745 528 3288 354 Q3682 241 4440 401';
  let a = coat(body);
  // Contours diverge at the high tide line and gather on the front wing.
  const wave = 'M-40 680 C 550 640 753 309 1371 358 S 2645 500 3194 273 Q3613 96 4440 204';
  a += many(13, (i) =>
    group(0, i * 15 - 87, stroke(wave, i % 4 ? '#78BBAC' : '#65AD9D', i % 4 ? 3 : 6, 0.87)),
  );
  a += low(tide, pale) + band(tide, milk, 13) + band(tide, kelp, 5, -21);
  a += low(fin, salt) + band(fin, milk, 31) + band(fin, honey, 7, 27);
  a += low(profile, kelp) + band(profile, deep, 9, -8);
  const base = 'M-40 877 C682 913 1254 584 1660 543 S2457 598 2878 474 C3606 259 3624 523 4440 448';
  a += low(base, deep) + band(base, deep, 26) + band(base, pale, 9, -18);
  // A pair of geometric wake lines runs out at the tail, and
  // the ship's gilded waterline comes back across the sills.
  a += fill('M2694 516 C3129 444 3432 334 3822 439 Q3660 416 3359 471 Q3008 557 2694 516', milk);
  a += fill('M2820 553 C3327 540 3697 306 4440 471 L4440 554 C3940 386 3630 547 3005 609Z', salt);
  a += stroke('M3057 639 C3500 594 3802 439 4439 571', honey, 10);
  const gild = 'M-40 928 C441 932 1136 996 1914 996 S3434 985 4440 861';
  a += low(gild, body) + band(gild, honey, 23, -9) + band(gild, deep, 7, 16);
  a += many(4, (i) => group(1374 + i * 75, 519 - i * 13, fill('M-49 32 17 -5 51 -5 -16 32Z', milk)));
  return a;
}

function rosettes([body, sable, fawn, honey]) {
  const rng = randomStream(7491);
  const { cos, sin, round, PI } = Math;
  const ink = '#553829',
    chestnut = '#785337',
    shadow = '#AC7648',
    fur = '#F1DFBE',
    milk = '#FFF6E5';
  let a = coat(body);
  // No tiling. Build individual pigment islands from an irregular
  // centre-line. Interrupt one or both sides to leave breaks in the ring.
  const island = (x, y, w, h, angle) => {
    const phase = rng() * PI * 2,
      b = rng() * PI * 2;
    const p = (i, r) => {
      const t = (i / 24) * 2 * PI;
      const d = r * (1 + 0.084 * cos(t * 3 + phase) + 0.114 * sin(t * 2 + b) + 0.063 * sin(t * 5 + b));
      return [round(w * d * (cos(t) + 0.16 * sin(t) ** 2)), round(h * d * sin(t))];
    };
    const line = (start, end, r) => 'M' + many(end - start + 1, (j) => p(j + start, r).join(',') + ' ');
    const dark = rng() < 0.41 ? ink : chestnut;
    let g = fill(line(0, 23, 0.912) + 'Z', rng() < 0.56 ? fawn : shadow, 0.8);
    const offset = round(rng() * 23);
    const frag = (i, n) =>
      fill(
        line(i, i + n, 1.03) +
          'L' +
          many(n + 1, (j) => p(n + i - j, 0.61 + 0.11 * sin(j * 0.75 + b)).join(',') + ' ') +
          'Z',
        dark,
      );
    if (rng() < 0.102) g = fill(line(0, 23, 0.79) + 'Z', dark);
    else {
      g += frag(offset, 7 + round(rng() * 8));
      g += frag(offset + 16, 3 + round(rng() * 4));
      g += stroke(line(offset + 3, offset + 9, 0.77), sable, 4, 0.68);
      if (rng() < 0.49) g += dot(-0.29 * w, -0.1 * h, 6 + rng() * 6, chestnut);
    }
    if (rng() < 0.47) g += dot(w * 0.987, h * 0.91, 5 + rng() * 9, ink);
    return group(x, y, g, `rotate(${angle})`);
  };
  for (let row = 0; row < 9; row++) {
    let x = (row % 2 ? 78 : 163) - 175;
    while (x < 4415) {
      const y = 98 + row * 108 + 21 * cos(0.008 * x) + 28 * rng() - 14;
      const r = 0.57 + 0.63 * rng();
      if (y > 105) a += island(x, y, 80 * r, 42 * r, -28 + rng() * 28);
      x += 135 + 98 * rng();
    }
  }
  const trim = 'M-40 774 C831 878 1240 454 2034 463 C3004 468 3050 236 3722 305 S4227 473 4440 407';
  a += band(trim, milk, 12, -9) + band(trim, chestnut, 14, 5);
  const cut =
    'M-40 840 Q722 859 1419 586 C1958 376 2332 651 3071 410 C3385 308 3566 334 3782 381 Q4060 426 4440 416';
  a += low(cut, sable) + band(cut, honey, 16) + band(cut, milk, 6, 19);
  a += fill('M2601 491 C3176 452 3369 252 3931 395 C3452 319 3245 583 2821 527 Q2727 512 2601 491', fawn);
  a += fill(
    'M2890 552 C3657 357 3445 374 4440 422 L4440 607 C3987 537 3388 606 3192 585 Q3042 595 2890 552',
    fur,
  );
  a += group(3316, 402, cheek(279, 181, sable), 'rotate(-4)');
  a += stroke('M-40 915Q596 916 1301 961C2101 1017 2549 982 2955 960 S4052 871 4440 703', honey, 17);
  a += low('M-40 931Q1069 1003 2271 1006T4440 794', fawn);
  return a;
}

function fetch([body, trim, milk, red]) {
  let a = coat(body);
  const blush = '#F9C2B8',
    flame = '#D7475F',
    coral = '#F47575';
  const arc = 'M-40 812 C 512 844 988 745 1573 567 C 2106 407 2808 623 3410 359 S3913 406 4440 278';
  a += band(arc, blush, 163, -105) + band(arc, red, 44, -66) + band(arc, milk, 27, -116);
  a += low(arc, trim) + band(arc, trim, 15) + band(arc, milk, 9, -14);
  // A ball skipping along the rear shoulder. Sweeping seams and four
  // afterimages make the same descending arc as the sill trim.
  const vanes = 'M-40 978 C 764 1002 1510 980 2327 976 S 3091 975 3290 703 C3687 167 4057 867 4440 547';
  a += low(vanes, red) + band(vanes, milk, 13, -14);
  a += stroke('M-18 767C468 686 614 372 1149 515S1877 222 2312 355Q2638 458 3170 400', flame, 19);
  a += stroke('M-18 733C468 652 614 338 1149 481S1877 188 2312 321Q2638 424 3170 366', milk, 10);
  const ball = (x, y, r, rot) => {
    const g =
      dot(0, 0, 102, milk) +
      dot(0, 0, 97, flame) +
      dot(0, 0, 82, coral) +
      fill('M-73 52 C-29 63 46 7 40 -85 Q99 -46 86 15 Q79 76 14 90 Q-34 94 -73 52', red) +
      stroke('M-79 -46C-22 -82 -22 69 70 56 M-36 81 C-70 8 36 -44 82 -38', blush, 8);
    return group(x, y, g, `scale(${r / 100}) rotate(${rot})`);
  };
  a += stroke('M2644 500Q2894 239 3022 466Q3423 107 3558 777', milk, 6);
  for (let i = 0; i < 4; i++)
    a += ball(3056 + 102 * i, 542 - 42 * Math.sin(i / 1.16) - 47 * i, 30 + 17 * i, -45 + 27 * i);
  a += ball(3601, 686, 253, 51);
  a += stroke('M2797 956 C 3007 923 3027 499 3449 363 C3801 248 3988 523 4130 779', coral, 26);
  a += stroke('M2797 984 C 3043 931 3046 535 3456 397 C3782 287 3951 520 4108 768', milk, 9);
  return a;
}

function gate([body, trim, cream, honey]) {
  let a = coat(body);
  const orange = '#FF6D37',
    beam = '#972C20',
    light = '#F2A759';
  const cable = 'M-40 488 Q 776 449 1376 219 Q 2307 612 3210 219 Q3720 407 4440 448';
  const deck = 'M-40 514 Q2261 556 4440 514';
  a += fill('M0 24H4400V432 C3923 407 3645 293 3240 157 L2121 267 L0 398Z', orange);
  // Short glints of gold mark the far cable at sunset.
  a += many(4, (i) => band(cable, i % 2 ? cream : light, [9, 4, 18, 6][i], -86 + i * 20));
  const y = (x) =>
    x < 1376
      ? 219 + 0.352 * (1376 - x) - 0.000114 * (1376 - x) ** 2
      : x > 3210
        ? 219 + 0.338 * (x - 3210) - 0.00012 * (x - 3210) ** 2
        : 219 + (780 * (x - 1376) * (3210 - x)) / (1834 * 1834);
  for (let x = 48; x < 4400; x += 49) {
    const start = y(x);
    a += rect(x, start, 5, 558 - start, light);
  }
  a += band(cable, beam, 18) + band(cable, honey, 10, -3);

  a += low(deck, trim) + band(deck, cream, 15) + band(deck, beam, 22, 19) + band(deck, honey, 7, 35);
  // The far headlands and the receding pile caps sit clear of the
  // lettering. Each set of orange trails is reflected by the bay.
  a += fill('M0 517 Q346 672 619 589 L705 608 L761 586 L915 685 L1161 697 L0 746Z', beam);
  a += fill('M4400 537 L4225 572 L4061 626 L3821 595 L3706 641 L3579 695 L3284 706 L4400 741Z', beam);
  for (const x of [1376, 3210]) {
    let tower = rect(-72, 196, 144, 499, beam);
    for (let y of [253, 304, 359, 419, 484, 570, 639]) {
      tower += rect(-42, y, 84, 30, y > 560 ? trim : body) + rect(-42, y, 84, 5, cream);
      tower += rect(-75, y - 15, 150, 7, honey);
    }
    for (const s of [-1, 1]) {
      tower += rect(s * 68 - 12, 178, 24, 526, trim);
      tower += rect(s * 68 - 3, 178, 9, 511, honey);
      tower += rect(s * 68 - 5, 139, 10, 46, cream);
    }
    tower += rect(-119, 683, 238, 33, body) + rect(-114, 683, 218, 6, cream);
    a += group(x, 0, tower, 'scale(.85 1)');
    a += many(7, (i) =>
      rect(x - 109 + 31 * Math.sin(i * 6.7), 734 + i * 22, 202 - i * 20, 14 - i, i % 2 ? orange : honey, 6),
    );
  }
  a += fill('M3434 841 L3812 831 L3672 876 L3498 875Z', cream);
  a += fill('M3614 811 L3796 803 Q3700 770 3602 620Z', body);
  a += fill('M3587 813 L3447 816 Q3500 761 3587 659Z', honey);
  a += stroke('M3596 591V830', cream, 8);
  a += stroke('M3281 907L3518 901 M3561 908L3892 894 M3511 931L3764 927', orange, 9);
  a += stroke('M678 791 Q861 748 1139 770 M868 832L1049 821 M1016 850L1262 863 M3972 796L4431 808', beam, 10);
  a += low('M-40 996 Q2256 1047 4440 989', orange);
  a += stroke('M-40 984 Q2147 1035 4440 977', honey, 11);
  return a;
}

function midnight([body, ink, jade, rose]) {
  const rng = randomStream(70707);
  const gold = '#FFBE67',
    fog = '#A997BE',
    bay = '#455378',
    hill = '#786392',
    sea = '#77ABD1';
  let a = coat(body);
  a += fill('M0 370 Q1500 237 2292 334 C3105 433 3546 187 4400 250 V680 H0Z', bay);
  a += fill('M0 453 C1024 301 1381 375 2397 411 C2970 424 3676 275 4400 381 V757 H0Z', hill);
  a += group(3574, 362, dot(0, 0, 192, rose) + dot(0, 0, 165, gold), 'scale(.55 1)');
  for (let i = 0; i < 107; i++) {
    const x = 99 + rng() * 4140,
      y = 30 + rng() * 360;
    const r = rng() * 4;
    a += dot(x, y, r + 1, rng() < 0.77 ? jade : rose);
  }
  for (const [x, y, size] of [
    [702, 311, 1.16],
    [1202, 369, 0.91],
    [1521, 269, 0.72],
    [2857, 346, 0.69],
    [3113, 201, 0.81],
    [3905, 231, 0.9],
  ]) {
    a += group(x, y, fill('M0 -31Q0 0 -20 0Q0 0 0 31Q0 0 20 0Q0 0 0 -31Z', '#FFF6E5'), `scale(${size})`);
  }
  const skyline = (base, c, start, range) => {
    let x = 0,
      s = '';
    while (x < 4410) {
      const w = 21 + Math.floor(65 * rng()),
        h = start + Math.floor(range * rng());
      let b = rect(0, 0, w, h + 32, c);
      if (rng() < 0.75) b += rect(w * 0.14, -12, w * 0.49, 19, c);
      if (rng() < 0.4) b += rect(w * 0.32, -36, 6, 44, c);
      for (let j = 0; j < 4; j++)
        for (let t = 0; t < Math.floor(w / 19); t++)
          if (rng() < 0.38) b += rect(8 + t * 19, 8 + j * 17, 10, 6, rng() < 0.5 ? rose : jade);
      s += group(x, base - h, b);
      x += w + 5;
    }
    return s;
  };
  a += skyline(568, '#594C75', 83, 135);
  a += skyline(595, ink, 84, 151);
  a += rect(0, 529, 4400, 586, ink);
  // Transamerica Pyramid, Salesforce Tower, the Ferry Building and SkyStar.
  // Each anamorphic silhouette counteracts the local slope of the shoulder.
  let downtown = fill('M1058 591L1161 198L1268 591Z', ink) + fill('M1161 199 L1268 591H1241Z', sea);
  downtown += rect(1105, 376, 112, 128, ink);
  downtown += fill('M889 562 C892 188 1049 225 1053 571Z', ink);
  downtown += stroke('M909 423Q969 188 1035 423', fog, 12);
  downtown += many(8, (i) => rect(933, 352 + i * 18, 76, 6, i % 3 ? bay : rose));
  a += group(1165, 0, downtown, 'scale(.52 1) translate(-1080 0)');
  let clock = rect(-66, 288, 132, 249, ink) + rect(-78, 266, 156, 23, jade);
  clock += fill('M-58 284V218 L0 148L58 218V284Z', ink) + stroke('M0 154V111', rose, 7);
  clock += many(3, (i) => rect(-38 + 32 * i, 223, 16, 36, gold, 7));
  clock += dot(0, 364, 54, rose) + dot(0, 364, 46, ink) + stroke('M-17 390L0 364L26 333', jade, 8);
  a += group(3090, 0, clock, 'scale(.79 1)');
  let wheel = dot(0, 0, 142, ink);
  for (let j = 0; j < 36; j++)
    wheel += group(
      0,
      0,
      stroke('M0 0V-127', hill, 5) + dot(0, -136, 7, j % 3 ? rose : jade),
      `rotate(${j * 10})`,
    );
  wheel += stroke('M-53 136L0 -4L51 136', sea, 10) + dot(0, 0, 15, rose);
  a += group(3574, 449, wheel, 'scale(.8 1)');
  const waves = 'M-42 562 Q705 628 1196 568 T2261 545 T3309 568 T4440 537';
  a += band(waves, jade, 10);
  const roof = 'M-42 1052 Q853 387 1549 503 T2839 472 Q3698 328 4440 433';
  a += band(roof, fog, 7, -19);
  a += fill('M1555 561 H2827 L2998 881 H1727Z', ink);
  const base = 'M-42 846 L857 893 Q1661 1011 2157 992 C2828 968 3294 915 3604 839 S4113 691 4440 692';
  a += low(base, bay) + band(base, rose, 23) + band(base, jade, 12, -22) + band(base, ink, 12, 35);

  // Long, broken reflections from the Ferry Building and the piers.
  for (const x of [306, 603, 982, 1087, 1238, 3045, 3107, 3240, 3462, 3637, 3725, 3947, 4027, 4315]) {
    const tint = [bay, hill, rose, jade, gold][Math.floor(5 * rng())];
    let y = 610;
    for (let i = 0; i < 7; i++) {
      const w = 9 + rng() * 75;
      const j = x + rng() * 48 - 24;
      a += rect(j - w / 2, y, w, 5 + rng() * 6, tint, 4);
      y += 12 + 30 * rng();
    }
  }
  a += group(
    1024,
    782,
    stroke('M-147 6 Q-34 -3 87 -73 L106 -71 L139 -6Z', fog, 6) +
      fill('M-132 0 L-111 -63 L-67 -71 L-45 -45 H67L93 -77 L114 -77 L131 -6Z', jade) +
      rect(-112, -40, 217, 15, ink, 5) +
      stroke('M53 -67L74 -91 L98 -91', rose, 7) +
      fill('M-116 25 L-52 47 L121 40 L154 14Z', bay),
  );
  return a;
}

// Seven loose loops between the nose and a ball of yarn. The letterbox
// stays dark so the cream wordmark can be read at the end of the straight.
function cradle([honey, dark, milk, pink]) {
  const light = '#FFD586',
    red = '#AB394F',
    deep = '#623336',
    jade = '#A5CFBD';
  const ridge = 'M-40 617C730 833 1240 433 2030 465S3237 601 3717 353Q4100 110 4460 177';
  const sill = 'M-40 795C617 1030 1600 929 2260 992S3412 1136 4450 487';
  let a = coat(honey);
  a += band(ridge, light, 196, -117) + band(ridge, dark, 26, -165) + band(ridge, milk, 51, -105);
  a += low(ridge, dark) + band(ridge, dark, 15);
  a += low(sill, deep) + band(sill, pink, 53) + band(sill, milk, 14, 67);
  a += low('M-40 1084Q789 953 1410 1093T4435 710', honey);
  const loops =
    'M-20 528 C65 487 337 763 428 440 C480 260 302 280 307 448 C315 648 722 785 830 435 C962 11 620 106 622 336 C629 655 1408 597 1392 301 C1377 78 1128 122 1146 291 C1175 542 1910 327 1871 161 C1848 62 1718 77 1717 169 C1716 369 2394 256 2519 303 C2814 414 2879 89 2693 105 C2490 126 2587 489 3100 365 C3432 283 3235 67 3144 199 C3096 268 3084 580 3455 564 C4149 541 3959 179 3809 330 C3692 449 3872 723 4264 562 L4470 479';
  a += stroke(loops, dark, 56) + stroke(loops, pink, 34) + band(loops, milk, 6, -8);
  const gleam = (x, y, w, c) =>
    group(x, y, fill('M0 -57Q2 -4 45 0Q3 3 0 56Q-4 3 -45 0Q-4 -4 0 -57', c), 'scale(' + w + ')');
  a +=
    gleam(985, 325, 1.47, milk) +
    gleam(1042, 249, 0.54, dark) +
    gleam(2927, 211, 1.04, milk) +
    gleam(3928, 739, 1.32, jade);
  a += group(1130, 632, cheek(244, 155, milk), 'rotate(-6)');
  const ball =
    dot(0, 0, 250, dark) +
    dot(0, 0, 232, milk) +
    dot(0, 0, 212, pink) +
    fill('M-201 65Q-28 155 138 -160Q246 -55 194 88Q146 210 15 211Q-153 209 -201 65', red) +
    stroke('M-155 -122Q19 -78 104 162 M-116 -171Q52 -120 147 119 M-194 -64Q-24 -24 49 187', deep, 27) +
    stroke('M-153 -133Q21 -89 106 151 M-110 -179Q62 -131 155 106 M-195 -76Q-26 -37 51 177', milk, 10) +
    stroke(
      'M-176 25Q-133 46 -88 122 M-108 151Q-88 172 -57 182 M23 -154Q66 -171 106 -168 M68 -109Q114 -126 153 -120 M104 -65Q156 -88 187 -65',
      deep,
      19,
    ) +
    stroke('M-174 5Q-90 45 -34 178 M-127 84Q-103 119 -62 130 M26 -154L38 -157 M87 -114L123 -120', pink, 13);
  a += group(3492, 504, ball, 'rotate(11)');
  a += gleam(3322, 341, 1.36, milk) + gleam(3735, 359, 0.77, milk);
  return a;
}

const wraps = [sea, rosettes, fetch, gate, midnight, cradle];
if (wraps.length + 1 !== FINISHES.length) throw Error('Missing livery art');
render(
  2048,
  512 * wraps.length,
  wraps
    .map((draw, id) => {
      const palette = FINISHES[id + 1].palette.map((c) => '#' + c);
      return group(
        0,
        id * 512,
        `<svg width="2048" height="512" viewBox="0 0 4400 1100">${draw(palette)}</svg>`,
      );
    })
    .join(''),
  'wraps',
);
