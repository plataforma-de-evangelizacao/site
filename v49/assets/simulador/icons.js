const paths={
 book:'M12 6c-3-2-6-2.5-10-1v14c4-1.5 7-1 10 1 3-2 6-2.5 10-1V5c-4-1.5-7-1-10 1Zm0 0v14',
 download:'M12 3v12m-5-5 5 5 5-5M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4',
 chevron:'m6 9 6 6 6-6', close:'M6 6l12 12M6 18 18 6',
 grid:'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2M3 9h18M3 15h18M10 9v12',
 printer:'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11.5h1',
 flask:'M9 3h6m-5 0v7L4 19a1.5 1.5 0 0 0 1.5 2h13a1.5 1.5 0 0 0 1.5-2l-6-9V3M7 15c4-3 6 3 10 0',
 sliders:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h5m4 0h9M11 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M12 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 reset:'M3 10a9 9 0 1 1 2 8M3 4v6h6',
 users:'M12.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M2 20v-1c0-3.5 3-5 7-5s7 1.5 7 5v1M16 4.2a3.5 3.5 0 0 1 0 6.6M18 14.5c3 1 4 2.6 4 5V20',
 info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.3',
 coins:'M14 6a5.5 2.5 0 1 1-11 0 5.5 2.5 0 1 1 11 0M3 6v11c0 1.4 2.4 2.5 5.5 2.5M14 6v3M3 10c0 1.3 2.5 2.5 5.5 2.5M3 14c0 1.3 2.5 2.5 5 2.5M22 15.5a5.75 5.75 0 1 1-11.5 0 5.75 5.75 0 1 1 11.5 0M16.25 14v3',
 bowl:'M2 11h20c0 5-4.5 9-10 9S2 16 2 11ZM8 21h8M7 8c1.5-2-1.5-3 0-5m5 5c1.5-2-1.5-3 0-5m5 5c1.5-2-1.5-3 0-5',
 globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2c6 6 6 14 0 20-6-6-6-14 0-20Z',
 building:'M2 21h20M4 21V4a1 1 0 0 1 1-1h10v18M15 9h5v12M8 7h3m-3 4h3m-3 4h3M9 21v-2',
 equipment:'M3 4h18v13H3ZM12 17v4m-5 0h10',
 wrench:'M21 7a6.1 6.1 0 0 1-7.8 7.6L6.7 21A2.6 2.6 0 0 1 3 17.3l6.4-6.5A6 6 0 0 1 17 3l-4 4 4 4Z',
 church:'M12 2v6m-2-4h4M6 21V11l6-4 6 4v10M6 13l-4 3v5h20v-5l-4-3m-8 8v-4a2 2 0 0 1 4 0v4',
 heart:'M20.5 5.5a5.4 5.4 0 0 0-7.6 0l-.9 1-.9-1a5.4 5.4 0 1 0-7.6 7.6l8.5 8 8.5-8a5.4 5.4 0 0 0 0-7.6Z',
 report:'M4 21h16V8l-5-5H4ZM14 3v6h6M8 17v-4m4 4v-6m4 6v-3',
};
export const icon=k=>'<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>';
export function icons(){document.querySelectorAll('[data-i]').forEach(e=>{e.innerHTML=icon(e.dataset.i);});}
