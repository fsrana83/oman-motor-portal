// Dynamic Interactive 5-View Car-Shaped SVG Vehicle Damage Schematics
// Full keyboard support: Arrow keys cycle zones, Space selects, 1-5 sets severity, P links photo

export const SVG_VIEWS = {
  front: {
    label: 'Front / أمام',
    // Decorative non-interactive car silhouette: ground shadow, tires, roof, side mirrors
    backdrop: `
      <ellipse cx="280" cy="286" rx="195" ry="13" fill="#DDE4E0" />
      <!-- Front Tires -->
      <rect x="92" y="226" width="38" height="54" rx="8" fill="#1E2B2A" />
      <rect x="430" y="226" width="38" height="54" rx="8" fill="#1E2B2A" />
      <!-- Roof & Pillars Silhouette -->
      <path d="M 164 114 L 188 46 Q 280 34 372 46 L 396 114 Z" fill="#CFD9D4" stroke="#4C605E" stroke-width="1.6" />
      <!-- Side Mirrors -->
      <path d="M 142 114 L 114 106 Q 106 106 108 118 L 114 128 L 142 126 Z" fill="#CFD9D4" stroke="#4C605E" stroke-width="1.5" />
      <path d="M 418 114 L 446 106 Q 454 106 452 118 L 446 128 L 418 126 Z" fill="#CFD9D4" stroke="#4C605E" stroke-width="1.5" />
      <!-- Lower Body Shell -->
      <path d="M 96 172 Q 98 134 140 122 L 420 122 Q 462 134 464 172 L 468 232 Q 468 258 440 260 L 120 260 Q 92 258 92 232 Z" fill="#DCE4E0" stroke="#4C605E" stroke-width="1.8" />
    `,
    overlay: `
      <!-- Grille slats & emblem -->
      <line x1="226" y1="196" x2="334" y2="196" stroke="#4C605E" stroke-width="1" opacity="0.45" />
      <line x1="222" y1="205" x2="338" y2="205" stroke="#4C605E" stroke-width="1" opacity="0.45" />
      <line x1="226" y1="214" x2="334" y2="214" stroke="#4C605E" stroke-width="1" opacity="0.45" />
      <circle cx="280" cy="205" r="7" fill="none" stroke="#4C605E" stroke-width="1.4" opacity="0.65" />
    `,
    zones: [
      {
        id: 'front_windshield', label: 'Windshield', lx: 280, ly: 84,
        d: 'M 176 112 L 194 56 Q 280 46 366 56 L 384 112 Q 280 105 176 112 Z'
      },
      {
        id: 'hood', label: 'Hood', lx: 280, ly: 148,
        d: 'M 164 116 Q 280 109 396 116 L 382 178 Q 280 185 178 178 Z'
      },
      {
        id: 'front_left_fender', label: 'FL Fender', lx: 131, ly: 152,
        d: 'M 140 122 L 160 118 L 174 178 L 100 184 Q 102 138 140 122 Z'
      },
      {
        id: 'front_right_fender', label: 'FR Fender', lx: 429, ly: 152,
        d: 'M 420 122 L 400 118 L 386 178 L 460 184 Q 458 138 420 122 Z'
      },
      {
        id: 'left_headlight', label: 'L Light', lx: 146, ly: 204,
        d: 'M 102 188 L 182 184 Q 192 200 184 218 L 104 214 Q 98 200 102 188 Z'
      },
      {
        id: 'grille', label: 'Grille', lx: 280, ly: 205,
        d: 'M 206 184 Q 280 188 354 184 L 344 222 Q 280 227 216 222 Z'
      },
      {
        id: 'right_headlight', label: 'R Light', lx: 414, ly: 204,
        d: 'M 458 188 L 378 184 Q 368 200 376 218 L 456 214 Q 462 200 458 188 Z'
      },
      {
        id: 'front_bumper', label: 'Front Bumper', lx: 280, ly: 247,
        d: 'M 96 222 L 210 226 Q 280 232 350 226 L 464 222 L 464 248 Q 458 264 434 266 L 126 266 Q 102 264 96 248 Z'
      }
    ]
  },

  rear: {
    label: 'Rear / خلف',
    backdrop: `
      <ellipse cx="280" cy="286" rx="195" ry="13" fill="#DDE4E0" />
      <!-- Rear Tires -->
      <rect x="92" y="226" width="38" height="54" rx="8" fill="#1E2B2A" />
      <rect x="430" y="226" width="38" height="54" rx="8" fill="#1E2B2A" />
      <!-- Roofline -->
      <path d="M 164 110 L 190 48 Q 280 36 370 48 L 396 110 Z" fill="#CFD9D4" stroke="#4C605E" stroke-width="1.6" />
      <!-- Side Mirrors -->
      <path d="M 142 112 L 116 105 Q 110 106 112 117 L 140 122 Z" fill="#CFD9D4" stroke="#4C605E" stroke-width="1.4" />
      <path d="M 418 112 L 444 105 Q 450 106 448 117 L 420 122 Z" fill="#CFD9D4" stroke="#4C605E" stroke-width="1.4" />
      <!-- Rear Body Shell -->
      <path d="M 96 168 Q 98 128 144 116 L 416 116 Q 462 128 464 168 L 466 234 Q 466 258 438 260 L 122 260 Q 94 258 94 234 Z" fill="#DCE4E0" stroke="#4C605E" stroke-width="1.8" />
    `,
    overlay: `
      <!-- License plate recess -->
      <rect x="242" y="176" width="76" height="24" rx="4" fill="none" stroke="#4C605E" stroke-width="1.2" opacity="0.55" />
    `,
    zones: [
      {
        id: 'rear_windshield', label: 'Rear Glass', lx: 280, ly: 82,
        d: 'M 176 108 L 196 56 Q 280 46 364 56 L 384 108 Q 280 102 176 108 Z'
      },
      {
        id: 'trunk_tailgate', label: 'Trunk / Tailgate', lx: 280, ly: 152,
        d: 'M 172 114 Q 280 108 388 114 L 380 204 Q 280 210 180 204 Z'
      },
      {
        id: 'rear_left_quarter', label: 'RL Quarter', lx: 132, ly: 148,
        d: 'M 142 118 L 168 115 L 176 176 L 100 178 Q 102 134 142 118 Z'
      },
      {
        id: 'rear_right_quarter', label: 'RR Quarter', lx: 428, ly: 148,
        d: 'M 418 118 L 392 115 L 384 176 L 460 178 Q 458 134 418 118 Z'
      },
      {
        id: 'left_taillight', label: 'L Taillight', lx: 140, ly: 196,
        d: 'M 102 182 L 178 180 L 174 212 L 104 210 Q 98 196 102 182 Z'
      },
      {
        id: 'right_taillight', label: 'R Taillight', lx: 420, ly: 196,
        d: 'M 458 182 L 382 180 L 386 212 L 456 210 Q 462 196 458 182 Z'
      },
      {
        id: 'rear_bumper', label: 'Rear Bumper', lx: 280, ly: 242,
        d: 'M 96 218 L 464 218 L 464 248 Q 456 264 432 266 L 128 266 Q 104 264 96 248 Z'
      },
      {
        id: 'exhaust', label: 'Exhaust', lx: 280, ly: 280,
        d: 'M 204 266 L 356 266 L 348 288 Q 280 293 212 288 Z'
      }
    ]
  },

  left: {
    label: 'Left / يسار',
    backdrop: `
      <ellipse cx="280" cy="262" rx="228" ry="12" fill="#DDE4E0" />
      <!-- Side Cabin Glass (non-zone decorative windows) -->
      <path d="M 178 122 L 222 72 Q 290 65 368 72 L 414 122 Z" fill="#D5E3E8" stroke="#4C605E" stroke-width="1.6" />
      <line x1="286" y1="69" x2="286" y2="122" stroke="#4C605E" stroke-width="2.2" />
      <line x1="364" y1="73" x2="378" y2="122" stroke="#4C605E" stroke-width="1.6" />
      <!-- Front & Rear Bumpers -->
      <path d="M 48 168 Q 42 198 52 216 L 80 216 L 80 162 Z" fill="#CFD9D4" stroke="#4C605E" stroke-width="1.5" />
      <path d="M 482 154 L 510 158 Q 518 192 508 214 L 478 214 Z" fill="#CFD9D4" stroke="#4C605E" stroke-width="1.5" />
      <!-- Wheel Arch Cutouts -->
      <circle cx="136" cy="222" r="42" fill="#2A3938" />
      <circle cx="424" cy="222" r="42" fill="#2A3938" />
    `,
    overlay: `
      <!-- Door handles & wheel rims -->
      <rect x="250" y="144" width="20" height="5" rx="2" fill="#4C605E" opacity="0.6" />
      <rect x="348" y="144" width="20" height="5" rx="2" fill="#4C605E" opacity="0.6" />
      <circle cx="136" cy="222" r="19" fill="none" stroke="#FFFFFF" stroke-width="1.6" opacity="0.55" />
      <circle cx="424" cy="222" r="19" fill="none" stroke="#FFFFFF" stroke-width="1.6" opacity="0.55" />
    `,
    zones: [
      {
        id: 'fl_fender', label: 'FL Fender', lx: 118, ly: 158,
        d: 'M 62 156 Q 94 128 176 124 L 176 210 L 172 210 A 38 38 0 0 0 100 210 L 60 210 Q 54 182 62 156 Z'
      },
      {
        id: 'left_mirror', label: 'L Mirror', lx: 186, ly: 108,
        d: 'M 170 100 Q 186 92 204 100 L 200 120 L 170 118 Z'
      },
      {
        id: 'fl_door', label: 'FL Door', lx: 230, ly: 168,
        d: 'M 178 124 L 284 124 L 284 212 L 178 212 Z'
      },
      {
        id: 'rl_door', label: 'RL Door', lx: 332, ly: 168,
        d: 'M 286 124 L 380 124 L 378 212 L 286 212 Z'
      },
      {
        id: 'rl_quarter', label: 'RL Quarter', lx: 438, ly: 158,
        d: 'M 382 124 L 468 126 Q 498 134 504 162 L 502 210 L 460 210 A 38 38 0 0 0 388 210 L 380 210 Z'
      },
      {
        id: 'left_side_skirt', label: 'Side Skirt', lx: 280, ly: 226,
        d: 'M 180 214 L 378 214 L 378 236 L 180 236 Z'
      },
      {
        id: 'fl_wheel', label: 'FL Wheel', lx: 136, ly: 222,
        d: 'M 136 184 A 38 38 0 1 0 136.1 184 Z'
      },
      {
        id: 'rl_wheel', label: 'RL Wheel', lx: 424, ly: 222,
        d: 'M 424 184 A 38 38 0 1 0 424.1 184 Z'
      }
    ]
  },

  right: {
    label: 'Right / يمين',
    backdrop: `
      <ellipse cx="280" cy="262" rx="228" ry="12" fill="#DDE4E0" />
      <!-- Side Cabin Glass (facing right -> front is on right) -->
      <path d="M 146 122 L 192 72 Q 270 65 338 72 L 382 122 Z" fill="#D5E3E8" stroke="#4C605E" stroke-width="1.6" />
      <line x1="274" y1="69" x2="274" y2="122" stroke="#4C605E" stroke-width="2.2" />
      <line x1="196" y1="73" x2="182" y2="122" stroke="#4C605E" stroke-width="1.6" />
      <!-- Rear & Front Bumpers -->
      <path d="M 50 158 L 78 154 L 82 214 L 52 214 Q 42 192 50 158 Z" fill="#CFD9D4" stroke="#4C605E" stroke-width="1.5" />
      <path d="M 480 162 L 508 168 Q 518 198 508 216 L 480 216 Z" fill="#CFD9D4" stroke="#4C605E" stroke-width="1.5" />
      <!-- Wheel Arch Cutouts -->
      <circle cx="136" cy="222" r="42" fill="#2A3938" />
      <circle cx="424" cy="222" r="42" fill="#2A3938" />
    `,
    overlay: `
      <rect x="192" y="144" width="20" height="5" rx="2" fill="#4C605E" opacity="0.6" />
      <rect x="290" y="144" width="20" height="5" rx="2" fill="#4C605E" opacity="0.6" />
      <circle cx="136" cy="222" r="19" fill="none" stroke="#FFFFFF" stroke-width="1.6" opacity="0.55" />
      <circle cx="424" cy="222" r="19" fill="none" stroke="#FFFFFF" stroke-width="1.6" opacity="0.55" />
    `,
    zones: [
      {
        id: 'rr_quarter', label: 'RR Quarter', lx: 122, ly: 158,
        d: 'M 56 162 Q 62 134 92 126 L 178 124 L 180 210 L 172 210 A 38 38 0 0 0 100 210 L 58 210 Z'
      },
      {
        id: 'rr_door', label: 'RR Door', lx: 228, ly: 168,
        d: 'M 180 124 L 274 124 L 274 212 L 182 212 Z'
      },
      {
        id: 'fr_door', label: 'FR Door', lx: 330, ly: 168,
        d: 'M 276 124 L 382 124 L 382 212 L 276 212 Z'
      },
      {
        id: 'right_mirror', label: 'R Mirror', lx: 374, ly: 108,
        d: 'M 356 100 Q 374 92 390 100 L 390 118 L 360 120 Z'
      },
      {
        id: 'fr_fender', label: 'FR Fender', lx: 442, ly: 158,
        d: 'M 384 124 Q 466 128 498 156 Q 506 182 500 210 L 460 210 A 38 38 0 0 0 388 210 L 384 210 Z'
      },
      {
        id: 'right_side_skirt', label: 'Side Skirt', lx: 280, ly: 226,
        d: 'M 182 214 L 380 214 L 380 236 L 182 236 Z'
      },
      {
        id: 'rr_wheel', label: 'RR Wheel', lx: 136, ly: 222,
        d: 'M 136 184 A 38 38 0 1 0 136.1 184 Z'
      },
      {
        id: 'fr_wheel', label: 'FR Wheel', lx: 424, ly: 222,
        d: 'M 424 184 A 38 38 0 1 0 424.1 184 Z'
      }
    ]
  },

  top: {
    label: 'Top / أعلى',
    backdrop: `
      <!-- Top-down Car Outer Body Shadow & Mirrors -->
      <rect x="46" y="76" width="468" height="176" rx="56" fill="#E3E9E6" />
      <path d="M 156 76 L 146 54 Q 160 50 174 60 L 176 76 Z" fill="#CFD9D4" stroke="#4C605E" stroke-width="1.5" />
      <path d="M 156 244 L 146 266 Q 160 270 174 260 L 176 244 Z" fill="#CFD9D4" stroke="#4C605E" stroke-width="1.5" />
      <path d="M 52 104 Q 44 160 52 216 L 66 226 L 66 94 Z" fill="#CFD9D4" stroke="#4C605E" stroke-width="1.4" />
      <path d="M 508 104 Q 516 160 508 216 L 494 226 L 494 94 Z" fill="#CFD9D4" stroke="#4C605E" stroke-width="1.4" />
    `,
    overlay: `
      <!-- Headlight / Taillight accents on top corners -->
      <path d="M 60 98 Q 52 112 58 124" fill="none" stroke="#A96F24" stroke-width="2.5" opacity="0.6" />
      <path d="M 60 222 Q 52 208 58 196" fill="none" stroke="#A96F24" stroke-width="2.5" opacity="0.6" />
    `,
    zones: [
      {
        id: 'hood_top', label: 'Hood Top', lx: 112, ly: 160,
        d: 'M 66 92 Q 112 84 156 88 L 154 232 Q 112 236 66 228 Q 54 160 66 92 Z'
      },
      {
        id: 'windshield_top', label: 'Windshield', lx: 186, ly: 160,
        d: 'M 158 88 L 216 96 L 216 224 L 158 232 Z'
      },
      {
        id: 'left_roof_rail', label: 'L Rail', lx: 294, ly: 88,
        d: 'M 218 82 L 374 84 L 374 100 L 218 98 Z'
      },
      {
        id: 'roof_panel', label: 'Roof Panel', lx: 344, ly: 160,
        d: 'M 218 102 L 374 102 L 374 218 L 218 218 Z'
      },
      {
        id: 'sunroof', label: 'Sunroof', lx: 274, ly: 160,
        d: 'M 234 118 L 314 118 L 314 202 L 234 202 Z'
      },
      {
        id: 'right_roof_rail', label: 'R Rail', lx: 294, ly: 232,
        d: 'M 218 222 L 374 220 L 374 236 L 218 238 Z'
      },
      {
        id: 'rear_glass_top', label: 'Rear Glass', lx: 404, ly: 160,
        d: 'M 376 96 L 432 90 L 432 230 L 376 224 Z'
      },
      {
        id: 'trunk_top', label: 'Trunk Top', lx: 464, ly: 160,
        d: 'M 434 90 Q 470 90 492 102 Q 504 160 492 218 Q 470 230 434 230 Z'
      }
    ]
  }
};

export function renderVehicleSvg(viewKey, markedZones = [], focusedZoneId = null) {
  const def = SVG_VIEWS[viewKey] || SVG_VIEWS.front;
  const markMap = new Map(
    markedZones.filter((z) => z.view === viewKey).map((z) => [z.zone_id, z])
  );

  const shapes = def.zones.map((z, idx) => {
    const m = markMap.get(z.id);
    const defaultFill = z.id.includes('wheel') ? '#384A49' : z.id.includes('windshield') || z.id.includes('glass') || z.id === 'sunroof' ? '#DCE9EE' : '#EEF2F0';
    const fill = m ? m.color : defaultFill;
    const textFill = m && m.severity >= 3 ? '#FFFFFF' : z.id.includes('wheel') && !m ? '#FFFFFF' : '#122120';
    const cls = `damage-zone${focusedZoneId === z.id ? ' zone-focused' : ''}`;
    const aria = `${z.label}${m ? `, severity ${m.severity}${m.photo_ref ? ', photo linked' : ''}` : ', unmarked'}`;
    const badge = m ? (m.photo_ref ? `S${m.severity} · P` : `S${m.severity}`) : '';
    const conf = m && m.ai_premarked && !m.human_confirmed ? ' (AI?)' : '';

    return `
      <g role="button" tabindex="${focusedZoneId === z.id || (!focusedZoneId && idx === 0) ? '0' : '-1'}"
         data-zone-id="${z.id}" aria-label="${aria}">
        <path class="${cls}" d="${z.d}" style="fill:${fill}" />
        <text class="zone-label" x="${z.lx}" y="${m ? z.ly - 4 : z.ly + 3}" style="fill:${textFill}">${z.label}</text>
        ${m ? `<text class="zone-label" x="${z.lx}" y="${z.ly + 10}" style="fill:${textFill};font-size:9px">${badge}${conf}</text>` : ''}
      </g>
    `;
  }).join('');

  return `
    <svg viewBox="0 0 560 315" role="group" aria-label="Vehicle ${viewKey} damage schematic">
      <rect x="14" y="12" width="532" height="292" rx="18" fill="#F6F8F7" stroke="#C9D4CE" stroke-dasharray="5 4" stroke-width="1.2" />
      <text x="30" y="34" style="font-size:11px;fill:#4C605E;font-weight:700">${def.label.toUpperCase()}</text>
      <g pointer-events="none">${def.backdrop || ''}</g>
      ${shapes}
      <g pointer-events="none">${def.overlay || ''}</g>
    </svg>
  `;
}
