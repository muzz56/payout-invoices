import { useId, useRef } from 'react';
import { useStore } from '../store';
import { Icon, toast } from './ui';

const MAX_SIDE = 480;

/** Reads an image and, if it is large, downsizes it so it fits comfortably in localStorage. */
async function toDataUrl(file: File): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('Could not read that file.'));
    r.readAsDataURL(file);
  });
  if (file.type === 'image/svg+xml') {
    if (file.size > 200_000) throw new Error('That SVG is over 200 KB. Try a smaller file.');
    return raw;
  }
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("That file doesn't look like an image."));
    i.src = raw;
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  if (scale === 1 && file.size < 150_000) return raw;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.9);
}

export default function LogoUpload({ compact = false }: { compact?: boolean }) {
  const logo = useStore((s) => s.profile.logoDataUrl);
  const setProfile = useStore((s) => s.setProfile);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className={`grid shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed border-white/15 bg-white ${compact ? 'size-12' : 'size-16'}`}>
        {logo ? (
          <img src={logo} alt="Your logo" className="max-h-full max-w-full object-contain p-1" />
        ) : (
          <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">Logo</span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          ref={input}
          id={id}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
          className="sr-only"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            try {
              setProfile({ logoDataUrl: await toDataUrl(file) });
              toast('Logo saved on this device');
            } catch (err) {
              toast((err as Error).message, 'error');
            }
          }}
        />
        <button type="button" className="btn-ghost" onClick={() => input.current?.click()}>
          <Icon name="upload" /> {logo ? 'Replace logo' : 'Upload logo'}
        </button>
        {logo && (
          <button type="button" className="btn-ghost" onClick={() => setProfile({ logoDataUrl: null })}>
            Remove
          </button>
        )}
      </div>
    </div>
  );
}
