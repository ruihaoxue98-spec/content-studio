/**
 * Content Studio — Interactive Application Controller
 * Manages dual-mode switching, localStorage persistence, editor helpers,
 * live WeChat & Xiaohongshu rendering, image uploads, and PNG/ZIP exports.
 */
(function (root) {
  'use strict';

  var CS = root.ContentStudio || {};
  var DEMOS = CS.DEMOS;
  var DEMO_ASSETS = CS.DEMO_ASSETS || {};
  var Parser = CS.MarkdownParser;
  var Wechat = CS.WechatRenderer;
  var Paginator = CS.XhsPaginator;
  var Xhs = CS.XhsRenderer;
  var Zip = CS.ZipBuilder;

  var STORAGE_KEY = 'content_studio_state_v1';

  var DEFAULT_STATE = {
    mode: 'wechat', // 'wechat' | 'xhs'
    markdown: DEMOS && DEMOS.reading ? DEMOS.reading.markdown : '',
    wechatTheme: 'paper',
    wechatFontSize: 15,
    wechatLineHeight: 1.8,
    wechatAccent: '#3D5A4C',
    wechatPreviewWidth: 'phone', // 'phone' | 'wide'
    xhsTemplate: 'journal',
    xhsPaginationMode: 'manual', // 'manual' | 'auto'
    xhsMaxChars: 220,
    xhsEyebrow: DEMOS && DEMOS.reading ? DEMOS.reading.eyebrow : 'READING NOTES · 2026',
    xhsSignature: DEMOS && DEMOS.reading ? DEMOS.reading.signature : '@林间慢记',
    xhsShowPageNum: true,
    xhsImageRadius: 12,
    xhsCoverMode: 'cover', // 'cover' | 'all' | 'none'
    xhsUploadedImage: ''
  };

  var state = loadState();
  var renderedPages = [];
  var cardCanvases = [];
  var renderTimer = null;
  var toastTimer = null;
  var mobilePane = 'editor';

  function loadState() {
    var merged = Object.assign({}, DEFAULT_STATE);
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          Object.keys(DEFAULT_STATE).forEach(function (k) {
            if (parsed[k] !== undefined && parsed[k] !== null) {
              merged[k] = parsed[k];
            }
          });
        }
      }
    } catch (err) {
      // Ignore storage read errors in restricted environments
    }
    return merged;
  }

  function persistState() {
    var saveLabel = document.getElementById('saveStatusLabel');
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (saveLabel) {
        var now = new Date();
        var hh = String(now.getHours()).padStart(2, '0');
        var mm = String(now.getMinutes()).padStart(2, '0');
        saveLabel.textContent = '已自动保存 · ' + hh + ':' + mm;
      }
    } catch (err) {
      // If quota exceeded due to large uploaded image, retry without persisted image
      try {
        var copy = Object.assign({}, state, { xhsUploadedImage: '' });
        localStorage.setItem(STORAGE_KEY, JSON.stringify(copy));
        if (saveLabel) saveLabel.textContent = '文本已自动保存（插图仅本次会话有效）';
      } catch (e2) {
        if (saveLabel) saveLabel.textContent = '本地存储不可用';
      }
    }
  }

  function showToast(msg) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('is-visible');
    }, 2600);
  }

  /**
   * Compress & convert user uploaded image to crisp Data URL (zero file:// CORS taint).
   */
  function readAndCompressImage(file, maxDim) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var img = new Image();
        img.onload = function () {
          var limit = maxDim || 1400;
          var w = img.naturalWidth;
          var h = img.naturalHeight;
          if (w > limit || h > limit) {
            if (w >= h) {
              h = Math.round((h * limit) / w);
              w = limit;
            } else {
              w = Math.round((w * limit) / h);
              h = limit;
            }
          }
          var c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          var ctx = c.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);
          try {
            resolve(c.toDataURL('image/jpeg', 0.88));
          } catch (e) {
            resolve(reader.result);
          }
        };
        img.onerror = function () {
          reject(new Error('无法解析所选图片'));
        };
        img.src = reader.result;
      };
      reader.onerror = function () {
        reject(new Error('读取图片文件失败'));
      };
      reader.readAsDataURL(file);
    });
  }

  function triggerDownload(blobOrUrl, filename) {
    var a = document.createElement('a');
    var url = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    if (typeof blobOrUrl !== 'string') {
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 2000);
    }
  }

  function updateWordCount() {
    var el = document.getElementById('wordCountLabel');
    if (!el) return;
    var stats = Parser.countWords(state.markdown);
    el.textContent = stats.total + ' 字 · 约 ' + stats.readingMinutes + ' 分钟阅读';
  }

  function renderWechatPreview() {
    var rootEl = document.getElementById('wechatPreviewRoot');
    var sheetEl = document.getElementById('wechatSheet');
    var badgeEl = document.getElementById('wechatThemeBadge');
    if (!rootEl) return;

    var html = Wechat.renderWechatHtml(state.markdown, {
      theme: state.wechatTheme,
      fontSize: state.wechatFontSize,
      lineHeight: state.wechatLineHeight,
      accentColor: state.wechatAccent,
      assets: DEMO_ASSETS
    });
    rootEl.innerHTML = html;

    if (sheetEl) {
      sheetEl.classList.toggle('is-phone', state.wechatPreviewWidth === 'phone');
    }
    if (badgeEl && Wechat.THEMES[state.wechatTheme]) {
      badgeEl.textContent = Wechat.THEMES[state.wechatTheme].name;
    }
  }

  function renderXhsPreview() {
    var grid = document.getElementById('xhsCardGrid');
    var summary = document.getElementById('xhsPageSummary');
    var zipLabel = document.getElementById('exportZipLabel');
    if (!grid) return;

    var pages = Paginator.paginate(state.markdown, {
      mode: state.xhsPaginationMode,
      maxCharsPerPage: state.xhsMaxChars
    });
    renderedPages = pages;
    cardCanvases = [];

    if (summary) {
      summary.textContent =
        '共 ' + pages.length + ' 张 3:4 卡片 · ' + Xhs.EXPORT_W + ' × ' + Xhs.EXPORT_H + 'px (2x 高清)';
    }
    if (zipLabel) {
      zipLabel.textContent = '打包导出 ' + pages.length + ' 张 (.zip)';
    }

    grid.innerHTML = '';

    pages.forEach(function (page, idx) {
      var item = document.createElement('article');
      item.className = 'xhs-card-item';

      var frame = document.createElement('div');
      frame.className = 'xhs-canvas-frame';

      var canvas = document.createElement('canvas');
      canvas.className = 'xhs-canvas';
      canvas.setAttribute('aria-label', '第 ' + (idx + 1) + ' 张小红书卡片预览');
      frame.appendChild(canvas);
      cardCanvases.push(canvas);

      var footer = document.createElement('div');
      footer.className = 'xhs-card-footer';

      var meta = document.createElement('span');
      meta.className = 'xhs-card-meta';
      meta.textContent = '卡片 ' + page.pageNumber;

      var exportBtn = document.createElement('button');
      exportBtn.type = 'button';
      exportBtn.className = 'btn-subtle';
      exportBtn.textContent = '单张导出 PNG';
      exportBtn.addEventListener('click', function () {
        exportSingleCard(idx);
      });

      footer.appendChild(meta);
      footer.appendChild(exportBtn);
      item.appendChild(frame);
      item.appendChild(footer);
      grid.appendChild(item);

      Xhs.renderCardToCanvas(canvas, page, getXhsRenderOptions()).then(function (result) {
        if (result && result.overflowed) {
          var badge = document.createElement('span');
          badge.className = 'xhs-overflow-badge';
          badge.textContent = '内容偏多，建议分页';
          footer.insertBefore(badge, exportBtn);
        }
      });
    });
  }

  function getXhsRenderOptions() {
    return {
      template: state.xhsTemplate,
      eyebrow: state.xhsEyebrow,
      signature: state.xhsSignature,
      showPageNum: state.xhsShowPageNum,
      imageRadius: state.xhsImageRadius,
      coverMode: state.xhsCoverMode,
      uploadedImage: state.xhsUploadedImage,
      assets: DEMO_ASSETS
    };
  }

  function exportSingleCard(index) {
    var page = renderedPages[index];
    if (!page) return;
    var offscreen = document.createElement('canvas');
    Xhs.renderCardToCanvas(offscreen, page, getXhsRenderOptions())
      .then(function () {
        return Xhs.canvasToPngUint8Array(offscreen);
      })
      .then(function (pngBytes) {
        var num = String(index + 1).padStart(2, '0');
        var blob = new Blob([pngBytes], { type: 'image/png' });
        triggerDownload(blob, 'content-studio-' + num + '.png');
        showToast('已导出高清 3:4 卡片（1080 × 1440px）');
      })
      .catch(function (err) {
        showToast('导出失败：' + (err && err.message ? err.message : '请检查图片权限'));
      });
  }

  function exportAllCardsZip() {
    if (!renderedPages.length) return;
    var btn = document.getElementById('exportZipBtn');
    var label = document.getElementById('exportZipLabel');
    if (btn) btn.disabled = true;

    var entries = [];
    var total = renderedPages.length;
    var chain = Promise.resolve();

    renderedPages.forEach(function (page, idx) {
      chain = chain.then(function () {
        if (label) {
          label.textContent = '正在渲染 ' + (idx + 1) + '/' + total + '…';
        }
        var offscreen = document.createElement('canvas');
        return Xhs.renderCardToCanvas(offscreen, page, getXhsRenderOptions())
          .then(function () {
            return Xhs.canvasToPngUint8Array(offscreen);
          })
          .then(function (bytes) {
            var num = String(idx + 1).padStart(2, '0');
            entries.push({
              name: 'content-studio-' + state.xhsTemplate + '-' + num + '.png',
              data: bytes
            });
          });
      });
    });

    chain
      .then(function () {
        var zipBlob = Zip.buildZipBlob(entries);
        triggerDownload(zipBlob, 'content-studio-cards-' + total + 'p.zip');
        showToast('已打包导出 ' + total + ' 张高清 3:4 卡片 (.zip)');
      })
      .catch(function (err) {
        showToast('批量导出失败：' + (err && err.message ? err.message : '未知错误'));
      })
      .finally(function () {
        if (btn) btn.disabled = false;
        if (label) label.textContent = '打包导出 ' + total + ' 张 (.zip)';
      });
  }

  function scheduleRender() {
    updateWordCount();
    clearTimeout(renderTimer);
    renderTimer = setTimeout(function () {
      if (state.mode === 'wechat') {
        renderWechatPreview();
      } else {
        renderXhsPreview();
      }
      persistState();
    }, 90);
  }

  function renderActiveModeNow() {
    updateWordCount();
    if (state.mode === 'wechat') {
      renderWechatPreview();
    } else {
      renderXhsPreview();
    }
    persistState();
  }

  function syncUiFromState() {
    var textarea = document.getElementById('markdownInput');
    if (textarea && textarea.value !== state.markdown) {
      textarea.value = state.markdown;
    }

    // Mode tabs & panels
    var isWechat = state.mode === 'wechat';
    document.getElementById('modeWechatBtn').classList.toggle('is-active', isWechat);
    document.getElementById('modeWechatBtn').setAttribute('aria-selected', String(isWechat));
    document.getElementById('modeXhsBtn').classList.toggle('is-active', !isWechat);
    document.getElementById('modeXhsBtn').setAttribute('aria-selected', String(!isWechat));

    document.getElementById('copyWechatBtn').classList.toggle('is-hidden', !isWechat);
    document.getElementById('exportZipBtn').classList.toggle('is-hidden', isWechat);

    document.getElementById('wechatControls').classList.toggle('is-hidden', !isWechat);
    document.getElementById('wechatStage').classList.toggle('is-hidden', !isWechat);
    document.getElementById('xhsControls').classList.toggle('is-hidden', isWechat);
    document.getElementById('xhsStage').classList.toggle('is-hidden', isWechat);

    // WeChat controls
    document.querySelectorAll('[data-wechat-theme]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-wechat-theme') === state.wechatTheme);
    });
    document.querySelectorAll('[data-preview-width]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-preview-width') === state.wechatPreviewWidth);
    });

    var fsSlider = document.getElementById('wechatFontSize');
    var fsVal = document.getElementById('wechatFontSizeVal');
    if (fsSlider) fsSlider.value = String(state.wechatFontSize);
    if (fsVal) fsVal.textContent = state.wechatFontSize + 'px';

    var lhSlider = document.getElementById('wechatLineHeight');
    var lhVal = document.getElementById('wechatLineHeightVal');
    if (lhSlider) lhSlider.value = String(state.wechatLineHeight);
    if (lhVal) lhVal.textContent = Number(state.wechatLineHeight).toFixed(2);

    document.querySelectorAll('.swatch-btn').forEach(function (btn) {
      btn.classList.toggle(
        'is-active',
        btn.getAttribute('data-color').toLowerCase() === String(state.wechatAccent).toLowerCase()
      );
    });
    var customColor = document.getElementById('customAccentInput');
    if (customColor) customColor.value = state.wechatAccent;

    // XHS controls
    document.querySelectorAll('[data-xhs-template]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-xhs-template') === state.xhsTemplate);
    });
    document.querySelectorAll('[data-page-mode]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-page-mode') === state.xhsPaginationMode);
    });
    document.getElementById('autoCharsBlock').classList.toggle('is-hidden', state.xhsPaginationMode !== 'auto');

    var maxCharsEl = document.getElementById('xhsMaxChars');
    var maxCharsVal = document.getElementById('xhsMaxCharsVal');
    if (maxCharsEl) maxCharsEl.value = String(state.xhsMaxChars);
    if (maxCharsVal) maxCharsVal.textContent = String(state.xhsMaxChars);

    var eyebrowEl = document.getElementById('xhsEyebrowInput');
    if (eyebrowEl) eyebrowEl.value = state.xhsEyebrow;
    var sigEl = document.getElementById('xhsSignatureInput');
    if (sigEl) sigEl.value = state.xhsSignature;
    var pageNumEl = document.getElementById('xhsShowPageNum');
    if (pageNumEl) pageNumEl.checked = Boolean(state.xhsShowPageNum);

    var radEl = document.getElementById('xhsImageRadius');
    var radVal = document.getElementById('xhsImageRadiusVal');
    if (radEl) radEl.value = String(state.xhsImageRadius);
    if (radVal) radVal.textContent = state.xhsImageRadius + 'px';

    var coverModeEl = document.getElementById('xhsCoverModeSelect');
    if (coverModeEl) coverModeEl.value = state.xhsCoverMode;

    var clearCoverBtn = document.getElementById('clearCoverBtn');
    if (clearCoverBtn) {
      clearCoverBtn.classList.toggle('is-hidden', !state.xhsUploadedImage);
    }

    // Mobile active pane
    document.getElementById('editorPane').classList.toggle('is-mobile-active', mobilePane === 'editor');
    document.getElementById('previewPane').classList.toggle('is-mobile-active', mobilePane === 'preview');
    document.getElementById('mobileEditTab').classList.toggle('is-active', mobilePane === 'editor');
    document.getElementById('mobilePreviewTab').classList.toggle('is-active', mobilePane === 'preview');
  }

  function buildAccentSwatches() {
    var list = document.getElementById('accentSwatchList');
    if (!list || !Wechat.ACCENT_PRESETS) return;
    list.innerHTML = '';

    Wechat.ACCENT_PRESETS.forEach(function (preset) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch-btn';
      btn.style.backgroundColor = preset.value;
      btn.title = preset.name;
      btn.setAttribute('aria-label', '强调色 ' + preset.name);
      btn.setAttribute('data-color', preset.value);
      btn.addEventListener('click', function () {
        state.wechatAccent = preset.value;
        syncUiFromState();
        renderActiveModeNow();
      });
      list.appendChild(btn);
    });

    var wrap = document.createElement('label');
    wrap.className = 'color-picker-wrap';
    wrap.title = '自定义强调色';
    wrap.innerHTML = '<span>+</span><input type="color" id="customAccentInput" aria-label="自定义强调色" />';
    list.appendChild(wrap);

    var input = wrap.querySelector('input');
    input.addEventListener('input', function () {
      state.wechatAccent = input.value;
      syncUiFromState();
      renderActiveModeNow();
    });
  }

  function insertMarkdownSnippet(type) {
    var ta = document.getElementById('markdownInput');
    if (!ta) return;
    var start = ta.selectionStart;
    var end = ta.selectionEnd;
    var selected = ta.value.slice(start, end);
    var replacement = '';
    var cursorOffset = 0;

    switch (type) {
      case 'h1':
        replacement = '# ' + (selected || '文章标题');
        cursorOffset = replacement.length;
        break;
      case 'h2':
        replacement = '## ' + (selected || '小节标题');
        cursorOffset = replacement.length;
        break;
      case 'bold':
        replacement = '**' + (selected || '加粗文字') + '**';
        cursorOffset = selected ? replacement.length : 6;
        break;
      case 'highlight':
        replacement = '==' + (selected || '重点高亮内容') + '==';
        cursorOffset = selected ? replacement.length : 8;
        break;
      case 'quote':
        replacement = '> ' + (selected || '记下一句值得停下来回味的话。');
        cursorOffset = replacement.length;
        break;
      case 'list':
        replacement = '- ' + (selected || '列表条目一') + '\n- 列表条目二';
        cursorOffset = replacement.length;
        break;
      case 'code':
        replacement = '```text\n' + (selected || '在此输入代码或笔记模板') + '\n```';
        cursorOffset = replacement.length;
        break;
      case 'table':
        replacement =
          '| 项目 | 记录 | 备注 |\n| :--- | :--- | :--- |\n| 第一项 | 内容说明 | — |\n| 第二项 | 内容说明 | — |';
        cursorOffset = replacement.length;
        break;
      case 'hr':
        replacement = '\n---\n';
        cursorOffset = replacement.length;
        break;
      default:
        return;
    }

    ta.focus();
    ta.value = ta.value.slice(0, start) + replacement + ta.value.slice(end);
    ta.selectionStart = ta.selectionEnd = start + cursorOffset;
    state.markdown = ta.value;
    scheduleRender();
  }

  function loadDemo(demoKey) {
    var demo = DEMOS && DEMOS[demoKey];
    if (!demo) return;
    state.markdown = demo.markdown;
    state.wechatTheme = demo.defaultWechatTheme || state.wechatTheme;
    state.wechatAccent =
      (Wechat.THEMES[state.wechatTheme] && Wechat.THEMES[state.wechatTheme].defaultAccent) ||
      state.wechatAccent;
    state.xhsTemplate = demo.defaultXhsTemplate || state.xhsTemplate;
    state.xhsEyebrow = demo.eyebrow || state.xhsEyebrow;
    state.xhsSignature = demo.signature || state.xhsSignature;
    state.xhsUploadedImage = '';

    syncUiFromState();
    renderActiveModeNow();
    showToast('已加载示范文章：' + demo.label);
  }

  function bindEvents() {
    // Mode switch
    document.querySelectorAll('.mode-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.mode = btn.getAttribute('data-mode');
        syncUiFromState();
        renderActiveModeNow();
      });
    });

    // Mobile pane switch
    document.querySelectorAll('.mobile-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        mobilePane = btn.getAttribute('data-pane');
        syncUiFromState();
        if (mobilePane === 'preview') {
          renderActiveModeNow();
        }
      });
    });

    // Demo loader
    var demoSelect = document.getElementById('demoSelect');
    if (demoSelect) {
      demoSelect.addEventListener('change', function () {
        if (demoSelect.value) {
          loadDemo(demoSelect.value);
          demoSelect.value = '';
        }
      });
    }

    // Markdown editor input + keyboard shortcuts
    var ta = document.getElementById('markdownInput');
    ta.addEventListener('input', function () {
      state.markdown = ta.value;
      scheduleRender();
    });
    ta.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        insertMarkdownSnippet('bold');
      } else if (e.key === 'Tab') {
        e.preventDefault();
        var s = ta.selectionStart;
        var end = ta.selectionEnd;
        ta.value = ta.value.slice(0, s) + '  ' + ta.value.slice(end);
        ta.selectionStart = ta.selectionEnd = s + 2;
        state.markdown = ta.value;
        scheduleRender();
      }
    });

    // Editor toolbar buttons
    document.querySelectorAll('[data-insert]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        insertMarkdownSnippet(btn.getAttribute('data-insert'));
      });
    });

    // Insert inline local image into Markdown
    var inlineImgBtn = document.getElementById('insertInlineImgBtn');
    var inlineImgInput = document.getElementById('inlineImgInput');
    inlineImgBtn.addEventListener('click', function () {
      inlineImgInput.click();
    });
    inlineImgInput.addEventListener('change', function () {
      var file = inlineImgInput.files && inlineImgInput.files[0];
      if (!file) return;
      readAndCompressImage(file, 1280)
        .then(function (dataUrl) {
          var caption = file.name.replace(/\.[^.]+$/, '');
          var snippet = '\n![' + caption + '](' + dataUrl + ')\n';
          var pos = ta.selectionStart || ta.value.length;
          ta.value = ta.value.slice(0, pos) + snippet + ta.value.slice(pos);
          state.markdown = ta.value;
          scheduleRender();
          showToast('已插入本地图片及题注');
        })
        .catch(function (err) {
          showToast(err.message || '图片处理失败');
        })
        .finally(function () {
          inlineImgInput.value = '';
        });
    });

    // WeChat controls
    document.querySelectorAll('[data-wechat-theme]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var nextTheme = btn.getAttribute('data-wechat-theme');
        state.wechatTheme = nextTheme;
        if (Wechat.THEMES[nextTheme]) {
          state.wechatAccent = Wechat.THEMES[nextTheme].defaultAccent;
        }
        syncUiFromState();
        renderActiveModeNow();
      });
    });

    document.querySelectorAll('[data-preview-width]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.wechatPreviewWidth = btn.getAttribute('data-preview-width');
        syncUiFromState();
        renderWechatPreview();
        persistState();
      });
    });

    document.getElementById('wechatFontSize').addEventListener('input', function (e) {
      state.wechatFontSize = Number(e.target.value);
      syncUiFromState();
      scheduleRender();
    });

    document.getElementById('wechatLineHeight').addEventListener('input', function (e) {
      state.wechatLineHeight = Number(e.target.value);
      syncUiFromState();
      scheduleRender();
    });

    // Copy to WeChat button
    document.getElementById('copyWechatBtn').addEventListener('click', function () {
      var html = Wechat.renderWechatHtml(state.markdown, {
        theme: state.wechatTheme,
        fontSize: state.wechatFontSize,
        lineHeight: state.wechatLineHeight,
        accentColor: state.wechatAccent,
        assets: DEMO_ASSETS
      });
      var plain = Parser.stripMarkdown(state.markdown);
      Wechat.copyWechatHtml(html, plain).then(function (res) {
        if (res && res.ok) {
          showToast('已复制带内联样式的排版，可直接粘贴至公众号编辑器');
        } else {
          showToast('当前环境限制了自动剪贴板写入，请尝试选中右侧预览内容手动复制');
        }
      });
    });

    // XHS controls
    document.querySelectorAll('[data-xhs-template]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.xhsTemplate = btn.getAttribute('data-xhs-template');
        syncUiFromState();
        renderActiveModeNow();
      });
    });

    document.querySelectorAll('[data-page-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.xhsPaginationMode = btn.getAttribute('data-page-mode');
        syncUiFromState();
        renderActiveModeNow();
      });
    });

    document.getElementById('xhsMaxChars').addEventListener('input', function (e) {
      state.xhsMaxChars = Number(e.target.value);
      syncUiFromState();
      scheduleRender();
    });

    document.getElementById('xhsEyebrowInput').addEventListener('input', function (e) {
      state.xhsEyebrow = e.target.value;
      scheduleRender();
    });

    document.getElementById('xhsSignatureInput').addEventListener('input', function (e) {
      state.xhsSignature = e.target.value;
      scheduleRender();
    });

    document.getElementById('xhsShowPageNum').addEventListener('change', function (e) {
      state.xhsShowPageNum = Boolean(e.target.checked);
      renderActiveModeNow();
    });

    document.getElementById('xhsImageRadius').addEventListener('input', function (e) {
      state.xhsImageRadius = Number(e.target.value);
      syncUiFromState();
      scheduleRender();
    });

    document.getElementById('xhsCoverModeSelect').addEventListener('change', function (e) {
      state.xhsCoverMode = e.target.value;
      renderActiveModeNow();
    });

    // Upload cover image for XHS cards
    var uploadCoverBtn = document.getElementById('uploadCoverBtn');
    var coverImgInput = document.getElementById('coverImgInput');
    var clearCoverBtn = document.getElementById('clearCoverBtn');

    uploadCoverBtn.addEventListener('click', function () {
      coverImgInput.click();
    });

    coverImgInput.addEventListener('change', function () {
      var file = coverImgInput.files && coverImgInput.files[0];
      if (!file) return;
      readAndCompressImage(file, 1400)
        .then(function (dataUrl) {
          state.xhsUploadedImage = dataUrl;
          syncUiFromState();
          renderActiveModeNow();
          showToast('已更新卡片插图，自动按圆角裁切适配');
        })
        .catch(function (err) {
          showToast(err.message || '图片加载失败');
        })
        .finally(function () {
          coverImgInput.value = '';
        });
    });

    clearCoverBtn.addEventListener('click', function () {
      state.xhsUploadedImage = '';
      syncUiFromState();
      renderActiveModeNow();
      showToast('已清除自定义上传插图');
    });

    // Batch ZIP export
    document.getElementById('exportZipBtn').addEventListener('click', exportAllCardsZip);
  }

  function init() {
    buildAccentSwatches();
    bindEvents();
    syncUiFromState();
    renderActiveModeNow();

    // Re-render XHS canvases once web fonts finish loading so serif typography is crisp
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        if (state.mode === 'xhs') {
          renderXhsPreview();
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
