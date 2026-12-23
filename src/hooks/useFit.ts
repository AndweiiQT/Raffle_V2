import { useEffect, useState } from 'react';

/** Scale that fits a fixed design size (e.g. 1920x1080) into the window, so a TV of any size and shape shows the same picture. */
export function useFit(w: number, h: number) {
  const calc = () => Math.min(window.innerWidth / w, window.innerHeight / h);
  const [s, setS] = useState(calc);
  useEffect(() => {
    const on = () => setS(calc());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return s;
}

/** Sets --u on the page: 1 on phones and laptops, larger on big TVs, for the raffle screens that are sized in plain pixels. */
export function useUnit() {
  useEffect(() => {
    const on = () => {
      const u = window.innerWidth < 700 ? 1 : Math.max(1, Math.min(window.innerWidth / 1600, window.innerHeight / 900));
      document.documentElement.style.setProperty('--u', String(+u.toFixed(3)));
    };
    on();
    window.addEventListener('resize', on);
    return () => { window.removeEventListener('resize', on); document.documentElement.style.removeProperty('--u'); };
  }, []);
}
