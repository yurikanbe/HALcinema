import { useState, useEffect } from 'react';

/** 一定量スクロールしたら true を返す */
export function useBackToTop(threshold = 300) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    /** スクロール量で表示を切り替える */
    const onScroll = () => setShow(window.scrollY > threshold);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [threshold]);

  return show;
}
