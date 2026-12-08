import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';

const log = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/log' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    summary: z.string(),
    draft: z.boolean().default(false),
  }),
});

const projects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/projects' }),
  schema: z.object({
    name: z.string(),
    description: z.string(),
    url: z.string().url().optional(),
    stack: z.string().default(''),
    status: z.enum(['shipped', 'wip', 'hackathon', 'shelved']).default('shipped'),
    order: z.number().default(0),
    featured: z.boolean().default(true),
    draft: z.boolean().default(false),
  }),
});

export const collections = { log, projects };
