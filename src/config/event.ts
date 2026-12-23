/**
 * EVENT SETTINGS: the only file to edit for a new event. Rebuild or redeploy after changing it.
 * Used by every screen, the browser tab title and the battle.
 */
export const event = {
  name: 'Christmas Party 2026',
  date: 'One Night Only, December 2026', // free text, e.g. 'Friday, 18 December'. Use '' to hide the line.
  venue: 'Live on the Main Stage', // use '' to hide the line
};

/** Six-digit hex only (#rrggbb). Lighter and darker shades are worked out from these in src/lib/theme.ts. */
export const colors = {
  night: '#070418', // page background
  navy: '#120a3a', // panels and the stage behind everything
  purple: '#6a1fd1', // glow and the brush stroke in the title
  pink: '#ff3ea5', // accent
  gold: '#ffc93c', // main accent: buttons, headings, winner ring
  red: '#c4142f', // marquee frame, delete buttons
  paper: '#f3ead8', // input fields, QR code background
  ink: '#120d0a', // text on paper
};
