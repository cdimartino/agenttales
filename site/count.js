/* Adapted from https://gc.zgo.at/count.js for page views only.
Copyright © Martin Tournoij <martin@arp242.net>
––– public/count.js; ISC license ––––––––––––––––––––––––––––––––––––––––––––––

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.
*/
(() => {
  // Use the published page, never the visitor's query, fragment or demo inputs.
  const page = new URL(document.querySelector('link[rel="canonical"]').href);
  if (location.origin !== page.origin || window !== window.top || navigator.webdriver) return;
  const hit = new URL('https://vimrc.goatcounter.com/count');
  hit.searchParams.set('p', '/' + page.hostname + page.pathname);
  if (document.referrer) {
    const from = new URL(document.referrer);
    if (/^https?:$/.test(from.protocol) && from.hostname !== page.hostname &&
        /\.[a-z]+$/i.test(from.hostname) && !/\.(local|localhost|internal)$/i.test(from.hostname))
      hit.searchParams.set('r', from.protocol + '//' + from.hostname);
  }

  // The demo replaces fetch with its own local API after this script runs.
  const send = window.fetch.bind(window);
  function count() {
    if (document.visibilityState !== 'visible') return;
    document.removeEventListener('visibilitychange', count);
    // no-cors requires the default redirect mode. CSP restricts connections to the counter.
    send(hit.href, { method: 'POST', mode: 'no-cors', credentials: 'omit', cache: 'no-store',
      referrerPolicy: 'no-referrer', keepalive: true }).catch(() => {});
  }
  document.addEventListener('visibilitychange', count);
  count();
})();
