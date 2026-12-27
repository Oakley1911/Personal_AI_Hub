import { NextResponse } from 'next/server';

export const maxDuration = 60;

type TaskInput = {
  title: string;
  priority: string;
  notes?: string;
};

type RequestBody = {
  prompt?: string;
  workspaceName?: string;
  tasks?: TaskInput[];
  fileName?: string;
  fileContent?: string;
  useSearch?: boolean;
};

const GEMINI_FALLBACK_LIST = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
];

const GROQ_FALLBACK_LIST = [
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
];

async function callGroqModel({
  apiKey,
  model,
  fullPrompt,
}: {
  apiKey: string;
  model: string;
  fullPrompt: string;
}) {
  const endpoint = 'https://api.groq.com/openai/v1/chat/completions';

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: fullPrompt }],
        temperature: 0.7,
      }),
      signal: AbortSignal.timeout(20000),
    });

    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError');
    return {
      ok: false,
      status: isTimeout ? 408 : 500,
      data: {
        error: {
          message: isTimeout
            ? `Groq ${model} timeout (lebih dari 20 detik).`
            : err instanceof Error
            ? err.message
            : 'Gagal menghubungi Groq API.',
        },
      },
    };
  }
}

async function callGeminiModel({
  apiKey,
  model,
  fullPrompt,
  useSearch,
}: {
  apiKey: string;
  model: string;
  fullPrompt: string;
  useSearch: boolean;
}) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;

  const payload: Record<string, unknown> = {
    contents: [
      {
        role: 'user',
        parts: [{ text: fullPrompt }],
      },
    ],
  };

  if (useSearch) {
    payload.tools = [{ google_search: {} }];
  }

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(25000),
    });

    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError');
    return {
      ok: false,
      status: isTimeout ? 408 : 500,
      data: {
        error: {
          message: isTimeout
            ? `Gemini ${model} timeout (lebih dari 25 detik).`
            : err instanceof Error
            ? err.message
            : 'Gagal menghubungi Gemini API.',
        },
      },
    };
  }
}

export async function POST(request: Request) {
  try {
    const groqKey = process.env.GROQ_API_KEY;
    const geminiKey = process.env.GEMINI_API_KEY;

    if (!groqKey && !geminiKey) {
      return NextResponse.json(
        {
          error:
            'GROQ_API_KEY maupun GEMINI_API_KEY belum diatur di .env.local atau Vercel.',
        },
        { status: 500 }
      );
    }

    const body = (await request.json()) as RequestBody;
    const prompt = body.prompt?.trim() ?? '';
    const workspaceName = body.workspaceName?.trim() || 'Workspace';
    const tasks = Array.isArray(body.tasks) ? body.tasks : [];
    const fileName = body.fileName?.trim() ?? '';
    const fileContent = body.fileContent?.trim() ?? '';
    const useSearch = Boolean(body.useSearch);

    if (!prompt && !fileContent) {
      return NextResponse.json(
        { error: 'Pertanyaan atau file tidak boleh kosong.' },
        { status: 400 }
      );
    }

    const taskSummary =
      tasks.length > 0
        ? tasks
            .slice(0, 20)
            .map(
              (t, idx) =>
                `${idx + 1}. [${t.priority.toUpperCase()}] ${t.title}${
                  t.notes ? ` - ${t.notes}` : ''
                }`
            )
            .join('\n')
        : 'Tidak ada tugas aktif saat ini.';

    const fileSection = fileContent
      ? `\n\nLAMPIRAN FILE (${fileName || 'Dokumen'}):\n${fileContent.slice(0, 12000)}`
      : '';

    const fullPrompt = [
      `Kamu adalah asisten produktivitas pribadi di aplikasi "Personal AI Hub".`,
      `Jawab dalam bahasa Indonesia yang jelas, terstruktur, dan langsung ke inti.`,
      `Workspace aktif: ${workspaceName}`,
      `Daftar tugas pengguna:\n${taskSummary}${fileSection}`,
      `\nPertanyaan pengguna:\n${prompt || 'Analisis dan rangkum lampiran file di atas.'}`,
    ].join('\n');

    let lastError = 'Gagal menghubungi layanan AI.';

    // 1. Jika useSearch OFF dan GROQ_API_KEY tersedia, pakai Groq dulu (super cepat!)
    if (!useSearch && groqKey) {
      for (const model of GROQ_FALLBACK_LIST) {
        const attempt = await callGroqModel({
          apiKey: groqKey,
          model,
          fullPrompt,
        });

        if (attempt.ok) {
          const reply =
            attempt.data?.choices?.[0]?.message?.content?.trim() ||
            'Tidak ada jawaban dari AI.';
          return NextResponse.json({ reply, modelUsed: `groq:${model}` });
        }

        lastError =
          attempt.data?.error?.message ||
          `Error ${attempt.status} pada Groq ${model}`;
      }
    }

    // 2. Jika useSearch ON, atau Groq gagal/tidak ada key, gunakan Gemini
    if (geminiKey) {
      for (const model of GEMINI_FALLBACK_LIST) {
        const attempt = await callGeminiModel({
          apiKey: geminiKey,
          model,
          fullPrompt,
          useSearch,
        });

        if (attempt.ok) {
          const reply =
            attempt.data?.candidates?.[0]?.content?.parts
              ?.map((p: { text?: string }) => p.text ?? '')
              .join('')
              .trim() || 'Tidak ada jawaban dari AI.';

          return NextResponse.json({ reply, modelUsed: model });
        }

        lastError =
          attempt.data?.error?.message ||
          `Error ${attempt.status} pada model ${model}`;

        if (
          useSearch &&
          (attempt.status === 429 ||
            attempt.status === 400 ||
            attempt.status === 503 ||
            attempt.status === 408)
        ) {
          const retryWithoutSearch = await callGeminiModel({
            apiKey: geminiKey,
            model,
            fullPrompt,
            useSearch: false,
          });

          if (retryWithoutSearch.ok) {
            const reply =
              retryWithoutSearch.data?.candidates?.[0]?.content?.parts
                ?.map((p: { text?: string }) => p.text ?? '')
                .join('')
                .trim() || 'Tidak ada jawaban dari AI.';

            return NextResponse.json({
              reply: `${reply}\n\n(Catatan: Riset Google sedang mencapai batas, jawaban dibuat tanpa pencarian web.)`,
              modelUsed: model,
            });
          }
        }
      }
    }

    // 3. Cadangan terakhir: jika useSearch ON tapi Gemini sibuk, tetap coba jawab pakai Groq
    if (useSearch && groqKey) {
      for (const model of GROQ_FALLBACK_LIST) {
        const attempt = await callGroqModel({
          apiKey: groqKey,
          model,
          fullPrompt,
        });

        if (attempt.ok) {
          const reply =
            attempt.data?.choices?.[0]?.message?.content?.trim() ||
            'Tidak ada jawaban dari AI.';
          return NextResponse.json({
            reply: `${reply}\n\n(Catatan: Riset Google sedang sibuk, jawaban dibuat cepat menggunakan Groq tanpa pencarian web.)`,
            modelUsed: `groq:${model}`,
          });
        }

        lastError =
          attempt.data?.error?.message ||
          `Error ${attempt.status} pada Groq ${model}`;
      }
    }

    return NextResponse.json(
      { error: `Semua model AI sedang sibuk/terkena limit: ${lastError}` },
      { status: 429 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Terjadi kesalahan server AI.' },
      { status: 500 }
    );
  }
}