/* =============================================================
   Aihem Geswila — Portfolio
   Vanilla JS, no libraries. Handles:
   1. Nav (scrolled state, mobile menu, smooth scroll)
   2. Active-link spy (IntersectionObserver)
   3. Scroll reveal: .reveal / .fade-up / .scale-in -> .active
   4. Particle background (canvas, rAF)
   5. Cursor glow (rAF-throttled)
   6. 3D tilt on project cards
   7. Live terminal loop in the hero console
   8. Footer year
   9. EN/DE language switch
   ============================================================= */

(() => {
  'use strict';

  /* ---------- Tiny helpers ---------- */
  const $  = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const reduce  = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouch = matchMedia('(hover: none)').matches;

  /* ============================================================
     1. NAV — scrolled state, mobile menu, smooth in-page scroll
     ============================================================ */
  const nav      = $('#nav');
  const navLinks = $('#navLinks');
  const burger   = $('#navBurger');
  const linkEls  = $$('.nav__link');

  const NAV_OFFSET = 72; // fixed navbar height, used to offset anchors

  const syncNav = () => {
    if (window.scrollY > 20) nav.classList.add('is-scrolled');
    else nav.classList.remove('is-scrolled');
  };
  window.addEventListener('scroll', syncNav, { passive: true });
  syncNav();

  burger.addEventListener('click', () => {
    const open = navLinks.classList.toggle('is-open');
    burger.classList.toggle('is-open', open);
    burger.setAttribute('aria-expanded', String(open));
  });

  // Close mobile menu after choosing a link.
  linkEls.forEach(link => link.addEventListener('click', () => {
    navLinks.classList.remove('is-open');
    burger.classList.remove('is-open');
    burger.setAttribute('aria-expanded', 'false');
  }));

  // Smooth scroll with navbar offset for every in-page anchor.
  $$('a[href^="#"]').forEach(a => {
    a.addEventListener('click', e => {
      const id = a.getAttribute('href');
      if (!id || id === '#') return;
      const target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      const y = target.getBoundingClientRect().top + window.scrollY - NAV_OFFSET;
      window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
    });
  });

  /* ============================================================
     2. Active nav link — highlight the section currently in view
     ============================================================ */
  const sections = $$('main section[id]');
  const linkById = new Map(linkEls.map(l => [l.getAttribute('href').slice(1), l]));

  if ('IntersectionObserver' in window) {
    const spy = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const link = linkById.get(entry.target.id);
        if (!link) return;
        linkEls.forEach(l => l.classList.remove('is-active'));
        link.classList.add('is-active');
      });
    }, { rootMargin: '-42% 0px -50% 0px', threshold: 0 });
    sections.forEach(s => spy.observe(s));
  }

  /* ============================================================
     3. SCROLL REVEAL
     Watches every .reveal / .fade-up / .scale-in element and adds
     .active when it enters the viewport.
     Choreography:
     - Text (.reveal) activates immediately; .reveal-delay-1/2/3
       in CSS stagger heading -> paragraph -> CTA.
     - Cards (.fade-up / .scale-in) are staggered here in JS by
       their index within the intersection batch, so they appear
       one by one no matter how the grid wraps — and they carry no
       transition-delay, so hover effects stay instant.
     Fires once per element (unobserve after activation).
     Runs under prefers-reduced-motion too: the CSS switches the
     reveals to opacity-only fades there (no movement), so the
     observer still drives them.
     ============================================================ */
  const animatedEls = $$('.reveal, .fade-up, .scale-in');

  // Pre-set --level (target width) for skill progress bars.
  $$('.skill').forEach(el => {
    const lvl = parseInt(el.dataset.level, 10);
    if (!isNaN(lvl)) el.style.setProperty('--level', lvl + '%');
  });

  if ('IntersectionObserver' in window) {
    const CARD_STAGGER = 90;   // ms between cards in the same batch
    const TEXT_LEAD    = 180;  // cards wait for text when they co-enter
    const MAX_DELAY    = 700;  // cap so late cards never feel sluggish

    const revealer = new IntersectionObserver((entries, obs) => {
      const visible = entries.filter(e => e.isIntersecting);
      if (!visible.length) return;

      // If the batch contains text, give the heading/paragraph a head
      // start so the reading order matches the animation order.
      const hasText = visible.some(e => e.target.classList.contains('reveal'));
      let cardIdx = 0;

      visible.forEach(entry => {
        const el = entry.target;
        obs.unobserve(el); // animate once, then stop watching

        if (el.classList.contains('reveal')) {
          // Text: CSS .reveal-delay-* handles its stagger.
          el.classList.add('active');
        } else {
          // Cards: one-by-one via incremental JS delay.
          const delay = Math.min((hasText ? TEXT_LEAD : 0) + cardIdx * CARD_STAGGER, MAX_DELAY);
          cardIdx++;
          setTimeout(() => el.classList.add('active'), delay);
        }
      });
    }, {
      threshold: 0.12,               // ~12% of the element visible
      rootMargin: '0px 0px -50px 0px' // start slightly before fully in view
    });
    animatedEls.forEach(el => revealer.observe(el));
  } else {
    // No IntersectionObserver support: show everything immediately.
    animatedEls.forEach(el => el.classList.add('active'));
  }

  /* ============================================================
     4. Particle background — light "network graph".
     Density scales with viewport area; pauses when tab is hidden.
     ============================================================ */
  const canvas = $('#particles');
  const cctx   = canvas ? canvas.getContext('2d') : null;

  // Skip the particle loop on touch devices — phones don't need a
  // permanent rAF loop, and CSS hides the canvas there anyway.
  if (canvas && cctx && !reduce && !isTouch) {
    let W = 0, H = 0, dpr = 1, particles = [], rafId = null;
    const LINK_DIST = 130;

    const rand = (a, b) => Math.random() * (b - a) + a;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      canvas.width  = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      cctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const target = Math.round((W * H) / 24000);
      const count  = Math.min(80, Math.max(20, target));
      particles = Array.from({ length: count }, () => ({
        x:  rand(0, W),
        y:  rand(0, H),
        vx: rand(-0.22, 0.22),
        vy: rand(-0.22, 0.22),
        r:  rand(0.5, 1.5),
      }));
    };

    const step = () => {
      cctx.clearRect(0, 0, W, H);

      // Dots
      for (const p of particles) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > W) p.vx *= -1;
        if (p.y < 0 || p.y > H) p.vy *= -1;

        cctx.beginPath();
        cctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        cctx.fillStyle = 'rgba(125, 250, 255, 0.55)';
        cctx.fill();
      }

      // Connecting lines between nearby dots
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const a = particles[i], b = particles[j];
          const dx = a.x - b.x, dy = a.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < LINK_DIST * LINK_DIST) {
            const alpha = 0.14 * (1 - Math.sqrt(d2) / LINK_DIST);
            cctx.strokeStyle = `rgba(120, 180, 255, ${alpha})`;
            cctx.lineWidth = 1;
            cctx.beginPath();
            cctx.moveTo(a.x, a.y);
            cctx.lineTo(b.x, b.y);
            cctx.stroke();
          }
        }
      }
      rafId = requestAnimationFrame(step);
    };

    resize();
    step();

    let rTimer;
    window.addEventListener('resize', () => {
      clearTimeout(rTimer);
      rTimer = setTimeout(() => {
        cancelAnimationFrame(rafId);
        resize();
        step();
      }, 150);
    });

    // Pause the loop when the tab is hidden (saves CPU/battery).
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) cancelAnimationFrame(rafId);
      else step();
    });
  }

  /* ============================================================
     5. Cursor glow — desktop only, throttled to one paint/frame
     ============================================================ */
  const glow = $('#cursorGlow');
  if (glow && !isTouch && !reduce) {
    let tx = 0, ty = 0, pending = false;

    const paint = () => {
      glow.style.transform = `translate(${tx}px, ${ty}px) translate(-50%, -50%)`;
      pending = false;
    };

    window.addEventListener('mousemove', (e) => {
      tx = e.clientX;
      ty = e.clientY;
      if (!glow.classList.contains('is-on')) glow.classList.add('is-on');
      if (!pending) {
        pending = true;
        requestAnimationFrame(paint);
      }
    }, { passive: true });

    window.addEventListener('mouseleave', () => glow.classList.remove('is-on'));
  }

  /* ============================================================
     6. 3D tilt on project cards + mouse-following spotlight.
     Desktop only; max ±6° so it stays subtle.
     ============================================================ */
  const tiltCards = $$('.tilt');
  if (!isTouch && !reduce) {
    tiltCards.forEach(card => {
      let rect = null;

      const onEnter = () => { rect = card.getBoundingClientRect(); };
      const onMove = (e) => {
        if (!rect) rect = card.getBoundingClientRect();
        const x  = e.clientX - rect.left;
        const y  = e.clientY - rect.top;
        const cx = rect.width / 2;
        const cy = rect.height / 2;
        const rotY = ((x - cx) / cx) * 6;
        const rotX = -((y - cy) / cy) * 6;

        card.style.transform = `perspective(900px) rotateX(${rotX}deg) rotateY(${rotY}deg) translateY(-4px)`;
        card.style.setProperty('--mx', (x / rect.width) * 100 + '%');
        card.style.setProperty('--my', (y / rect.height) * 100 + '%');
      };
      const onLeave = () => {
        rect = null;
        card.style.transform = '';
      };

      card.addEventListener('mouseenter', onEnter);
      card.addEventListener('mousemove',  onMove);
      card.addEventListener('mouseleave', onLeave);
    });
  }

  /* ============================================================
     7. Terminal loop — types new SOC-style lines into the hero
     console forever. setTimeout-based (no idle rAF spinning).
     ============================================================ */
  const term = $('#term');
  if (term && !reduce) {
    const lines = [
      { text: 'tail -f /var/log/auth.log',                         type: 'cmd' },
      { text: 'sshd · new session · user=aihem · ip=10.0.0.4',     type: 'ok'  },
      { text: 'suricata --rule-check ./rules/detection.rules',     type: 'cmd' },
      { text: 'rules loaded: 1,204 · errors: 0',                   type: 'ok'  },
      { text: 'query splunk index=sec sourcetype=sysmon',          type: 'cmd' },
      { text: 'process create · powershell.exe · flag=obfuscated', type: 'warn'},
      { text: 'auto-response · isolate host-12 · queued',          type: 'ok'  },
      { text: 'python triage.py --model soc-lite',                 type: 'cmd' },
      { text: 'noise ↓ 63% · analyst hours ↓ 41%',                 type: 'ok'  },
      { text: 'yara -r ./rules/malware.yar ./samples',             type: 'cmd' },
      { text: 'match: Keylogger.Generic · confidence 0.94',        type: 'warn'},
      { text: 'zeek -r capture.pcap',                              type: 'cmd' },
      { text: 'flows: 12,940 · anomalies: 3',                      type: 'ok'  },
    ];

    let idx = 0;
    const MAX_LINES = 6; // keeps panel height visually stable

    // Escape any injected text before writing HTML.
    const escapeHtml = (s) => String(s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);

    const render = (item) => {
      const el = document.createElement('div');
      if (item.type === 'cmd') {
        el.className = 'term__line';
        el.innerHTML = `<span class="term__prompt">$</span> <span>${escapeHtml(item.text)}</span>`;
      } else if (item.type === 'warn') {
        el.className = 'term__line term__line--warn';
        el.innerHTML = `<span class="term__tag term__tag--warn">ALERT</span> ${escapeHtml(item.text)}`;
      } else {
        el.className = 'term__line term__line--ok';
        el.innerHTML = `<span class="term__tag term__tag--ok">OK</span> ${escapeHtml(item.text)}`;
      }
      return el;
    };

    const push = () => {
      // Remove the cursor row, append the next line, trim, re-add cursor.
      const cursorLine = term.querySelector('.term__line--cursor');
      if (cursorLine) cursorLine.remove();

      term.appendChild(render(lines[idx % lines.length]));
      idx++;

      let all = term.querySelectorAll('.term__line');
      while (all.length > MAX_LINES) {
        all[0].remove();
        all = term.querySelectorAll('.term__line');
      }

      const cur = document.createElement('div');
      cur.className = 'term__line term__line--cursor';
      cur.innerHTML = `<span class="term__prompt">$</span> <span class="term__cursor"></span>`;
      term.appendChild(cur);

      // Random variance so the feed feels live, not metronomic.
      setTimeout(push, 1800 + Math.random() * 1600);
    };

    // Start after the hero entrance animation settles.
    setTimeout(() => {
      term.innerHTML = '';
      push();
    }, 1400);
  }

  /* ============================================================
     8. Footer year
     ============================================================ */
  const yearEl = $('#year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* ============================================================
     9. i18n — English / German
     Every translatable node carries data-i18n="section.key".
     Only keys in HTML_KEYS may inject HTML; the rest use textContent.
     ============================================================ */
  const translations = {
    en: {
      'nav.home': 'Home',
      'nav.about': 'About',
      'nav.skills': 'Skills',
      'nav.projects': 'Projects',
      'nav.certificates': 'Certificates',
      'nav.contact': 'Contact',
      'nav.cta': 'Get in touch',

      'hero.status':   'Available for internships, cybersecurity projects & collaborations',
      'hero.line1':    'Building secure and compliant digital systems',
      'hero.line2':    'that protect businesses before risks become breaches.',
      'hero.position': 'SOFTWARE ENGINEERING — CYBERSECURITY & GRC',
      'hero.sub':      "I'm <strong>Aihem Abdulhakim Geswila</strong>, a Software Engineering student based in Berlin focused on cybersecurity, SOC monitoring, GRC compliance, SIEM, malware detection, secure systems, and AI compliance. I build practical security labs and software projects that help identify risks early, strengthen defenses, and connect technical learning with real-world protection.",
      'hero.cta1': 'View My Projects',
      'hero.cta2': 'Connect With Me',
      'hero.mini.location':    'Location',
      'hero.mini.locationVal': 'Berlin, Germany',
      'hero.mini.focus':       'Focus',
      'hero.mini.focusVal':    'Software Engineering, Cybersecurity & GRC Compliance',
      'hero.mini.study':       'Studying',
      'hero.mini.studyVal':    'GISMA University of Applied Sciences',
      'hero.mini.building':    'Building',
      'hero.mini.buildingVal': 'Security Labs & AI Security Projects',
      'hero.chip.threat':   'Threat Detection',
      'hero.panel.events':  'events / hour',
      'hero.panel.threats': 'Threat map',

      'about.eyebrow': '01 — About Me',
      'about.title':   'Engineering with a security mindset.',
      'about.sub':     "Where I come from, what I'm building, and where I'm headed.",
      'about.p1': 'I am a Software Engineering student at GISMA University of Applied Sciences in Berlin, focused on cybersecurity, secure software, and SOC operations. My work combines practical labs, threat detection concepts, SIEM monitoring, Linux, Python, networking, AI security, and GRC compliance.',
      'about.p2': 'I am building a portfolio that demonstrates hands-on learning, technical discipline, and a clear path toward becoming a SOC Analyst or Security Engineer.',
      'about.location':    'Location',
      'about.locationVal': 'Berlin, Germany',
      'about.focusLbl':    'Focus',
      'about.focusVal':    'Software Engineering, Cybersecurity & GRC Compliance',
      'about.studyLbl':    'Studying',

      'skills.eyebrow': '02 — Technical Skills',
      'skills.title':   'Tools of the trade.',
      'skills.sub':     "Where I'm strong today, and what I'm actively deepening.",
      'skills.advanced':     'Advanced',
      'skills.intermediate': 'Intermediate',
      'skills.cyber': 'Cybersecurity',
      'skills.ir':    'Incident Response',
      'skills.soc':   'SOC Analysis',

      'projects.eyebrow': '03 — Featured Projects',
      'projects.title':   'Selected work.',
      'projects.sub':     'Hands-on labs and small tools. Each one taught me something concrete.',
      'projects.status.completed': 'Completed',
      'projects.status.progress':  'In Progress',
      'projects.badge.featured':   'Featured',
      'projects.veylan.title': 'Veylan AI Compliance',
      'projects.veylan.desc':  'An AI-powered compliance platform concept designed to help startups and businesses streamline governance, risk, security, and compliance workflows. It focuses on AI compliance, security readiness, trust, and operational visibility.',
      'projects.p1.title': 'SIEM Monitoring Lab',
      'projects.p1.desc':  'End-to-end lab ingesting host and network logs into a SIEM, writing detection rules for common attacker behaviour, and triaging alerts like a Tier-1 SOC analyst.',
      'projects.p2.title': 'Keylogger & Malware Detection Lab',
      'projects.p2.desc':  'A controlled sandbox to study a Python keylogger and other simple malware samples, then writing detections based on process behaviour, file writes and outbound traffic.',
      'projects.p3.title': 'AI Malware Detection & SOC Monitoring',
      'projects.p3.desc':  'Applying classical ML and modern models to malware classification and alert triage — reducing noise for analysts and prototyping AI-assisted SOC workflows.',
      'projects.p4.title': 'Personal Portfolio Website',
      'projects.p4.desc':  'This site — hand-written in HTML, CSS and vanilla JavaScript. Glass panels, 3D console visual, staggered reveals, responsive layout and bilingual EN/DE support.',

      'certs.eyebrow': '04 — Certifications',
      'certs.title':   'Continuous learning.',
      'certs.sub':     "Structured programmes I've completed or am actively working through.",
      'certs.status.completed': 'Completed',
      'certs.status.progress':  'In Progress',

      'contact.eyebrow': '05 — Contact',
      'contact.title':   "Let's build something secure.",
      'contact.lead':    "Open to internships, cybersecurity projects, software engineering opportunities, and GRC collaborations. If you're building something that needs to be secure and compliant, let's connect.",
      'contact.email':   'Email',
      'contact.cta':     'Email Me',
      'contact.linkedinBtn': 'Connect on LinkedIn',
      'contact.githubBtn':   'View GitHub',

      'footer.built':  'Built in Berlin with HTML, CSS & JS',
      'footer.status': 'System online',

      'modal.title':       'Send me a message',
      'modal.sub':         "Fill in your details and I'll get back to you as soon as possible.",
      'modal.first':       'First Name',
      'modal.last':        'Last Name',
      'modal.email':       'Email Address',
      'modal.message':     'Message',
      'modal.submit':      'Send Message',
      'modal.sending':     'Sending...',
      'modal.errRequired': 'Please fill in all fields before sending.',
      'modal.errEmail':    'Please enter a valid email address.',
      'modal.errSend':     'Something went wrong. Please try again or contact me directly at Geswilaaihem@gmail.com',
      'modal.success':     'Message sent successfully. Thank you for reaching out.',
    },

    de: {
      'nav.home': 'Start',
      'nav.about': 'Über mich',
      'nav.skills': 'Skills',
      'nav.projects': 'Projekte',
      'nav.certificates': 'Zertifikate',
      'nav.contact': 'Kontakt',
      'nav.cta': 'Kontakt aufnehmen',

      'hero.status':   'Offen für Praktika, Cybersecurity-Projekte & Zusammenarbeit',
      'hero.line1':    'Sichere und konforme digitale Systeme,',
      'hero.line2':    'die Unternehmen schützen, bevor aus Risiken Vorfälle werden.',
      'hero.position': 'SOFTWARE ENGINEERING — CYBERSECURITY & GRC',
      'hero.sub':      'Ich bin <strong>Aihem Abdulhakim Geswila</strong>, Software-Engineering-Student in Berlin mit Fokus auf Cybersecurity, SOC-Monitoring, GRC-Compliance, SIEM, Malware-Erkennung, sichere Systeme und KI-Compliance. Ich baue praxisnahe Security-Labs und Softwareprojekte, die Risiken früh erkennen, die Verteidigung stärken und technisches Lernen mit realem Schutz verbinden.',
      'hero.cta1': 'Meine Projekte ansehen',
      'hero.cta2': 'Kontakt aufnehmen',
      'hero.mini.location':    'Standort',
      'hero.mini.locationVal': 'Berlin, Deutschland',
      'hero.mini.focus':       'Fokus',
      'hero.mini.focusVal':    'Software Engineering, Cybersecurity & GRC-Compliance',
      'hero.mini.study':       'Studium',
      'hero.mini.studyVal':    'GISMA University of Applied Sciences',
      'hero.mini.building':    'Ich baue',
      'hero.mini.buildingVal': 'Security-Labs & KI-Security-Projekte',
      'hero.chip.threat':   'Threat Detection',
      'hero.panel.events':  'Events / Stunde',
      'hero.panel.threats': 'Threat Map',

      'about.eyebrow': '01 — Über mich',
      'about.title':   'Engineering mit Security-Mindset.',
      'about.sub':     'Woher ich komme, was ich baue und wohin ich will.',
      'about.p1': 'Ich studiere Software Engineering an der GISMA University of Applied Sciences in Berlin — mit Fokus auf Cybersecurity, sichere Software und SOC-Operations. Meine Arbeit verbindet praktische Labs, Threat-Detection-Konzepte, SIEM-Monitoring, Linux, Python, Netzwerke, KI-Sicherheit und GRC-Compliance.',
      'about.p2': 'Ich baue ein Portfolio auf, das praktisches Lernen, technische Disziplin und einen klaren Weg zum SOC-Analysten oder Security Engineer zeigt.',
      'about.location':    'Standort',
      'about.locationVal': 'Berlin, Deutschland',
      'about.focusLbl':    'Fokus',
      'about.focusVal':    'Software Engineering, Cybersecurity & GRC-Compliance',
      'about.studyLbl':    'Studium',

      'skills.eyebrow': '02 — Technische Skills',
      'skills.title':   'Werkzeugkasten.',
      'skills.sub':     'Wo ich heute stark bin — und was ich gerade vertiefe.',
      'skills.advanced':     'Fortgeschritten',
      'skills.intermediate': 'Mittelstufe',
      'skills.cyber': 'Cybersecurity',
      'skills.ir':    'Incident Response',
      'skills.soc':   'SOC-Analyse',

      'projects.eyebrow': '03 — Ausgewählte Projekte',
      'projects.title':   'Ausgewählte Arbeiten.',
      'projects.sub':     'Praktische Labs und kleine Tools. Jedes davon hat mir etwas Konkretes beigebracht.',
      'projects.status.completed': 'Abgeschlossen',
      'projects.status.progress':  'In Arbeit',
      'projects.badge.featured':   'Featured',
      'projects.veylan.title': 'Veylan AI Compliance',
      'projects.veylan.desc':  'Ein KI-gestütztes Compliance-Plattform-Konzept, das Startups und Unternehmen hilft, Governance-, Risk-, Security- und Compliance-Workflows zu optimieren. Im Fokus: KI-Compliance, Security-Readiness, Vertrauen und operative Transparenz.',
      'projects.p1.title': 'SIEM-Monitoring-Lab',
      'projects.p1.desc':  'End-to-End-Lab: Host- und Netzwerklogs in ein SIEM einspeisen, Erkennungsregeln für typisches Angreiferverhalten schreiben und Alarme wie ein Tier-1-SOC-Analyst triagieren.',
      'projects.p2.title': 'Keylogger- & Malware-Erkennungs-Lab',
      'projects.p2.desc':  'Kontrollierte Sandbox zum Studium eines Python-Keyloggers und weiterer einfacher Malware-Samples — anschließend Erkennungen basierend auf Prozessverhalten, Dateizugriffen und ausgehendem Traffic.',
      'projects.p3.title': 'KI-Malware-Erkennung & SOC-Monitoring',
      'projects.p3.desc':  'Klassisches ML und moderne Modelle für Malware-Klassifikation und Alarm-Triage — weniger Rauschen für Analyst:innen und Prototypen für KI-gestützte SOC-Workflows.',
      'projects.p4.title': 'Persönliche Portfolio-Website',
      'projects.p4.desc':  'Diese Seite — von Hand geschrieben in HTML, CSS und Vanilla-JavaScript. Glass-Panels, 3D-Console-Visual, gestaffelte Reveals, responsives Layout und zweisprachige EN/DE-Unterstützung.',

      'certs.eyebrow': '04 — Zertifikate',
      'certs.title':   'Kontinuierliches Lernen.',
      'certs.sub':     'Strukturierte Programme, die ich abgeschlossen habe oder gerade absolviere.',
      'certs.status.completed': 'Abgeschlossen',
      'certs.status.progress':  'In Arbeit',

      'contact.eyebrow': '05 — Kontakt',
      'contact.title':   'Lass uns etwas Sicheres bauen.',
      'contact.lead':    'Offen für Praktika, Cybersecurity-Projekte, Software-Engineering-Chancen und GRC-Kooperationen. Wenn du etwas baust, das sicher und konform sein muss, lass uns vernetzen.',
      'contact.email':   'E-Mail',
      'contact.cta':     'E-Mail schreiben',
      'contact.linkedinBtn': 'Auf LinkedIn vernetzen',
      'contact.githubBtn':   'GitHub ansehen',

      'footer.built':  'Gebaut in Berlin mit HTML, CSS & JS',
      'footer.status': 'System online',

      'modal.title':       'Schreib mir eine Nachricht',
      'modal.sub':         'Fülle die Felder aus — ich melde mich so schnell wie möglich zurück.',
      'modal.first':       'Vorname',
      'modal.last':        'Nachname',
      'modal.email':       'E-Mail-Adresse',
      'modal.message':     'Nachricht',
      'modal.submit':      'Nachricht senden',
      'modal.sending':     'Wird gesendet...',
      'modal.errRequired': 'Bitte fülle alle Felder aus, bevor du sendest.',
      'modal.errEmail':    'Bitte gib eine gültige E-Mail-Adresse ein.',
      'modal.errSend':     'Etwas ist schiefgelaufen. Bitte versuche es erneut oder schreib mir direkt an Geswilaaihem@gmail.com',
      'modal.success':     'Nachricht erfolgreich gesendet. Danke, dass du dich gemeldet hast.',
    },
  };

  // Keys allowed to contain HTML (everything else is set as plain text).
  const HTML_KEYS = new Set(['hero.sub']);

  const applyLang = (lang) => {
    const dict = translations[lang];
    if (!dict) return;
    document.documentElement.setAttribute('lang', lang);

    $$('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      const val = dict[key];
      if (val == null) return;
      if (HTML_KEYS.has(key)) el.innerHTML = val;
      else                    el.textContent = val;
    });

    $$('.lang__item').forEach(item => {
      item.classList.toggle('is-active', item.dataset.lang === lang);
    });

    try { localStorage.setItem('lang', lang); } catch { /* private mode etc. */ }
  };

  // Initial language: saved preference > browser language > English.
  let initial = 'en';
  try {
    const saved = localStorage.getItem('lang');
    if (saved && translations[saved]) initial = saved;
    else if ((navigator.language || '').toLowerCase().startsWith('de')) initial = 'de';
  } catch { /* ignore */ }
  applyLang(initial);

  const langSwitch = $('#langSwitch');
  if (langSwitch) {
    langSwitch.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('lang') || 'en';
      applyLang(current === 'en' ? 'de' : 'en');
    });
  }

  /* ============================================================
     10. CONTACT MODAL
     "Email Me" opens a form. On valid submit the message is sent
     directly via Formspree (fetch POST) — the visitor's mail app
     never opens, and no credentials live in this code.
     The endpoint is read from the form's action attribute in
     index.html — replace YOUR_FORM_ID there with your real
     Formspree form ID (https://formspree.io, free tier is fine).
     ============================================================ */
  const overlay  = $('#contactModal');
  const form     = $('#contactForm');
  const openBtn  = $('#emailMeBtn');
  const closeBtn = $('#modalClose');

  // Translation helper for strings generated at runtime (errors etc.)
  const t = (key) => {
    const lang = document.documentElement.getAttribute('lang') || 'en';
    return (translations[lang] && translations[lang][key]) || translations.en[key] || key;
  };

  if (overlay && form && openBtn && closeBtn) {
    const errEl = $('#formError');
    const okEl  = $('#formSuccess');
    let lastFocus = null; // element to restore focus to after closing

    const openModal = () => {
      lastFocus = document.activeElement;
      overlay.classList.add('active');
      document.body.classList.add('modal-open');   // lock page scroll
      setTimeout(() => $('#fName').focus(), 80);   // focus after fade-in starts
    };

    const closeModal = () => {
      overlay.classList.remove('active');
      document.body.classList.remove('modal-open');
      errEl.hidden = true;
      okEl.hidden  = true;
      if (lastFocus) lastFocus.focus();
    };

    openBtn.addEventListener('click', openModal);
    closeBtn.addEventListener('click', closeModal);
    // Click on the dark backdrop (not the panel) closes the modal
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && overlay.classList.contains('active')) closeModal();
    });

    const submitBtn   = form.querySelector('button[type="submit"]');
    const submitLabel = submitBtn.querySelector('span');
    let sending = false; // guards against double-submits while in flight

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (sending) return;

      const first = $('#fName').value.trim();
      const last  = $('#lName').value.trim();
      const email = $('#fEmail').value.trim();
      const msg   = $('#fMsg').value.trim();

      okEl.hidden = true;

      // 1) All fields required
      if (!first || !last || !email || !msg) {
        errEl.textContent = t('modal.errRequired');
        errEl.hidden = false;
        return;
      }
      // 2) Email format: something@something.tld
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errEl.textContent = t('modal.errEmail');
        errEl.hidden = false;
        return;
      }
      errEl.hidden = true;

      // Subject line — used by both the AJAX path and the native fallback
      $('#fSubject').value = `Portfolio Contact Request from ${first} ${last}`;

      // Sending state: disable the button and swap its label
      sending = true;
      submitBtn.disabled = true;
      submitLabel.textContent = t('modal.sending');

      try {
        // FormData + Accept header = a "simple" CORS request (no JSON
        // preflight) — the most compatible way to reach Formspree.
        // form.action holds the endpoint (set in index.html).
        const res = await fetch(form.action, {
          method: 'POST',
          headers: { 'Accept': 'application/json' },
          body: new FormData(form),
        });

        if (res.ok) {
          okEl.textContent = t('modal.success');
          okEl.hidden = false;
          form.reset();
        } else {
          // Formspree rejected the submission (spam filter, quota, …).
          // Show its own error message when it provides one.
          let detail = '';
          try {
            const data = await res.json();
            if (data && data.errors) {
              detail = ' (' + data.errors.map(er => er.message).join(', ') + ')';
            }
          } catch { /* no JSON body */ }
          errEl.textContent = t('modal.errSend') + detail;
          errEl.hidden = false;
        }
      } catch (err) {
        // fetch itself was blocked — usually an ad-blocker, antivirus web
        // shield, or a network hiccup. Fall back to a plain (non-JS) form
        // POST: a top-level navigation that blockers don't intercept.
        // The visitor lands on Formspree's "Thanks" page and the message
        // is still delivered.
        console.error('Contact form: AJAX blocked, using native fallback.', err);
        form.submit();
        return;
      } finally {
        sending = false;
        submitBtn.disabled = false;
        submitLabel.textContent = t('modal.submit');
      }
    });
  }
})();
