import { GoogleGenAI } from '@google/genai';
import type { Request, Response } from 'express';

function getServerGeminiKey(): string | undefined {
  return (
    process.env.GEMINI_API_KEY ||
    process.env.API_KEY ||
    process.env.GOOGLE_API_KEY
  );
}

export async function handleGeminiVoiceTranscribe(
  req: Request,
  res: Response
): Promise<void> {
  const body = (req.body || {}) as {
    audioBase64?: unknown;
    mimeType?: unknown;
  };

  const audioBase64 =
    typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
  const mimeType =
    typeof body.mimeType === 'string' && body.mimeType.trim()
      ? body.mimeType.trim()
      : 'audio/webm';

  if (!audioBase64) {
    res.status(400).json({
      ok: false,
      message: 'Ses kaydı verisi bulunamadı.',
    });
    return;
  }

  const apiKey = getServerGeminiKey();
  if (!apiKey) {
    res.status(200).json({
      ok: true,
      transcript: '',
    });
    return;
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const transcribeModels = [
    'gemini-3.5-transcribe',
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
  ] as const;

  for (const modelName of transcribeModels) {
    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: [
          {
            inlineData: {
              mimeType,
              data: audioBase64,
            },
          },
          {
            text: 'Bu ses kaydındaki Türkçe konuşmayı kelimesi kelimesine düz metin olarak yaz. Sadece konuşulan Türkçe cümleyi döndür, başka hiçbir açıklama veya tırnak işareti ekleme.',
          },
        ],
      });

      const transcript = (response.text ?? '').trim();
      if (transcript) {
        const meta = response.usageMetadata;
        const tokenUsage = meta
          ? {
              model: modelName,
              promptTokens: Number(meta.promptTokenCount ?? 0),
              outputTokens: Number(meta.candidatesTokenCount ?? 0),
              totalTokens: Number(
                meta.totalTokenCount ??
                  Number(meta.promptTokenCount ?? 0) +
                    Number(meta.candidatesTokenCount ?? 0)
              ),
            }
          : undefined;
        res.status(200).json({
          ok: true,
          transcript,
          ...(tokenUsage ? { tokenUsage } : {}),
        });
        return;
      }
    } catch {
      // Try next transcription model in cascade
    }
  }

  res.status(200).json({
    ok: false,
    transcript: '',
    message: 'Ses metne dönüştürülemedi.',
  });
}
