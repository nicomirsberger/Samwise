import { useEffect, useState } from 'react';
import { getBerlinNowParts } from '../domain/attendance';

/** Current Berlin date and time, refreshed every minute and when the tab becomes visible again. */
export function useBerlinToday(): { date: number; time: number; isoDate: string } {
  const [now, setNow] = useState(() => getBerlinNowParts());

  useEffect(() => {
    const refresh = () => {
      const next = getBerlinNowParts();
      setNow((prev) => (prev.date === next.date && prev.time === next.time ? prev : next));
    };
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  return now;
}
