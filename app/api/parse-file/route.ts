import { NextResponse } from 'next/server';
import mammoth from 'mammoth';

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'File tidak ditemukan.' }, { status: 400 });
    }

    const name = file.name.toLowerCase();
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let text = '';

    if (name.endsWith('.pdf')) {
      // Import dinamis agar aman di build Next.js
      const { PDFParse } = await import('pdf-parse');
      const parser = new PDFParse({ data: buffer });
      const parsed = await parser.getText();
      text = parsed.text || '';
      await parser.destroy();
    } else if (name.endsWith('.docx')) {
      const result = await mammoth.extractRawText({ buffer });
      text = result.value || '';
    } else if (
      name.endsWith('.txt') ||
      name.endsWith('.md') ||
      name.endsWith('.csv') ||
      name.endsWith('.json')
    ) {
      text = buffer.toString('utf-8');
    } else {
      return NextResponse.json(
        { error: 'Format tidak didukung. Gunakan .pdf, .docx, .txt, .md, .csv, atau .json.' },
        { status: 400 }
      );
    }

    if (!text.trim()) {
      return NextResponse.json(
        { error: 'Teks di dalam file kosong atau tidak terbaca (misalnya PDF hasil scan gambar).' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      fileName: file.name,
      content: text.trim().slice(0, 15000),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal memproses file.' },
      { status: 500 }
    );
  }
}