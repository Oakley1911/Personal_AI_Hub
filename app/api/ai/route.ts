import { NextResponse } from 'next/server';

type GroundingSource = {
  title: string;
  url: string;
};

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

function extractSources(data: Record<string, unknown>): GroundingSource[] {
  const candidates = data?.candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return [];

  const first = candidates[0] as {
    groundingMetadata?: {
      groundingChunks?: Array<{
        web?: { uri?: string; title?: string };
      }>;
    };
  };

  const chunks = first?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];

  const seen = new Set<string>();
  const sources: GroundingSource[] = [];

  for (const chunk of chunks) {
    const url = chunk?.web?.uri;
    const title = chunk?.web?.title || url || 'Sumber Web';
    if (typeof url === 'string' && url.startsWith('http') && !seen.has(url)) {
      seen.add(url);
      sources.push({ title, url });
    }
  }

  return sources.slice(0, 6);
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
    const workspaceName =
      typeof body?.workspaceName === 'string' ? body.workspaceName : 'Workspace';
    const tasks = Array.isArray(body?.tasks) ? body.tasks : [];

    // Data file opsional dari fitur Upload/Import
    const fileName =
      typeof body?.fileName === 'string' ? body.fileName.trim() : '';
    const fileContent =
      typeof body?.fileContent === 'string' ? body.fileContent.trim() : '';

    // Mode riset mendalam (default: true jika user meminta riset/jurnal/sumber)
    const useSearch = Boolean(body?.useSearch);

    if (!prompt && !fileContent) {
      return NextResponse.json(
        { error: 'Pertanyaan (prompt) atau file wajib diisi.' },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            'GEMINI_API_KEY belum diisi di .env.local. Pastikan sudah menambahkan dan menyimpan lalu restart server (npm.cmd run dev).',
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

    const fileSection = fileContent
      ? `\n\n=== TUGAS DARI FILE: ${fileName || 'dokumen.txt'} ===\n${fileContent.slice(0, 15000)}\n=== AKHIR FILE ===\n`
      : '';

    const fullPrompt = `Kamu adalah asisten akademik dan produktivitas cerdas di dalam aplikasi Personal AI Hub.
Jawablah dalam bahasa Indonesia yang jelas, terstruktur, ramah, dan langsung ke inti.
${fileContent ? 'Karena pengguna melampirkan file, awali jawabanmu dengan penanda "Tugas dari File: ' + (fileName || 'dokumen.txt') + '" lalu berikan ringkasan poin penting serta analisis/langkah penyelesaiannya.' : ''}
${useSearch ? 'Utamakan sumber resmi, buku, atau jurnal akademik yang kredibel. Jangan pernah mengarang tautan atau referensi.' : ''}

Konteks Workspace: ${workspaceName}
Daftar Tugas saat ini:
${taskSummary}${fileSection}

Pertanyaan / Instruksi pengguna:
${prompt || 'Tolong analisis dan rangkum isi file ini.'}`;

    const requestBody: Record<string, unknown> = {
      contents: [{ parts: [{ text: fullPrompt }] }],
    };

    if (useSearch) {
      requestBody.tools = [{ google_search: {} }];
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      }
    );

    const data = (await response.json()) as Record<string, unknown>;

    if (!response.ok) {
      const apiError =
        (data as { error?: { message?: string } })?.error?.message ??
        'Gagal menghubungi Gemini API.';
      return NextResponse.json({ error: apiError }, { status: response.status });
    }

    let reply = extractReplyText(data);
    const sources = extractSources(data);

    // Lampirkan daftar sumber asli dari Google Search Grounding jika ada
    if (sources.length > 0) {
      const sourcesText = sources
        .map((s, i) => `${i + 1}. ${s.title} — ${s.url}`)
        .join('\n');
      reply += `\n\nSumber Referensi:\n${sourcesText}`;
    }

    return NextResponse.json({ reply, sources });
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