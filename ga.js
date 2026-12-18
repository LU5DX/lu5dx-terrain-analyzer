// Google Analytics 4. Kept out of index.html so the Content-Security-Policy can
// drop 'unsafe-inline' from script-src. Loaded synchronously after the async
// gtag.js bootstrap, so gtag() is defined before the loader processes the queue.
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', 'G-ZT2YRJ4BSB');
