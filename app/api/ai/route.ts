import { NextResponse } from 'next/server';

function extractReplyText(data: Record<string, unknown>): string {
  const candidates = data?.candidates;
  if (Array.isArray(candidates) && candidates.length > 0) {
    const first = candidates[0] as {
      content?: { parts?: Array<{ text?: string }> };
    };
    const partsText = first?.content?.parts
      ?.map((p) => (typeof p?.text === 'string' ? p.text : ''))
      .filter(Boolean)
      .join('\n');
    if (partsText) return partsText;
  }

  const output = data?.output;
  if (Array.isArray(output)) {
    const texts: string[] = [];
    for (const item of output) {
      const msg = item as {
        content?: Array<{ text?: string }>;
        text?: string;
      };
      if (typeof msg?.text === 'string' && msg.text) {
        texts.push(msg.text);
      }
      if (Array.isArray(msg?.content)) {
        for (const part of msg.content) {
          if (typeof part?.text === 'string' && part.text) {
            texts.push(part.text);
          }
        }
      }
    }
    if (texts.length > 0) return texts.join('\n');
  }

  if (typeof data?.text === 'string' && data.text) {
    return data.text;
  }

  return 'Tidak ada jawaban yang dihasilkan oleh AI.';
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
    const workspaceName =
      typeof body?.workspaceName === 'string' ? body.workspaceName : 'Workspace';
    const tasks = Array.isArray(body?.tasks) ? body.tasks : [];

    if (!prompt) {
      return NextResponse.json(
        { error: 'Pertanyaan (prompt) wajib diisi.' },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            'GEMINI_API_KEY belum diisi di .env.local. Pastikan sudah menambahkan dan menyimpan lalu restart server (npm run dev).',
        },
        { status: 500 }
      );
    }

    const taskSummary =
      tasks.length > 0
        ? tasks
            .map(
              (
                t: { title?: string; priority?: string; notes?: string },
                i: number
              ) =>
                `${i + 1}. ${t.title ?? 'Tanpa judul'} (prioritas: ${t.priority ?? 'medium'})${t.notes ? ` - ${t.notes}` : ''}`
            )
            .join('\n')
        : 'Belum ada tugas di workspace ini.';

    const fullPrompt = `Kamu adalah asisten produktivitas ringkas di dalam aplikasi Personal AI Hub.
Jawablah dalam bahasa Indonesia yang jelas, ramah, dan langsung ke inti.

Konteks Workspace: ${workspaceName}
Daftar Tugas saat ini:
${taskSummary}

Pertanyaan pengguna:
${prompt}`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: fullPrompt }] }],
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      const apiError =
        (data as { error?: { message?: string } })?.error?.message ??
        'Gagal menghubungi Gemini API.';
      return NextResponse.json({ error: apiError }, { status: response.status });
    }

    const reply = extractReplyText(data as Record<string, unknown>);
    return NextResponse.json({ reply });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan pada server AI.',
      },
      { status: 500 }
    );
  }
}