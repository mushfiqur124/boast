// Selfie -> avatar traits. Front camera via getUserMedia with a file-picker fallback; the frame
// is downscaled to a ~512px JPEG, sent once to /api/avatar-traits and then dropped.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ImageUp, Loader2, RotateCcw, Shuffle, ShieldCheck, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { cameraSupported, captureVideoFrame, fileToJpegBase64, requestSelfieTraits } from './selfie';
import { randomTraits, type AvatarTraits } from './traits';

export interface SelfieCaptureProps {
  /** Traits read from the photo (or a random look if the player gives up). */
  onTraits: (traits: AvatarTraits, source: 'selfie' | 'random') => void;
  onCancel: () => void;
  className?: string;
}

type Stage = 'intro' | 'camera' | 'review' | 'sending' | 'error';

const PRIVACY = 'Your photo is sent once to be read and then thrown away. It is never saved, and nobody else sees it.';

export function SelfieCapture({ onTraits, onCancel, className }: SelfieCaptureProps) {
  const [stage, setStage] = useState<Stage>('intro');
  const [error, setError] = useState('');
  const [photo, setPhoto] = useState<string | null>(null); // base64 JPEG, memory only
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(
    () => () => {
      stopCamera();
      abortRef.current?.abort();
    },
    [stopCamera],
  );

  const fail = (message: string) => {
    stopCamera();
    setPhoto(null);
    setError(message);
    setStage('error');
  };

  const openCamera = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      setStage('camera');
    } catch (e) {
      const name = (e as Error)?.name;
      fail(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'Camera access was blocked. Allow it in your browser settings, or upload a photo instead.'
          : "Couldn't start the camera. Upload a photo instead.",
      );
    }
  };

  // Attach the stream once the <video> exists.
  useEffect(() => {
    if (stage !== 'camera' || !videoRef.current || !streamRef.current) return;
    const v = videoRef.current;
    v.srcObject = streamRef.current;
    v.play().catch(() => undefined);
  }, [stage]);

  const snap = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    try {
      setPhoto(captureVideoFrame(v));
      stopCamera();
      setStage('review');
    } catch (e) {
      fail((e as Error).message);
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      setPhoto(await fileToJpegBase64(file));
      setStage('review');
    } catch (e) {
      fail((e as Error).message);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const send = async () => {
    if (!photo) return;
    setStage('sending');
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const timer = window.setTimeout(() => ctrl.abort(), 40_000);
    try {
      const traits = await requestSelfieTraits(photo, ctrl.signal);
      setPhoto(null);
      onTraits(traits, 'selfie');
    } catch (e) {
      if (ctrl.signal.aborted && abortRef.current !== ctrl) return; // unmounted / restarted
      fail((e as Error)?.name === 'AbortError' ? 'That took too long. Try again.' : (e as Error).message || 'Something went wrong.');
    } finally {
      window.clearTimeout(timer);
    }
  };

  const giveUp = () => {
    stopCamera();
    setPhoto(null);
    onTraits(randomTraits(), 'random');
  };

  const cancel = () => {
    stopCamera();
    abortRef.current?.abort();
    abortRef.current = null;
    setPhoto(null);
    onCancel();
  };

  const filePicker = (
    <input
      ref={fileRef}
      type="file"
      accept="image/*"
      capture="user"
      className="hidden"
      onChange={e => void onFile(e.target.files?.[0])}
    />
  );

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold">Avatar from a selfie</h3>
        <Button variant="ghost" size="icon" onClick={cancel} aria-label="Close selfie">
          <X />
        </Button>
      </div>

      <div className="relative mx-auto aspect-square w-full max-w-[320px] overflow-hidden rounded-2xl bg-secondary">
        {stage === 'camera' && (
          <>
            <video ref={videoRef} playsInline muted autoPlay className="h-full w-full -scale-x-100 object-cover" />
            <div aria-hidden className="pointer-events-none absolute inset-[14%_20%] rounded-[50%] border-4 border-dashed border-[hsl(var(--paper))]" />
          </>
        )}
        {(stage === 'review' || stage === 'sending') && photo && (
          <img src={`data:image/jpeg;base64,${photo}`} alt="Your selfie" className="h-full w-full object-cover" />
        )}
        {stage === 'sending' && (
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-[hsl(var(--surface-ink))] py-3 text-sm font-bold text-[hsl(var(--paper))]">
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> Sketching your mug…
          </div>
        )}
        {(stage === 'intro' || stage === 'error') && (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <Camera className="h-12 w-12 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              {stage === 'error' ? error : 'Face the camera, decent light, nothing covering your face.'}
            </p>
          </div>
        )}
      </div>

      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        {PRIVACY}
      </p>

      {filePicker}
      <div className="flex flex-col gap-2">
        {(stage === 'intro' || stage === 'error') && (
          <>
            {cameraSupported() && (
              <Button size="lg" onClick={() => void openCamera()}>
                <Camera /> {stage === 'error' ? 'Try the camera again' : 'Open camera'}
              </Button>
            )}
            <Button size="lg" variant="secondary" onClick={() => fileRef.current?.click()}>
              <ImageUp /> Upload a photo
            </Button>
            <Button variant="ghost" onClick={giveUp}>
              <Shuffle /> Skip it, start from a random look
            </Button>
          </>
        )}
        {stage === 'camera' && (
          <Button size="lg" onClick={snap}>
            <Camera /> Take photo
          </Button>
        )}
        {stage === 'review' && (
          <>
            <Button size="lg" onClick={() => void send()}>
              Use this photo
            </Button>
            <Button variant="secondary" onClick={() => { setPhoto(null); setStage('intro'); }}>
              <RotateCcw /> Retake
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

export default SelfieCapture;
