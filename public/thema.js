// Licht, donker of automatisch. Staat los en vooraan, zodat het scherm nooit eerst in de verkeerde kleur verschijnt.
(() => {
  const root = document.documentElement, dark = matchMedia('(prefers-color-scheme: dark)');
  const apply = () => {
    let v = 'auto'; try { v = localStorage.getItem('thema') || 'auto'; } catch { /* privémodus */ }
    const on = v === 'donker' || (v !== 'licht' && dark.matches);
    root.style.colorScheme = on ? 'dark' : 'light';
    const [pc, tel] = document.querySelectorAll('meta[name="theme-color"]');
    if (pc) pc.content = on ? '#0d0e0f' : '#dfe1e4';
    if (tel) tel.content = on ? '#1d1e21' : '#ffffff';
  };
  apply(); dark.addEventListener('change', apply); addEventListener('storage', apply); addEventListener('thema', apply);
})();
