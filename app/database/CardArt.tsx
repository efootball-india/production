'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './art.module.css';

type ArtProps = {
  id: string;
  name: string;
  small?: boolean;
  className?: string;
};

export default function CardArt({ id, name, small = false, className = '' }: ArtProps) {
  const frame = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(!small);
  const [attempt, setAttempt] = useState(0);

  // Limit requests when scrolling through long edition lists or typing a name.
  useEffect(() => {
    if (!small || !frame.current || !('IntersectionObserver' in window)) {
      setVisible(true);
      return;
    }
    let timer: number;
    const observer = new IntersectionObserver(([entry]) => {
      window.clearTimeout(timer);
      if (entry.isIntersecting) timer = window.setTimeout(() => {
        observer.disconnect();
        setVisible(true);
      }, 130);
    }, {rootMargin: '80px'});
    observer.observe(frame.current);
    return () => { observer.disconnect(); window.clearTimeout(timer); };
  }, [small]);

  const full = 'player_cards';
  const mini = 'mini-cards/mini-cards';
  const folder = [full, mini][attempt];
  return (
    <span ref={frame} className={styles.frame + ' ' + className}>
      {visible && folder && <img
        src={'https://efimg.com/efootballhub22/images/' + folder + '/' + id + '_l.png'}
        alt={small ? '' : name + ' · card ' + id}
        width="400" height="570" decoding="async" referrerPolicy="no-referrer"
        onError={() => setAttempt(value => value + 1)} />}
      {!folder && <span className={styles.fallback} aria-label="Artwork unavailable">
        {name.split(' ').map(part => part[0]).slice(0, 2).join('')}
      </span>}
    </span>
  );
}
