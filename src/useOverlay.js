import { useEffect } from 'react';

export function useOverlay(open, ref, close) {
  useEffect(()=>{
    if (!open || !ref.current) return;
    const panel=ref.current;
    const previous=document.activeElement;
    const overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    panel.querySelector('button')?.focus();
    function onKey(event) {
      if (event.key==='Escape') { event.preventDefault(); close(); }
      if (event.key!=='Tab') return;
      const focusable=[...panel.querySelectorAll('a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary')].filter(node=>node.getClientRects().length);
      if (!focusable.length) { event.preventDefault(); return; }
      if (event.shiftKey && (document.activeElement===focusable[0] || !panel.contains(document.activeElement))) {
        event.preventDefault();focusable.at(-1).focus();
      } else if (!event.shiftKey && (document.activeElement===focusable.at(-1) || !panel.contains(document.activeElement))) {
        event.preventDefault();focusable[0].focus();
      }
    }
    document.addEventListener('keydown',onKey);
    return ()=>{
      document.body.style.overflow=overflow;
      document.removeEventListener('keydown',onKey);
      if(previous?.isConnected)previous.focus();
    };
  },[open,ref,close]);
}
