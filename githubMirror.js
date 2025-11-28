/**
 * Welcome to Cloudflare Workers! This is your first worker.
 *
 * - Run "npm run dev" in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your worker in action
 * - Run "npm run deploy" to publish your worker
 *
 * Learn more at https://developers.cloudflare.com/workers/
 */
export default {
  async fetch(request) {
    const proxyHost = 'github.ksda9001.workers.dev';
    const upstreamHost = 'github.com';
    const url = new URL(request.url);
    url.hostname = upstreamHost;
    url.protocol = 'https:';
    url.port = '';

    const modifiedRequest = new Request(url.toString(), {
      method: request.method,
      headers: new Headers(request.headers),
      body: request.body,
      redirect: 'manual'
    });

    const upstreamResp = await fetch(modifiedRequest);
    const contentType = upstreamResp.headers.get('content-type') || '';
    const newHeaders = new Headers(upstreamResp.headers);

    // 安全头移除，防止阻止资源加载
    newHeaders.delete('content-security-policy');
    newHeaders.delete('content-security-policy-report-only');
    newHeaders.delete('x-frame-options');

    // 处理 Location 重定向
    const location = upstreamResp.headers.get('Location');
    if (location && upstreamResp.status >= 300 && upstreamResp.status < 400) {
      const replaced = location.replace(/^https:\/\/github\.com/, `https://${proxyHost}`);
      newHeaders.set('Location', replaced);
      return new Response(null, {
        status: upstreamResp.status,
        headers: newHeaders
      });
    }

    // 重写 HTML 中的资源路径与跳转逻辑
    if (contentType.includes('text/html')) {
      let text = await upstreamResp.text();

      text = text
        .replace(/https:\/\/github\.com/g, `https://${proxyHost}`)
        .replace(/(href|src)=["']\/([^"']+)["']/g, `$1="https://${proxyHost}/$2"`)
        .replace(/location\.href\s*=\s*["'](\/[^"']*)["']/g, (_, path) => `location.href = "https://${proxyHost}${path}"`)
        .replace(/<form([^>]+)action="\/search"/g, `<form$1action="https://${proxyHost}/search"`);

      newHeaders.set('content-type', 'text/html;charset=UTF-8');

      return new Response(text, {
        status: upstreamResp.status,
        headers: newHeaders
      });
    }

    // 非 HTML 内容直接透传
    return new Response(upstreamResp.body, {
      status: upstreamResp.status,
      headers: newHeaders
    });
  }
}
