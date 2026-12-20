import { memo } from "react";

// A small, scalable stadium scene using the existing Haris Rauf portrait.
export const AuctionIllustration = memo(function AuctionIllustration() {
  return (
    <svg viewBox="0 0 600 405" className="stadium" aria-hidden="true">
      <defs>
        {Object.entries({
          metal: ["#4054ab", "#a6c9ff", "#e7f3ff", "#92abf9", "#5565b5", "#233265"],
          edge: ["#121f51", "#3c5697", "#7196df", "#3b4d8e", "#10183c"],
          copper: ["#ba3641", "#ff8465", "#ffcc9f", "#ff9775", "#f05352", "#912b46"],
          grass: ["#184d65", "#238374", "#28a08a", "#175668"],
          card: ["#13264d", "#3858a0", "#152558"],
        }).map(([id, colors]) => (
          <linearGradient id={id} key={id}>
            {colors.map((c, i) => (
              <stop key={i} offset={i / (colors.length - 1)} stopColor={c} />
            ))}
          </linearGradient>
        ))}
        <linearGradient id="shine" x2="0" y2="1">
          <stop stopColor="#dcf2ff" />
          <stop offset="1" stopColor="#617fe8" />
        </linearGradient>
        <linearGradient id="beam" x2="0" y2="1">
          <stop stopColor="#adc9ff" stopOpacity=".25" />
          <stop offset="1" stopColor="#adc9ff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="shade" x2="0" y2="1">
          <stop stopColor="#0d1734" stopOpacity="0" />
          <stop offset="1" stopColor="#0d1734" />
        </linearGradient>
        <radialGradient id="leather" cx=".3" cy=".19" r=".84">
          <stop stopColor="#ffa18d" />
          <stop offset=".38" stopColor="#f4514d" />
          <stop offset=".8" stopColor="#ad1836" />
          <stop offset="1" stopColor="#510f29" />
        </radialGradient>
        <radialGradient id="light">
          <stop stopColor="#b9dfff" stopOpacity=".55" />
          <stop offset="1" stopColor="#88aaff" stopOpacity="0" />
        </radialGradient>
        <pattern id="lights" width="12" height="10" patternUnits="userSpaceOnUse">
          <rect x="2" y="2" width="8" height="6" rx="2" fill="#edfaff" />
        </pattern>
        <pattern id="crowd" width="15" height="9" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="1.2" fill="#a1bfff" />
          <circle cx="10" cy="7" r="1" fill="#ffad83" />
        </pattern>
        <g id="tower">
          <path
            d="M-13 218L-5 15H5L13 218M-6 45L8 83H-8L9 124H-9L10 164H-10L12 210"
            stroke="#5772ac"
            strokeWidth="3"
            fill="none"
          />
          <path d="M-30 6L30 6L226 215H9Z" fill="url(#beam)" />
          <rect
            x="-34"
            y="-19"
            width="68"
            height="38"
            rx="6"
            stroke="#89afff"
            strokeWidth="2"
            fill="#293758"
          />
          <rect x="-30" y="-15" width="60" height="30" fill="url(#lights)" />
          <ellipse rx="83" ry="72" fill="url(#light)" />
        </g>
        <clipPath id="portrait">
          <rect width="165" height="215" rx="15" />
        </clipPath>
      </defs>
      <ellipse cx="300" cy="236" rx="296" ry="167" fill="url(#light)" opacity=".43" />
      <use href="#tower" transform="translate(68 112) scale(.79)" />
      <use href="#tower" transform="translate(519 79) scale(-.94 .94)" />
      <g fill="#ffb194">
        <path d="M374 38l2 9 9 2-9 2-2 9-2-9-9-2 9-2z" />
        <circle cx="107" cy="188" r="2" />
        <circle cx="439" cy="102" r="2" />
        <circle cx="324" cy="86" r="2" />
      </g>
      <ellipse cx="303" cy="306" rx="265" ry="83" fill="url(#edge)" />
      <ellipse cx="303" cy="282" rx="265" ry="83" fill="#101f4a" stroke="#4d6da9" strokeWidth="3" />
      <ellipse cx="303" cy="282" rx="263" ry="81" fill="url(#crowd)" opacity=".55" />
      <ellipse cx="303" cy="299" rx="255" ry="75" fill="url(#grass)" stroke="#658ac8" strokeWidth="3" />
      {[236, 175, 65].map((r) => (
        <ellipse
          key={r}
          cx="303"
          cy="299"
          rx={r}
          ry={r * 0.29}
          fill="none"
          stroke="#9bd8d5"
          opacity=".65"
        />
      ))}
      <g transform="translate(93 65) rotate(-14)">
        <rect
          x="-3"
          y="-3"
          width="171"
          height="221"
          rx="17"
          fill="url(#card)"
          stroke="url(#shine)"
          strokeWidth="2"
        />
        <g clipPath="url(#portrait)">
          <path d="M-6 113L102 0H151L-5 166ZM9 193L166 29V56L11 214Z" fill="#83c9ff" opacity=".2" />
          <image href="/images/players/p7.png" x="0" y="13" width="166" height="217" />
          <rect y="127" width="165" height="89" fill="url(#shade)" />
          <rect y="183" width="165" height="33" fill="#0d1734" />
        </g>
        <text x="12" y="19" fontWeight="700" letterSpacing="2" fontSize="9" fill="#cddfff">
          PSL · BOWLER
        </text>
        <text x="13" y="195" fontSize="16" fontWeight="800" fill="#fff">
          Haris Rauf
        </text>
        <path d="M13 204h41" stroke="#ff976b" strokeWidth="3" />
      </g>
      <g transform="translate(319 310)">
        {[127, 112, 98].map((r, i) => (
          <g key={r} transform={"translate(0 " + -i * 13 + ")"}>
            <path d={`M-${r} 0v12a${r} 29 0 0 0 ${r * 2} 0V0`} fill="url(#edge)" />
            <ellipse
              rx={r}
              ry="29"
              fill={i === 2 ? "url(#metal)" : "#243975"}
              stroke="#99bbff"
              strokeWidth="1.5"
            />
          </g>
        ))}
        <ellipse cy="-26" rx="90" ry="24" fill="#304780" />
        <ellipse cy="-27" rx="74" ry="18" fill="#182554" />
      </g>
      <g transform="translate(336 194) rotate(15)">
        <rect x="49" y="-12" width="180" height="25" rx="12" fill="url(#shine)" />
        <rect x="68" y="-16" width="25" height="32" rx="6" fill="url(#copper)" />
        <rect x="200" y="-17" width="23" height="34" rx="6" fill="url(#copper)" />
        <rect x="218" y="-19" width="14" height="38" rx="6" fill="url(#metal)" />
        <path d="M-56 -59h112V57q-56 24-112 0Z" fill="url(#metal)" />
        {[-60, -41, 32, 52].map((y, i) => (
          <g key={y} transform={"translate(0 " + y + ")"}>
            <path
              d="M-63 0a63 15 0 0 0 126 0v18a63 15 0 0 1-126 0Z"
              fill={i === 0 || i === 3 ? "url(#metal)" : "url(#copper)"}
            />
            <path d="M-63 0a63 15 0 0 0 126 0" stroke="#dfecff" fill="none" opacity=".8" />
          </g>
        ))}
        <ellipse cy="-60" rx="63" ry="16" fill="url(#shine)" stroke="#ecf9ff" strokeWidth="2" />
        <ellipse cy="-60" rx="51" ry="11" fill="#6585ce" />
        <text textAnchor="middle" y="23" fontSize="25" letterSpacing="1" fontWeight="900" fill="#182951">
          PSL
        </text>
      </g>
      <g transform="translate(464 321) rotate(35)">
        <circle r="38" fill="url(#leather)" />
        {[-6, -3, 0, 3, 6].map((x) => (
          <path
            key={x}
            d={`M${x} -37q-36 31 0 74`}
            fill="none"
            stroke={x ? "#ffe5c9" : "#790c28"}
            strokeWidth="1.5"
            strokeDasharray={x ? "3 2" : ""}
          />
        ))}
      </g>
    </svg>
  );
});
