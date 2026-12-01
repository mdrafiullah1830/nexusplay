const mailIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="m3.5 6 8.5 6.8L20.5 6"/></svg>';
const whatsappIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.3 11.7a8.3 8.3 0 0 1-12.1 7.4L3 20.4l1.4-5A8.3 8.3 0 1 1 20.3 11.7Z"/><path d="M8.3 8.4c.3-.5.6-.5.9-.5h.5l1 2.4c.1.3 0 .5-.2.8l-.7.8c.8 1.4 1.9 2.4 3.3 3l.7-.9c.2-.3.5-.4.8-.3l2.2 1c.3.1.4.4.3.7-.3 1.2-1.3 1.8-2.3 1.7-3.9-.3-7.4-3.9-7.5-7.1 0-.6.3-1.2 1-1.6Z"/></svg>';
const socialIcons = {
  Facebook: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.8 21v-8h2.7l.4-3.1h-3.1v-2c0-.9.3-1.5 1.6-1.5H17V3.6a22 22 0 0 0-2.4-.1c-2.5 0-4.2 1.5-4.2 4.3v2.1H7.6V13h2.8v8z"/></svg>',
  Instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.6" r="1" fill="currentColor" stroke="none"/></svg>',
  TikTok: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15 2h2.6c.2 2 1.5 3.6 3.4 4v2.8a8.3 8.3 0 0 1-6-2.1v8.8a6.3 6.3 0 1 1-6.3-6.3c.5 0 1 .1 1.5.2v2.9a3.5 3.5 0 1 0 2.1 3.2V2z"/></svg>',
  LinkedIn: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4.2 3a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4ZM2.8 8h2.9v13H2.8zm5 0h2.8v1.8h.1A3.9 3.9 0 0 1 14.2 7c3 0 4 1.9 4 4.7V21h-2.9v-8.1c0-1.9-.1-3.1-2-3.1-1.8 0-2.5 1.3-2.5 3V21H7.8z"/></svg>',
};

export function initFooter(): void {
  const root = document.getElementById("footer-root");
  if (!root) return;

  root.innerHTML = `
    <footer class="footer">
      <div class="footer__grid">
        <div>
          <a class="footer__brand" href="/" aria-label="CtrlZoneBD home"><img src="/ctrlzonebd-icon.svg" alt="" /><span>CTRL<strong>ZONEBD</strong></span></a>
          <p class="footer__tagline">Gaming controllers and accessories, delivered across Bangladesh. Honest prices, real after-sales support.</p>
          <div class="footer__connect" id="support" aria-label="Contact and social media">
            <div class="footer__contact">
              <a href="mailto:info@ctrlzonebd.com">${mailIcon}<span>info@ctrlzonebd.com</span></a>
              <a href="mailto:contact@ctrlzonebd.com">${mailIcon}<span>contact@ctrlzonebd.com</span></a>
              <a href="https://wa.me/8801782577251" target="_blank" rel="noopener noreferrer" aria-label="Open WhatsApp chat with CtrlZoneBD at +880 1782 577251">${whatsappIcon}<span>+880 1782 577251</span></a>
            </div>
            <div class="footer__social" aria-label="Social media">
              ${Object.entries(socialIcons).map(([name, icon]) => `<span class="footer__social-icon" role="img" aria-label="${name}" title="${name}">${icon}</span>`).join("")}
            </div>
          </div>
        </div>
        <div>
          <div class="footer__col-title">Shop</div>
          <a class="footer__item" href="/shop.html?category=controllers">Controllers</a>
          <a class="footer__item" href="/shop.html?category=keyboards">Keyboards</a>
          <a class="footer__item" href="/shop.html?category=mice">Mice</a>
          <a class="footer__item" href="/shop.html?category=other">Other Items</a>
        </div>
        <div>
          <div class="footer__col-title">Company</div>
          <a class="footer__item" href="/">About Us</a>
          <a class="footer__item" href="/track.html">Track Your Order</a>
          <a class="footer__item" href="#support">Contact Us</a>
        </div>
        <div>
          <div class="footer__col-title">Support</div>
          <a class="footer__item" href="/track.html">Order Tracking</a>
          <a class="footer__item" href="/privacy.html">Privacy Policy</a>
          <a class="footer__item" href="/data-deletion.html">Data Deletion</a>
        </div>
      </div>
      <div class="footer__bottom"><span>© 2026 CtrlZoneBD. All rights reserved.</span></div>
    </footer>`;
}
