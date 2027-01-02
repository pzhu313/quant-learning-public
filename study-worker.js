// Course downloads are opt-in. Reader files contain no local PDFs or annotations.
const shell = 'quant-study-shell-20270102-cheng-differential-111';
const files = [
  './app.html', './notebook.js', './notebook-books.json', './study.js', './study.css', './install.js', './install.css',
  './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'
].map(name => new URL(name, self.location).href);
const reader = ["./sets.html","./functions.html","./agreeing.html","./hessian.html","./bivariate.html","./hypothesis.html","./compactness.html","./compact-sets.html","./connected.html","./metric-four.html","./metric-solutions.html","./cantor.html","./metric-three.html","./topology-solutions.html","./riemann.html","./cauchy.html","./ordered-fields.html","./countability.html","./continuous.html","./series.html","./uniform.html","./taylor.html","./patterns.html","./integrals.html","./improper.html","./function-series.html","./density.html","./cne.html","./use.html","./fomc.html","./measure-start.html","./measure-two.html","./measure-three.html","./littlewood.html","./sequence-dual.html","./operator-two.html","./adjoint-three.html","./lp-density.html","./egorov.html","./integral-six.html","./hilbert-eight.html","./functional-midterm.html","./monotone.html","./dominated.html","./outer-volume.html","./attribution.html","./measurable-volume.html","./regular-sets.html","./translation-volume.html","./projection-nine.html","./compact-ten.html","./functional-final.html","./shortfall.html","./product-ten.html","./product-eleven.html","./product-twelve.html","./egoroff-limit.html","./convex-fourteen.html","./lp-fifteen.html","./real-one.html","./real-two.html","./lp-inclusion.html","./real-one-sol.html","./real-two-sol.html","./fubini.html","./sample-quantiles.html","./product-spaces.html","./convolution.html","./smooth-approx.html","./calculus-max.html","./differentiation.html","./mixed-norms.html","./quotient-baire.html","./open-mapping.html","./hahn-banach.html","./pandas-data.html","./real-five.html","./real-six.html","./real-seven.html","./real-eight.html","./double-outer.html","./sigma-cover.html","./caratheodory-split.html","./measurable-nine.html","./simple-ten.html","./convergence-eleven.html","./real-six-sol.html","./real-seven-sol.html","./real-eight-sol.html","./qlib-platform.html","./integral-twelve.html","./lp-thirteen.html","./hilbert-fourteen.html","./real-nine.html","./real-nine-sol.html","./real-ten.html","./real-ten-sol.html","./fourier-fifteen.html","./fejer-sixteen.html","./riesz-seventeen.html","./adjoint-eighteen.html","./finite-nineteen.html","./spectrum-twenty.html","./benchmark-bias.html","./selfadjoint-twentyone.html","./spectral-twentytwo.html","./dirichlet-twentythree.html","./real-weierstrass.html","./real-sequence-complete.html","./real-quiz-one.html","./real-quiz-two.html","./real-quiz-three.html","./real-quiz-one-paper.html","./real-quiz-two-paper.html","./real-quiz-three-paper.html","./banach-one.html","./bounded-two.html","./real-construction.html","./equal-risk.html","./real-five-sol.html","./real-quiz-four-paper.html","./real-quiz-four.html","./real-final-sol.html","./real-final-paper.html","./real-quiz-four-ink.html","./real-quiz-one-ink.html","./real-quiz-two-ink.html","./real-quiz-three-blank.html","./portfolio-selection.html","./noise-dressing.html","./cross-correlations.html","./kelly-rate.html","./complete-markets.html","./cvxpy-model.html","./optimizer-risk.html","./capm-short.html","./merton-allocation.html","./dynamic-correlation.html","./black-merton.html","./two-pass.html","./fund-smoothing.html","./bl-views.html","./low-rank.html","./value-international.html","./hac-covariance.html","./sharpe-statistics.html","./delisting-bias.html","./proxy-loss.html","./sharpe-testing.html","./china-factor.html","./numpy-strides.html","./unit-root.html","./dremel-query.html","./garch-original.html","./qiu-algebra.html","./qiu-guide.html","./qiu-lower.html","./qiu-companion.html","./cheng-real.html","./cheng-guide.html","./pku-fang.html","./ecnu-real.html","./demidovich-real.html","./demidovich-derivative.html","./demidovich-integral.html","./ecnu-lower.html","./demidovich-series.html","./demidovich-multi.html","./demidovich-line.html","./sets-pdf.js","./sets-worker.js"]
  .map(name => new URL(name, self.location).href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(shell);
    await cache.addAll(files.map(url => new Request(url, { cache: 'reload' })));
    // The practice shell should still update even if an optional reader file
    // hasn't propagated to this edge yet. A later online visit fills any gaps.
    await Promise.allSettled(reader.map(url => cache.add(new Request(url, { cache: 'reload' }))));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('quant-study-shell-') && key !== shell) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  if (!files.includes(url.href) && !reader.includes(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(shell);
    try {
      const response = await fetch(request, { cache: 'no-cache' });
      if (response.ok && !response.redirected) {
        await cache.put(url.href, response.clone()).catch(() => {});
        return response;
      }
      return (await cache.match(url.href)) || response;
    } catch {
      return (await cache.match(url.href)) || Response.error();
    }
  })());
});
