/* Consent-aware GA4 loading and shared acquisition events. */
(function () {
  "use strict";

  const MEASUREMENT_ID = "G-W3625Y8D4S";
  const CONSENT_KEY = "creditreports_analytics_consent";
  const AI_REFERRERS = {
    "chatgpt.com": "chatgpt",
    "chat.openai.com": "chatgpt",
    "perplexity.ai": "perplexity",
    "www.perplexity.ai": "perplexity",
    "claude.ai": "claude",
    "gemini.google.com": "gemini",
    "copilot.microsoft.com": "copilot",
  };

  let loaded = false;
  window.CRAnalytics = { isEnabled: () => loaded && currentConsent() === 'granted', purchaseContext, track };

  function track(name, params) {
    if (!window.CRAnalytics.isEnabled() || typeof window.gtag !== 'function') return false;
    try {
      window.gtag('event', name, params || {});
      return true;
    } catch (_) {
      return false;
    }
  }

  function purchaseContext() {
    if (!loaded || currentConsent() !== 'granted') return Promise.resolve(null);
    return new Promise(resolve => {
      let clientId, sessionId, finished = false;
      function finish() {
        if (finished) return;
        finished = true;
        resolve(currentConsent() === 'granted' && /^\d+\.\d+$/.test(clientId || '') && /^\d+$/.test(sessionId || '')
          ? { consent: 'granted', clientId: String(clientId), sessionId: String(sessionId), measurementId: MEASUREMENT_ID }
          : null);
      }
      window.setTimeout(finish, 800);
      try {
        window.gtag('get', MEASUREMENT_ID, 'client_id', value => { clientId = value; if (sessionId) finish(); });
        window.gtag('get', MEASUREMENT_ID, 'session_id', value => { sessionId = value; if (clientId) finish(); });
      } catch (_) { finish(); }
    });
  }

  function currentConsent() {
    try {
      return localStorage.getItem(CONSENT_KEY);
    } catch (_) {
      return null;
    }
  }

  function saveConsent(value) {
    try {
      localStorage.setItem(CONSENT_KEY, value);
    } catch (_) {
      /* no persistence */
    }
  }

  function aiReferrer() {
    if (!document.referrer) return null;
    try {
      return (
        AI_REFERRERS[new URL(document.referrer).hostname.toLowerCase()] || null
      );
    } catch (_) {
      return null;
    }
  }

  function trackReportDemo(event) {
    if (!loaded || currentConsent() !== 'granted') return;
    const link = event.target instanceof Element && event.target.closest('a[href]');
    if (!link) return;
    const path = new URL(link.href).pathname;
    const type = {
      '/sample-reports/ai-credit-report-sample.pdf': 'ai',
      '/sample-reports/JYSK_A_S_luottomuistio.pdf': 'ai',
      '/ai_credit_risk_report_demo.pdf': 'ai',
      '/credit_risk_report_demo.pdf': 'standard'
    }[path];
    if (type) window.gtag('event', 'report_demo_open', { report_type: type, site_section: 'marketing' });
  }
  document.addEventListener('click', trackReportDemo);
  document.addEventListener('auxclick', (event) => {
    if (event.button === 1) trackReportDemo(event);
  });

  function loadAnalytics() {
    if (loaded) return;
    loaded = true;

    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
    document.head.appendChild(script);

    window.gtag("js", new Date());
    window.gtag("config", MEASUREMENT_ID, {
      cookie_flags: "SameSite=None;Secure",
      send_page_view: true,
    });
    window.dispatchEvent(new Event("creditreports:analytics-ready"));

    const source = aiReferrer();
    if (source) {
      window.gtag("event", "ai_referral_session", {
        ai_referrer: source,
        traffic_source_group: "ai_assistant",
      });
    }
  }

  function consentBanner() {
    const danish = window.location.pathname.startsWith("/da/");
    const banner = document.createElement("aside");
    banner.className = "analytics-consent";
    banner.setAttribute(
      "aria-label",
      danish ? "Indstillinger for analyse" : "Analytics settings",
    );
    banner.innerHTML = `<p>${
      danish
        ? 'Vi bruger analyse-cookies til at måle, hvilke sider og søgninger der hjælper brugerne. <a href="/da/privacy-policy/">Læs mere</a>.'
        : 'We use analytics cookies to measure which pages and searches help users. <a href="/en/privacy-policy/">Learn more</a>.'
    }</p><div class="analytics-consent-actions"><button type="button" class="analytics-consent-reject">${danish ? "Afvis" : "Reject"}</button><button type="button" class="analytics-consent-accept">${danish ? "Accepter" : "Accept"}</button></div>`;

    banner
      .querySelector(".analytics-consent-reject")
      .addEventListener("click", () => {
        saveConsent("denied");
        banner.hidden = true;
      });
    banner
      .querySelector(".analytics-consent-accept")
      .addEventListener("click", () => {
        saveConsent("granted");
        banner.hidden = true;
        loadAnalytics();
      });
    document.body.appendChild(banner);
  }

  const consent = currentConsent();
  if (consent === "granted") loadAnalytics();
  else if (consent !== "denied") {
    if (document.readyState === "loading")
      document.addEventListener("DOMContentLoaded", consentBanner);
    else consentBanner();
  }
})();
