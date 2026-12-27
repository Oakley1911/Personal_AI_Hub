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
  googleToken?: string;
};

const GEMINI_FALLBACK_LIST = ['gemini-3.5-flash-lite'];

const GROQ_FALLBACK_LIST = [
  'llama-3.3-70b-versatile',
  'llama-3.1-8b-instant',
];

// Ambil 5 email terbaru dari Gmail API
async function fetchGmailSummary(accessToken: string): Promise<string> {
  try {
    const listRes = await fetch(
      'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=5',
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!listRes.ok) {
      const errText = await listRes.text().catch(() => '');
      return `Gagal mengakses Gmail (Status ${listRes.status}): ${errText}`;
    }
    const listData = await listRes.json();
    const messages: Array<{ id: string }> = listData.messages ?? [];
    if (messages.length === 0) return 'Tidak ada email terbaru.';

    const details = await Promise.all(
      messages.map(async (m, idx) => {
        const msgRes = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
            signal: AbortSignal.timeout(8000),
          }
        );
        if (!msgRes.ok) return null;
        const msgData = await msgRes.json();
        const headers: Array<{ name: string; value: string }> =
          msgData.payload?.headers ?? [];
        const getHeader = (name: string) =>
          headers.find((h) => h.name.toLowerCase() === name.toLowerCase())
            ?.value ?? '-';
        const snippet = (msgData.snippet ?? '').slice(0, 140);
        return `${idx + 1}. [${getHeader('Date')}] Dari: ${getHeader(
          'From'
        )} | Subjek: ${getHeader('Subject')}\n   Cuplikan: ${snippet}`;
      })
    );

    const valid = details.filter(Boolean);
    return valid.length > 0 ? valid.join('\n') : 'Tidak ada email yang terbaca.';
  } catch {
    return 'Gagal mengambil data Gmail (timeout atau gangguan koneksi).';
  }
}

// Ambil 5 file terbaru dari Google Drive API
async function fetchDriveSummary(accessToken: string): Promise<string> {
  try {
    const url =
      'https://www.googleapis.com/drive/v3/files?pageSize=5&orderBy=modifiedTime%20desc&fields=files(id,name,mimeType,modifiedTime)&q=trashed=false';
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return `Gagal mengakses Drive (Status ${res.status}): ${errText}`;
    }
    const data = await res.json();
    const files: Array<{
      name: string;
      mimeType: string;
      modifiedTime?: string;
    }> = data.files ?? [];
    if (files.length === 0) return 'Tidak ada file di Google Drive.';

    return files
      .map(
        (f, idx) =>
          `${idx + 1}. ${f.name} (Tipe: ${f.mimeType}, Diubah: ${
            f.modifiedTime ? f.modifiedTime.slice(0, 10) : '-'
          })`
      )
      .join('\n');
  } catch {
    return 'Gagal mengambil data Google Drive (timeout atau gangguan koneksi).';
  }
}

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
    const googleToken = body.googleToken?.trim() ?? '';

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

    let googleSection = '';
    if (googleToken) {
      const [gmailSummary, driveSummary] = await Promise.all([
        fetchGmailSummary(googleToken),
        fetchDriveSummary(googleToken),
      ]);
      googleSection = `\n\nRIWAYAT GMAIL TERBARU:\n${gmailSummary}\n\nFILE GOOGLE DRIVE TERBARU:\n${driveSummary}`;
    }

    const fullPrompt = [
      `Kamu adalah asisten produktivitas pribadi di aplikasi "Personal AI Hub".`,
      `Jawab dalam bahasa Indonesia yang jelas, terstruktur, dan langsung ke inti.`,
      `Workspace aktif: ${workspaceName}`,
      `Daftar tugas pengguna:\n${taskSummary}${fileSection}${googleSection}`,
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