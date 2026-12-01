<!-- Hydrogen mark (Subzero Cherenkov), replacing the setup page's HeliumLogoRaw. -->
<script lang="ts">
    const uid = $props.id();
</script>

<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 10 100 100" width="256" height="256" role="img" aria-label="Hydrogen Subzero Cherenkov Orbital 1">
  <defs>
    
    <radialGradient id="{uid}-mid" cx="52%" cy="52%" r="70%">
      <stop offset="0%" stop-color="#06B6D4" stop-opacity="1" />
      <stop offset="56%" stop-color="#06B6D4" stop-opacity="0.72" />
      <stop offset="100%" stop-color="#06B6D4" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="{uid}-spec" cx="22%" cy="18%" r="54%">
      <stop offset="0%" stop-color="#E0F2FE" stop-opacity="0.50" />
      <stop offset="48%" stop-color="#E0F2FE" stop-opacity="0.31" />
      <stop offset="100%" stop-color="#E0F2FE" stop-opacity="0.00" />
    </radialGradient>
    <radialGradient id="{uid}-shad" cx="85%" cy="88%" r="65%">
      <stop offset="0%" stop-color="#1E3A8A" stop-opacity="0.48" />
      <stop offset="50%" stop-color="#1E3A8A" stop-opacity="0.23" />
      <stop offset="100%" stop-color="#1E3A8A" stop-opacity="0.00" />
    </radialGradient>
    <mask id="{uid}-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="120">
      <rect x="0" y="0" width="120" height="120" fill="#000000" />
      <g transform="translate(60 60) scale(1.3) translate(-60 -60)">
        
            
            <path class="" style="--dash-len: 185;" d="M 92.15 52.58 A 33 33 0 1 1 67.42 27.85" fill="none" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" />
            <circle class="" cx="83.3" cy="36.7" r="8.8" fill="#FFFFFF" />
            <circle class="" cx="60" cy="60" r="12.5" fill="#FFFFFF" />
          
      </g>
    </mask>
  </defs>
  <g mask="url(#{uid}-mask)">
    
    <rect x="0" y="0" width="120" height="120" fill="#1E3A8A" />
    <rect x="0" y="0" width="120" height="120" fill="url(#{uid}-mid)" />
    <rect class="mesh-specular-layer" x="0" y="0" width="120" height="120" fill="url(#{uid}-spec)" />
    <rect x="0" y="0" width="120" height="120" fill="url(#{uid}-shad)" />
  </g>
</svg>
