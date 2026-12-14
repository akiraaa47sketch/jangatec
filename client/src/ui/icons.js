// Ícones do HUD e dos controles de toque: um só conjunto, grade de 24, formas cheias em currentColor
// (mesmo traço dos botões de toque). Substituem os emoji da barra rápida, dos efeitos e do menu "Mais".
const P = {
  blade: 'M4 20l9-9 2 2-9 9H4zm9.5-11.5l3-3 4 1-1 4-3 3z',
  pistol: 'M3 7h17v4h-6l-1.5 2.5H10L8.6 19H4.8l1.6-8H3z',
  longgun: 'M2 9h20v3H11.5l-1 2H8.3l-1.2 5H3.4l1.5-7H2z',
  hammer: 'M14.5 2.5l7 7-2.5 2.5-2-2-9.5 9.5-2.5-2.5L14.5 7.5l-2-2z',
  bandage: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  medkit: 'M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z',
  bar: 'M5 14l9-9a2.8 2.8 0 0 1 4 4l-9 9a2.8 2.8 0 0 1-4-4zm4.5-1.5l2 2 1.4-1.4-2-2zm3-3l2 2 1.4-1.4-2-2z',
  drink: 'M8 3h8l-1 2h1v16H8V5h1zm4.5 6L10 14h2l-.5 4L14 12.5h-2z',
  chocolate: 'M6 3h12v18H6zM8 5v4h3V5zm5 0v4h3V5zM8 11v4h3v-4zm5 0v4h3v-4zM8 17v2h3v-2zm5 0v2h3v-2z',
  fish: 'M2 7l4.5 5L2 17zm5.5 5C10 8.5 13.5 6.5 17 6.5c2.6 0 4.6 2.5 5 5.5-.4 3-2.4 5.5-5 5.5-3.5 0-7-2-9.5-5.5zM17 10.3a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z',
  strength: 'M12 3l7 7h-4v4H9v-4H5zM9 16h6v2H9zm0 3.5h6V21H9z',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  regen: 'M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11zM11 9v2.5H8.5v2H11V16h2v-2.5h2.5v-2H13V9z',
  jelly: 'M4 12a8 8 0 0 1 16 0zm2 1h2v7H6zm5 0h2v8h-2zm5 0h2v7h-2z',
  shield: 'M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z',
  cannon: 'M3 15a4 4 0 1 0 8 0 4 4 0 0 0-8 0zm5-4l11-6 2 4-11 6z',
  ball: 'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z',
  zoomIn: 'M10 3a7 7 0 1 0 4.2 12.6l5.1 5.1 1.4-1.4-5.1-5.1A7 7 0 0 0 10 3zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM9 7h2v2h2v2h-2v2H9v-2H7V9h2z',
  zoomOut: 'M10 3a7 7 0 1 0 4.2 12.6l5.1 5.1 1.4-1.4-5.1-5.1A7 7 0 0 0 10 3zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM7 9h6v2H7z',
  cycle: 'M17 4l4 4-4 4V9H7v3H5V7h12zM7 20l-4-4 4-4v3h10v-3h2v5H7z',
  note: 'M9 3h11v13.5a3 3 0 1 1-2-2.8V7h-7v11.5a3 3 0 1 1-2-2.8z',
  wrench: 'M21 7a5 5 0 0 1-6.6 4.7L6.5 19.6a2 2 0 0 1-2.8-2.8l7.9-7.9A5 5 0 0 1 17 3l-3 3 1 3 3 1z',
  eye: 'M12 5C6 5 2 12 2 12s4 7 10 7 10-7 10-7-4-7-10-7zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8z',
  help: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-1 12h2v2h-2zm1-10a3.5 3.5 0 0 0-3.5 3.5h2A1.5 1.5 0 1 1 12 11c-.6 0-1 .4-1 1v2h2v-1.2a3.5 3.5 0 0 0-1-6.8z',
  chart: 'M3 3h2v16h16v2H3zm4 12l4-4 3 3 5-6 1.5 1.3-6.4 7.7-3-3-1.7 1.7z',
  move: 'M12 2l3 3h-2v6h6V9l3 3-3 3v-2h-6v6h2l-3 3-3-3h2v-6H5v2l-3-3 3-3v2h6V5H9z',
  close: 'M6.4 5L12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4L12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z',
  left: 'M15 5l1.5 1.5L11 12l5.5 5.5L15 19l-7-7z',
  right: 'M9 5l7 7-7 7-1.5-1.5L13 12 7.5 6.5z',
  arrow: 'M12 3l8 16-8-4-8 4z',
  mic: 'M12 2a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3zm-7 9h2a5 5 0 0 0 10 0h2a7 7 0 0 1-6 6.9V21h-2v-3.1A7 7 0 0 1 5 11z',
  speaker: 'M3 9h4l5-4v14l-5-4H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z',
  hook: 'M14 2h2v11a6 6 0 0 1-12 0V9l3.5 3.5H6a4 4 0 0 0 8 .5z',
};

export const icon = (name) => `<svg class="ico" viewBox="0 0 24 24" fill-rule="evenodd" aria-hidden="true"><path d="${P[name] || P.ball}"/></svg>`;

// arma da barra rápida: lâmina, ferramenta, arma longa ou de mão
const LONG = /escopeta|rifle|minigun|mosquete|arpao/;
export const weaponIcon = (w) => icon(w.tool === 'banjo' ? 'note' : w.tool === 'gancho' ? 'hook' : w.tool ? 'hammer' : w.melee ? 'blade' : LONG.test(w.id) ? 'longgun' : 'pistol');

// efeitos ativos (BUFFS em systems/survival.js)
export const BUFF_ICON = { forca: 'strength', energia: 'bolt', regen: 'regen', agua_viva: 'jelly' };
