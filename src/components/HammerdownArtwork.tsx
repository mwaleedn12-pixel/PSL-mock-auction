import { Tilt } from "./HammerdownMotion";

function LightingRig({ x }: { x: number }) {
  return (
    <g transform={"translate(" + x + " 153)"}>
      <g fill="none" stroke="var(--rig)" strokeWidth="2" opacity=".63">
        <path d="M-13 224 -4 0H4L13 224M-6 56H6M-8 98H8M-10 141H10M-12 184H12" />
      </g>
      <g className="hd-lights">
        <circle r="63" fill="url(#hd-halo)" />
        <rect x="-27" y="-15" width="54" height="30" rx="5" fill="var(--lamp)" stroke="var(--rig)" strokeWidth="2" />
        {Array.from({ length: 12 }, (_, i) => (
          <rect key={i} x={-21 + (i % 4) * 12} y={-10 + Math.floor(i / 4) * 8} width="6" height="4.5" rx="1.4" fill="var(--bulb)" />
        ))}
      </g>
    </g>
  );
}

function Stadium() {
  return (
    <g>
      <defs>
        <linearGradient id="hd-stands" x2="0" y2="1">
          <stop stopColor="var(--tier)" />
          <stop offset=".48" stopColor="var(--seats)" />
          <stop offset="1" stopColor="var(--shell)" />
        </linearGradient>
        <linearGradient id="hd-turf" x2="0" y2="1">
          <stop stopColor="var(--grass)" />
          <stop offset="1" stopColor="var(--field)" />
        </linearGradient>
        <radialGradient id="hd-halo">
          <stop stopColor="var(--bulb)" stopOpacity=".28" />
          <stop offset="1" stopColor="var(--bulb)" stopOpacity="0" />
        </radialGradient>
        <clipPath id="hd-field-cut"><ellipse cx="320" cy="435" rx="274" ry="83" /></clipPath>
        <clipPath id="hd-bowl-cut"><ellipse cx="320" cy="408" rx="283" ry="102" /></clipPath>
      </defs>
      <ellipse cx="320" cy="446" rx="292" ry="82" fill="var(--shadow)" opacity=".13" />
      <path d="M52 153 25 408 240 363ZM588 153 610 405 409 374Z" fill="var(--bulb)" opacity=".065" />
      <LightingRig x={52} />
      <LightingRig x={588} />
      <ellipse cx="320" cy="430" rx="283" ry="93" fill="var(--shell)" />
      <ellipse cx="320" cy="408" rx="283" ry="102" fill="url(#hd-stands)" stroke="var(--rig)" strokeOpacity=".65" />
      <g clipPath="url(#hd-bowl-cut)" fill="none" stroke="var(--seat)">
        {[0, 1, 2].map(n => (
          <g key={n} transform={"translate(0 " + n * 13 + ")"}>
            <ellipse cx="320" cy="406" rx="285" ry="99" strokeDasharray="1 8" strokeWidth="2" opacity=".42" />
            <ellipse cx="320" cy="414" rx="285" ry="98" opacity=".5" />
          </g>
        ))}
        {Array.from({ length: 19 }, (_, i) => <path key={i} d={`M${32+i*32} 300 L${58+i*29} 380`} opacity=".2" />)}
      </g>
      <ellipse cx="320" cy="435" rx="278" ry="86" fill="var(--boundary)" opacity=".3" />
      <ellipse cx="320" cy="435" rx="274" ry="83" fill="url(#hd-turf)" />
      <g clipPath="url(#hd-field-cut)">
        <path d="M63 316 113 535M158 316 191 535M258 316 270 535M365 316 352 535M465 316 430 535M565 316 509 535"
          stroke="var(--stripe)" strokeWidth="42" opacity=".07" />
        <ellipse cx="320" cy="435" rx="249" ry="68" fill="none" stroke="var(--boundary)" strokeWidth="1.8" opacity=".67" />
        <ellipse cx="320" cy="435" rx="178" ry="49" fill="none" stroke="var(--boundary)" strokeDasharray="3 7" opacity=".46" />
        <path d="M505 389H522L534 465H494Z" fill="var(--pitch)" opacity=".55" />
        <g stroke="#faffec" strokeWidth="1.4" fill="none" opacity=".78">
          <path d="M501 390H526M498 400H528M491 447H536M491 458H536M508 391V384H518V391M513 385V391M507 458V448H520V458M513 448V458" />
        </g>
      </g>
      <path d="M42 429C55 552 587 552 598 429" stroke="var(--seat)" strokeWidth="2" fill="none" opacity=".34" />
    </g>
  );
}

function PlayerCard() {
  return (
    <g transform="translate(79 133) rotate(-10 77 105)">
      <defs>
        <linearGradient id="hd-paper" x2=".42" y2="1">
          <stop stopColor="var(--paper)" />
          <stop offset="1" stopColor="var(--paper-end)" />
        </linearGradient>
        <linearGradient id="hd-fade" x2="0" y2="1">
          <stop stopColor="var(--paper-end)" stopOpacity="0" />
          <stop offset=".82" stopColor="var(--paper-end)" />
        </linearGradient>
        <clipPath id="hd-card-cut"><rect width="154" height="210" rx="17" /></clipPath>
        {/* Outline in the supplied 390 x 512 portrait's own coordinates. */}
        <clipPath id="hd-portrait">
          <path d="M0 460 80 429Q101 426 111 383L125 382 125 363Q111 345 105 308Q94 308 92 294Q68 251 74 221Q76 205 93 219L78 169Q60 99 124 49Q196 1 290 48Q362 80 345 129Q359 158 333 226Q361 206 353 252Q351 271 334 290Q328 317 318 314Q313 342 301 358L300 381Q310 375 317 402Q320 419 341 423L390 442V512H0Z" />
        </clipPath>
      </defs>
      <g className="hd-drift">
        <rect x="-5" y="8" width="164" height="212" rx="20" fill="var(--shadow)" opacity=".12" />
        <rect width="154" height="210" rx="17" fill="url(#hd-paper)" stroke="var(--card-edge)" strokeWidth="1.4" strokeOpacity=".72" />
        <g clipPath="url(#hd-card-cut)">
          <circle cx="93" cy="95" r="65" fill="var(--card-glow)" opacity=".14" />
          <path d="M-10 146 123 -8H146L-10 184Z" fill="white" opacity=".13" />
          <g transform="translate(29 31) scale(.245)" clipPath="url(#hd-portrait)">
            <image href="/hammerdown/babar-azam.png" width="390" height="512" />
          </g>
          <rect y="134" width="154" height="32" fill="url(#hd-fade)" />
        </g>
        <text x="14" y="22" fill="var(--card-sub)" fontSize="7" fontWeight="600" letterSpacing="1.4">CRICKET / BATTER</text>
        <text x="14" y="178" fill="var(--card-text)" fontFamily="HD Barlow, sans-serif" fontWeight="700" fontSize="21" letterSpacing=".5">BABAR AZAM</text>
        <path d="M14 191H45" stroke="#ff977e" strokeWidth="3" />
        <path d="M122 180V193M128 174V193M134 184V193" stroke="var(--card-sub)" strokeWidth="2" opacity=".8" />
      </g>
    </g>
  );
}

function Gavel() {
  return (
    <g>
      <defs>
        <linearGradient id="hd-copper" x2=".28" y2="1">
          <stop stopColor="#ffbe92" />
          <stop offset=".24" stopColor="#ff9877" />
          <stop offset=".76" stopColor="#c3574c" />
          <stop offset="1" stopColor="#81373e" />
        </linearGradient>
        <linearGradient id="hd-grip" x2="0" y2="1">
          <stop stopColor="#ffc195" /><stop offset=".5" stopColor="#df7c5d" /><stop offset="1" stopColor="#85393c" />
        </linearGradient>
        <linearGradient id="hd-metal">
          <stop stopColor="#36559b" /><stop offset=".18" stopColor="#ccddff" />
          <stop offset=".45" stopColor="#91b4fd" /><stop offset=".75" stopColor="#5c81da" /><stop offset="1" stopColor="#233d7b" />
        </linearGradient>
        <linearGradient id="hd-edge" x2="0" y2="1">
          <stop stopColor="#384f87" /><stop offset="1" stopColor="#142348" />
        </linearGradient>
        <radialGradient id="hd-platform" cx=".44" cy=".22" r=".83">
          <stop stopColor="#a3beed" /><stop offset="1" stopColor="#2e4b86" />
        </radialGradient>
      </defs>
      <ellipse cx="307" cy="483" rx="194" ry="46" fill="var(--shadow)" opacity=".1" />
      <ellipse cx="307" cy="482" rx="170" ry="32" fill="var(--shadow)" opacity=".17" />
      <g className="hd-block">
        <path d="M156 444V461C156 509 458 509 458 461V444Z" fill="#162848" />
        <ellipse cx="307" cy="444" rx="151" ry="36" fill="url(#hd-metal)" />
        <path d="M183 408V443C183 486 431 486 431 443V408Z" fill="url(#hd-edge)" />
        <path d="M183 425C183 468 431 468 431 425" fill="none" stroke="#8caaf0" strokeOpacity=".42" />
        <path d="M183 437C183 478 431 478 431 437" fill="none" stroke="#080f29" strokeWidth="4" opacity=".4" />
        <ellipse cx="307" cy="408" rx="124" ry="32" fill="url(#hd-platform)" stroke="#aecaff" strokeOpacity=".58" />
        {[106, 88].map((rx, i) => <ellipse key={rx} cx="307" cy="408" rx={rx} ry={25-i*6} stroke="#173264" opacity=".32" fill="none" />)}
      </g>
      <g fill="none" className="hd-ripple" stroke="#8bb5ff" strokeWidth="1.5">
        <ellipse cx="307" cy="410" rx="100" ry="27" />
        <ellipse cx="307" cy="410" rx="128" ry="34" opacity=".45" />
      </g>
      <g className="hd-sparks" stroke="#ffad95" strokeWidth="2.5" strokeLinecap="round">
        <path d="M190 379 167 364M223 351 215 335M398 354 411 336M424 381 447 370" />
        <circle cx="199" cy="340" r="2" fill="#ffbd97" />
        <circle cx="439" cy="348" r="2" fill="#b9dcff" stroke="none" />
      </g>
      <g className="hd-strike">
        <rect x="331" y="320" width="186" height="26" rx="13" fill="url(#hd-grip)" />
        <path d="M365 324H492" stroke="#ffe3ce" strokeWidth="2" opacity=".65" />
        <rect x="478" y="319" width="24" height="28" fill="#294586" />
        <rect x="498" y="317" width="24" height="32" rx="10" fill="url(#hd-copper)" />
        <ellipse cx="308" cy="389" rx="55" ry="15" fill="#1d356f" />
        <path d="M253 272H363V388C363 405 253 405 253 388Z" fill="url(#hd-copper)" />
        {[{y: 272, h: 10}, {y: 306, h: 44}, {y: 376, h: 14}].map(({y,h}) => (
          <path key={y} d={`M249 ${y}c0 22 118 22 118 0v${h}c0 22-118 22-118 0Z`} fill="url(#hd-metal)" />
        ))}
        <path d="M255 311C270 328 347 328 361 311M255 349C270 366 347 366 361 349M249 388C249 410 367 410 367 388" fill="none" stroke="#eaf2ff" opacity=".65" />
        <ellipse cx="308" cy="272" rx="59" ry="17" fill="#cddcff" />
        <ellipse cx="308" cy="270" rx="47" ry="12" fill="#a2bae9" />
        <text x="308" y="347" textAnchor="middle" fill="#213967" fontSize="21" fontWeight="600">H</text>
      </g>
      <path d="M468 167V183M460 175H476" stroke="var(--card-edge)" strokeOpacity=".53" strokeWidth="1.5" />
      <circle cx="426" cy="248" r="2" fill="#ffad95" />
    </g>
  );
}

function CricketKit() {
  return (
    <g>
      <defs>
        <linearGradient id="hd-willow">
          <stop stopColor="#cd944c" /><stop offset=".24" stopColor="#ffecba" />
          <stop offset=".62" stopColor="#eac07c" /><stop offset="1" stopColor="#b47a3c" />
        </linearGradient>
        <radialGradient id="hd-leather" cx=".25" cy=".2" r=".85">
          <stop stopColor="#ffcfb1" /><stop offset=".4" stopColor="#ff7961" />
          <stop offset=".72" stopColor="#b63644" /><stop offset="1" stopColor="#4b1834" />
        </radialGradient>
      </defs>
      <ellipse cx="127" cy="490" rx="54" ry="11" fill="var(--shadow)" opacity=".17" />
      <ellipse cx="478" cy="499" rx="38" ry="9" fill="var(--shadow)" opacity=".17" />
      <g transform="rotate(-22 123 429)">
        <rect x="103" y="324" width="14" height="71" rx="6" fill="#1c3e8c" />
        {Array.from({ length: 8 }, (_, i) => <path key={i} d={`M103 ${330+i*7}l14 -1`} stroke="#5c80c5" opacity=".66" />)}
        <path d="M103 388 89 410V483Q110 489 132 483V410L117 388Z" fill="url(#hd-willow)" />
        <path d="M96 405 98 480M104 400V479" stroke="#fff2c5" strokeWidth="1.5" opacity=".55" />
        <path d="M94 427H124V452H94Z" fill="#335fce" />
        <path d="M110 433H116L109 446H103Z" fill="white" />
        <path d="M89 476H132V484Q110 490 89 484Z" fill="#d2a267" />
      </g>
      <g transform="rotate(-25 477 468)">
        <circle cx="477" cy="468" r="32" fill="url(#hd-leather)" />
        <path d="M470 437Q493 461 470 499" stroke="#6f2835" strokeWidth="5" fill="none" />
        <path d="M466 438Q489 464 466 498M474 436Q497 463 474 500" stroke="#ffe8bd" strokeDasharray="1.7 2.1" strokeWidth="1.5" fill="none" />
        <circle cx="463" cy="455" r="6" fill="#ffe5d5" opacity=".2" />
      </g>
    </g>
  );
}

export function HammerdownArtwork() {
  return (
    <Tilt>
      <svg viewBox="0 0 640 560" role="img" aria-label="Babar Azam, batter, and the Hammerdown auction gavel in a cricket stadium">
        <Stadium />
        <PlayerCard />
        <Gavel />
        <CricketKit />
      </svg>
    </Tilt>
  );
}
