import { NextResponse, type NextRequest } from 'next/server';

const apiBaseUrl = (process.env.INTERNAL_API_BASE_URL || 'http://backend:5000').replace(/\/+$/, '');

// /blog/<blog_id> に対して、API が 404 を返す（存在しない blog_id）場合は
// レンダリング前に 404 を返す。ルートレイアウトが children をクライアント
// コンポーネントと Suspense の内側で描画しているため、notFound() は
// HTTP ステータスを 404 にできない（200 になる）。ここで返す 404 は
// 境界の外側で確定するため、クローラー・sitemap への正しい 404 になる。
export async function middleware(req: NextRequest) {
  const segments = new URL(req.url).pathname.split('/');
  if (segments[1] !== 'blog' || segments.length !== 3) {
    return NextResponse.next();
  }

  const blogId = segments[2];
  if (!blogId || blogId === 'blog_editer') {
    return NextResponse.next();
  }

  try {
    const res = await fetch(`${apiBaseUrl}/api/blog/blog_read/${encodeURIComponent(blogId)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });

    if (res.status === 404) {
      return NextResponse.rewrite(new URL('/_not-found', req.url), { status: 404 });
    }
  } catch {
    // API に到達できない場合は、ページ側の処理（notFound / エラー）に委譲する
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/blog/:blog_id'],
};
