const BASE = 'https://soorya.runs-on.dev';

export async function GET() {
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${BASE}/</loc></url>
  <url><loc>${BASE}/log/</loc></url>
  <url><loc>${BASE}/projects/</loc></url>
  <url><loc>${BASE}/resume/</loc></url>
</urlset>
`;

  return new Response(body, {
    headers: { 'content-type': 'application/xml; charset=utf-8' },
  });
}
