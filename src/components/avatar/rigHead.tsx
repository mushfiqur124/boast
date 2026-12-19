// Head art for the avatar rig: hair (back + front), ears, head, face features, headwear, fx.
// Drawn for an oval face (half width 37, skull top y=36) and fitted to other shapes with a
// horizontal scale, so every hair style works on every face.
import type { ReactNode } from 'react';
import { mix } from './traits';
import { FACE_STROKE, INK, BODY_STROKE, partStyle, svgId, url, type RigCtx } from './rigGeom';
import type { Expression, PartName } from './rigSpec';

const SCLERA = '#fbf8f1';
/** Warm dark-brown iris: reads as an eye at small sizes without adding an eye-colour trait. */
const IRIS = '#5a3a26';
const MOUTH_DARK = '#4f1420';
const TONGUE = '#d9606f';

function Part({ ctx, name, children }: { ctx: RigCtx; name: PartName; children?: ReactNode }) {
  return (
    <g data-part={name} style={partStyle(ctx, name)}>
      {children}
    </g>
  );
}

/** Fit transform: oval-designed art onto the actual face shape. */
const fit = (ctx: RigCtx) => {
  const k = ctx.face.half / 37;
  const dy = ctx.face.top - 36;
  return `translate(${(100 * (1 - k)).toFixed(2)} ${dy}) scale(${k.toFixed(4)} 1)`;
};

// ---------------------------------------------------------------------------
// Hair
// ---------------------------------------------------------------------------

/** Generic short-hair cap: crown at topY, forehead hairline at hl, sideburns down to side. */
const cap = (topY: number, hl: number, side: number) =>
  `M61 ${side}C58 50 74 ${topY} 100 ${topY}C126 ${topY} 142 50 139 ${side}L133 ${side}C133 66 130 59 124 ${hl + 2}C112 ${hl - 2} 88 ${hl - 2} 76 ${hl + 2}C70 59 67 66 67 ${side}Z`;
/** Just the hairline edge of `cap`, for styles whose crown has no outline of its own. */
const hairline = (hl: number, side: number) =>
  `M67 ${side}C67 66 70 59 76 ${hl + 2}C88 ${hl - 2} 112 ${hl - 2} 124 ${hl + 2}C130 59 133 66 133 ${side}`;

type Circle = readonly [number, number, number];

/** A puffy mass of circles with one outline around the union. */
function Blob({ circles, fill, texture }: { circles: readonly Circle[]; fill: string; texture?: string }) {
  return (
    <g>
      {circles.map(([x, y, r], i) => (
        <circle key={`o${i}`} cx={x} cy={y} r={r + 1.5} fill={INK} />
      ))}
      {circles.map(([x, y, r], i) => (
        <circle key={`f${i}`} cx={x} cy={y} r={r - 1.5} fill={fill} />
      ))}
      {texture &&
        circles.map(([x, y, r], i) =>
          i % 2 === 0 ? (
            <path key={`t${i}`} d={`M${x - r * 0.45} ${y + r * 0.1}a${r * 0.42} ${r * 0.42} 0 1 1 ${r * 0.6} ${r * 0.35}`} fill="none" stroke={texture} strokeWidth={1.6} strokeLinecap="round" />
          ) : null,
        )}
    </g>
  );
}

const Shine = ({ ctx, d }: { ctx: RigCtx; d: string }) => (
  <path d={d} fill="none" stroke={ctx.hairLight} strokeWidth={2.6} strokeLinecap="round" />
);
const Lines = ({ d, color, w = 1.8 }: { d: string; color: string; w?: number }) => (
  <path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
);
const Fill = ({ d, fill, stroke = true }: { d: string; fill: string; stroke?: boolean }) => (
  <path d={d} fill={fill} stroke={stroke ? INK : 'none'} strokeWidth={BODY_STROKE} strokeLinejoin="round" />
);

/** Hanging strands (locs, braids) on the sides only, so nothing hangs over the neck. */
function Strands({ ctx, xs, top, bottoms, w, braid }: { ctx: RigCtx; xs: number[]; top: number; bottoms: number[]; w: number; braid?: boolean }) {
  return (
    <g>
      {xs.map((x, i) => {
        const b = bottoms[i % bottoms.length];
        const r = w / 2;
        const d = `M${x - r} ${top}L${x - r} ${b}A${r} ${r} 0 0 0 ${x + r} ${b}L${x + r} ${top}Z`;
        return (
          <g key={x}>
            <path d={d} fill={ctx.hair} stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
            {braid ? (
              <>
                <Lines
                  d={Array.from({ length: Math.floor((b - top - 6) / 6) }, (_, k) => `M${x - r + 1.5} ${top + 6 + k * 6}L${x} ${top + 9 + k * 6}L${x + r - 1.5} ${top + 6 + k * 6}`).join('')}
                  color={ctx.hairShade}
                  w={1.3}
                />
                <rect x={x - r - 0.5} y={b - 1} width={w + 1} height={4} rx={1.5} fill={ctx.accent} stroke={INK} strokeWidth={1.4} />
              </>
            ) : (
              <Lines d={`M${x - 1} ${top + 8}L${x - 1} ${b - 4}`} color={ctx.hairShade} w={1.4} />
            )}
          </g>
        );
      })}
    </g>
  );
}

const sideX = (left: number[], right: number[]) => [...left, ...right];

function hairArt(ctx: RigCtx): { back?: ReactNode; front?: ReactNode } {
  const h = ctx.hair;
  const faded = mix(ctx.hair, ctx.skin, 0.45);
  switch (ctx.t.hair) {
    case 'bald':
      return {
        front: <ellipse cx={83} cy={46} rx={9} ry={4} transform="rotate(-24 83 46)" fill="#ffffff" opacity={0.32} />,
      };
    case 'buzz':
      return {
        front: (
          <>
            <Fill d={cap(31, 50, 79)} fill={faded} />
            <Lines d="M80 40 L82 42 M92 36 L93 38 M106 36 L107 38 M118 40 L119 42 M86 46 L87 48 M112 45 L113 47" color={mix(ctx.hair, ctx.skin, 0.2)} w={1.4} />
          </>
        ),
      };
    case 'crew':
      return {
        front: (
          <>
            <Fill d="M61 80C58 56 63 41 73 33Q78 25 87 28Q93 21 101 25Q109 21 115 27Q123 25 127 33Q139 42 139 80L133 80C133 66 130 59 124 54C112 50 88 50 76 54C70 59 67 66 67 80Z" fill={h} />
            <Lines d="M84 52L86 46M96 50L97 44M108 50L107 44M118 53L116 47" color={ctx.hairShade} />
            <Shine ctx={ctx} d="M77 41Q84 34 92 33" />
          </>
        ),
      };
    case 'side_part':
      return {
        front: (
          <>
            <Fill d="M61 80C56 50 70 26 96 24C126 22 144 40 139 80L133 80C133 66 131 58 125 53C114 48 98 47 86 40C82 48 75 53 69 59C67 65 67 72 67 80Z" fill={h} />
            <Lines d="M86 40Q84 32 80 27" color={ctx.hairShade} w={2} />
            <Lines d="M94 38Q108 42 124 50M100 31Q116 33 130 44" color={ctx.hairShade} />
            <Shine ctx={ctx} d="M102 29Q114 28 124 34" />
          </>
        ),
      };
    case 'quiff':
      return {
        front: (
          <>
            <Fill d="M61 80C57 52 64 36 76 30C80 16 98 7 118 10C131 12 137 20 128 26C139 34 142 52 139 80L133 80C133 66 130 58 124 53C112 47 92 47 78 53C71 59 67 67 67 80Z" fill={h} />
            <Lines d="M84 30Q96 18 118 15M90 37Q104 27 125 25M100 45Q112 38 128 38" color={ctx.hairShade} />
            <Shine ctx={ctx} d="M90 22Q100 15 112 14" />
          </>
        ),
      };
    case 'slick_back':
      return {
        front: (
          <>
            <Fill d="M61 78C58 46 76 25 100 25C124 25 142 46 139 78L133 78C133 64 129 54 120 49C108 45 92 45 80 49C71 54 67 64 67 78Z" fill={h} />
            <Lines d="M80 48Q88 34 104 30M92 46Q102 36 118 33M106 46Q116 40 129 42" color={ctx.hairShade} />
            <Shine ctx={ctx} d="M84 38Q92 31 102 30" />
          </>
        ),
      };
    case 'curly_top': {
      const top: Circle[] = [
        [69, 46, 9], [76, 35, 10], [87, 27, 10], [100, 24, 10.5], [113, 27, 10], [124, 35, 10], [131, 46, 9],
        [86, 39, 9], [100, 36, 9], [114, 39, 9], [78, 49, 7], [90, 47, 7], [100, 46, 7], [110, 47, 7], [122, 49, 7],
      ];
      return {
        front: (
          <>
            <Fill d={cap(36, 54, 80)} fill={faded} />
            <Blob circles={top} fill={h} texture={ctx.hairShade} />
          </>
        ),
      };
    }
    case 'afro': {
      const ring: Circle[] = Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        return [100 + Math.cos(a) * 46, 62 + Math.sin(a) * 40, 15] as const;
      }).filter(([, y]) => y < 104);
      return {
        back: (
          <>
            <Blob circles={[...ring, [100, 62, 44]]} fill={h} />
          </>
        ),
        front: (
          <>
            <path d="M62 84C58 50 76 32 100 32C124 32 142 50 138 84L133 84C133 66 130 60 124 56C112 51 88 51 76 56C70 60 67 66 67 84Z" fill={h} />
            <Lines d={hairline(54, 84)} color={INK} w={2.4} />
            <Lines d="M78 40a4 4 0 1 1 5 3M96 34a4 4 0 1 1 5 3M114 38a4 4 0 1 1 5 3M86 22a4 4 0 1 1 5 3M108 20a4 4 0 1 1 5 3M64 60a4 4 0 1 1 5 3M128 58a4 4 0 1 1 5 3" color={ctx.hairShade} w={1.5} />
          </>
        ),
      };
    }
    case 'locs':
      return {
        back: (
          <>
            <ellipse cx={100} cy={56} rx={44} ry={30} fill={h} stroke={INK} strokeWidth={BODY_STROKE} />
            <Strands ctx={ctx} xs={sideX([57, 65, 73], [127, 135, 143])} top={52} bottoms={[150, 162, 156, 158, 150, 164]} w={9} />
          </>
        ),
        front: (
          <>
            <Fill d={cap(26, 52, 80)} fill={h} />
            <Lines d="M78 48Q80 36 88 30M90 46Q92 34 100 28M104 46Q106 34 114 30M116 48Q120 38 126 36" color={ctx.hairShade} w={1.6} />
            <Strands ctx={ctx} xs={[64, 136]} top={56} bottoms={[118, 114]} w={9} />
          </>
        ),
      };
    case 'braids':
      return {
        back: (
          <>
            <ellipse cx={100} cy={56} rx={43} ry={30} fill={h} stroke={INK} strokeWidth={BODY_STROKE} />
            <Strands ctx={ctx} xs={sideX([56, 63, 70, 77], [123, 130, 137, 144])} top={52} bottoms={[176, 184, 172, 168, 168, 172, 184, 176]} w={7} braid />
          </>
        ),
        front: (
          <>
            <Fill d={cap(27, 50, 80)} fill={h} />
            <Lines d="M80 50Q82 38 90 30M92 48Q94 36 100 28M108 48Q106 36 110 28M120 50Q118 38 112 30" color={ctx.hairShade} w={1.4} />
            <Strands ctx={ctx} xs={[64, 136]} top={58} bottoms={[124, 124]} w={7} braid />
          </>
        ),
      };
    case 'cornrows':
      return {
        front: (
          <>
            <Fill d={cap(30, 50, 79)} fill={h} />
            <Lines d="M78 52C76 42 82 34 90 31M88 49C88 40 92 34 98 31M100 48L100 31M112 49C112 40 108 34 102 31M122 52C124 42 118 34 110 31" color={ctx.hairShade} w={2} />
            <Lines d="M80 46l3 -1M82 40l3 -1M90 44l3 0M91 38l3 0M98 42l4 0M98 36l4 0M106 44l3 0M106 38l3 0M115 46l3 1M114 40l3 1" color={ctx.hairLight} w={1.2} />
          </>
        ),
      };
    case 'twists': {
      // Rows of short twists over the crown, back row first so the front row overlaps it.
      const rows: { y: number; xs: number[]; h: number }[] = [
        { y: 27, xs: [84, 93, 102, 111, 120], h: 15 },
        { y: 34, xs: [72, 80, 89, 98, 107, 116, 125], h: 15 },
        { y: 43, xs: [68, 76, 85, 94, 103, 112, 121, 130], h: 14 },
      ];
      const nubs = rows.flatMap(r => r.xs.map(x => ({ x, y: r.y + Math.abs(x - 100) * 0.12, h: r.h, a: (x - 100) * 0.5 })));
      return {
        front: (
          <>
            <Fill d={cap(32, 54, 80)} fill={faded} />
            {nubs.map((n, i) => (
              <g key={i} transform={`rotate(${n.a} ${n.x} ${n.y})`}>
                <rect x={n.x - 5.5} y={n.y - n.h / 2} width={11} height={n.h} rx={5.5} fill={h} stroke={INK} strokeWidth={2.2} />
                <Lines d={`M${n.x - 3} ${n.y - 3}l6 2M${n.x - 3} ${n.y + 2}l6 2`} color={ctx.hairShade} w={1.2} />
              </g>
            ))}
          </>
        ),
      };
    }
    case 'long':
      return {
        back: <Fill d="M64 62C53 96 52 140 57 168Q66 174 79 168L80 118L120 118L121 168Q134 174 143 168C148 140 147 96 136 62Z" fill={h} />,
        front: (
          <>
            <Fill d="M100 31C76 29 58 46 58 80C57 106 60 126 64 142L74 142C70 116 68 92 72 70C78 56 90 48 100 40C110 48 122 56 128 70C132 92 130 116 126 142L136 142C140 126 143 106 142 80C142 46 124 29 100 31Z" fill={h} />
            <Lines d="M100 32L100 40M66 80Q64 108 68 136M134 80Q136 108 132 136" color={ctx.hairShade} />
            <Shine ctx={ctx} d="M80 40Q88 34 96 34" />
          </>
        ),
      };
    case 'wavy':
      return {
        back: <Fill d="M64 62C54 90 56 112 52 132Q60 142 70 136Q76 146 82 138L82 116L118 116L118 138Q124 146 130 136Q140 142 148 132C144 112 146 90 136 62Z" fill={h} />,
        front: (
          <>
            <Fill d="M100 30C72 28 56 48 58 82C56 100 62 112 58 124C64 130 72 126 72 118C70 102 68 86 74 66C88 62 104 52 112 42C118 54 128 62 130 72C132 88 130 104 128 118C128 126 136 130 142 124C138 112 144 100 142 82C144 48 126 28 100 30Z" fill={h} />
            <Lines d="M82 40Q96 40 108 34M116 50Q126 58 134 80M66 84Q64 100 66 114" color={ctx.hairShade} />
            <Shine ctx={ctx} d="M86 34Q96 31 104 32" />
          </>
        ),
      };
    case 'ponytail':
      return {
        back: (
          <>
            <Fill d="M124 44C146 40 158 58 153 84C150 104 157 122 150 138C143 126 137 108 139 90C141 72 136 60 122 56Z" fill={h} />
            <Lines d="M146 64Q150 88 146 112" color={ctx.hairShade} />
          </>
        ),
        front: (
          <>
            <Fill d={cap(28, 51, 78)} fill={h} />
            <ellipse cx={128} cy={47} rx={4} ry={6} transform="rotate(30 128 47)" fill={ctx.accent} stroke={INK} strokeWidth={2} />
            <Lines d="M80 50Q90 36 112 33M96 49Q108 40 122 40" color={ctx.hairShade} />
            <Shine ctx={ctx} d="M82 38Q90 32 100 31" />
          </>
        ),
      };
    case 'bun':
      return {
        back: (
          <>
            <circle cx={100} cy={22} r={15} fill={h} stroke={INK} strokeWidth={BODY_STROKE} />
            <Lines d="M90 18Q98 12 108 16M92 26Q100 30 110 24" color={ctx.hairShade} />
          </>
        ),
        front: (
          <>
            <Fill d={cap(29, 51, 78)} fill={h} />
            <path d="M88 32Q100 28 112 32" fill="none" stroke={ctx.accent} strokeWidth={4} strokeLinecap="round" />
            <Lines d="M80 50Q88 38 98 34M120 50Q112 38 102 34" color={ctx.hairShade} />
          </>
        ),
      };
    case 'bob':
      return {
        back: <Fill d="M60 58C51 88 52 112 59 126Q71 131 80 122L80 112L120 112L120 122Q129 131 141 126C148 112 149 88 140 58Z" fill={h} />,
        front: (
          <>
            <Fill d="M100 29C72 29 56 46 57 78C56 96 58 112 62 124L71 124C68 108 67 92 68 74Q69 63 73 57Q80 64 88 59Q94 65 100 59Q106 65 112 59Q120 64 127 57Q131 63 132 74C133 92 132 108 129 124L138 124C142 112 144 96 143 78C144 46 128 29 100 29Z" fill={h} />
            <Lines d="M84 40Q86 50 86 58M100 38L100 58M116 40Q114 50 114 58" color={ctx.hairShade} />
            <Shine ctx={ctx} d="M80 38Q90 32 100 32" />
          </>
        ),
      };
    case 'pixie':
      return {
        front: (
          <>
            <Fill d="M61 78C58 48 74 27 100 27C126 27 142 46 139 78L134 78C134 66 132 58 128 54L122 60L117 51L107 58L103 49L93 57L88 48L80 56L74 52C69 58 67 66 67 78Z" fill={h} />
            <Lines d="M84 34Q98 30 112 36M90 42Q104 38 118 44" color={ctx.hairShade} />
            <Shine ctx={ctx} d="M78 40Q86 33 94 32" />
          </>
        ),
      };
    case 'mullet':
      return {
        back: <Fill d="M64 66C60 98 58 124 61 148L68 142L71 152L78 142L79 118L121 118L122 142L129 152L132 142L139 148C142 124 140 98 136 66Z" fill={h} />,
        front: (
          <>
            <Fill d="M61 80C58 52 70 30 100 29C130 30 142 52 139 80L133 80C133 66 130 58 124 53C112 49 88 49 76 53C70 58 67 66 67 80Z" fill={h} />
            <Lines d="M82 50L84 42M94 48L95 40M106 48L105 40M118 50L116 42" color={ctx.hairShade} />
            <Shine ctx={ctx} d="M80 38Q88 33 98 32" />
          </>
        ),
      };
    case 'mohawk':
      return {
        front: (
          <>
            <Fill d={cap(34, 53, 80)} fill={mix(ctx.hair, ctx.skin, 0.6)} />
            <Fill d="M88 54L83 32L92 35L89 14L98 22L100 1L104 22L112 14L109 35L118 32L112 54Z" fill={h} />
            <Lines d="M96 50L95 30M104 50L105 30" color={ctx.hairShade} />
          </>
        ),
      };
  }
}

// ---------------------------------------------------------------------------
// Headwear
// ---------------------------------------------------------------------------

/** Crown silhouette of each crown-covering hat, used to mask hair underneath. */
const HAT_CROWN: Partial<Record<RigCtx['t']['headwear'], string>> = {
  cap: 'M61 56C59 30 78 17 100 17C122 17 141 30 139 56Q100 48 61 56Z',
  cap_back: 'M61 56C59 30 78 17 100 17C122 17 141 30 139 56Q100 48 61 56Z',
  beanie: 'M60 60C57 28 78 12 100 12C122 12 143 28 140 60Z',
  bucket: 'M67 52C66 26 82 18 100 18C118 18 134 26 133 52Z',
  bandana: 'M60 62C56 30 78 18 100 18C122 18 144 30 140 62Q100 50 60 62Z',
};

function HeadwearArt({ ctx }: { ctx: RigCtx }) {
  const a = ctx.accent;
  const s = ctx.accentShade;
  switch (ctx.t.headwear) {
    case 'none':
      return null;
    case 'cap':
      return (
        <>
          <Fill d={HAT_CROWN.cap!} fill={a} />
          <Lines d="M100 18L100 50M82 22Q78 36 80 51M118 22Q122 36 120 51" color={s} />
          <circle cx={100} cy={38} r={6.5} fill={ctx.top} stroke={INK} strokeWidth={1.8} />
          <circle cx={100} cy={17} r={3} fill={s} stroke={INK} strokeWidth={1.6} />
          <Fill d="M61 54Q104 44 149 54Q163 58 157 65Q110 56 61 61Z" fill={s} />
        </>
      );
    case 'cap_back':
      return (
        <>
          <Fill d="M62 47Q45 44 40 52Q47 58 63 55Z" fill={s} />
          <Fill d={HAT_CROWN.cap_back!} fill={a} />
          <Lines d="M100 18L100 40M82 22Q78 36 80 51M118 22Q122 36 120 51" color={s} />
          <path d="M88 54Q100 40 112 54Z" fill={ctx.hair} stroke={INK} strokeWidth={2} />
          <rect x={92} y={49} width={16} height={4} rx={2} fill={s} stroke={INK} strokeWidth={1.4} />
        </>
      );
    case 'beanie':
      return (
        <>
          <Fill d={HAT_CROWN.beanie!} fill={a} />
          <Lines d="M80 20Q74 34 74 48M100 13L100 46M120 20Q126 34 126 48" color={s} />
          <Fill d="M57 49Q100 39 143 49L143 62Q100 53 57 62Z" fill={s} />
          <Lines d="M66 51L66 59M76 49L76 57M88 47L88 55M100 46L100 54M112 47L112 55M124 49L124 57M134 51L134 59" color={ctx.accentShade === s ? INK : s} w={1.3} />
        </>
      );
    case 'headband':
      return (
        <>
          <Fill d="M62 49Q100 37 138 49L138 59Q100 47 62 59Z" fill={a} />
          <path d="M63 54Q100 42 137 54" fill="none" stroke="#ffffff" strokeWidth={2.4} />
        </>
      );
    case 'bucket':
      return (
        <>
          <Fill d={HAT_CROWN.bucket!} fill={a} />
          <Lines d="M70 40Q100 32 130 40" color={s} />
          <Fill d="M56 49Q100 38 144 49L157 64Q100 50 43 64Z" fill={s} />
          <Lines d="M54 56Q100 45 146 56" color={a} w={1.2} />
        </>
      );
    case 'bandana':
      return (
        <>
          <Fill d="M59 50L42 58L52 64Z" fill={s} />
          <Fill d="M59 55L46 72L57 69Z" fill={s} />
          <Fill d={HAT_CROWN.bandana!} fill={a} />
          {[[78, 34], [92, 26], [108, 26], [122, 34], [86, 46], [100, 40], [114, 46], [70, 50], [130, 50]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={2} fill="#ffffff" />
          ))}
          <Lines d="M62 58Q100 46 138 58" color={s} w={2} />
        </>
      );
  }
}

// ---------------------------------------------------------------------------
// Face
// ---------------------------------------------------------------------------

interface LidState {
  outer: number;
  inner: number;
  bottom: number;
}

type EyeMode = 'open' | 'x' | 'arc' | 'squeeze';

/** Closed-eye shapes: ^ arcs for laughing / beaming / winking, >< for crying, X for KO. */
function eyeMode(ctx: RigCtx, side: 'l' | 'r'): EyeMode {
  switch (ctx.expression) {
    case 'ko':
      return 'x';
    case 'laugh':
      return 'arc';
    case 'cry':
      return 'squeeze';
    case 'wink':
      return side === 'l' ? 'arc' : 'open';
    case 'happy':
      return ctx.quirk.smile === 1 ? 'arc' : 'open';
    default:
      return 'open';
  }
}

function lids(ctx: RigCtx, side: 'l' | 'r'): LidState {
  const base = ctx.t.eyes === 'hooded' ? 0.36 : ctx.t.eyes === 'tired' ? 0.3 : 0;
  switch (ctx.expression) {
    case 'happy':
      return { outer: base * 0.6, inner: base * 0.6, bottom: ctx.quirk.smile === 2 ? 0.28 : 0.36 };
    case 'wink':
      return { outer: base * 0.5, inner: base * 0.5, bottom: 0.34 };
    case 'smug':
      return side === 'r' ? { outer: 0.5, inner: 0.44, bottom: 0.14 } : { outer: 0.46, inner: 0.4, bottom: 0.14 };
    case 'angry':
      return { outer: Math.max(base, 0.12), inner: Math.max(base + 0.1, 0.5), bottom: 0.12 };
    case 'determined':
      return { outer: Math.max(base, 0.3), inner: Math.max(base, 0.34), bottom: 0.3 };
    case 'sad':
      return { outer: Math.max(base, 0.46), inner: Math.max(base * 0.6, 0.16), bottom: 0 };
    case 'shocked':
    case 'nervous':
      return { outer: 0, inner: 0, bottom: 0 };
    case 'neutral':
      // Resting variants: 2 is deadpan (heavy lids), 5 has smiling eyes.
      if (ctx.rest === 2) return { outer: Math.max(base, 0.32), inner: Math.max(base, 0.3), bottom: 0.06 };
      if (ctx.rest === 5) return { outer: base * 0.8, inner: base * 0.8, bottom: 0.2 };
      return { outer: base, inner: base, bottom: 0 };
    default:
      return { outer: base, inner: base, bottom: 0 };
  }
}

function eyeDims(ctx: RigCtx): { rx: number; ry: number } {
  const scale = (ctx.expression === 'shocked' ? 1.14 : ctx.expression === 'nervous' ? 1.1 : 1) * ctx.quirk.eyeScale;
  switch (ctx.t.eyes) {
    case 'wide':
      return { rx: 9 * scale, ry: 10.5 * scale };
    case 'almond':
      return { rx: 9.5 * scale, ry: 7 * scale };
    case 'hooded':
      return { rx: 8.6 * scale, ry: 8.6 * scale };
    default:
      return { rx: 8.2 * scale, ry: 9.2 * scale };
  }
}

function scleraPath(ctx: RigCtx, cx: number, cy: number, rx: number, ry: number) {
  if (ctx.t.eyes === 'almond') {
    return `M${cx - rx} ${cy}Q${cx} ${cy - ry * 1.55} ${cx + rx} ${cy}Q${cx} ${cy + ry * 1.25} ${cx - rx} ${cy}Z`;
  }
  return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
}

/** Gaze offset [x, y] of the pupils, per expression (and per person at rest). */
function gaze(ctx: RigCtx): [number, number] {
  switch (ctx.expression) {
    case 'smug':
      return [3.2, 1.2];
    case 'shocked':
      return [0.6, 0.6];
    case 'sad':
      return [1.6, 2.2];
    case 'determined':
      return [0.8, -0.2];
    case 'nervous':
      return [-2.4, 0.2];
    case 'neutral':
      // Straight, side-eye, up, down, glance away, soft.
      return [
        [[1.6, 0.6], [3, 0.4], [0.4, -0.8], [2, 1.6], [-1.8, 0.2], [1, 0.8]][ctx.rest]?.[0] ?? 1.6,
        [[1.6, 0.6], [3, 0.4], [0.4, -0.8], [2, 1.6], [-1.8, 0.2], [1, 0.8]][ctx.rest]?.[1] ?? 0.6,
      ];
    default:
      return [1.6, 0.6];
  }
}

function Eye({ ctx, side }: { ctx: RigCtx; side: 'l' | 'r' }) {
  const cx = side === 'l' ? 86 : 114;
  const cy = 80;
  const mode = eyeMode(ctx, side);
  if (mode === 'x') {
    return <Lines d={`M${cx - 6} ${cy - 6}L${cx + 6} ${cy + 6}M${cx + 6} ${cy - 6}L${cx - 6} ${cy + 6}`} color={INK} w={3.4} />;
  }
  if (mode === 'arc') {
    const w = 7.5 * ctx.quirk.eyeScale;
    return (
      <>
        <Lines d={`M${cx - w} ${cy + 3}Q${cx} ${cy - 7} ${cx + w} ${cy + 3}`} color={INK} w={3.4} />
        {ctx.t.eyes === 'lashes' && <Lines d={side === 'l' ? `M${cx - w + 1} ${cy + 1}l-4 -2` : `M${cx + w - 1} ${cy + 1}l4 -2`} color={INK} w={2} />}
      </>
    );
  }
  if (mode === 'squeeze') {
    const k = side === 'l' ? 1 : -1;
    return <Lines d={`M${cx - 6 * k} ${cy - 5}L${cx + 5 * k} ${cy}L${cx - 6 * k} ${cy + 5}`} color={INK} w={3.4} />;
  }
  const { rx, ry } = eyeDims(ctx);
  const d = scleraPath(ctx, cx, cy, rx, ry);
  const clip = svgId(ctx.uid, `eye-${side}`);
  const l = lids(ctx, side);
  const outerX = side === 'l' ? cx - rx - 3 : cx + rx + 3;
  const innerX = side === 'l' ? cx + rx + 3 : cx - rx - 3;
  const topY = cy - ry - 4;
  const yAt = (cover: number) => cy - ry + 2 * ry * cover;
  const [look, lookY] = gaze(ctx);
  // Shocked and nervous get tiny pinprick pupils with no iris.
  const pinprick = ctx.expression === 'shocked' || ctx.expression === 'nervous';
  // Iris + pupil + catchlight, so eyes read as eyes and not as rings.
  const ir = pinprick ? 2.6 : ctx.t.eyes === 'wide' ? 5 : ctx.t.eyes === 'almond' ? 4.6 : 4.4;
  const pr = pinprick ? (ctx.expression === 'nervous' ? 1.6 : 1.9) : ir * 0.55;
  const yB = cy + ry - 2 * ry * l.bottom;
  return (
    <g>
      <clipPath id={clip}>
        <path d={d} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <path d={d} fill={SCLERA} />
        {!pinprick && <circle cx={cx + look} cy={cy + lookY} r={ir} fill={IRIS} />}
        <circle cx={cx + look} cy={cy + lookY} r={pr} fill={INK} />
        {!pinprick && <circle cx={cx + look - ir * 0.38} cy={cy + lookY - ir * 0.42} r={Math.max(0.9, ir * 0.26)} fill="#ffffff" />}
        {l.outer + l.inner > 0.02 && (
          <>
            <path d={`M${outerX} ${topY}L${innerX} ${topY}L${innerX} ${yAt(l.inner)}L${outerX} ${yAt(l.outer)}Z`} fill={ctx.skin} />
            <path d={`M${outerX} ${yAt(l.outer)}L${innerX} ${yAt(l.inner)}`} stroke={INK} strokeWidth={FACE_STROKE} />
          </>
        )}
        {l.bottom > 0.02 && (
          <>
            <path d={`M${cx - rx - 3} ${cy + ry + 4}L${cx - rx - 3} ${yB}Q${cx} ${yB - ry * 0.55} ${cx + rx + 3} ${yB}L${cx + rx + 3} ${cy + ry + 4}Z`} fill={ctx.skin} />
            <path d={`M${cx - rx - 3} ${yB}Q${cx} ${yB - ry * 0.55} ${cx + rx + 3} ${yB}`} fill="none" stroke={INK} strokeWidth={FACE_STROKE} />
          </>
        )}
      </g>
      <path d={d} fill="none" stroke={INK} strokeWidth={FACE_STROKE} />
      {ctx.t.eyes === 'lashes' && (
        <Lines
          d={side === 'l' ? `M${cx - rx + 1} ${cy - ry + 3}l-4 -3M${cx - rx + 4} ${cy - ry + 0.5}l-3 -4` : `M${cx + rx - 1} ${cy - ry + 3}l4 -3M${cx + rx - 4} ${cy - ry + 0.5}l3 -4`}
          color={INK}
          w={2}
        />
      )}
      {ctx.t.eyes === 'tired' && <Lines d={`M${cx - 6} ${cy + ry + 3}Q${cx} ${cy + ry + 6} ${cx + 6} ${cy + ry + 3}`} color={ctx.skinDeep} w={1.6} />}
    </g>
  );
}

const BROW_SHAPE: Record<RigCtx['t']['brows'], { d: string; w: number; fill?: boolean }> = {
  natural: { d: 'M77 69Q85 63 95 66', w: 4.6 },
  thick: { d: 'M77 69Q85 63 95 66', w: 7 },
  thin: { d: 'M78 68Q85 64 94 66', w: 2.6 },
  arched: { d: 'M77 70Q83 59 95 66', w: 4.2 },
  straight: { d: 'M77 67L95 66', w: 5 },
  bushy: { d: 'M75 71Q83 59 97 63L96 69Q86 66 76 74Z', w: 2, fill: true },
};

/** [rotation, dy] for the left brow; the right brow mirrors it. */
function browMotion(ctx: RigCtx, side: 'l' | 'r'): [number, number] {
  switch (ctx.expression) {
    case 'happy':
      return [-4, -2];
    case 'laugh':
      return [-8, -5];
    case 'wink':
      return side === 'l' ? [7, 2.5] : [-8, -5];
    case 'smug':
      return side === 'r' ? [-10, -5] : [6, 1];
    case 'angry':
      return [17, 2.5];
    case 'determined':
      return [9, 4.5];
    case 'shocked':
      return [-6, -6];
    case 'nervous':
      return [-13, -5];
    case 'sad':
      return [-15, -1];
    case 'cry':
      return [-19, 0];
    case 'ko':
      return [-10, -4];
    case 'neutral':
      // Deadpan brows sit low; the curious face raises one.
      if (ctx.rest === 2) return [3, 1.5];
      if (ctx.rest === 4) return side === 'r' ? [-9, -4] : [2, 0.5];
      return [0, 0];
    default:
      return [0, 0];
  }
}

function Brow({ ctx, side }: { ctx: RigCtx; side: 'l' | 'r' }) {
  const shape = BROW_SHAPE[ctx.t.brows];
  const [rot0, dy0] = browMotion(ctx, side);
  const rot = rot0 + ctx.quirk.browTilt;
  const dy = dy0 + (side === 'l' ? ctx.quirk.browL : ctx.quirk.browR);
  const edge = ctx.featureEdge;
  const art = shape.fill ? (
    <>
      {edge && <path d={shape.d} fill={edge} stroke={edge} strokeWidth={shape.w + 2.6} strokeLinejoin="round" />}
      <path d={shape.d} fill={ctx.brow} stroke={ctx.brow} strokeWidth={shape.w} strokeLinejoin="round" />
    </>
  ) : (
    <>
      {edge && <path d={shape.d} fill="none" stroke={edge} strokeWidth={shape.w + 2.6} strokeLinecap="round" />}
      <path d={shape.d} fill="none" stroke={ctx.brow} strokeWidth={shape.w} strokeLinecap="round" />
    </>
  );
  const moved = <g transform={`translate(0 ${dy.toFixed(2)}) rotate(${rot.toFixed(2)} 86 66)`}>{art}</g>;
  return side === 'l' ? moved : <g transform="matrix(-1 0 0 1 200 0)">{moved}</g>;
}

function NoseArt({ ctx }: { ctx: RigCtx }) {
  const s = { fill: 'none', stroke: INK, strokeWidth: FACE_STROKE, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (ctx.t.nose) {
    case 'button':
      return <path d="M100 90Q95 97 100 99Q105 100 107 96" {...s} />;
    case 'round':
      return (
        <>
          <path d="M102 82Q102 89 98 92" {...s} stroke={ctx.skinShade} />
          <path d="M98 92Q92 95 95 100Q99 103 104 101Q107 103 110 99Q111 94 106 92" {...s} />
        </>
      );
    case 'straight':
      return <path d="M101 78L105 95Q106 99 101 99Q98 99 97 97" {...s} />;
    case 'broad':
      return (
        <>
          <path d="M100 84Q99 90 96 92" {...s} stroke={ctx.skinShade} />
          <path d="M96 92Q90 94 92 99Q95 103 101 101Q104 103 108 102Q113 100 111 95Q110 92 106 92" {...s} />
          <path d="M96 99Q97 97 99 98M104 98Q106 97 107 99" {...s} strokeWidth={1.8} />
        </>
      );
    case 'pointed':
      return <path d="M100 79Q104 89 110 97Q105 100 99 99" {...s} />;
    case 'big':
      return (
        <path d="M101 78Q100 88 96 92Q89 97 93 102Q98 106 104 103Q109 106 113 101Q116 95 109 91Q105 86 104 78" fill={ctx.skin} stroke={INK} strokeWidth={FACE_STROKE} strokeLinejoin="round" />
      );
  }
}

/** An open mouth: dark fill, optional top-teeth strip and tongue, clipped to the shape. */
function OpenMouth({ ctx, d, teeth, tongue, name = 'mouth' }: { ctx: RigCtx; d: string; teeth?: number; tongue?: [number, number, number, number]; name?: string }) {
  const clip = svgId(ctx.uid, name);
  return (
    <>
      <clipPath id={clip}><path d={d} /></clipPath>
      <path d={d} fill={MOUTH_DARK} />
      <g clipPath={`url(#${clip})`}>
        {teeth !== undefined && <path d={`M78 96L124 96L124 ${teeth}Q101 ${teeth + 3} 78 ${teeth}Z`} fill="#ffffff" />}
        {tongue && <ellipse cx={tongue[0]} cy={tongue[1]} rx={tongue[2]} ry={tongue[3]} fill={TONGUE} />}
      </g>
      <path d={d} fill="none" stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
    </>
  );
}

/** Teeth showing with closed jaws (grin / grimace): white shape, tooth lines, outline. */
function Teeth({ d, mid, xs }: { d: string; mid: string; xs: [number, number, number][] }) {
  return (
    <>
      <path d={d} fill="#ffffff" />
      <path d={mid + xs.map(([x, y0, y1]) => `M${x} ${y0}L${x} ${y1}`).join('')} fill="none" stroke={INK} strokeWidth={1.4} strokeLinecap="round" />
      <path d={d} fill="none" stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
    </>
  );
}

function MouthArt({ ctx }: { ctx: RigCtx }) {
  const line = { fill: 'none', stroke: INK, strokeWidth: 2.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  let art: ReactNode;
  switch (ctx.expression) {
    case 'happy':
      if (ctx.quirk.smile === 1) {
        // Closed-mouth beam with dimples (eyes are shut arcs).
        art = (
          <>
            <path d="M86 104Q101 120 116 104" {...line} strokeWidth={3.2} />
            <path d="M84 101.5Q86.5 104 85.5 107M118 101.5Q115.5 104 116.5 107" {...line} strokeWidth={2} />
          </>
        );
      } else if (ctx.quirk.smile === 2) {
        art = <Teeth d="M85 104Q101 107 117 104Q115 117 101 118Q87 117 85 104Z" mid="M86.5 109.5Q101 112.5 115.5 109.5" xs={[[93, 106, 116], [101, 106.5, 117.5], [109, 106, 116]]} />;
      } else {
        art = <OpenMouth ctx={ctx} d="M87 104Q101 108 115 104Q114 120 101 121Q88 120 87 104Z" teeth={109} tongue={[101, 121, 9, 5]} />;
      }
      break;
    case 'laugh':
      art = <OpenMouth ctx={ctx} d="M83 101Q101 106 119 101Q119 124 101 128Q83 124 83 101Z" teeth={107} tongue={[101, 127, 12, 7]} />;
      break;
    case 'wink':
      art = <OpenMouth ctx={ctx} d="M88 106Q102 110 115 102Q115 115 104 117.5Q92 117.5 88 106Z" teeth={110} tongue={[105, 119, 7, 4]} />;
      break;
    case 'smug':
      art = (
        <>
          <path d="M90 110Q100 113 111 105" {...line} />
          <path d="M110 102Q114 104 112.5 108" {...line} strokeWidth={2} />
        </>
      );
      break;
    case 'angry':
      art = <Teeth d="M88 106Q101 102 114 106L113 115Q101 112 89 115Z" mid="M89 110.5Q101 107.5 113.5 110.5" xs={[[95, 104.5, 114], [101, 103.5, 113], [107, 104.5, 114]]} />;
      break;
    case 'nervous':
      art = (
        <Teeth
          d="M86 106Q101 103 116 106Q117 111 115 115Q101 118 87 115Q85 111 86 106Z"
          mid="M86 110.5Q93 108.5 101 110.5Q109 112.5 116 110.5"
          xs={[[92, 105, 116], [97, 104.5, 116.5], [102, 104.5, 117], [107, 104.5, 116.5], [112, 105, 116]]}
        />
      );
      break;
    case 'determined':
      art = (
        <>
          <path d="M89 112.5Q92 109.5 101 109.5Q110 109.5 113 112.5" {...line} strokeWidth={3.2} />
          <path d="M96 115.5Q101 117 106 115.5" {...line} strokeWidth={1.8} />
        </>
      );
      break;
    case 'shocked':
      art = <OpenMouth ctx={ctx} d="M101 103C108 103 110 109 109 115C108 122 94 122 93 115C92 109 94 103 101 103Z" tongue={[101, 121, 7, 4.5]} />;
      break;
    case 'sad':
      art = <path d="M90 113Q101 105 112 113" {...line} />;
      break;
    case 'cry':
      art = <OpenMouth ctx={ctx} d="M86 118Q87 104 101 104Q115 104 116 118Q109 114.5 101 115.5Q93 114.5 86 118Z" tongue={[101, 118, 8, 4]} />;
      break;
    case 'ko': {
      const d = 'M89 107Q95 103 101 107Q107 103 113 107Q114 115 101 116Q88 115 89 107Z';
      art = (
        <>
          <path d={d} fill={MOUTH_DARK} stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
          <path d="M102 111Q101 124 107 126Q113 125 112 112Z" fill={TONGUE} stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />
          <path d="M107 114L107 121" stroke={shadeTongue} strokeWidth={1.4} strokeLinecap="round" />
        </>
      );
      break;
    }
    default:
      // Resting face, varied per person: slight smile, lopsided half-smile, deadpan, closed grin,
      // curious little "o", soft open smile.
      if (ctx.rest === 1) art = <path d="M91 109Q100 112 109 107Q111 105.5 112.5 106" {...line} />;
      else if (ctx.rest === 2) art = <path d="M93 110.5L109 109.5" {...line} />;
      else if (ctx.rest === 3) art = <Teeth d="M90 107Q101 110 112 106Q110 114 101 114.5Q92 114 90 107Z" mid="M91 109.5Q101 112 111 108.5" xs={[]} />;
      else if (ctx.rest === 4) art = <ellipse cx={102} cy={110} rx={3.4} ry={2.8} fill={MOUTH_DARK} stroke={INK} strokeWidth={2.4} />;
      else if (ctx.rest === 5) art = <OpenMouth ctx={ctx} d="M92 107Q101 110 110 107Q108.5 115 101 115.5Q93.5 115 92 107Z" tongue={[101, 115.5, 5, 3]} />;
      else art = <path d="M92 109Q101 111.5 110 108" {...line} />;
  }
  const { mouthW, mouthX } = ctx.quirk;
  const fitMouth = `translate(${(100 + mouthX).toFixed(2)} 108) scale(${mouthW.toFixed(3)} 1) translate(-100 -108)`;
  return (
    <>
      <g transform={fitMouth}>{art}</g>
      {ctx.t.accessory === 'toothpick' && ctx.expression !== 'ko' && ctx.expression !== 'shocked' && ctx.expression !== 'laugh' && ctx.expression !== 'cry' && (
        <>
          <path d="M108 108L125 100" stroke={INK} strokeWidth={4.2} strokeLinecap="round" />
          <path d="M108 108L125 100" stroke="#e7c98d" strokeWidth={1.8} strokeLinecap="round" />
        </>
      )}
    </>
  );
}
const shadeTongue = '#a8404e';

/** Rosy cheeks for the warm expressions. Drawn under the features. */
function Blush({ ctx }: { ctx: RigCtx }) {
  const warm = ctx.expression === 'happy' || ctx.expression === 'laugh' || ctx.expression === 'wink' || (ctx.expression === 'neutral' && ctx.rest === 5);
  if (!warm) return null;
  const dx = ctx.face.half - 14;
  const fill = mix(ctx.skin, '#ff4f7b', 0.42);
  return (
    <>
      <ellipse cx={100 - dx} cy={98} rx={6.5} ry={3.6} fill={fill} opacity={0.6} />
      <ellipse cx={100 + dx} cy={98} rx={6.5} ry={3.6} fill={fill} opacity={0.6} />
    </>
  );
}

function FacialHairArt({ ctx }: { ctx: RigCtx }) {
  const h = ctx.hair;
  const fill = (d: string) => <path d={d} fill={h} stroke={ctx.featureEdge ?? INK} strokeWidth={ctx.featureEdge ? 3 : 2.4} strokeLinejoin="round" />;
  const mustache = 'M101 98C93 96 86 98 84 105C90 106 96 104 101 102C106 104 112 106 118 105C116 98 109 96 101 98Z';
  switch (ctx.t.facialHair) {
    case 'none':
      return null;
    case 'stubble': {
      const clip = svgId(ctx.uid, 'stubble');
      return (
        <>
          <clipPath id={clip}><path d={ctx.face.path} /></clipPath>
          <g clipPath={`url(#${clip})`}>
            <path
              d="M62 92C66 100 72 104 81 103C88 98 114 98 121 103C130 104 134 100 138 92C140 112 128 128 100 128C72 128 60 112 62 92Z"
              fill={mix(ctx.skin, ctx.hair, 0.28)}
            />
          </g>
        </>
      );
    }
    case 'mustache':
      return fill(mustache);
    case 'handlebar':
      return fill('M101 98C95 96 89 97 85 102C81 105 77 103 76 98C73 102 75 108 81 108C89 109 95 105 101 103C107 105 113 109 121 108C127 108 129 102 126 98C125 103 121 105 117 102C113 97 107 96 101 98Z');
    case 'goatee':
      return fill('M101 98C93 96 86 98 84 105C84 114 89 123 101 128C113 123 118 114 118 105C116 98 109 96 101 98Z');
    case 'soul_patch':
      return fill('M97 116Q101 114 105 116L103 122Q101 124 99 122Z');
    case 'chinstrap':
      return fill('M63 82C61 105 70 126 100 127C130 126 139 105 137 82L132 82C133 101 125 119 100 120C75 119 67 101 68 82Z');
    case 'short_beard':
      return fill('M63 80L67 80C68 92 73 100 81 102C87 98 95 98 101 99C107 98 115 98 121 102C129 100 133 92 134 80L138 80C140 105 132 129 100 130C68 129 60 105 63 80Z');
    case 'full_beard':
      return (
        <>
          {fill('M62 78L67 78C68 91 72 98 81 100C87 97 95 97 101 98C107 97 115 97 121 100C129 98 133 91 134 78L139 78C143 108 137 137 100 141C63 137 58 108 62 78Z')}
          <Lines d="M80 118Q84 128 92 134M120 118Q116 128 108 134M100 124L100 136" color={ctx.hairShade} w={1.5} />
        </>
      );
    case 'big_beard':
      return (
        <>
          {fill('M61 76L67 76C68 90 72 97 81 99C87 96 95 96 101 97C107 96 115 96 121 99C129 97 133 90 134 76L140 76C146 104 142 128 132 146C124 162 112 170 100 172C88 170 76 162 68 146C58 128 55 104 61 76Z')}
          <Lines d="M78 120Q82 140 92 156M122 120Q118 140 108 156M100 126L100 162M88 124Q90 140 96 150M112 124Q110 140 104 150" color={ctx.hairShade} w={1.5} />
        </>
      );
  }
}

function GlassesArt({ ctx }: { ctx: RigCtx }) {
  const frame = { fill: 'none', stroke: INK, strokeWidth: 2.6, strokeLinejoin: 'round' as const };
  const temples = <path d="M75 78L63 76M125 78L137 76" stroke={INK} strokeWidth={2.4} strokeLinecap="round" />;
  switch (ctx.t.glasses) {
    case 'none':
      return null;
    case 'round':
      return (
        <>
          {temples}
          <circle cx={86} cy={80} r={11.5} {...frame} />
          <circle cx={114} cy={80} r={11.5} {...frame} />
          <path d="M97.5 79Q100 76 102.5 79" {...frame} />
        </>
      );
    case 'square':
      return (
        <>
          {temples}
          <rect x={74} y={71} width={23} height={18} rx={4} {...frame} />
          <rect x={103} y={71} width={23} height={18} rx={4} {...frame} />
          <path d="M97 78Q100 75 103 78" {...frame} />
        </>
      );
    case 'thick':
      return (
        <>
          {temples}
          <rect x={73} y={70} width={25} height={19} rx={5} {...frame} strokeWidth={5} />
          <rect x={102} y={70} width={25} height={19} rx={5} {...frame} strokeWidth={5} />
          <path d="M98 77L102 77" {...frame} strokeWidth={4} />
        </>
      );
    case 'aviator':
      return (
        <>
          <path d="M75 77L63 76M125 77L137 76" stroke="#b08a34" strokeWidth={2} strokeLinecap="round" />
          <path d="M74 72Q86 69 97 72Q98 84 90 89Q80 91 76 84Q73 78 74 72Z" fill="#5b6c7a" fillOpacity={0.6} stroke="#b08a34" strokeWidth={2.2} />
          <path d="M126 72Q114 69 103 72Q102 84 110 89Q120 91 124 84Q127 78 126 72Z" fill="#5b6c7a" fillOpacity={0.6} stroke="#b08a34" strokeWidth={2.2} />
          <path d="M97 73Q100 71 103 73M96 76L104 76" fill="none" stroke="#b08a34" strokeWidth={1.8} />
          <path d="M79 75L85 74M107 75L113 74" stroke="#ffffff" strokeOpacity={0.7} strokeWidth={1.8} strokeLinecap="round" />
        </>
      );
    case 'shades':
      return (
        <>
          {temples}
          <path d="M72 71L99 71L97 84Q94 91 86 91Q76 91 74 84Z" fill={INK} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
          <path d="M128 71L101 71L103 84Q106 91 114 91Q124 91 126 84Z" fill={INK} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
          <path d="M97 73L103 73" stroke={INK} strokeWidth={4} />
          <path d="M78 75L84 75M106 75L112 75" stroke="#ffffff" strokeOpacity={0.55} strokeWidth={2} strokeLinecap="round" />
        </>
      );
    case 'sport':
      return (
        <>
          <path d="M67 74Q100 65 133 74L131 84Q117 91 103 85Q100 83 97 85Q83 91 69 84Z" fill="#1f8fd6" stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
          <path d="M74 76Q100 70 126 76" fill="none" stroke="#bfe6ff" strokeWidth={2.2} strokeLinecap="round" />
        </>
      );
  }
}

function EarArt({ ctx }: { ctx: RigCtx }) {
  const hx = ctx.face.half - 1;
  const lx = 100 - hx;
  const rx = 100 + hx;
  return (
    <>
      <ellipse cx={lx} cy={85} rx={7} ry={10.5} fill={ctx.skin} stroke={INK} strokeWidth={BODY_STROKE} />
      <path d={`M${lx + 2} ${79}Q${lx - 4} ${84} ${lx + 1} ${91}`} fill="none" stroke={ctx.skinDeep} strokeWidth={1.8} strokeLinecap="round" />
      <ellipse cx={rx} cy={85} rx={7} ry={10.5} fill={ctx.skin} stroke={INK} strokeWidth={BODY_STROKE} />
      <path d={`M${rx - 2} ${79}Q${rx + 4} ${84} ${rx - 1} ${91}`} fill="none" stroke={ctx.skinDeep} strokeWidth={1.8} strokeLinecap="round" />
      {ctx.t.accessory === 'earring' && <circle cx={lx - 1} cy={97} r={3.4} fill="none" stroke="#e0b23c" strokeWidth={2.2} />}
    </>
  );
}

function Star({ x, y, r }: { x: number; y: number; r: number }) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    return `${(x + Math.cos(a) * rr).toFixed(1)},${(y + Math.sin(a) * rr).toFixed(1)}`;
  }).join(' ');
  return <polygon points={pts} fill="#ffd23f" stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />;
}

function FxArt({ ctx }: { ctx: RigCtx }) {
  switch (ctx.expression) {
    case 'ko':
      return (
        <>
          <Star x={74} y={22} r={7} />
          <Star x={100} y={12} r={8} />
          <Star x={127} y={22} r={7} />
        </>
      );
    case 'shocked':
    case 'nervous':
      return <path d="M138 50Q145 60 141 65Q137 69 133 65Q130 60 138 50Z" fill="#8fd6ff" stroke={INK} strokeWidth={2} strokeLinejoin="round" />;
    case 'cry': {
      // A tear stream down each cheek from the outer corner of the shut eyes.
      const stream = (x: number, k: number) =>
        `M${x} 86Q${x - k * 1.5} 98 ${x - k * 0.5} 112Q${x + k * 0.5} 117 ${x + k * 3.5} 115Q${x + k * 5} 100 ${x + k * 4} 86Z`;
      return (
        <>
          <path d={stream(78, -1)} fill="#8fd6ff" stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
          <path d={stream(122, 1)} fill="#8fd6ff" stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
        </>
      );
    }
    case 'laugh':
      return <Lines d="M58 62L52 58M57 72L50 72M142 62L148 58M143 72L150 72" color={INK} w={2.4} />;
    case 'angry':
      return <Lines d="M124 40Q128 44 132 40M124 46Q128 42 132 46M126 38Q130 43 126 48M130 38Q126 43 130 48" color="#e21b3c" w={2.4} />;
    case 'sad':
      return <path d="M76 92Q79 98 77 100Q75 102 73 100Q72 97 76 92Z" fill="#8fd6ff" stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />;
    default:
      return null;
  }
}

/** The whole head, as nested parts. Rendered inside the torso. */
export function HeadArt({ ctx }: { ctx: RigCtx }) {
  const hair = hairArt(ctx);
  const crown = HAT_CROWN[ctx.t.headwear];
  const mask = svgId(ctx.uid, 'hat-mask');
  const masked = crown ? `url(#${mask})` : undefined;
  const fitT = fit(ctx);
  return (
    <Part ctx={ctx} name="head">
      {crown && (
        <mask id={mask} maskUnits="userSpaceOnUse" x={-50} y={-50} width={300} height={460}>
          <rect x={-50} y={46} width={300} height={400} fill="#ffffff" />
          <rect x={-50} y={-50} width={110} height={110} fill="#ffffff" />
          <rect x={140} y={-50} width={110} height={110} fill="#ffffff" />
          <path d={crown} transform={fitT} fill="#000000" stroke="#000000" strokeWidth={2} />
        </mask>
      )}
      <Part ctx={ctx} name="hair-back">
        <g mask={masked} transform={fitT}>{hair.back}</g>
      </Part>
      <EarArt ctx={ctx} />
      <path d={ctx.face.path} fill={ctx.skin} stroke={INK} strokeWidth={BODY_STROKE} strokeLinejoin="round" />
      <Part ctx={ctx} name="face">
        <Blush ctx={ctx} />
        <Part ctx={ctx} name="eye-l"><Eye ctx={ctx} side="l" /></Part>
        <Part ctx={ctx} name="eye-r"><Eye ctx={ctx} side="r" /></Part>
        <Part ctx={ctx} name="facial-hair"><g transform={fitBeard(ctx)}><FacialHairArt ctx={ctx} /></g></Part>
        <Part ctx={ctx} name="nose"><NoseArt ctx={ctx} /></Part>
        <Part ctx={ctx} name="mouth"><MouthArt ctx={ctx} /></Part>
        <Part ctx={ctx} name="glasses"><GlassesArt ctx={ctx} /></Part>
        <Part ctx={ctx} name="brow-l"><Brow ctx={ctx} side="l" /></Part>
        <Part ctx={ctx} name="brow-r"><Brow ctx={ctx} side="r" /></Part>
      </Part>
      <Part ctx={ctx} name="hair-front">
        <g mask={masked} transform={fitT}>{hair.front}</g>
      </Part>
      <Part ctx={ctx} name="headwear">
        <g transform={fitT}><HeadwearArt ctx={ctx} /></g>
      </Part>
      <Part ctx={ctx} name="fx"><FxArt ctx={ctx} /></Part>
    </Part>
  );
}

/** Beards are drawn for the oval face; stretch them to the actual jaw and chin. */
function fitBeard(ctx: RigCtx): string | undefined {
  if (ctx.t.facialHair === 'stubble') return undefined; // already clipped to the real face
  const kx = ctx.face.half / 37;
  const ky = (ctx.face.chin - 84) / (124 - 84);
  if (Math.abs(kx - 1) < 0.01 && Math.abs(ky - 1) < 0.01) return undefined;
  return `translate(${(100 * (1 - kx)).toFixed(2)} ${(84 * (1 - ky)).toFixed(2)}) scale(${kx.toFixed(4)} ${ky.toFixed(4)})`;
}
