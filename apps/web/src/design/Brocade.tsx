// A fixed textile motif behind the scrollable club content.
export function Brocade() {
  return (
    <div className="brocade" aria-hidden="true">
      <svg width="100%" height="100%" aria-hidden="true">
        <defs>
          <pattern id="silk" width="22" height="24" patternUnits="userSpaceOnUse">
            <g fill="none" stroke="currentColor" strokeWidth=".65">
              <path d="M0 0 Q0 6 11 12 Q22 6 22 0M0 24Q0 18 11 12 Q22 18 22 24 M0 6Q4 11 6 12Q4 13 0 18M22 6Q18 11 16 12 Q18 13 22 18" />
              <path d="M11 9C10 6 4 5 5 3Q6 1 9 5L11 0L13 5Q16 1 17 3C18 5 12 6 11 9Z" />
            </g>
          </pattern>
          <g id="leaf" fill="currentColor">
            <path d="M1 110C-4 80 21 60 57 48S129 27 109 4Q129 12 116 31C150 5 167 15 162 27C157 39 136 18 112 36C144 25 137 45 122 42Q96 40 61 50T1 110" />
            <path d="M14 76Q42 41 54 22T91 6C70 6 78 28 45 44C78 32 92 9 108 24Q92 22 74 37Q50 44 14 76M24 68C8 81 35 31 12 23Q12 7 23 15T24 68M17 91Q29 61 65 54C101 47 119 70 102 78C81 86 90 53 66 57C89 60 91 87 76 78C68 72 58 51 17 91M21 92C39 70 60 70 57 83Q55 91 46 85Q38 81 21 92" />
          </g>
        </defs>
        <rect fill="url(#silk)" opacity=".05" width="100%" height="100%" />
      </svg>
      {[0, 1, 2, 3].map((i) => (
        <svg key={i} className="vine" aria-hidden="true" viewBox="0 0 170 170">
          <use href="#leaf" />
          <use href="#leaf" transform="matrix(0 1 1 0 0 0)" />
        </svg>
      ))}
      {[0, 1].map((i) => (
        <svg
          key={i}
          className="inlay"
          aria-hidden="true"
          viewBox="0 0 88 88"
          fill="none"
          stroke="currentColor"
        >
          <path d="M1 1h12v12H1ZM4 4l14 14M16 12V1h67M12 16H1v67M16 27V16h11M21 8h27L23 10l-4 4ZM8 21v27l2-25 4-4Z" />
        </svg>
      ))}
    </div>
  );
}
