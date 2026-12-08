import type { AiTokenUsageSnapshot } from '../../../types/aiDiplomacy';

export interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

export interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export type SpeechRecognitionConstructorLike =
  new () => SpeechRecognitionInstanceLike;

export function getSpeechRecognitionCtor(): SpeechRecognitionConstructorLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructorLike;
    webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Ses dosyası okunamadı.'));
    reader.readAsDataURL(blob);
  });
}

export async function transcribeAudioBlobOnServer(
  audioBlob: Blob,
  mimeType: string,
  authToken: string | null
): Promise<{ transcript: string; tokenUsage?: AiTokenUsageSnapshot }> {
  if (!authToken) {
    return { transcript: '' };
  }
  const audioBase64 = await blobToBase64(audioBlob);
  const res = await fetch('/api/diplomacy/voice-transcribe', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({ audioBase64, mimeType }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    transcript?: string;
    tokenUsage?: AiTokenUsageSnapshot;
  };
  return {
    transcript: (data.transcript || '').trim(),
    tokenUsage: data.tokenUsage,
  };
}

export async function openMicrophoneRecorderStream(
  onChunk: (chunk: BlobPart) => void
): Promise<{
  stream: MediaStream | null;
  recorder: MediaRecorder | null;
  permissionBlocked: boolean;
}> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    return { stream: null, recorder: null, permissionBlocked: false };
  }

  let stream: MediaStream | null = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err: unknown) {
    const errName = err instanceof Error ? err.name : '';
    const blocked =
      errName === 'NotAllowedError' ||
      errName === 'PermissionDeniedError' ||
      errName === 'SecurityError';
    return { stream: null, recorder: null, permissionBlocked: blocked };
  }

  if (typeof MediaRecorder === 'undefined') {
    return { stream, recorder: null, permissionBlocked: false };
  }

  try {
    const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : MediaRecorder.isTypeSupported('audio/mp4')
      ? 'audio/mp4'
      : '';
    const recorder = preferredMime
      ? new MediaRecorder(stream, { mimeType: preferredMime })
      : new MediaRecorder(stream);

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        onChunk(ev.data);
      }
    };
    recorder.start(250);
    return { stream, recorder, permissionBlocked: false };
  } catch {
    return { stream, recorder: null, permissionBlocked: false };
  }
}

export function speakTurkishLeaderVoice(
  text: string,
  nationId: string,
  onSpeakingChange?: (speaking: boolean) => void
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'tr-TR';

    const voices = window.speechSynthesis.getVoices();
    const trVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('tr')) || null;
    if (trVoice) {
      utterance.voice = trVoice;
    }

    const hash = nationId
      .split('')
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    utterance.pitch = 0.82 + (hash % 5) * 0.05;
    utterance.rate = 0.98;

    utterance.onstart = () => onSpeakingChange?.(true);
    utterance.onend = () => onSpeakingChange?.(false);
    utterance.onerror = () => onSpeakingChange?.(false);

    window.speechSynthesis.speak(utterance);
  } catch {
    onSpeakingChange?.(false);
  }
}
