import { PREFIX } from './channel.js';
// Browser glue: install state, persistent storage, file share/download/read.
export const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export const persistOnce = async () => {
  try {
    if (localStorage.getItem(PREFIX + 'persisted')) return;
    if (await navigator.storage?.persist?.()) localStorage.setItem(PREFIX + 'persisted', '1');   // a denial retries next launch
  } catch {}
};

export const shareOrDownload = async (name, text) => {
  const file = new File([text], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name !== 'AbortError') throw e; return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return true;
};

export const readFile = file => file.text();
