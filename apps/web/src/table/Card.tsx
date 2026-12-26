import { RANKS, rank, suit } from "@kinezi/engine";

const shapes = [
  "M12 22C10 19 1 13 1 7.6C1 1.3 9 .1 12 5.7C15 .1 23 1.3 23 7.6C23 13 14 19 12 22Z",
  "M12 0Q16 7 22 12Q16 17 12 24Q8 17 2 12Q8 7 12 0Z",
  "M12 .5C14 4 23 9 23 14A5.7 5.7 0 0 1 13 18Q13.7 22 17 23H7Q10.3 22 11 18A5.7 5.7 0 0 1 1 14C1 9 10 4 12 .5Z",
  "M9 10A5.7 5.7 0 1 1 15 10A5.8 5.8 0 1 1 13 17Q13.5 21 17 23H7Q10.5 21 11 17A5.8 5.8 0 1 1 9 10Z",
];
export function Suit({ index }: { index: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d={shapes[index]} />
    </svg>
  );
}
function Pip({ s, x, y, w }: { s: number; x: number; y: number; w: number }) {
  return (
    <g
      transform={`translate(${x} ${y}) rotate(${y > 72 ? 180 : 0}) scale(${w / 24}) translate(-12 -12)`}
    >
      <path fill="currentColor" d={shapes[s]} />
    </g>
  );
}

function Court({ face, s }: { face: string; s: number }) {
  const queen = face === "Q";
  const gold = "#ce973e",
    ink = "#192b37",
    ruby = "#ae3540",
    paper = "#fff3d4";
  return (
    <g stroke={ink} strokeWidth="1.4" strokeLinejoin="round">
      <path d="M23 75V54L37 47L58 45L77 57V75Z" fill={ruby} />
      <path d="M23 74L36 49L46 52L33 74M47 75L63 51L72 55L58 75" fill={gold} />
      <path d="M40 75L57 49L64 52L51 75" fill={ink} />
      <path d="M32 47Q23 39 35 26L59 24L60 39L50 55L35 54Z" fill={queen ? gold : ink} />
      <path d="M40 28H57L57 35L61 40L57 41L56 48L46 50L39 42Z" fill={paper} />
      <path d="M46 34L54 33M49 36H52M50 44H55" strokeWidth="1.8" />
      {face === "K" && <path d="M39 37L47 44L51 42L57 44L56 51L43 58L35 48Z" fill={ink} />}
      {face === "J" ? (
        <path d="M30 29Q40 6 63 23L54 29ZM39 19Q49 6 61 14L47 20Z" fill={ruby} />
      ) : (
        <path d="M34 29L29 14L40 21L45 11L51 21L62 14L57 29Z" fill={gold} />
      )}
      <path d="M32 25H58V29H32Z" fill={gold} />
      <path d="M43 24L46 20L49 24L46 28Z" fill={ruby} />
      <path d="M30 65L33 61L36 65L33 69Z" fill={paper} />
      <g stroke="none">
        <Pip s={s} x={70} y={41} w={12} />
      </g>
    </g>
  );
}

function Pattern({ n, s }: { n: number; s: number }) {
  if (n === 1 || n === 2)
    return (
      <>
        <Pip s={s} x={50} y={n === 1 ? 72 : 44} w={n === 1 ? 48 : 30} />
        {n === 2 && <Pip s={s} x={50} y={100} w={30} />}
      </>
    );
  const rows = n < 6 ? [31, 113] : n < 9 ? [31, 72, 113] : [28, 57, 87, 116];
  const mid =
    n === 5 || n === 9 ? [72] : n === 7 ? [51] : n === 8 ? [51, 93] : n === 10 ? [42, 102] : [];
  return (
    <>
      {rows.map((y) => (
        <g key={y}>
          <Pip s={s} x={34} y={y} w={18} />
          <Pip s={s} x={66} y={y} w={18} />
        </g>
      ))}
      {mid.map((y) => (
        <Pip key={y} s={s} x={50} y={y} w={18} />
      ))}
    </>
  );
}

export function Card({ id }: { id: number }) {
  const r = rank(id),
    s = suit(id),
    face = RANKS[r] as string;
  const index = (
    <g>
      <text
        x="13"
        y="25"
        textAnchor="middle"
        fill="currentColor"
        fontWeight="700"
        fontSize={face === "10" ? 23 : 27}
        letterSpacing="-1.2"
      >
        {face}
      </text>
      <Pip x={13} y={38} w={18} s={s} />
    </g>
  );
  return (
    <svg className={`face ${s < 2 ? "red" : ""}`} aria-hidden="true" viewBox="0 0 100 144">
      {index}
      <g transform="rotate(180 50 72)">{index}</g>
      {r >= 7 && r <= 9 ? (
        <>
          <rect x="23" y="9" width="54" height="126" fill="#f9ebca" stroke="#ad8f52" />
          <Court face={face} s={s} />
          <g transform="rotate(180 50 72)">
            <Court face={face} s={s} />
          </g>
          <path d="M23 70H77V74H23Z" fill="#243443" />
        </>
      ) : (
        <Pattern n={face === "A" ? 1 : Number(face)} s={s} />
      )}
    </svg>
  );
}

export function Backs({ count }: { count: number }) {
  const n = Math.min(count, 7);
  return (
    <div aria-hidden="true" className="backs">
      {Array.from({ length: n }, (_, i) => {
        const offset = i - (n - 1) / 2;
        return (
          <span
            key={offset}
            style={{
              transform: `translateX(${offset * 33}%) translateY(${offset * offset * 1.7}%) rotate(${offset * 5}deg)`,
            }}
          >
            <Suit index={3} />
          </span>
        );
      })}
    </div>
  );
}
