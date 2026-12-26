import { z } from 'zod';

export const workspaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Nama workspace wajib diisi')
    .max(80, 'Nama workspace maksimal 80 karakter'),
  description: z
    .string()
    .trim()
    .max(300, 'Deskripsi maksimal 300 karakter')
    .optional()
    .default(''),
});

export const taskSchema = z.object({
  workspace_id: z.string().uuid('Workspace ID tidak valid'),
  title: z
    .string()
    .trim()
    .min(1, 'Judul tugas wajib diisi')
    .max(140, 'Judul tugas maksimal 140 karakter'),
  notes: z
    .string()
    .trim()
    .max(1000, 'Catatan maksimal 1000 karakter')
    .optional()
    .default(''),
  status: z.enum(['todo', 'in_progress', 'done']).default('todo'),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  due_date: z.string().nullable().optional().default(null),
});

export type WorkspaceInput = z.infer<typeof workspaceSchema>;
export type TaskInput = z.infer<typeof taskSchema>;