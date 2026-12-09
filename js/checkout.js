/* =====================================================
   CREDITREPORTS.DK — AI Credit Report checkout
   Confirmation modal + Stripe Checkout session creation for
   the on-site "buy AI Credit Report" search flow.
===================================================== */

(function () {
    'use strict';

    const REPORT_TYPE = 'dk_ai_credit_risk';
    const INDICATIVE_EUR_DKK = 7.4753; // ECB reference, 2026-10-13; checkout charges EUR.
    const locale = () => window.location.pathname.startsWith('/da/') ? 'da' : 'en';

    function init() {
        const overlay = document.getElementById('orderModalOverlay');
        const modal = document.getElementById('orderConfirmModal');
        const closeBtn = document.getElementById('orderConfirmClose');
        const submitBtn = document.getElementById('orderConfirmSubmit');
        const companyEl = document.getElementById('orderConfirmCompany');
        const priceEl = document.getElementById('orderConfirmPrice');
        const errorEl = document.getElementById('orderConfirmError');

        if (!overlay || !modal || !submitBtn) return;

        let current = null;
        let submitting = false;
        let priceReady = false;
        let currentQuote = null;
        let priceRequest = 0;
        let lastFocused = null;
        const defaultLabel = submitBtn.textContent;

        function hideError() {
            if (!errorEl) return;
            errorEl.hidden = true;
            errorEl.textContent = '';
        }

        function showError(message) {
            if (!errorEl) return;
            errorEl.textContent = message;
            errorEl.hidden = false;
        }

        function setSubmitting(isSubmitting) {
            submitting = isSubmitting;
            submitBtn.disabled = isSubmitting;
            submitBtn.textContent = isSubmitting
                ? (locale() === 'da' ? 'Behandler…' : 'Processing…')
                : defaultLabel;
        }

        function open(details) {
            current = details || {};
            if (companyEl) companyEl.textContent = (current.companyName || 'Selected company') +
                (current.businessId ? ' · CVR: ' + current.businessId : '');
            hideError();
            setSubmitting(false);
            priceReady = false;
            currentQuote = null;
            const request = ++priceRequest;
            submitBtn.disabled = true;
            if (priceEl) priceEl.textContent = locale() === 'da' ? 'Henter pris…' : 'Loading price…';
            fetch('/api/create-checkout?reportType=' + REPORT_TYPE, { cache: 'no-store' })
                .then((res) => {
                    if (!res.ok) throw new Error('Price unavailable');
                    return res.json();
                })
                .then((quote) => {
                    if (request !== priceRequest) return;
                    if (quote.reportType !== REPORT_TYPE || !Number.isInteger(quote.unitAmount) ||
                        quote.unitAmount <= 0 || quote.currency !== 'eur') throw new Error('Invalid price');
                    if (priceEl) {
                        const eur = quote.unitAmount / 100;
                        const price = new Intl.NumberFormat(locale(), {
                            style: 'currency', currency: quote.currency,
                        }).format(eur);
                        const dkk = Math.round(eur * INDICATIVE_EUR_DKK);
                        priceEl.textContent = price + (locale() === 'da'
                            ? ' · ca. ' + dkk + ' kr. (DKK)'
                            : ' · approx. DKK ' + dkk);
                    }
                    priceReady = true;
                    currentQuote = quote;
                    submitBtn.disabled = false;
                    window.CRAnalytics?.track?.('report_offer_open', offerParams(quote));
                })
                .catch(() => {
                    if (request !== priceRequest) return;
                    if (priceEl) priceEl.textContent = '—';
                    showError(locale() === 'da'
                        ? 'Prisen kunne ikke hentes. Luk vinduet og vælg virksomheden igen.'
                        : 'The price could not be loaded. Close this window and select the company again.');
                });
            lastFocused = document.activeElement;
            overlay.classList.add('open');
            modal.classList.add('open');
            overlay.setAttribute('aria-hidden', 'false');
            document.body.style.overflow = 'hidden';
            window.setTimeout(() => modal.focus(), 60);
        }

        function offerParams(quote) {
            const value = quote.unitAmount / 100;
            return {
                report_type: REPORT_TYPE,
                lang: locale(),
                currency: quote.currency.toUpperCase(),
                value,
                items: [{ item_id: REPORT_TYPE, item_name: REPORT_TYPE, price: value, quantity: 1 }],
            };
        }

        function close() {
            if (submitting) return;
            overlay.classList.remove('open');
            modal.classList.remove('open');
            overlay.setAttribute('aria-hidden', 'true');
            document.body.style.overflow = '';
            if (lastFocused instanceof HTMLElement) lastFocused.focus();
        }

        async function startCheckout() {
            if (submitting || !current || !priceReady) return;
            setSubmitting(true);
            hideError();

            const payload = {
                reportType: REPORT_TYPE,
                fid: current.fid || '',
                businessId: current.businessId || '',
                fiscalYear: current.fiscalYear || '',
                companyName: current.companyName || '',
                lang: locale(),
                reportLang: 'en',
                cancelPath: window.location.pathname,
                expectedPriceCents: currentQuote.unitAmount,
            };

            let analytics = null;
            try { analytics = await window.CRAnalytics?.purchaseContext?.(); } catch (_) {}
            if (analytics) payload.analytics = analytics;
            fetch('/api/create-checkout/', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify(payload),
            })
                .then((res) => {
                    if (res.status === 409) {
                        open(current);
                        showError(locale() === 'da'
                            ? 'Prisen er ændret. Bekræft den opdaterede pris for at fortsætte.'
                            : 'The price changed. Review and confirm the updated price to continue.');
                        return null;
                    }
                    if (!res.ok) throw new Error(`HTTP ${res.status}`);
                    return res.json();
                })
                .then((data) => {
                    if (!data) return;
                    if (!data || !data.url) throw new Error('No checkout URL returned');
                    const quote = Number.isInteger(data.unitAmount) && data.unitAmount > 0 && typeof data.currency === 'string'
                        ? { unitAmount: data.unitAmount, currency: data.currency.toLowerCase() }
                        : currentQuote;
                    const params = Object.assign({}, offerParams(quote), {
                        business_id: payload.businessId,
                        ...(typeof data.sessionId === 'string' && data.sessionId ? { checkout_id: data.sessionId } : {}),
                    });
                    window.CRAnalytics?.track?.('begin_checkout', params);
                    window.CRAnalytics?.track?.('ai_report_checkout_redirect', params);
                    window.location.href = data.url;
                })
                .catch((err) => {
                    console.error('create-checkout failed', err);
                    setSubmitting(false);
                    showError(locale() === 'da'
                        ? 'Betalingen kunne ikke startes. Prøv igen om et øjeblik.'
                        : 'Something went wrong starting the payment. Please try again in a moment.');
                });
        }

        overlay.addEventListener('click', close);
        if (closeBtn) closeBtn.addEventListener('click', close);
        submitBtn.addEventListener('click', startCheckout);

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && modal.classList.contains('open')) close();
        });

        // Returning via the back button from Stripe can restore the page from
        // bfcache with submitting still true — reset to a clean state.
        window.addEventListener('pageshow', (event) => {
            if (!event.persisted) return;
            setSubmitting(false);
        });

        window.CRCheckout = { open };
    }

    document.addEventListener('DOMContentLoaded', init);
})();
