'use client';

import { useEffect, useRef, useState } from 'react';
import { frame, loadPhoto, recognise } from '@/lib/scan/recognise';
import type { Report } from '@/lib/scan/report';
import s from './scan.module.css';

export function CameraIcon() {
  return (
    <svg
      width="23"
      height="23"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      aria-hidden="true"
    >
      <path d="M2 6.5h5l2-3h6l2 3h5v14H2z" />
      <circle cx="12" cy="13" r="4.1" />
    </svg>
  );
}

type Props = { close: () => void; done: (report: Report, photo: string) => void };

export default function Capture({ close, done }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const job = useRef<AbortController>();
  const [attempt, retry] = useState(0);
  const [status, setStatus] = useState<'starting' | 'live' | 'offline' | 'reading' | 'error'>(
    'starting',
  );
  const [photo, setPhoto] = useState('');
  const [message, setMessage] = useState('');
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      el.close();
      document.body.style.overflow = overflow;
      job.current?.abort();
    };
  }, []);

  const camera = useRef<MediaStream>();
  function stopCamera() {
    camera.current?.getTracks().forEach((t) => t.stop());
    camera.current = undefined;
    if (video.current) video.current.srcObject = null;
  }
  useEffect(() => {
    let cancelled = false;
    async function start() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (cancelled || job.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        camera.current = stream;
        video.current!.srcObject = stream;
        await video.current!.play();
        if (!cancelled && !job.current) setStatus('live');
      } catch {
        if (cancelled || job.current) return;
        stopCamera();
        setStatus('offline');
        setMessage(
          window.isSecureContext
            ? 'Allow camera access in your browser or choose a photo from this device.'
            : 'The camera requires HTTPS or localhost. You can still choose a photo.',
        );
      }
    }
    void start();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [attempt]);

  function reset() {
    job.current?.abort();
    job.current = undefined;
    setProgress(0);
    setPhoto('');
    setStatus('starting');
    retry((n) => n + 1);
  }

  async function read(input: File | HTMLVideoElement) {
    if (job.current) return;
    const controller = new AbortController();
    job.current = controller;
    setStatus('reading');
    const limit = window.setTimeout(() => {
      controller.abort();
      stopCamera();
      setStatus('error');
      setMessage('The scan took too long. Try a smaller photo of just the stats table.');
    }, 60000);
    controller.signal.addEventListener('abort', () => clearTimeout(limit), { once: true });
    try {
      const canvas = await (input instanceof File ? loadPhoto(input) : frame(input));
      if (controller.signal.aborted) return;
      stopCamera();
      const image = canvas.toDataURL('image/jpeg', 0.87);
      setPhoto(image);
      const report = await recognise(canvas, controller.signal, setProgress);
      if (controller.signal.aborted) return;
      if (report) {
        done(report, image);
        return;
      }
      setMessage(
        'Keep the English stat labels and all columns in frame. A score or chart alone won’t give us the numbers.',
      );
      setStatus('error');
    } catch {
      if (controller.signal.aborted) return;
      stopCamera();
      setStatus('error');
      setMessage('Try a clear JPG or PNG of the stats table. Check that the local server is available.');
    } finally {
      clearTimeout(limit);
    }
  }

  const failed = status === 'error' || status === 'offline';
  return (
    <dialog
      ref={dialog}
      className={s.camera}
      aria-labelledby="camera-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className={s.captureBody}>
        <header>
          <h2 id="camera-title">Scan match</h2>
          <button type="button" onClick={close} aria-label="Close scanner">
            ✕
          </button>
        </header>
        <div className={s.viewfinder}>
          <video ref={video} autoPlay muted playsInline hidden={status !== 'live'} />
          {photo && <img alt="Your match screen" src={photo} />}
          {status === 'live' && <div className={s.guides} />}
          {!photo && status !== 'live' && <CameraIcon />}
        </div>
        <div role="status" className={s.instruction}>
          <strong>
            {status === 'reading'
              ? 'Reading match stats…'
              : status === 'starting'
                ? 'Opening camera…'
                : status === 'offline'
                  ? 'Camera unavailable'
                  : failed
                    ? 'Couldn’t read the stats'
                    : 'Frame the full stats table'}
          </strong>
          {status === 'reading' ? (
            <progress max="1" value={progress || undefined} />
          ) : (
            <p>{failed ? message : '1v1 or co-op. Include names and numbers.'}</p>
          )}
        </div>
        <input
          type="file"
          hidden
          ref={file}
          accept="image/*"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) {
              job.current?.abort();
              job.current = undefined;
              setPhoto('');
              setProgress(0);
              void read(f);
            }
          }}
        />
        <div className={s.controls}>
          {status === 'reading' ? (
            <button onClick={close}>Cancel</button>
          ) : (
            <>
              {status === 'live' && (
                <button
                  className={s.shutter}
                  aria-label="Take photo"
                  onClick={() => void read(video.current!)}
                />
              )}
              {failed && <button onClick={reset}>Try camera again</button>}
              <button onClick={() => file.current?.click()}>Choose photo</button>
            </>
          )}
        </div>
        <p className={s.privacy}>Photos stay on this device. No video is recorded.</p>
      </div>
    </dialog>
  );
}
