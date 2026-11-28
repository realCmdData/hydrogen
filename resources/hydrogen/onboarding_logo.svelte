<!-- Hydrogen "Orbital 1" mark, replacing the setup page's HeliumLogoRaw. -->
<script lang="ts">
    const uid = $props.id();
</script>

<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 10 100 100" width="256" height="256">
  <defs>

    <linearGradient id="{uid}-base" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#3554E6" />
      <stop offset="36%" stop-color="#5D5CE6" />
      <stop offset="64%" stop-color="#D95F86" />
      <stop offset="82%" stop-color="#E86B61" />
      <stop offset="100%" stop-color="#FF8E3C" />
    </linearGradient>

    <radialGradient id="{uid}-cobalt" cx="50%" cy="6%" r="66%">
      <stop offset="0%" stop-color="#3554E6" stop-opacity="1" />
      <stop offset="100%" stop-color="#3554E6" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="{uid}-indigo" cx="22%" cy="32%" r="54%">
      <stop offset="0%" stop-color="#5D5CE6" stop-opacity="0.78" />
      <stop offset="100%" stop-color="#5D5CE6" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="{uid}-pink-l" cx="10%" cy="62%" r="58%">
      <stop offset="0%" stop-color="#D95F86" stop-opacity="0.96" />
      <stop offset="100%" stop-color="#D95F86" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="{uid}-pink-r" cx="90%" cy="60%" r="58%">
      <stop offset="0%" stop-color="#D95F86" stop-opacity="0.96" />
      <stop offset="100%" stop-color="#D95F86" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="{uid}-coral-l" cx="14%" cy="90%" r="56%">
      <stop offset="0%" stop-color="#E86B61" stop-opacity="0.95" />
      <stop offset="100%" stop-color="#E86B61" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="{uid}-coral-r" cx="86%" cy="90%" r="56%">
      <stop offset="0%" stop-color="#E86B61" stop-opacity="0.95" />
      <stop offset="100%" stop-color="#E86B61" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="{uid}-orange" cx="50%" cy="90%" r="64%">
      <stop offset="0%" stop-color="#FF8E3C" stop-opacity="1" />
      <stop offset="50%" stop-color="#FF8E3C" stop-opacity="0.62" />
      <stop offset="100%" stop-color="#FF8E3C" stop-opacity="0" />
    </radialGradient>

    <radialGradient id="{uid}-amber" cx="50%" cy="96%" r="45%">
      <stop offset="0%" stop-color="#FFB443" stop-opacity="1" />
      <stop offset="48%" stop-color="#FFB443" stop-opacity="0.58" />
      <stop offset="100%" stop-color="#FFB443" stop-opacity="0" />
    </radialGradient>
    <mask id="{uid}-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="120">
      <rect x="0" y="0" width="120" height="120" fill="#000000" />
      <g transform="translate(60 60) scale(1.3) translate(-60 -60)">

          <path d="M 92.15 52.58 A 33 33 0 1 1 67.42 27.85" fill="none" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" />
          <circle cx="83.3" cy="36.7" r="8.8" fill="#FFFFFF" />
          <circle cx="60" cy="60" r="12.5" fill="#FFFFFF" />

      </g>
    </mask>
  </defs>

  <g mask="url(#{uid}-mask)">

    <rect x="0" y="0" width="120" height="120" fill="url(#{uid}-base)" />
    <rect x="0" y="0" width="120" height="120" fill="url(#{uid}-cobalt)" />
    <rect x="0" y="0" width="120" height="120" fill="url(#{uid}-indigo)" />
    <rect x="0" y="0" width="120" height="120" fill="url(#{uid}-pink-l)" />
    <rect x="0" y="0" width="120" height="120" fill="url(#{uid}-pink-r)" />
    <rect x="0" y="0" width="120" height="120" fill="url(#{uid}-coral-l)" />
    <rect x="0" y="0" width="120" height="120" fill="url(#{uid}-coral-r)" />
    <rect x="0" y="0" width="120" height="120" fill="url(#{uid}-orange)" />
    <rect x="0" y="0" width="120" height="120" fill="url(#{uid}-amber)" />
  </g>
</svg>
