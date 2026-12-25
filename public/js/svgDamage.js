// Dynamic Interactive 5-View SVG Vehicle Damage Schematics
// Full keyboard support: Arrow keys cycle zones, Space selects, 1-5 sets severity, P links photo

export const SVG_VIEWS = {
  front: {
    label: 'Front / أمام',
    zones: [
      { id: 'front_windshield', label: 'Windshield', x: 145, y: 38, w: 230, h: 66, rx: 14 },
      { id: 'hood', label: 'Hood', x: 132, y: 112, w: 256, h: 68, rx: 12 },
      { id: 'front_left_fender', label: 'FL Fender', x: 56, y: 112, w: 68, h: 80, rx: 12 },
      { id: 'front_right_fender', label: 'FR Fender', x: 396, y: 112, w: 68, h: 80, rx: 12 },
      { id: 'left_headlight', label: 'L Light', x: 74, y: 198, w: 80, h: 36, rx: 10 },
      { id: 'grille', label: 'Grille', x: 170, y: 194, w: 180, h: 42, rx: 8 },
      { id: 'right_headlight', label: 'R Light', x: 366, y: 198, w: 80, h: 36, rx: 10 },
      { id: 'front_bumper', label: 'Front Bumper', x: 64, y: 244, w: 392, h: 46, rx: 14 }
    ]
  },
  rear: {
    label: 'Rear / خلف',
    zones: [
      { id: 'rear_windshield', label: 'Rear Glass', x: 145, y: 38, w: 230, h: 62, rx: 14 },
      { id: 'trunk_tailgate', label: 'Trunk / Tailgate', x: 132, y: 108, w: 256, h: 74, rx: 10 },
      { id: 'rear_left_quarter', label: 'RL Quarter', x: 56, y: 108, w: 68, h: 82, rx: 12 },
      { id: 'rear_right_quarter', label: 'RR Quarter', x: 396, y: 108, w: 68, h: 82, rx: 12 },
      { id: 'left_taillight', label: 'L Taillight', x: 74, y: 196, w: 90, h: 36, rx: 9 },
      { id: 'right_taillight', label: 'R Taillight', x: 356, y: 196, w: 90, h: 36, rx: 9 },
      { id: 'rear_bumper', label: 'Rear Bumper', x: 64, y: 242, w: 392, h: 42, rx: 14 },
      { id: 'exhaust', label: 'Exhaust', x: 200, y: 288, w: 120, h: 20, rx: 6 }
    ]
  },
  left: {
    label: 'Left / يسار',
    zones: [
      { id: 'fl_fender', label: 'FL Fender', x: 48, y: 128, w: 102, h: 76, rx: 12 },
      { id: 'left_mirror', label: 'L Mirror', x: 156, y: 92, w: 46, h: 28, rx: 8 },
      { id: 'fl_door', label: 'FL Door', x: 158, y: 126, w: 106, h: 82, rx: 8 },
      { id: 'rl_door', label: 'RL Door', x: 272, y: 126, w: 106, h: 82, rx: 8 },
      { id: 'rl_quarter', label: 'RL Quarter', x: 386, y: 124, w: 94, h: 82, rx: 12 },
      { id: 'left_side_skirt', label: 'Side Skirt', x: 152, y: 214, w: 230, h: 24, rx: 6 },
      { id: 'fl_wheel', label: 'FL Wheel', x: 70, y: 212, w: 70, h: 70, rx: 35 },
      { id: 'rl_wheel', label: 'RL Wheel', x: 388, y: 212, w: 70, h: 70, rx: 35 }
    ]
  },
  right: {
    label: 'Right / يمين',
    zones: [
      { id: 'rr_quarter', label: 'RR Quarter', x: 48, y: 124, w: 94, h: 82, rx: 12 },
      { id: 'rr_door', label: 'RR Door', x: 150, y: 126, w: 106, h: 82, rx: 8 },
      { id: 'fr_door', label: 'FR Door', x: 264, y: 126, w: 106, h: 82, rx: 8 },
      { id: 'right_mirror', label: 'R Mirror', x: 326, y: 92, w: 46, h: 28, rx: 8 },
      { id: 'fr_fender', label: 'FR Fender', x: 378, y: 128, w: 102, h: 76, rx: 12 },
      { id: 'right_side_skirt', label: 'Side Skirt', x: 146, y: 214, w: 230, h: 24, rx: 6 },
      { id: 'rr_wheel', label: 'RR Wheel', x: 68, y: 212, w: 70, h: 70, rx: 35 },
      { id: 'fr_wheel', label: 'FR Wheel', x: 386, y: 212, w: 70, h: 70, rx: 35 }
    ]
  },
  top: {
    label: 'Top / أعلى',
    zones: [
      { id: 'hood_top', label: 'Hood Top', x: 54, y: 92, w: 88, h: 132, rx: 14 },
      { id: 'windshield_top', label: 'Windshield', x: 150, y: 96, w: 60, h: 124, rx: 8 },
      { id: 'left_roof_rail', label: 'L Rail', x: 216, y: 74, w: 130, h: 20, rx: 6 },
      { id: 'roof_panel', label: 'Roof Panel', x: 216, y: 100, w: 130, h: 116, rx: 10 },
      { id: 'sunroof', label: 'Sunroof', x: 242, y: 120, w: 74, h: 76, rx: 8 },
      { id: 'right_roof_rail', label: 'R Rail', x: 216, y: 222, w: 130, h: 20, rx: 6 },
      { id: 'rear_glass_top', label: 'Rear Glass', x: 354, y: 96, w: 54, h: 124, rx: 8 },
      { id: 'trunk_top', label: 'Trunk Top', x: 416, y: 96, w: 58, h: 124, rx: 12 }
    ]
  }
};

export function renderVehicleSvg(viewKey, markedZones = [], focusedZoneId = null) {
  const def = SVG_VIEWS[viewKey] || SVG_VIEWS.front;
  const markMap = new Map(
    markedZones.filter((z) => z.view === viewKey).map((z) => [z.zone_id, z])
  );

  const rects = def.zones.map((z, idx) => {
    const m = markMap.get(z.id);
    const fill = m ? m.color : '#E6ECE9';
    const textFill = m && m.severity >= 3 ? '#FFFFFF' : '#122120';
    const cls = `damage-zone${focusedZoneId === z.id ? ' zone-focused' : ''}`;
    const aria = `${z.label}${m ? `, severity ${m.severity}${m.photo_ref ? ', photo linked' : ''}` : ', unmarked'}`;
    const cx = z.x + z.w / 2;
    const cy = z.y + z.h / 2 + 3;
    const badge = m ? (m.photo_ref ? `S${m.severity} · P` : `S${m.severity}`) : '';
    const conf = m && m.ai_premarked && !m.human_confirmed ? ' (AI?)' : '';

    return `
      <g role="button" tabindex="${focusedZoneId === z.id || (!focusedZoneId && idx === 0) ? '0' : '-1'}"
         data-zone-id="${z.id}" aria-label="${aria}">
        <rect class="${cls}" x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="${z.rx}" style="fill:${fill}" />
        <text class="zone-label" x="${cx}" y="${m ? cy - 5 : cy}" style="fill:${textFill}">${z.label}</text>
        ${m ? `<text class="zone-label" x="${cx}" y="${cy + 9}" style="fill:${textFill};font-size:9px">${badge}${conf}</text>` : ''}
      </g>
    `;
  }).join('');

  return `
    <svg viewBox="0 0 520 320" role="group" aria-label="Vehicle ${viewKey} damage schematic">
      <rect x="26" y="20" width="468" height="284" rx="22" fill="#F2F5F3" stroke="#C6D1CC" stroke-dasharray="5 4" stroke-width="1.2" />
      <text x="42" y="38" style="font-size:11px;fill:#4C605E;font-weight:700">${def.label.toUpperCase()}</text>
      ${rects}
    </svg>
  `;
}
