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
    <div className="flex flex-wrap items-center gap-4">
      <div
        className={`grid shrink-0 place-items-center overflow-hidden rounded-[10px] ${
          logo ? 'border border-line bg-white' : 'border border-dashed border-line-strong bg-paper'
        } ${compact ? 'size-12' : 'size-16'}`}
      >
        {logo ? (
          <img src={logo} alt="Your logo" className="max-h-full max-w-full object-contain p-1.5" />
        ) : (
          <Icon name="upload" className="size-4 text-ink-3" />
        )}
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            id={id}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              try {
                setProfile({ logoDataUrl: await toDataUrl(file) });
                toast('Logo saved. It prints at the top of every invoice.');
              } catch (err) {
                toast((err as Error).message, { tone: 'error' });
              }
            }}
          />
          <button type="button" className="btn-secondary" onClick={() => input.current?.click()}>
            {logo ? 'Replace logo' : 'Upload logo'}
          </button>
          {logo && (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                const prev = logo;
                setProfile({ logoDataUrl: null });
                toast('Logo removed', { action: { label: 'Undo', run: () => useStore.getState().setProfile({ logoDataUrl: prev }) } });
              }}
            >
              Remove
            </button>
          )}
        </div>
        {!compact && <p className="mt-1.5 text-[12px] text-ink-3">PNG, JPG or SVG. Large images are scaled down to keep storage light.</p>}
      </div>
    </div>
  );
}
