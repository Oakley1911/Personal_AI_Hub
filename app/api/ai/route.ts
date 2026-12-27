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

const MODEL_FALLBACK_LIST = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
];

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
      signal: AbortSignal.timeout(25000), // batal otomatis jika lebih dari 25 detik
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
            ? `Model ${model} timeout (lebih dari 25 detik).`
            : err instanceof Error
            ? err.message
            : 'Gagal menghubungi API.',
        },
      },
    };
  }
}

export async function POST(request: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY belum diatur di .env.local atau Vercel.' },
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

    for (const model of MODEL_FALLBACK_LIST) {
      const attempt = await callGeminiModel({
        apiKey,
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
          apiKey,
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