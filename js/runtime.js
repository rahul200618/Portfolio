// The same public assets run on Pages, Vercel and in offline previews.
window.staticPortfolio = location.protocol === 'file:';
window.portfolioApiOrigin = location.hostname === 'rahul200618.github.io'
  ? 'https://rahulportfolio-wine.vercel.app'
  : location.origin;

// Vercel serves this first-party script only on its deployments.
if (location.protocol === 'https:' && location.hostname.endsWith('.vercel.app') &&
    !document.querySelector('script[src="/_vercel/insights/script.js"]')) {
  window.va = window.va || function () {
    (window.vaq = window.vaq || []).push(arguments);
  };
  const analytics = document.createElement('script');
  analytics.defer = true;
  analytics.src = '/_vercel/insights/script.js';
  document.head.appendChild(analytics);
}
