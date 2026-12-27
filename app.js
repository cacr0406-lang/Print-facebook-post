(() => {
  'use strict';

  const ALLOWED_FB_HOSTS = new Set([
    'facebook.com',
    'www.facebook.com',
    'm.facebook.com',
    'web.facebook.com',
    'mbasic.facebook.com',
    'fb.watch',
    'www.fb.watch',
    'fb.com',
    'www.fb.com',
  ]);

  const ALLOWED_EMBED_HOSTS = new Set([
    'www.facebook.com',
    'web.facebook.com',
    'facebook.com',
  ]);

  const state = {
    mode: 'url', // 'url' | 'manual' | 'embed'
    activePreview: 'empty', // 'empty' | 'embed' | 'manual'
    currentUrl: '',
    embedSrc: '',
    embedHeight: 620,
    avatarDataUrl: '',
    images: [], // Array<{ id: string, dataUrl: string, name: string }>
    manual: {
      author: '',
      handle: '',
      date: '',
      url: '',
      text: '',
      likes: '',
      comments: '',
      shares: '',
    },
    options: {
      paperSize: 'letter',
      sheetStyle: 'card',
      docTitle: '',
      showUrl: true,
      showTimestamp: true,
      showMetrics: true,
    },
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  const els = {
    tabs: Array.from(document.querySelectorAll('.tab')),
    panels: {
      url: $('panel-url'),
      manual: $('panel-manual'),
      embed: $('panel-embed'),
    },
    // Header buttons
    btnSample: $('btn-sample'),
    btnEmptySample: $('btn-empty-sample'),
    btnClear: $('btn-clear'),
    // URL mode
    formUrl: $('form-url'),
    fbUrlInput: $('fb-url-input'),
    btnLoadUrl: $('btn-load-url'),
    urlStatus: $('url-status'),
    urlActionsExtra: $('url-actions-extra'),
    btnCopyUrlToManual: $('btn-copy-url-to-manual'),
    // Manual mode
    authorName: $('author-name'),
    authorHandle: $('author-handle'),
    postDate: $('post-date'),
    manualUrl: $('manual-url'),
    postText: $('post-text'),
    avatarInput: $('avatar-input'),
    avatarFilename: $('avatar-filename'),
    btnRemoveAvatar: $('btn-remove-avatar'),
    dropZone: $('drop-zone'),
    imagesInput: $('images-input'),
    imageThumbs: $('image-thumbs'),
    metricLikes: $('metric-likes'),
    metricComments: $('metric-comments'),
    metricShares: $('metric-shares'),
    // Embed mode
    formEmbed: $('form-embed'),
    embedCodeInput: $('embed-code-input'),
    embedStatus: $('embed-status'),
    // Print options
    paperSize: $('paper-size'),
    sheetStyle: $('sheet-style'),
    docTitleInput: $('doc-title-input'),
    optShowUrl: $('opt-show-url'),
    optShowTimestamp: $('opt-show-timestamp'),
    optShowMetrics: $('opt-show-metrics'),
    btnPrint: $('btn-print'),
    // Preview
    previewLabel: $('preview-label'),
    previewModeBadge: $('preview-mode-badge'),
    printSheet: $('print-sheet'),
    sheetDocHeader: $('sheet-doc-header'),
    sheetDocTitle: $('sheet-doc-title'),
    sheetEmpty: $('sheet-empty'),
    sheetEmbedView: $('sheet-embed-view'),
    embedMount: $('embed-mount'),
    sheetManualView: $('sheet-manual-view'),
    previewAvatar: $('preview-avatar'),
    previewAuthor: $('preview-author'),
    previewHandle: $('preview-handle'),
    previewSubmetaSep: $('preview-submeta-sep'),
    previewDate: $('preview-date'),
    previewText: $('preview-text'),
    previewImages: $('preview-images'),
    previewMetrics: $('preview-metrics'),
    previewLikes: $('preview-likes'),
    previewComments: $('preview-comments'),
    previewShares: $('preview-shares'),
    sheetFooter: $('sheet-footer'),
    footerUrlRow: $('footer-url-row'),
    footerUrlLink: $('footer-url-link'),
    footerTimeRow: $('footer-time-row'),
    footerTimestamp: $('footer-timestamp'),
  };

  // Inject dynamic @page style so PDF paper size matches user selection
  const dynamicPageStyle = document.createElement('style');
  document.head.appendChild(dynamicPageStyle);

  function updatePrintPageRule() {
    const size = state.options.paperSize === 'a4' ? 'A4 portrait' : 'letter portrait';
    dynamicPageStyle.textContent = `@media print { @page { size: ${size}; margin: 14mm; } }`;
  }

  function validateFacebookUrl(raw) {
    if (!raw || !raw.trim()) return null;
    let candidate = raw.trim();
    if (!/^https?:\/\//i.test(candidate)) {
      candidate = 'https://' + candidate;
    }
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
      const host = parsed.hostname.toLowerCase();
      if (!ALLOWED_FB_HOSTS.has(host)) return null;
      // Normalize to https
      parsed.protocol = 'https:';
      return parsed.toString();
    } catch {
      return null;
    }
  }

  function validateOfficialEmbedSrc(raw) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'https:') return null;
      if (!ALLOWED_EMBED_HOSTS.has(parsed.hostname.toLowerCase())) return null;
      if (!parsed.pathname.startsWith('/plugins/')) return null;
      return parsed.toString();
    } catch {
      return null;
    }
  }

  function buildOfficialPostIframeSrc(postUrl) {
    const isVideo = /\/videos\/|\/watch\/|\/reel\/|fb\.watch/i.test(postUrl);
    const endpoint = isVideo
      ? 'https://www.facebook.com/plugins/video.php'
      : 'https://www.facebook.com/plugins/post.php';
    const params = new URLSearchParams({
      href: postUrl,
      show_text: 'true',
      width: '500',
    });
    return `${endpoint}?${params.toString()}`;
  }

  function setStatus(el, type, message) {
    if (!message) {
      el.className = 'status-box is-hidden';
      el.textContent = '';
      return;
    }
    el.className = `status-box is-${type}`;
    el.textContent = message;
  }

  function switchMode(mode) {
    state.mode = mode;
    els.tabs.forEach((tab) => {
      const active = tab.dataset.mode === mode;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    Object.entries(els.panels).forEach(([key, panel]) => {
      const active = key === mode;
      panel.classList.toggle('is-active', active);
      panel.hidden = !active;
    });

    if (mode === 'manual' && hasManualContent()) {
      state.activePreview = 'manual';
      renderPreview();
    }
  }

  function hasManualContent() {
    const m = state.manual;
    return Boolean(
      m.author.trim() ||
        m.text.trim() ||
        m.date.trim() ||
        state.images.length > 0 ||
        m.likes.trim() ||
        m.comments.trim() ||
        m.shares.trim()
    );
  }

  function formatNow() {
    try {
      return new Intl.DateTimeFormat('es-ES', {
        dateStyle: 'long',
        timeStyle: 'short',
      }).format(new Date());
    } catch {
      return new Date().toLocaleString();
    }
  }

  function createSafeEmbedIframe(src, height) {
    const iframe = document.createElement('iframe');
    iframe.src = src;
    iframe.width = '500';
    iframe.height = String(height || 620);
    iframe.style.width = '100%';
    iframe.style.maxWidth = '540px';
    iframe.style.minHeight = '420px';
    iframe.style.border = 'none';
    iframe.style.overflow = 'hidden';
    iframe.setAttribute('scrolling', 'no');
    iframe.setAttribute('frameborder', '0');
    iframe.setAttribute('allowfullscreen', 'true');
    iframe.setAttribute('loading', 'lazy');
    iframe.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
    iframe.setAttribute('title', 'Publicación insertada de Facebook');
    iframe.setAttribute('allow', 'encrypted-media; picture-in-picture; web-share');
    return iframe;
  }

  function renderEmbedMount() {
    els.embedMount.innerHTML = '';
    if (state.embedSrc) {
      els.embedMount.appendChild(createSafeEmbedIframe(state.embedSrc, state.embedHeight));
    }
  }

  function renderManualPreview() {
    const m = state.manual;

    // Avatar
    els.previewAvatar.innerHTML = '';
    if (state.avatarDataUrl) {
      const img = document.createElement('img');
      img.src = state.avatarDataUrl;
      img.alt = m.author ? `Avatar de ${m.author}` : 'Foto de perfil';
      els.previewAvatar.appendChild(img);
    } else {
      const initial = (m.author.trim()[0] || 'F').toUpperCase();
      els.previewAvatar.textContent = initial;
    }

    // Author / handle / date
    els.previewAuthor.textContent = m.author.trim() || 'Publicación de Facebook';

    const handle = m.handle.trim();
    const date = m.date.trim();
    els.previewHandle.textContent = handle;
    els.previewHandle.classList.toggle('is-hidden', !handle);
    els.previewSubmetaSep.classList.toggle('is-hidden', !(handle && date));
    els.previewDate.textContent = date || 'Sin fecha especificada';

    // Body text
    els.previewText.textContent = m.text;
    els.previewText.classList.toggle('is-hidden', !m.text.trim());

    // Images
    els.previewImages.innerHTML = '';
    const count = state.images.length;
    els.previewImages.className = 'post-images';
    if (count > 0) {
      const countClass = count <= 4 ? `count-${count}` : 'count-2';
      els.previewImages.classList.add(countClass);
      state.images.forEach((item, idx) => {
        const fig = document.createElement('figure');
        const img = document.createElement('img');
        img.src = item.dataUrl;
        img.alt = item.name || `Imagen ${idx + 1} de la publicación`;
        fig.appendChild(img);
        els.previewImages.appendChild(fig);
      });
    } else {
      els.previewImages.classList.add('is-hidden');
    }

    // Metrics
    const likes = m.likes.trim();
    const comments = m.comments.trim();
    const shares = m.shares.trim();
    const showAnyMetric = state.options.showMetrics && Boolean(likes || comments || shares);

    els.previewMetrics.classList.toggle('is-hidden', !showAnyMetric);

    renderMetricItem(els.previewLikes, likes, 'reacciones');
    renderMetricItem(els.previewComments, comments, 'comentarios');
    renderMetricItem(els.previewShares, shares, 'veces compartido');
  }

  function renderMetricItem(el, value, label) {
    el.innerHTML = '';
    if (!value) {
      el.classList.add('is-hidden');
      return;
    }
    const strong = document.createElement('strong');
    strong.textContent = value;
    el.appendChild(strong);
    el.appendChild(document.createTextNode(` ${label}`));
    el.classList.remove('is-hidden');
  }

  function renderPreview() {
    const sizeText = state.options.paperSize === 'a4' ? 'A4' : 'Carta';
    const styleText = state.options.sheetStyle === 'document' ? 'Documento editorial' : 'Tarjeta social';

    els.printSheet.classList.toggle('sheet-letter', state.options.paperSize === 'letter');
    els.printSheet.classList.toggle('sheet-a4', state.options.paperSize === 'a4');
    els.printSheet.classList.toggle('style-card', state.options.sheetStyle === 'card');
    els.printSheet.classList.toggle('style-document', state.options.sheetStyle === 'document');

    els.previewLabel.textContent = `Vista previa · ${sizeText} · ${styleText}`;
    updatePrintPageRule();

    // Document header
    const docTitle = state.options.docTitle.trim();
    els.sheetDocTitle.textContent = docTitle;
    els.sheetDocHeader.classList.toggle('is-hidden', !docTitle || state.activePreview === 'empty');

    // Mode views
    els.sheetEmpty.classList.toggle('is-hidden', state.activePreview !== 'empty');
    els.sheetEmbedView.classList.toggle('is-hidden', state.activePreview !== 'embed');
    els.sheetManualView.classList.toggle('is-hidden', state.activePreview !== 'manual');

    if (state.activePreview === 'empty') {
      els.previewModeBadge.textContent = 'Sin contenido';
      els.previewModeBadge.classList.remove('is-ready');
      els.sheetFooter.classList.add('is-hidden');
      return;
    }

    if (state.activePreview === 'embed') {
      els.previewModeBadge.textContent = 'Inserción oficial';
      els.previewModeBadge.classList.add('is-ready');
    } else {
      els.previewModeBadge.textContent = 'Listo para PDF vectorial';
      els.previewModeBadge.classList.add('is-ready');
      renderManualPreview();
    }

    // Footer metadata
    const activeSourceUrl =
      state.activePreview === 'manual' ? state.manual.url.trim() : state.currentUrl.trim();
    const showUrlRow = state.options.showUrl && Boolean(activeSourceUrl);
    const showTimeRow = state.options.showTimestamp;

    els.footerUrlRow.classList.toggle('is-hidden', !showUrlRow);
    if (showUrlRow) {
      const safeUrl = validateFacebookUrl(activeSourceUrl);
      els.footerUrlLink.textContent = activeSourceUrl;
      if (safeUrl) {
        els.footerUrlLink.href = safeUrl;
      } else {
        els.footerUrlLink.removeAttribute('href');
      }
    }

    els.footerTimeRow.classList.toggle('is-hidden', !showTimeRow);
    if (showTimeRow) {
      els.footerTimestamp.textContent = formatNow();
    }

    els.sheetFooter.classList.toggle('is-hidden', !(showUrlRow || showTimeRow));
  }

  // Handle Official URL Load
  async function handleUrlSubmit(event) {
    event.preventDefault();
    const raw = els.fbUrlInput.value;
    const validUrl = validateFacebookUrl(raw);

    if (!validUrl) {
      setStatus(
        els.urlStatus,
        'error',
        'Introduce un enlace válido de Facebook (por ejemplo, https://www.facebook.com/... o https://fb.watch/...).'
      );
      els.urlActionsExtra.classList.add('is-hidden');
      return;
    }

    state.currentUrl = validUrl;
    els.btnLoadUrl.disabled = true;
    els.btnLoadUrl.textContent = 'Cargando...';
    setStatus(els.urlStatus, 'info', 'Consultando la inserción oficial de Meta...');

    let oembedUsed = false;
    try {
      const res = await fetch(`/api/oembed?url=${encodeURIComponent(validUrl)}`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok) {
          oembedUsed = true;
          if (data.author_name && !state.manual.author) {
            state.manual.author = data.author_name;
            els.authorName.value = data.author_name;
          }
          if (data.url) {
            state.currentUrl = data.url;
          }
          setStatus(
            els.urlStatus,
            'ok',
            `Publicación verificada vía API oficial oEmbed de Meta${data.author_name ? ` (${data.author_name})` : ''}. Mostrando vista previa oficial.`
          );
        }
      } else if (res.status === 503) {
        setStatus(
          els.urlStatus,
          'warn',
          'No hay token oEmbed de Meta configurado en el servidor. Se cargó la inserción pública oficial de Facebook directamente.'
        );
      } else if (res.status >= 400 && res.status < 500) {
        const data = await res.json().catch(() => ({}));
        setStatus(
          els.urlStatus,
          'warn',
          data.error ||
            'La API oEmbed no devolvió datos para este enlace. Mostrando el recuadro oficial de Facebook.'
        );
      }
    } catch {
      // Static mode without backend — silently use Meta's official plugin iframe
    } finally {
      els.btnLoadUrl.disabled = false;
      els.btnLoadUrl.textContent = 'Cargar';
    }

    if (!oembedUsed && els.urlStatus.classList.contains('is-info')) {
      setStatus(
        els.urlStatus,
        'ok',
        'Enlace válido. Se cargó el recuadro de inserción oficial de Facebook (solo visible si la publicación es pública).'
      );
    }

    state.embedSrc = buildOfficialPostIframeSrc(validUrl);
    state.embedHeight = 620;
    state.activePreview = 'embed';
    els.urlActionsExtra.classList.remove('is-hidden');
    renderEmbedMount();
    renderPreview();
  }

  // Safely parse pasted official Facebook embed code without executing arbitrary scripts
  function handleEmbedSubmit(event) {
    event.preventDefault();
    const raw = els.embedCodeInput.value.trim();
    if (!raw) {
      setStatus(els.embedStatus, 'error', 'Pega primero el código de inserción obtenido desde Facebook.');
      return;
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(raw, 'text/html');

    // Priority 1: Official Facebook plugin iframe
    const iframe = doc.querySelector('iframe[src]');
    if (iframe) {
      const safeSrc = validateOfficialEmbedSrc(iframe.getAttribute('src') || '');
      if (safeSrc) {
        const rawHeight = parseInt(iframe.getAttribute('height') || '', 10);
        state.embedSrc = safeSrc;
        state.embedHeight = Number.isFinite(rawHeight) && rawHeight >= 200 ? rawHeight : 620;

        try {
          const parsedIframe = new URL(safeSrc);
          const hrefParam = parsedIframe.searchParams.get('href');
          const validHref = validateFacebookUrl(hrefParam || '');
          state.currentUrl = validHref || '';
        } catch {
          state.currentUrl = '';
        }

        state.activePreview = 'embed';
        setStatus(els.embedStatus, 'ok', 'Código oficial de Facebook verificado y cargado.');
        renderEmbedMount();
        renderPreview();
        return;
      }
    }

    // Priority 2: Official fb-post / blockquote[cite]
    const fbDiv = doc.querySelector('.fb-post[data-href], .fb-video[data-href]');
    const blockquote = doc.querySelector('blockquote[cite]');
    const candidateHref =
      (fbDiv && fbDiv.getAttribute('data-href')) || (blockquote && blockquote.getAttribute('cite')) || '';
    const validHref = validateFacebookUrl(candidateHref);

    if (validHref) {
      state.currentUrl = validHref;
      state.embedSrc = buildOfficialPostIframeSrc(validHref);
      state.embedHeight = 620;
      state.activePreview = 'embed';
      setStatus(els.embedStatus, 'ok', 'Publicación detectada desde el código oficial y cargada.');
      renderEmbedMount();
      renderPreview();
      return;
    }

    setStatus(
      els.embedStatus,
      'error',
      'No se encontró un iframe ni un enlace oficial de facebook.com en el código pegado.'
    );
  }

  // Image handling (upload, drag & drop, clipboard paste)
  function readImageFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;

    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') return;
        state.images.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          dataUrl: reader.result,
          name: file.name || 'Captura pegada',
        });
        renderThumbs();
        state.activePreview = 'manual';
        renderPreview();
      };
      reader.readAsDataURL(file);
    });
  }

  function renderThumbs() {
    els.imageThumbs.innerHTML = '';
    state.images.forEach((item) => {
      const wrap = document.createElement('div');
      wrap.className = 'thumb-item';

      const img = document.createElement('img');
      img.src = item.dataUrl;
      img.alt = item.name;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'thumb-remove';
      btn.title = 'Quitar imagen';
      btn.setAttribute('aria-label', `Quitar ${item.name}`);
      btn.textContent = '×';
      btn.addEventListener('click', () => {
        state.images = state.images.filter((i) => i.id !== item.id);
        renderThumbs();
        state.activePreview = hasManualContent() ? 'manual' : state.embedSrc ? 'embed' : 'empty';
        renderPreview();
      });

      wrap.appendChild(img);
      wrap.appendChild(btn);
      els.imageThumbs.appendChild(wrap);
    });
  }

  function syncManualFields() {
    state.manual.author = els.authorName.value;
    state.manual.handle = els.authorHandle.value;
    state.manual.date = els.postDate.value;
    state.manual.url = els.manualUrl.value;
    state.manual.text = els.postText.value;
    state.manual.likes = els.metricLikes.value;
    state.manual.comments = els.metricComments.value;
    state.manual.shares = els.metricShares.value;

    state.activePreview = hasManualContent() ? 'manual' : state.embedSrc ? 'embed' : 'empty';
    renderPreview();
  }

  function loadSamplePost() {
    state.manual = {
      author: 'Centro Cultural del Barrio',
      handle: '@centrocultural · Público',
      date: '27 de diciembre de 2026 · 09:15',
      url: 'https://www.facebook.com/centrocultural/posts/10492837465',
      text:
        'Aviso importante para toda la comunidad 📚\n\n' +
        'Este sábado abrimos nuestra jornada gratuita de lectura al aire libre y taller de encuadernación artesanal en la plaza principal, de 9:00 a 13:00.\n\n' +
        '• Entrada libre para todas las edades\n' +
        '• Préstamo de libros y materiales incluidos\n' +
        '• Rincón infantil desde las 10:00\n\n' +
        '¡Te esperamos con toda tu familia! Comparte esta publicación para que más vecinos se enteren.',
      likes: '312',
      comments: '48',
      shares: '95',
    };
    state.options.docTitle = 'Respaldo de publicación';

    els.authorName.value = state.manual.author;
    els.authorHandle.value = state.manual.handle;
    els.postDate.value = state.manual.date;
    els.manualUrl.value = state.manual.url;
    els.postText.value = state.manual.text;
    els.metricLikes.value = state.manual.likes;
    els.metricComments.value = state.manual.comments;
    els.metricShares.value = state.manual.shares;
    els.docTitleInput.value = state.options.docTitle;

    switchMode('manual');
    state.activePreview = 'manual';
    renderPreview();
  }

  function clearAll() {
    state.currentUrl = '';
    state.embedSrc = '';
    state.avatarDataUrl = '';
    state.images = [];
    state.manual = {
      author: '',
      handle: '',
      date: '',
      url: '',
      text: '',
      likes: '',
      comments: '',
      shares: '',
    };
    state.options.docTitle = '';
    state.activePreview = 'empty';

    els.fbUrlInput.value = '';
    els.embedCodeInput.value = '';
    els.authorName.value = '';
    els.authorHandle.value = '';
    els.postDate.value = '';
    els.manualUrl.value = '';
    els.postText.value = '';
    els.metricLikes.value = '';
    els.metricComments.value = '';
    els.metricShares.value = '';
    els.docTitleInput.value = '';
    els.avatarInput.value = '';
    els.avatarFilename.textContent = 'Sin archivo';
    els.btnRemoveAvatar.classList.add('is-hidden');
    els.urlActionsExtra.classList.add('is-hidden');
    els.embedMount.innerHTML = '';

    setStatus(els.urlStatus, '', '');
    setStatus(els.embedStatus, '', '');
    renderThumbs();
    renderPreview();
  }

  // Wire event listeners
  function init() {
    // Tabs
    els.tabs.forEach((tab) => {
      tab.addEventListener('click', () => switchMode(tab.dataset.mode));
    });

    document.querySelectorAll('[data-switch-mode]').forEach((btn) => {
      btn.addEventListener('click', () => switchMode(btn.dataset.switchMode));
    });

    // URL & Embed forms
    els.formUrl.addEventListener('submit', handleUrlSubmit);
    els.formEmbed.addEventListener('submit', handleEmbedSubmit);

    els.btnCopyUrlToManual.addEventListener('click', () => {
      if (state.currentUrl) {
        state.manual.url = state.currentUrl;
        els.manualUrl.value = state.currentUrl;
      }
      switchMode('manual');
    });

    // Manual fields
    [
      els.authorName,
      els.authorHandle,
      els.postDate,
      els.manualUrl,
      els.postText,
      els.metricLikes,
      els.metricComments,
      els.metricShares,
    ].forEach((input) => input.addEventListener('input', syncManualFields));

    // Avatar upload
    els.avatarInput.addEventListener('change', () => {
      const file = els.avatarInput.files && els.avatarInput.files[0];
      if (!file || !file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') return;
        state.avatarDataUrl = reader.result;
        els.avatarFilename.textContent = file.name;
        els.btnRemoveAvatar.classList.remove('is-hidden');
        state.activePreview = 'manual';
        renderPreview();
      };
      reader.readAsDataURL(file);
    });

    els.btnRemoveAvatar.addEventListener('click', () => {
      state.avatarDataUrl = '';
      els.avatarInput.value = '';
      els.avatarFilename.textContent = 'Sin archivo';
      els.btnRemoveAvatar.classList.add('is-hidden');
      renderPreview();
    });

    // Drop zone & image upload
    els.dropZone.addEventListener('click', () => els.imagesInput.click());
    els.dropZone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        els.imagesInput.click();
      }
    });

    els.imagesInput.addEventListener('change', () => {
      readImageFiles(els.imagesInput.files);
      els.imagesInput.value = '';
    });

    ['dragenter', 'dragover'].forEach((evt) => {
      els.dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        els.dropZone.classList.add('is-dragover');
      });
    });

    ['dragleave', 'drop'].forEach((evt) => {
      els.dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        els.dropZone.classList.remove('is-dragover');
      });
    });

    els.dropZone.addEventListener('drop', (e) => {
      if (e.dataTransfer && e.dataTransfer.files) {
        readImageFiles(e.dataTransfer.files);
      }
    });

    // Clipboard paste anywhere while in manual mode
    window.addEventListener('paste', (e) => {
      if (state.mode !== 'manual' || !e.clipboardData) return;
      const items = Array.from(e.clipboardData.items || []);
      const imageFiles = items
        .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
        .map((item) => item.getAsFile())
        .filter(Boolean);
      if (imageFiles.length) {
        readImageFiles(imageFiles);
      }
    });

    // Print options
    els.paperSize.addEventListener('change', () => {
      state.options.paperSize = els.paperSize.value;
      renderPreview();
    });

    els.sheetStyle.addEventListener('change', () => {
      state.options.sheetStyle = els.sheetStyle.value;
      renderPreview();
    });

    els.docTitleInput.addEventListener('input', () => {
      state.options.docTitle = els.docTitleInput.value;
      renderPreview();
    });

    els.optShowUrl.addEventListener('change', () => {
      state.options.showUrl = els.optShowUrl.checked;
      renderPreview();
    });

    els.optShowTimestamp.addEventListener('change', () => {
      state.options.showTimestamp = els.optShowTimestamp.checked;
      renderPreview();
    });

    els.optShowMetrics.addEventListener('change', () => {
      state.options.showMetrics = els.optShowMetrics.checked;
      renderPreview();
    });

    // Actions
    els.btnSample.addEventListener('click', loadSamplePost);
    els.btnEmptySample.addEventListener('click', loadSamplePost);
    els.btnClear.addEventListener('click', clearAll);

    els.btnPrint.addEventListener('click', () => {
      if (state.activePreview === 'empty') {
        loadSamplePost();
      }
      renderPreview();
      window.print();
    });

    // Initial render
    renderPreview();
  }

  init();
})();
