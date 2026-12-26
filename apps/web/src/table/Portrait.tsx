// Three local avatars, drawn in a common 64-unit frame.
export function Portrait({ seat }: { seat: number }) {
  const hair = ["#27282c", "#59382d", "#42293a"][seat];
  const skin = ["#cd8660", "#f1b887", "#ffbf91"][seat];
  return (
    <svg viewBox="0 0 64 64" className="portrait" aria-hidden="true">
      <rect width="64" height="64" fill={["#eec58c", "#89bfc8", "#dda9aa"][seat]} />
      {seat === 2 && <path d="M13 53Q10 39 14 25C13 0 47 0 50 22L54 55Z" fill={hair} />}
      <path d="M4 68C8 44 56 44 60 68" fill={["#2c5350", "#293a58", "#924154"][seat]} />
      <path d="M26 40V50Q32 57 38 50V40" fill={skin} />
      <path fill="#7a302f" opacity=".27" d="M26 42L38 44L26 50Z" />
      <path
        fill={skin}
        d="M17 26C10 24 15 38 19 37Q23 48 32 48T45 37C51 37 53 24 47 26V21Q44 11 32 12Q16 12 17 26Z"
      />
      {seat === 0 ? (
        <path
          fill={hair}
          d="M17 29Q8 23 15 15Q11 6 23 9Q30 0 40 8Q55 7 49 25L46 30L43 20Q29 26 21 20Z"
        />
      ) : seat === 1 ? (
        <path
          fill={hair}
          d="M17 29Q12 24 16 16L13 12Q24 15 31 8Q51 3 48 27L46 30L42 19Q36 24 20 20Z"
        />
      ) : (
        <path fill={hair} d="M15 33Q19 12 24 11L39 10Q49 16 48 29Q40 27 36 17Q32 26 15 29Z" />
      )}
      {seat !== 2 && (
        <path fill={hair} d="M17 29Q21 39 27 37Q32 34 37 37Q44 38 47 29Q46 49 32 49Q18 49 17 29Z" />
      )}
      <path
        d="M22 27L27 26M37 26L42 27"
        fill="none"
        stroke={hair}
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path d="M25 30V32M39 30V32" stroke="#271f21" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M31 32L30 35H33" stroke="#b37459" fill="none" strokeLinecap="round" />
      <path
        d="M28 39Q32 43 36 39"
        stroke={seat === 2 ? "#ab4b4b" : "#fff0df"}
        strokeWidth="1.5"
        fill="none"
        strokeLinecap="round"
      />
      {seat === 0 && (
        <g stroke={hair} strokeWidth="1.7" fill="none">
          <circle cx="25" cy="31" r="5" />
          <circle cx="39" cy="31" r="5" />
          <path d="M30 31H34" />
        </g>
      )}
      {seat === 2 && <path d="M21 51L27 49L32 54L37 49L43 51L38 59L32 54L26 59Z" fill="#ffdfbb" />}
    </svg>
  );
}
