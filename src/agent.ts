/**
 * New product in your store -> a short product video -> a draft social post.
 *
 * 1. Read a product (a JSON file or your store's webhook body).
 * 2. Ask DesignGen for a quote on the `product_ad` recipe (free).
 * 3. Create the video at exactly that quote, then wait for it.
 * 4. Download the MP4 and write a draft post (caption + media) for review.
 *
 * Test mode by default: use a test key (dgt1_...) and every video is simulated, spends
 * 0 credits and downloads a marked sample. Swap in a live key when you're ready; the
 * quote is shown before anything is charged, and nothing is ever published by this
 * script. Posting a draft happens in DesignGen social publishing, where a person
 * approves it.
 *
 * Usage: node --experimental-strip-types src/agent.ts examples/new-product.json
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

interface Product {
  id: string;
  title: string;
  imageUrl: string;
  url?: string;
  price?: string;
}

interface Video {
  id: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed' | 'cancelled';
  test?: boolean;
  error?: { code: string; message: string };
  usage?: { quoted_credits?: number; credits?: number };
}

const BASE = (process.env.DESIGNGEN_API_BASE || 'https://platform.trydesigngen.com/v1').replace(
  /\/$/,
  ''
);
const KEY = process.env.DESIGNGEN_API_KEY || '';
const MAX_CREDITS = Number(process.env.MAX_CREDITS || 120);

async function api<T>(route: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${BASE}${route}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = (body as { error?: { code?: string; message?: string } }).error;
    throw new Error(`${response.status} ${error?.code ?? 'error'}: ${error?.message ?? 'Request failed'}`);
  }
  return body as T;
}

function captionFor(product: Product): string {
  const price = product.price ? ` ${product.price}.` : '';
  const link = product.url ? `\n${product.url}` : '';
  return `New in the shop: ${product.title}.${price}${link}`;
}

export async function run(productPath: string): Promise<void> {
  if (!KEY) throw new Error('Set DESIGNGEN_API_KEY (start with a test key, dgt1_...).');
  const product = JSON.parse(await readFile(productPath, 'utf8')) as Product;
  const testMode = KEY.startsWith('dgt1_');
  console.log(`${testMode ? 'Test mode' : 'Live mode'}: ${product.title}`);

  const body = {
    recipe: 'product_ad',
    frame_images: [{ frame_type: 'first_frame', image_url: { url: product.imageUrl } }],
  };
  const quote = await api<{ data: { credits: number; quote: unknown } }>('/videos/quote', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  console.log(`Quote: ${quote.data.credits} credits${testMode ? ' (test mode charges 0)' : ''}`);
  if (!testMode && quote.data.credits > MAX_CREDITS) {
    throw new Error(`Quote ${quote.data.credits} is above MAX_CREDITS ${MAX_CREDITS}. Nothing was charged.`);
  }

  let video = await api<Video>('/videos', {
    method: 'POST',
    headers: { 'Idempotency-Key': `new-product-${product.id}` },
    body: JSON.stringify({ ...body, quote: quote.data.quote, max_credits: MAX_CREDITS }),
  });
  console.log(`Video ${video.id}: ${video.status}`);
  while (video.status === 'pending' || video.status === 'in_progress') {
    await new Promise(resolve => setTimeout(resolve, 3000));
    video = await api<Video>(`/videos/${video.id}`);
    console.log(`Video ${video.id}: ${video.status}`);
  }
  if (video.status !== 'completed') {
    throw new Error(`The video did not finish: ${video.error?.message ?? video.status}`);
  }

  const file = await fetch(`${BASE}/videos/${video.id}/content`, {
    headers: { Authorization: `Bearer ${KEY}` },
  });
  if (!file.ok) throw new Error(`Download failed: ${file.status}`);
  const outDir = path.join('out', product.id);
  await mkdir(outDir, { recursive: true });
  const videoPath = path.join(outDir, 'video.mp4');
  await writeFile(videoPath, Buffer.from(await file.arrayBuffer()));

  const draft = {
    status: 'draft',
    caption: captionFor(product),
    media: [videoPath],
    designgenVideoId: video.id,
    test: video.test === true,
    creditsCharged: video.usage?.credits ?? 0,
    next: 'Review this draft, then post it from DesignGen social publishing (a person approves every post).',
  };
  await writeFile(path.join(outDir, 'draft-post.json'), JSON.stringify(draft, null, 2));
  console.log(`Saved ${videoPath} and ${path.join(outDir, 'draft-post.json')}. Credits charged: ${draft.creditsCharged}.`);
}

const input = process.argv[2];
if (input) {
  run(input).catch(error => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
