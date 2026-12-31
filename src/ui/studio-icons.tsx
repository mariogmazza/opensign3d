const paths = {
  undo: 'M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2',
  redo: 'm15 5 6 6-6 6m6-6H10a6 6 0 0 0-6 6v2',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 5 2.3c-1.5 1.1-2 1.3-2 2.7m0 3v.1',
  export: 'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
  down: 'm6 9 6 6 6-6', next: 'M4 12h16m-6-6 6 6-6 6', back:'M20 12H4m6 6-6-6 6-6',
  check:'m5 12 5 5L20 7', close:'M6 6l12 12M6 18 18 6', expand:'m6 15 6-6 6 6',
  text:'M4 7V4h16v3M12 4v16m-4 0h8', light:'M8 15c0-3-3-3-3-7a7 7 0 0 1 14 0c0 4-3 4-3 7v1H8zm1 4h6m-5 3h4',
  place:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  look:'M3 3h7v15a3.5 3.5 0 1 1-7 0ZM10 9l5-5 5 5-11 11m6-6h6v7H7m-1-4h1',
};
export function Icon({name}:{name:keyof typeof paths}) {
  return <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}
export function StudioMark(){
  return <svg width="33" height="35" viewBox="0 0 34 36" aria-hidden="true"><path fill="#285ff1" d="M17 1 32 9v6l-15 8L7 18v-6l10 5 10-5-10-5-10 5-5-3Z"/><path fill="#183caa" d="M2 12l5 3v9l10 5 10-5v-5l5-3v11l-15 8L2 27Z"/></svg>
}
