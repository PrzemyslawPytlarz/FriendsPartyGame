/**
 * 60 distinct handcrafted monochrome (currentColor) SVG icons:
 * - 20 Game Mode icons
 * - 40 Chaos Card icons
 */

function wrapSvg(body: string): string {
  return `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export const MODE_ICONS: Record<string, string> = {
  sumo_knockout: wrapSvg(
    `<circle cx="24" cy="24" r="18"/><circle cx="17" cy="23" r="4.5" fill="currentColor"/><circle cx="31" cy="23" r="4.5" fill="currentColor"/><path d="M12 33c3-4 21-4 24 0"/><path d="M24 12v6"/>`
  ),
  hot_potato: wrapSvg(
    `<circle cx="22" cy="28" r="12" fill="currentColor" fill-opacity="0.18"/><path d="M27 17l3-5c2-3 6-3 8-1"/><path d="M36 7l3 3M40 12h3M36 15l2 2"/><path d="M16 28h12"/>`
  ),
  crown_hoarder: wrapSvg(
    `<path d="M7 34l4-18 8 9 5-13 5 13 8-9 4 18H7z" fill="currentColor" fill-opacity="0.18"/><path d="M9 39h30"/>`
  ),
  one_shot: wrapSvg(
    `<circle cx="24" cy="24" r="14"/><circle cx="24" cy="24" r="5" fill="currentColor"/><path d="M24 4v8M24 36v8M4 24h8M36 24h8"/>`
  ),
  dodgeball: wrapSvg(
    `<circle cx="28" cy="24" r="12" fill="currentColor" fill-opacity="0.18"/><path d="M20 17c5 4 9 9 11 16"/><path d="M6 18h8M4 24h9M7 30h7"/>`
  ),
  zombie_tag: wrapSvg(
    `<rect x="12" y="10" width="24" height="26" rx="7" fill="currentColor" fill-opacity="0.16"/><path d="M18 20l4 4m0-4l-4 4M28 20l4 4m0-4l-4 4"/><path d="M18 31h12M21 31v4M27 31v4"/>`
  ),
  vampire_arena: wrapSvg(
    `<path d="M8 14c5-4 11-4 16 1 5-5 11-5 16-1l-3 18c-3 5-8 8-13 8s-10-3-13-8L8 14z" fill="currentColor" fill-opacity="0.15"/><path d="M17 25l3 7 3-7M25 25l3 7 3-7"/>`
  ),
  king_of_the_ring: wrapSvg(
    `<circle cx="24" cy="24" r="17" stroke-dasharray="6 4"/><circle cx="24" cy="24" r="9" fill="currentColor" fill-opacity="0.2"/><path d="M24 20v8M20 24h8"/>`
  ),
  boss_raid: wrapSvg(
    `<path d="M10 12l4 9h20l4-9-2 22c-1 5-6 8-12 8s-11-3-12-8l-2-22z" fill="currentColor" fill-opacity="0.18"/><path d="M18 26l4 2M30 26l-4 2M19 34h10"/>`
  ),
  laser_commander: wrapSvg(
    `<rect x="14" y="6" width="20" height="10" rx="4" fill="currentColor" fill-opacity="0.2"/><path d="M24 16v24"/><path d="M18 16l-6 24M30 16l6 24"/><ellipse cx="24" cy="40" rx="12" ry="3"/>`
  ),
  laser_disco: wrapSvg(
    `<circle cx="24" cy="24" r="6" fill="currentColor"/><path d="M6 10l36 28M42 10L6 38M24 5v8M24 35v8"/>`
  ),
  meteor_shower: wrapSvg(
    `<circle cx="18" cy="30" r="9" fill="currentColor" fill-opacity="0.2"/><path d="M24 22l16-14M15 20l14-12M28 31l13-11"/><circle cx="16" cy="32" r="2.2" fill="currentColor"/>`
  ),
  floor_is_lava: wrapSvg(
    `<path d="M6 34c3-4 6 4 9 0s6 4 9 0 6 4 9 0 6 4 9 0v8H6v-8z" fill="currentColor" fill-opacity="0.24"/><path d="M14 25h20v5H14z"/><path d="M24 10v10M20 14l4-4 4 4"/>`
  ),
  red_light_green_light: wrapSvg(
    `<path d="M5 24c4-9 12-13 19-13s15 4 19 13c-4 9-12 13-19 13S9 33 5 24z" fill="currentColor" fill-opacity="0.14"/><circle cx="24" cy="24" r="7"/><circle cx="24" cy="24" r="3" fill="currentColor"/>`
  ),
  crumble_chaos: wrapSvg(
    `<rect x="7" y="7" width="14" height="14" rx="2"/><rect x="27" y="7" width="14" height="14" rx="2"/><rect x="7" y="27" width="14" height="14" rx="2"/><path d="M28 28l6 4 5-3M30 39l8-4"/>`
  ),
  falling_blocks: wrapSvg(
    `<path d="M10 10h28v9H29v10H19V19h-9v-9z" fill="currentColor" fill-opacity="0.2"/><path d="M12 37h24M16 42h16"/>`
  ),
  gold_rush: wrapSvg(
    `<circle cx="24" cy="24" r="15" fill="currentColor" fill-opacity="0.18"/><circle cx="24" cy="24" r="10"/><path d="M24 18v12M21 21h6M21 27h6"/>`
  ),
  hill_king: wrapSvg(
    `<path d="M6 38l13-22 6 9 5-7 12 20H6z" fill="currentColor" fill-opacity="0.18"/><path d="M24 6v10M24 6l8 3-8 3"/>`
  ),
  paint_war: wrapSvg(
    `<path d="M10 24l14-14 14 14-10 10c-4 4-10 4-14 0l-4-10z" fill="currentColor" fill-opacity="0.2"/><path d="M34 32c3 3 4 7 0 9s-6-2-4-6l4-3z" fill="currentColor"/>`
  ),
  color_drop: wrapSvg(
    `<rect x="8" y="6" width="32" height="14" rx="3" fill="currentColor" fill-opacity="0.2"/><rect x="8" y="26" width="13" height="13" rx="2"/><rect x="27" y="26" width="13" height="13" rx="2" stroke-dasharray="4 3"/>`
  ),
};

export const CARD_ICONS: Record<string, string> = {
  move_or_die: wrapSvg(`<path d="M10 34l8-10 8 4 10-14"/><circle cx="34" cy="11" r="4" fill="currentColor"/><path d="M8 22h8M6 28h6"/>`),
  moon_gravity: wrapSvg(`<path d="M31 10a15 15 0 1 0 7 24 12 12 0 1 1-7-24z" fill="currentColor" fill-opacity="0.2"/><path d="M34 14l2 2"/>`),
  heavy_boots: wrapSvg(`<path d="M14 10h12v16h12v10H14V10z" fill="currentColor" fill-opacity="0.2"/><path d="M12 40h28"/>`),
  turbo_speed: wrapSvg(`<path d="M26 6L10 26h12l-2 16 18-22H26V6z" fill="currentColor" fill-opacity="0.22"/>`),
  ice_rink: wrapSvg(`<path d="M24 6v36M6 24h36M11 11l26 26M37 11L11 37"/><circle cx="24" cy="24" r="5" fill="currentColor"/>`),
  mega_knockback: wrapSvg(`<path d="M8 24h22M22 14l10 10-10 10"/><path d="M36 12l5-4M38 24h6M36 36l5 4"/>`),
  giant_mode: wrapSvg(`<path d="M10 18V10h8M38 18V10h-8M10 30v8h8M38 30v8h-8"/><rect x="17" y="17" width="14" height="14" rx="3" fill="currentColor" fill-opacity="0.25"/>`),
  tiny_mode: wrapSvg(`<path d="M8 8l9 9M40 8l-9 9M8 40l9-9M40 40l-9-9"/><circle cx="24" cy="24" r="4.5" fill="currentColor"/>`),
  explosive_death: wrapSvg(`<path d="M24 6l4 10 11-3-6 10 9 7-11 2 1 10-8-8-8 8 1-10-11-2 9-7-6-10 11 3 4-10z" fill="currentColor" fill-opacity="0.22"/>`),
  body_swap: wrapSvg(`<path d="M10 17h26l-6-6M38 31H12l6 6"/><circle cx="13" cy="17" r="3" fill="currentColor"/><circle cx="35" cy="31" r="3" fill="currentColor"/>`),
  zero_g_float: wrapSvg(`<circle cx="24" cy="20" r="8" fill="currentColor" fill-opacity="0.18"/><path d="M10 36c5-4 9 4 14 0s9 4 14 0"/><path d="M24 6v4"/>`),
  super_trampoline: wrapSvg(`<path d="M8 34c4-6 28-6 32 0"/><path d="M12 34l-3 7M36 34l3 7M24 26V10M18 16l6-6 6 6"/>`),
  hurricane_wind: wrapSvg(`<path d="M8 16h24a5 5 0 1 0-5-5M6 25h32a5 5 0 1 1-5 5M10 34h16a4 4 0 1 1-4 4"/>`),
  black_hole: wrapSvg(`<circle cx="24" cy="24" r="7" fill="currentColor"/><path d="M24 7c10 0 17 7 17 17M24 41C14 41 7 34 7 24M12 12c6-4 18-4 24 4"/>`),
  hyper_time: wrapSvg(`<circle cx="24" cy="25" r="14"/><path d="M24 17v8l6 4M18 7h12M37 11l3-3"/>`),
  slow_mo_matrix: wrapSvg(`<path d="M14 8h20M14 40h20M16 8l8 16-8 16M32 8l-8 16 8 16" fill="currentColor" fill-opacity="0.14"/>`),
  earthquake: wrapSvg(`<path d="M4 28l7-10 6 14 7-16 6 14 6-8 8 6"/><path d="M8 40h32"/>`),
  snail_pace: wrapSvg(`<path d="M10 34h26c4 0 6-3 6-6s-2-6-6-6h-4"/><circle cx="22" cy="24" r="10" fill="currentColor" fill-opacity="0.18"/><circle cx="22" cy="24" r="4"/>`),
  double_jump: wrapSvg(`<path d="M14 34l10-10 10 10M14 22l10-10 10 10"/>`),
  flappy_chaos: wrapSvg(`<path d="M6 26c6-12 14-12 18-2 4-10 12-10 18 2-6 4-13 5-18 1-5 4-12 3-18-1z" fill="currentColor" fill-opacity="0.2"/>`),
  grounded: wrapSvg(`<path d="M24 8v22M16 22l8 8 8-8"/><path d="M8 38h32"/>`),
  no_brakes: wrapSvg(`<path d="M8 14l14 10-14 10V14zM24 14l14 10-14 10V14z" fill="currentColor" fill-opacity="0.22"/>`),
  inverted_controls: wrapSvg(`<path d="M12 14h24M30 8l6 6-6 6M36 34H12M18 28l-6 6 6 6"/>`),
  rapid_cooldowns: wrapSvg(`<path d="M36 24a12 12 0 1 1-4-9"/><path d="M36 9v7h-7"/><path d="M24 18l-3 6h6l-3 6"/>`),
  heavy_cooldowns: wrapSvg(`<rect x="13" y="21" width="22" height="17" rx="4" fill="currentColor" fill-opacity="0.2"/><path d="M17 21v-5a7 7 0 0 1 14 0v5"/>`),
  jump_shockwave: wrapSvg(`<path d="M24 8v14M18 14l6-6 6 6"/><ellipse cx="24" cy="34" rx="16" ry="5"/><ellipse cx="24" cy="34" rx="8" ry="2.5"/>`),
  dash_mines: wrapSvg(`<circle cx="24" cy="26" r="10" fill="currentColor" fill-opacity="0.2"/><path d="M24 11v5M24 36v5M9 26h5M34 26h5M13 15l4 4M35 15l-4 4"/>`),
  player_magnets: wrapSvg(`<path d="M12 10v16a12 12 0 0 0 24 0V10h-7v16a5 5 0 0 1-10 0V10h-7z" fill="currentColor" fill-opacity="0.2"/>`),
  repel_field: wrapSvg(`<circle cx="24" cy="24" r="6" fill="currentColor"/><path d="M24 6v6M24 36v6M6 24h6M36 24h6M11 11l5 5M37 11l-5 5M11 37l5-5M37 37l-5-5"/>`),
  vampire_growth: wrapSvg(`<path d="M12 36l12-26 12 26H12z" fill="currentColor" fill-opacity="0.2"/><path d="M24 20v10M19 25h10"/>`),
  bubble_shield: wrapSvg(`<circle cx="24" cy="24" r="16" fill="currentColor" fill-opacity="0.16"/><path d="M16 17a9 9 0 0 1 8-4"/>`),
  glass_cannon: wrapSvg(`<path d="M8 32l12-16h18l-4 16H8z" fill="currentColor" fill-opacity="0.18"/><path d="M24 16l-3 7 5 3-4 6"/>`),
  minefield: wrapSvg(`<circle cx="15" cy="17" r="6" fill="currentColor" fill-opacity="0.2"/><circle cx="33" cy="20" r="6" fill="currentColor" fill-opacity="0.2"/><circle cx="24" cy="34" r="6" fill="currentColor" fill-opacity="0.2"/>`),
  falling_anvils: wrapSvg(`<path d="M9 18h30l-5 8H14l-5-8zM16 26h16v6l5 6H11l5-6v-6z" fill="currentColor" fill-opacity="0.24"/><path d="M24 6v7"/>`),
  lightning_storm: wrapSvg(`<path d="M12 22a8 8 0 0 1 15-3 7 7 0 0 1 9 8H12a6 6 0 0 1 0-5z" fill="currentColor" fill-opacity="0.18"/><path d="M25 27l-5 8h7l-4 8"/>`),
  portal_edges: wrapSvg(`<ellipse cx="14" cy="24" rx="6" ry="14" fill="currentColor" fill-opacity="0.18"/><ellipse cx="34" cy="24" rx="6" ry="14"/><path d="M19 24h10"/>`),
  mystery_crates: wrapSvg(`<rect x="9" y="9" width="30" height="30" rx="5" fill="currentColor" fill-opacity="0.18"/><path d="M20 19a4 4 0 1 1 6 3.5c-1.5 1-2 2-2 3.5"/><circle cx="24" cy="32" r="1.5" fill="currentColor"/>`),
  stealth_sprint: wrapSvg(`<circle cx="24" cy="24" r="14" stroke-dasharray="5 5"/><path d="M16 24h16M26 18l6 6-6 6"/>`),
  camo_freeze: wrapSvg(`<path d="M14 38V20a10 10 0 0 1 20 0v18l-5-4-5 4-5-4-5 4z" stroke-dasharray="5 4" fill="currentColor" fill-opacity="0.12"/><circle cx="20" cy="21" r="1.8" fill="currentColor"/><circle cx="28" cy="21" r="1.8" fill="currentColor"/>`),
  dizzy_camera: wrapSvg(`<circle cx="24" cy="24" r="15"/><path d="M24 24c0-3 3-5 6-3s3 8-2 10-12-1-12-8c0-8 7-13 15-11"/>`),
};

export function getModeIconSvg(modeId: string): string {
  return MODE_ICONS[modeId] ?? wrapSvg(`<circle cx="24" cy="24" r="14"/>`);
}

export function getCardIconSvg(cardId: string): string {
  return CARD_ICONS[cardId] ?? wrapSvg(`<rect x="10" y="8" width="28" height="32" rx="4"/>`);
}
