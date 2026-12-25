/**
 * Content Studio — Xiaohongshu 3:4 High-DPI Native Canvas 2D Card Renderer
 * Renders crisp 1080 × 1440px (2x scale of 540 × 720 design grid) cards directly
 * onto HTML5 Canvas with 4 curated templates, rich inline typography, CJK kinsoku
 * line wrapping, rounded cover-crop photography, and zero external dependencies.
 */
(function (root) {
  'use strict';

  var Parser =
    (root.ContentStudio && root.ContentStudio.MarkdownParser) ||
    (typeof require === 'function' ? require('./markdown-parser.js') : null);

  var LOGICAL_W = 540;
  var LOGICAL_H = 720;
  var EXPORT_SCALE = 2; // 540*2 = 1080, 720*2 = 1440
  var EXPORT_W = LOGICAL_W * EXPORT_SCALE;
  var EXPORT_H = LOGICAL_H * EXPORT_SCALE;

  var SANS_STACK =
    '"Noto Sans SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, sans-serif';
  var SERIF_STACK =
    '"Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", Georgia, serif';
  var MONO_STACK = '"JetBrains Mono", Menlo, Consolas, monospace';

  var TEMPLATES = {
    journal: {
      id: 'journal',
      name: '暖白手账',
      tagline: '棉纸肌理 · 细框日常',
      bg: '#F8F4EC',
      surface: '#EFE9DD',
      ink: '#2C2824',
      muted: '#7B7267',
      accent: '#9A6343',
      accentSoft: 'rgba(154, 99, 67, 0.14)',
      border: '#DED6C8',
      codeBg: '#EFEAE0',
      codeText: '#3A342E',
      titleFont: SERIF_STACK,
      bodyFont: SANS_STACK,
      grainAlpha: 0.032,
      dark: false
    },
    magazine: {
      id: 'magazine',
      name: '极简杂志封面',
      tagline: '留白网格 · 刊物叙事',
      bg: '#FAF9F6',
      surface: '#F1EFEA',
      ink: '#1C1B19',
      muted: '#706D67',
      accent: '#2F4858',
      accentSoft: 'rgba(47, 72, 88, 0.12)',
      border: '#DCD8D0',
      codeBg: '#F2F0EB',
      codeText: '#2A2927',
      titleFont: SERIF_STACK,
      bodyFont: SANS_STACK,
      grainAlpha: 0.02,
      dark: false
    },
    film: {
      id: 'film',
      name: '胶片日记',
      tagline: '暗房质感 · 旅途食记',
      bg: '#1D1C1A',
      surface: '#262421',
      ink: '#ECE6DC',
      muted: '#9D968B',
      accent: '#C99A5B',
      accentSoft: 'rgba(201, 154, 91, 0.22)',
      border: '#35322D',
      codeBg: '#272522',
      codeText: '#E2DACF',
      titleFont: SERIF_STACK,
      bodyFont: SANS_STACK,
      grainAlpha: 0.05,
      dark: true
    },
    reading: {
      id: 'reading',
      name: '素雅读书卡',
      tagline: '青灰宣纸 · 书摘金句',
      bg: '#F3F4EE',
      surface: '#E7EAE0',
      ink: '#232D27',
      muted: '#617066',
      accent: '#3D5A4C',
      accentSoft: 'rgba(61, 90, 76, 0.14)',
      border: '#D5DBD0',
      codeBg: '#E9ECE3',
      codeText: '#2B362F',
      titleFont: SERIF_STACK,
      bodyFont: SERIF_STACK,
      grainAlpha: 0.028,
      dark: false
    }
  };

  var imageCache = {};
  var grainPatternCache = {};

  function loadImage(src) {
    if (!src) return Promise.resolve(null);
    if (imageCache[src]) {
      return imageCache[src];
    }
    var p = new Promise(function (resolve) {
      if (typeof Image === 'undefined') {
        resolve(null);
        return;
      }
      var img = new Image();
      if (!/^data:/i.test(src)) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = function () {
        resolve(img);
      };
      img.onerror = function () {
        resolve(null);
      };
      img.src = src;
    });
    imageCache[src] = p;
    return p;
  }

  function getGrainPattern(ctx, isDark, alpha) {
    var key = (isDark ? 'd' : 'l') + '_' + alpha;
    if (grainPatternCache[key]) return grainPatternCache[key];
    if (typeof document === 'undefined') return null;

    var tile = document.createElement('canvas');
    tile.width = 96;
    tile.height = 96;
    var tctx = tile.getContext('2d');
    var imgData = tctx.createImageData(96, 96);
    var d = imgData.data;
    // Deterministic pseudo-random subtle paper/film grain
    var seed = isDark ? 918273 : 135791;
    function rand() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    for (var i = 0; i < d.length; i += 4) {
      var v = rand() > 0.5 ? (isDark ? 245 : 40) : (isDark ? 12 : 220);
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = Math.floor(rand() * 255 * alpha);
    }
    tctx.putImageData(imgData, 0, 0);
    var pattern = ctx.createPattern(tile, 'repeat');
    grainPatternCache[key] = pattern;
    return pattern;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    var radius = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  /**
   * Draw an image with object-fit: cover centered crop & rounded corner clipping.
   */
  function drawCoverImage(ctx, img, x, y, w, h, radius, borderColor) {
    if (!img || !img.naturalWidth || !img.naturalHeight) return;
    var iw = img.naturalWidth;
    var ih = img.naturalHeight;
    var targetRatio = w / h;
    var imgRatio = iw / ih;

    var sx = 0;
    var sy = 0;
    var sw = iw;
    var sh = ih;

    if (imgRatio > targetRatio) {
      sw = ih * targetRatio;
      sx = (iw - sw) / 2;
    } else {
      sh = iw / targetRatio;
      sy = (ih - sh) / 2;
    }

    ctx.save();
    roundRectPath(ctx, x, y, w, h, radius);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    ctx.restore();

    if (borderColor) {
      ctx.save();
      roundRectPath(ctx, x + 0.5, y + 0.5, w - 1, h - 1, radius);
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
  }

  var NO_LINE_START = /^[，。！？；：、》」】）.,!?;:)\]]$/;

  function makeFont(weight, style, size, family) {
    return (style ? style + ' ' : '') + (weight || '400') + ' ' + size + 'px ' + family;
  }

  /**
   * Break inline tokens into atomic typographic units (words for Latin, single chars for CJK)
   * and wrap them cleanly within maxWidth.
   */
  function wrapRichTokens(ctx, tokens, maxWidth, baseStyle) {
    var atoms = [];
    for (var i = 0; i < tokens.length; i++) {
      var tok = tokens[i];
      if (tok.type === 'image') continue;
      var text = tok.text || '';
      var parts = text.split('\n');
      for (var p = 0; p < parts.length; p++) {
        if (p > 0) {
          atoms.push({ newline: true });
        }
        var seg = parts[p];
        if (!seg) continue;
        // Split into Latin/number words, spaces, or individual CJK/punctuation chars
        var pieces = seg.match(/[A-Za-z0-9._:/+-]+|\s+|[\s\S]/g) || [];
        for (var j = 0; j < pieces.length; j++) {
          atoms.push({
            text: pieces[j],
            type: tok.type || 'text'
          });
        }
      }
    }

    function atomStyle(type) {
      var weight = baseStyle.weight || '400';
      var italic = baseStyle.italic ? 'italic' : '';
      var size = baseStyle.size;
      var family = baseStyle.family;
      var padX = 0;

      if (type === 'bold') weight = '700';
      else if (type === 'boldItalic') {
        weight = '700';
        italic = 'italic';
      } else if (type === 'italic') italic = 'italic';
      else if (type === 'code') {
        size = Math.max(11, baseStyle.size - 1.5);
        family = MONO_STACK;
        padX = 4;
      } else if (type === 'highlight') {
        weight = '500';
        padX = 2;
      }
      return {
        font: makeFont(weight, italic, size, family),
        size: size,
        padX: padX,
        type: type
      };
    }

    var lines = [];
    var curLine = [];
    var curW = 0;

    function pushLine() {
      lines.push(curLine);
      curLine = [];
      curW = 0;
    }

    for (var a = 0; a < atoms.length; a++) {
      var atom = atoms[a];
      if (atom.newline) {
        pushLine();
        continue;
      }

      var st = atomStyle(atom.type);
      ctx.font = st.font;
      var w = ctx.measureText(atom.text).width + st.padX * 2;

      // Skip leading spaces on a wrapped line
      if (curLine.length === 0 && /^\s+$/.test(atom.text)) {
        continue;
      }

      if (curLine.length > 0 && curW + w > maxWidth) {
        // Kinsoku: allow a tiny overhang for closing punctuation instead of starting a new line with it
        if (NO_LINE_START.test(atom.text) && curW + w <= maxWidth + baseStyle.size * 0.65) {
          curLine.push({ text: atom.text, style: st, width: w });
          curW += w;
          continue;
        }
        pushLine();
        if (/^\s+$/.test(atom.text)) continue;
      }

      // If single long token still exceeds maxWidth, split char by char
      if (curLine.length === 0 && w > maxWidth && atom.text.length > 1) {
        for (var ci = 0; ci < atom.text.length; ci++) {
          var ch = atom.text[ci];
          var cw = ctx.measureText(ch).width;
          if (curLine.length > 0 && curW + cw > maxWidth) {
            pushLine();
          }
          curLine.push({ text: ch, style: st, width: cw });
          curW += cw;
        }
        continue;
      }

      curLine.push({ text: atom.text, style: st, width: w });
      curW += w;
    }

    if (curLine.length > 0 || lines.length === 0) {
      lines.push(curLine);
    }

    // Merge consecutive segments with identical style on each line for crisp highlight/code boxes
    return lines.map(function (line) {
      var merged = [];
      for (var i = 0; i < line.length; i++) {
        var item = line[i];
        var prev = merged[merged.length - 1];
        if (prev && prev.style.type === item.style.type && prev.style.font === item.style.font) {
          prev.text += item.text;
          ctx.font = prev.style.font;
          prev.width = ctx.measureText(prev.text).width + prev.style.padX * 2;
        } else {
          merged.push({
            text: item.text,
            style: item.style,
            width: item.width
          });
        }
      }
      return merged;
    });
  }

  function drawRichLines(ctx, lines, x, startY, lineHeight, tpl, baseColor, align, maxWidth, clipBottom) {
    var y = startY;
    var overflowed = false;

    for (var i = 0; i < lines.length; i++) {
      if (y + lineHeight * 0.85 > clipBottom) {
        overflowed = true;
        break;
      }
      var line = lines[i];
      var totalW = 0;
      for (var j = 0; j < line.length; j++) totalW += line[j].width;

      var drawX = x;
      if (align === 'center') {
        drawX = x + Math.max(0, (maxWidth - totalW) / 2);
      }

      for (var s = 0; s < line.length; s++) {
        var seg = line[s];
        var st = seg.style;
        ctx.font = st.font;
        ctx.textBaseline = 'top';

        if (st.type === 'highlight') {
          ctx.save();
          ctx.fillStyle = tpl.accentSoft;
          roundRectPath(ctx, drawX, y + 1, seg.width, st.size + 4, 3);
          ctx.fill();
          ctx.restore();
        } else if (st.type === 'code') {
          ctx.save();
          ctx.fillStyle = tpl.codeBg;
          roundRectPath(ctx, drawX, y + 1, seg.width, st.size + 4, 4);
          ctx.fill();
          ctx.strokeStyle = tpl.border;
          ctx.lineWidth = 0.75;
          ctx.stroke();
          ctx.restore();
        }

        if (st.type === 'code' || st.type === 'link') {
          ctx.fillStyle = tpl.accent;
        } else if (st.type === 'strike' || st.type === 'italic') {
          ctx.fillStyle = tpl.muted;
        } else {
          ctx.fillStyle = baseColor;
        }

        ctx.fillText(seg.text, drawX + st.padX, y + (st.type === 'code' ? 2 : 0));

        if (st.type === 'link') {
          ctx.save();
          ctx.strokeStyle = tpl.accent;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(drawX, y + st.size + 3);
          ctx.lineTo(drawX + seg.width, y + st.size + 3);
          ctx.stroke();
          ctx.restore();
        } else if (st.type === 'strike') {
          ctx.save();
          ctx.strokeStyle = tpl.muted;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(drawX, y + st.size * 0.56);
          ctx.lineTo(drawX + seg.width, y + st.size * 0.56);
          ctx.stroke();
          ctx.restore();
        }

        drawX += seg.width;
      }
      y += lineHeight;
    }

    return { y: y, overflowed: overflowed };
  }

  /**
   * Draw template background, grain, structural chrome, header eyebrow, page number, and signature footer.
   */
  function drawCardChrome(ctx, tpl, page, opts) {
    var padX = 42;
    var headerY = 34;
    var footerY = LOGICAL_H - 42;

    // 1. Base surface
    ctx.fillStyle = tpl.bg;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // 2. Subtle tactile paper/film grain
    var grain = getGrainPattern(ctx, tpl.dark, tpl.grainAlpha);
    if (grain) {
      ctx.save();
      ctx.fillStyle = grain;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      ctx.restore();
    }

    // 3. Template-specific refined outer framing
    if (tpl.id === 'journal') {
      ctx.save();
      ctx.strokeStyle = tpl.border;
      ctx.lineWidth = 1;
      roundRectPath(ctx, 20.5, 20.5, LOGICAL_W - 41, LOGICAL_H - 41, 6);
      ctx.stroke();
      ctx.restore();
      padX = 44;
      headerY = 40;
      footerY = LOGICAL_H - 44;
    } else if (tpl.id === 'film') {
      // Understated 35mm darkroom border
      ctx.save();
      ctx.strokeStyle = tpl.border;
      ctx.lineWidth = 1;
      ctx.strokeRect(22.5, 22.5, LOGICAL_W - 45, LOGICAL_H - 45);
      // Tiny quiet corner ticks
      ctx.strokeStyle = tpl.accent;
      ctx.globalAlpha = 0.65;
      var tick = 8;
      var corners = [
        [22.5, 22.5, 1, 1],
        [LOGICAL_W - 22.5, 22.5, -1, 1],
        [22.5, LOGICAL_H - 22.5, 1, -1],
        [LOGICAL_W - 22.5, LOGICAL_H - 22.5, -1, -1]
      ];
      for (var c = 0; c < corners.length; c++) {
        var cx = corners[c][0];
        var cy = corners[c][1];
        var dx = corners[c][2];
        var dy = corners[c][3];
        ctx.beginPath();
        ctx.moveTo(cx, cy + dy * tick);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + dx * tick, cy);
        ctx.stroke();
      }
      ctx.restore();
      padX = 44;
      headerY = 40;
      footerY = LOGICAL_H - 44;
    } else if (tpl.id === 'reading') {
      // Quiet top & left literary margin rules
      ctx.save();
      ctx.fillStyle = tpl.accent;
      ctx.globalAlpha = 0.75;
      ctx.fillRect(0, 0, LOGICAL_W, 4);
      ctx.restore();
      padX = 44;
      headerY = 36;
      footerY = LOGICAL_H - 42;
    } else {
      // magazine
      padX = 44;
      headerY = 34;
      footerY = LOGICAL_H - 42;
    }

    // 4. Header bar: Eyebrow (left) + Page Number (right)
    var eyebrow = (opts.eyebrow || '').trim();
    if (!eyebrow && tpl.id === 'film') {
      eyebrow = 'FRAME ' + (page.index + 1 < 10 ? '0' + (page.index + 1) : page.index + 1) + ' · 35MM';
    }
    var showPageNum = opts.showPageNum !== false;

    ctx.save();
    ctx.textBaseline = 'top';
    if (eyebrow) {
      ctx.font = makeFont('500', '', 10.5, tpl.id === 'film' ? MONO_STACK : SANS_STACK);
      ctx.fillStyle = tpl.muted;
      ctx.fillText(eyebrow, padX, headerY);
    }
    if (showPageNum) {
      var numStr = tpl.id === 'magazine' ? 'NO. ' + page.pageNumber : page.pageNumber;
      ctx.font = makeFont('500', '', 10.5, MONO_STACK);
      ctx.fillStyle = tpl.id === 'film' ? tpl.accent : tpl.muted;
      var nw = ctx.measureText(numStr).width;
      ctx.fillText(numStr, LOGICAL_W - padX - nw, headerY);
    }

    // Subtle header hairline divider
    var headerRuleY = headerY + 22;
    ctx.strokeStyle = tpl.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, headerRuleY + 0.5);
    ctx.lineTo(LOGICAL_W - padX, headerRuleY + 0.5);
    ctx.stroke();
    ctx.restore();

    // 5. Footer bar: subtle divider + personal signature
    var footerRuleY = footerY - 12;
    ctx.save();
    ctx.strokeStyle = tpl.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, footerRuleY + 0.5);
    ctx.lineTo(LOGICAL_W - padX, footerRuleY + 0.5);
    ctx.stroke();

    // Small quiet accent mark on bottom-left
    ctx.fillStyle = tpl.accent;
    if (tpl.id === 'journal' || tpl.id === 'reading') {
      ctx.beginPath();
      ctx.arc(padX + 3, footerY + 5, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(padX, footerY + 4, 14, 1.5);
    }

    var leftMeta = tpl.id === 'film' ? 'ANALOG DIARY' : tpl.name;
    ctx.font = makeFont('400', '', 10, SANS_STACK);
    ctx.fillStyle = tpl.muted;
    ctx.textBaseline = 'top';
    ctx.fillText(leftMeta, padX + (tpl.id === 'journal' || tpl.id === 'reading' ? 12 : 22), footerY);

    var signature = (opts.signature || '').trim();
    if (signature) {
      ctx.font = makeFont('500', '', 11, tpl.id === 'reading' ? SERIF_STACK : SANS_STACK);
      ctx.fillStyle = tpl.muted;
      var sw = ctx.measureText(signature).width;
      ctx.fillText(signature, LOGICAL_W - padX - sw, footerY - 0.5);
    }
    ctx.restore();

    return {
      padX: padX,
      contentW: LOGICAL_W - padX * 2,
      startY: headerRuleY + 24,
      clipBottom: footerRuleY - 12
    };
  }

  /**
   * Render a single Xiaohongshu 3:4 card onto a target canvas element.
   * Returns a Promise resolving to { overflowed: boolean, width: number, height: number }.
   */
  function renderCardToCanvas(canvas, page, options) {
    var opts = options || {};
    var tpl = TEMPLATES[opts.template] || TEMPLATES.journal;
    var radius = opts.imageRadius != null ? Number(opts.imageRadius) : 12;
    var assets = opts.assets || null;
    var uploadedImage = opts.uploadedImage || '';
    var coverMode = opts.coverMode || 'cover'; // 'cover' | 'all' | 'none'

    // Collect all image URLs needed for this page
    var hasInlineImage = page.blocks.some(function (b) {
      return b.type === 'image';
    });

    var extraCoverSrc = '';
    if (uploadedImage && coverMode !== 'none') {
      if (coverMode === 'all' || (coverMode === 'cover' && page.isCover)) {
        extraCoverSrc = uploadedImage;
      }
    }

    var urlsToLoad = [];
    if (extraCoverSrc) urlsToLoad.push(extraCoverSrc);
    for (var i = 0; i < page.blocks.length; i++) {
      if (page.blocks[i].type === 'image') {
        var resolved = Parser.resolveImageSrc(page.blocks[i].src, assets);
        if (resolved) urlsToLoad.push(resolved);
      }
    }

    return Promise.all(urlsToLoad.map(loadImage)).then(function (loadedImgs) {
      var imgMap = {};
      for (var u = 0; u < urlsToLoad.length; u++) {
        imgMap[urlsToLoad[u]] = loadedImgs[u];
      }

      canvas.width = EXPORT_W;
      canvas.height = EXPORT_H;
      var ctx = canvas.getContext('2d');
      ctx.save();
      ctx.scale(EXPORT_SCALE, EXPORT_SCALE);

      var layout = drawCardChrome(ctx, tpl, page, opts);
      var x = layout.padX;
      var w = layout.contentW;
      var y = layout.startY;
      var clipBottom = layout.clipBottom;
      var overflowed = false;

      // If user uploaded a custom cover photo and wants it shown on this page:
      // On magazine cover or standard cover, draw it neatly (skipping duplicate inline image if coverMode overrides)
      var injectedCover = false;
      if (extraCoverSrc && imgMap[extraCoverSrc] && !hasInlineImage) {
        var coverH = page.isCover ? 220 : 155;
        if (y + coverH < clipBottom - 60) {
          drawCoverImage(
            ctx,
            imgMap[extraCoverSrc],
            x,
            y,
            w,
            coverH,
            radius,
            tpl.dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)'
          );
          y += coverH + 22;
          injectedCover = true;
        }
      }

      // Render each Markdown block
      for (var bIdx = 0; bIdx < page.blocks.length; bIdx++) {
        if (y > clipBottom - 16) {
          overflowed = true;
          break;
        }
        var block = page.blocks[bIdx];

        if (block.type === 'heading') {
          var isCoverH1 = page.isCover && block.level === 1;
          var hSize = isCoverH1
            ? tpl.id === 'magazine'
              ? 27
              : 24.5
            : block.level === 1
            ? 22
            : block.level === 2
            ? 18.5
            : 16;
          var hLH = Math.round(hSize * 1.42);
          var hAlign = isCoverH1 && tpl.id === 'magazine' ? 'center' : 'left';

          if (bIdx > 0) y += 6;

          // Subtle accent bar above H2 for journal/reading/film
          if (block.level === 2 && tpl.id !== 'magazine') {
            ctx.save();
            ctx.fillStyle = tpl.accent;
            ctx.fillRect(x, y, 22, 2.5);
            ctx.restore();
            y += 10;
          }

          var hLines = wrapRichTokens(ctx, block.tokens, w, {
            size: hSize,
            weight: '700',
            family: tpl.titleFont
          });
          var hRes = drawRichLines(ctx, hLines, x, y, hLH, tpl, tpl.ink, hAlign, w, clipBottom);
          y = hRes.y;
          if (hRes.overflowed) overflowed = true;

          // Editorial underline rule on Magazine Cover H1
          if (isCoverH1) {
            ctx.save();
            ctx.fillStyle = tpl.accent;
            if (hAlign === 'center') {
              ctx.fillRect(x + (w - 36) / 2, y + 8, 36, 2);
            } else {
              ctx.fillRect(x, y + 8, 32, 2);
            }
            ctx.restore();
            y += 22;
          } else {
            y += 12;
          }
          continue;
        }

        if (block.type === 'image') {
          // If user uploaded custom cover photo & we're on cover page, allow custom photo to replace demo photo smoothly
          var targetSrc =
            extraCoverSrc && !injectedCover && page.isCover
              ? extraCoverSrc
              : Parser.resolveImageSrc(block.src, assets);
          var imgObj = imgMap[targetSrc];
          if (imgObj) {
            var remaining = clipBottom - y;
            var imgH = Math.min(page.isCover ? 232 : 196, Math.max(120, remaining - 48));
            if (y + imgH > clipBottom) {
              overflowed = true;
              break;
            }
            drawCoverImage(
              ctx,
              imgObj,
              x,
              y,
              w,
              imgH,
              radius,
              tpl.dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.06)'
            );
            y += imgH + 8;

            var cap = block.title || block.alt;
            if (cap && y + 18 <= clipBottom) {
              ctx.save();
              ctx.font = makeFont('400', '', 11, SANS_STACK);
              ctx.fillStyle = tpl.muted;
              ctx.textBaseline = 'top';
              var capLines = wrapRichTokens(ctx, [{ type: 'text', text: cap }], w - 20, {
                size: 11,
                weight: '400',
                family: SANS_STACK
              });
              var capRes = drawRichLines(ctx, capLines.slice(0, 2), x + 10, y, 16, tpl, tpl.muted, 'center', w - 20, clipBottom);
              y = capRes.y + 10;
              ctx.restore();
            } else {
              y += 10;
            }
          }
          continue;
        }

        if (block.type === 'paragraph') {
          var pSize = tpl.id === 'reading' ? 15 : 14.5;
          var pLH = Math.round(pSize * 1.75);
          var pLines = wrapRichTokens(ctx, block.tokens, w, {
            size: pSize,
            weight: '400',
            family: tpl.bodyFont
          });
          var pRes = drawRichLines(ctx, pLines, x, y, pLH, tpl, tpl.ink, 'left', w, clipBottom);
          y = pRes.y + 13;
          if (pRes.overflowed) overflowed = true;
          continue;
        }

        if (block.type === 'blockquote') {
          var qSize = 14;
          var qLH = 24;
          var qPadX = 16;
          var qPadY = 13;
          var innerW = w - qPadX * 2 - 4;
          var allQLines = [];
          for (var qp = 0; qp < block.paragraphs.length; qp++) {
            var ls = wrapRichTokens(ctx, block.paragraphs[qp].tokens, innerW, {
              size: qSize,
              weight: '400',
              family: SERIF_STACK
            });
            for (var ql = 0; ql < ls.length; ql++) allQLines.push(ls[ql]);
          }
          var boxH = allQLines.length * qLH + qPadY * 2;
          if (y + Math.min(boxH, 60) > clipBottom) {
            overflowed = true;
            break;
          }
          var drawBoxH = Math.min(boxH, clipBottom - y);

          ctx.save();
          ctx.fillStyle = tpl.surface;
          roundRectPath(ctx, x, y, w, drawBoxH, 6);
          ctx.fill();

          // Left accent bar
          ctx.fillStyle = tpl.accent;
          roundRectPath(ctx, x, y, 3, drawBoxH, 1.5);
          ctx.fill();

          // Subtle literary quotation glyph for reading template
          if (tpl.id === 'reading') {
            ctx.font = '700 32px Georgia, serif';
            ctx.fillStyle = tpl.accent;
            ctx.globalAlpha = 0.22;
            ctx.textBaseline = 'top';
            ctx.fillText('“', x + w - 28, y + 2);
          }
          ctx.restore();

          var qRes = drawRichLines(
            ctx,
            allQLines,
            x + qPadX + 2,
            y + qPadY,
            qLH,
            tpl,
            tpl.muted,
            'left',
            innerW,
            clipBottom
          );
          y = Math.max(y + drawBoxH, qRes.y) + 15;
          if (qRes.overflowed || boxH > drawBoxH) overflowed = true;
          continue;
        }

        if (block.type === 'list') {
          var lSize = 14.2;
          var lLH = 24;
          var indent = 20;
          var startNum = block.start || 1;
          for (var li = 0; li < block.items.length; li++) {
            if (y + lLH > clipBottom) {
              overflowed = true;
              break;
            }
            var marker = block.ordered ? String(startNum + li) + '.' : '•';
            ctx.save();
            ctx.font = makeFont('600', '', block.ordered ? 13 : 15, SANS_STACK);
            ctx.fillStyle = tpl.accent;
            ctx.textBaseline = 'top';
            ctx.fillText(marker, x + 2, y + (block.ordered ? 1 : -0.5));
            ctx.restore();

            var itemLines = wrapRichTokens(ctx, block.items[li].tokens, w - indent, {
              size: lSize,
              weight: '400',
              family: tpl.bodyFont
            });
            var lRes = drawRichLines(ctx, itemLines, x + indent, y, lLH, tpl, tpl.ink, 'left', w - indent, clipBottom);
            y = lRes.y + 7;
            if (lRes.overflowed) {
              overflowed = true;
              break;
            }
          }
          y += 8;
          continue;
        }

        if (block.type === 'code') {
          var cLines = (block.code || '').split('\n');
          var cFont = makeFont('400', '', 12, MONO_STACK);
          var cLH = 19.5;
          var cPad = 14;
          var headerBarH = block.lang ? 22 : 0;
          var cBoxH = cLines.length * cLH + cPad * 2 + headerBarH;
          if (y + 48 > clipBottom) {
            overflowed = true;
            break;
          }
          var clippedH = Math.min(cBoxH, clipBottom - y);

          ctx.save();
          ctx.fillStyle = tpl.codeBg;
          roundRectPath(ctx, x, y, w, clippedH, 6);
          ctx.fill();
          ctx.strokeStyle = tpl.border;
          ctx.lineWidth = 1;
          ctx.stroke();

          var codeTextY = y + cPad;
          if (block.lang) {
            ctx.font = makeFont('500', '', 9.5, MONO_STACK);
            ctx.fillStyle = tpl.muted;
            ctx.textBaseline = 'top';
            ctx.fillText(block.lang.toUpperCase(), x + cPad, y + 7);
            ctx.strokeStyle = tpl.border;
            ctx.beginPath();
            ctx.moveTo(x, y + headerBarH + 0.5);
            ctx.lineTo(x + w, y + headerBarH + 0.5);
            ctx.stroke();
            codeTextY = y + headerBarH + 11;
          }

          ctx.font = cFont;
          ctx.fillStyle = tpl.codeText;
          ctx.textBaseline = 'top';
          for (var cl = 0; cl < cLines.length; cl++) {
            if (codeTextY + cLH > y + clippedH - 4) {
              overflowed = true;
              break;
            }
            // Truncate cleanly if a code line is wider than card
            var lineText = cLines[cl];
            var maxCodeW = w - cPad * 2;
            if (ctx.measureText(lineText).width > maxCodeW) {
              while (lineText.length > 3 && ctx.measureText(lineText + '…').width > maxCodeW) {
                lineText = lineText.slice(0, -1);
              }
              lineText += '…';
            }
            ctx.fillText(lineText, x + cPad, codeTextY);
            codeTextY += cLH;
          }
          ctx.restore();
          y += clippedH + 15;
          continue;
        }

        if (block.type === 'table') {
          var colCount = Math.max(1, block.headers.length);
          var colW = w / colCount;
          var tFont = 12.2;
          var tLH = 18;
          var cellPadX = 8;
          var cellPadY = 7;

          // Header row
          var headerRowH = 30;
          if (y + headerRowH > clipBottom) {
            overflowed = true;
            break;
          }
          ctx.save();
          ctx.fillStyle = tpl.surface;
          roundRectPath(ctx, x, y, w, headerRowH, 4);
          ctx.fill();
          ctx.strokeStyle = tpl.border;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x, y + headerRowH + 0.5);
          ctx.lineTo(x + w, y + headerRowH + 0.5);
          ctx.stroke();
          ctx.restore();

          for (var hc = 0; hc < colCount; hc++) {
            var hCellLines = wrapRichTokens(ctx, block.headers[hc].tokens, colW - cellPadX * 2, {
              size: tFont,
              weight: '600',
              family: SANS_STACK
            });
            drawRichLines(
              ctx,
              hCellLines.slice(0, 1),
              x + hc * colW + cellPadX,
              y + cellPadY,
              tLH,
              tpl,
              tpl.ink,
              'left',
              colW - cellPadX * 2,
              clipBottom
            );
          }
          y += headerRowH;

          // Data rows
          for (var r = 0; r < block.rows.length; r++) {
            var rowWrapped = [];
            var maxLines = 1;
            for (var rc = 0; rc < colCount; rc++) {
              var cell = block.rows[r][rc] || { tokens: [] };
              var wrapped = wrapRichTokens(ctx, cell.tokens, colW - cellPadX * 2, {
                size: tFont,
                weight: '400',
                family: SANS_STACK
              });
              rowWrapped.push(wrapped);
              if (wrapped.length > maxLines) maxLines = wrapped.length;
            }
            var rowH = maxLines * tLH + cellPadY * 2;
            if (y + rowH > clipBottom) {
              overflowed = true;
              break;
            }
            for (var rc2 = 0; rc2 < colCount; rc2++) {
              drawRichLines(
                ctx,
                rowWrapped[rc2],
                x + rc2 * colW + cellPadX,
                y + cellPadY,
                tLH,
                tpl,
                tpl.ink,
                'left',
                colW - cellPadX * 2,
                clipBottom
              );
            }
            ctx.save();
            ctx.strokeStyle = tpl.border;
            ctx.lineWidth = 0.75;
            ctx.beginPath();
            ctx.moveTo(x, y + rowH + 0.5);
            ctx.lineTo(x + w, y + rowH + 0.5);
            ctx.stroke();
            ctx.restore();
            y += rowH;
          }
          y += 14;
          continue;
        }
      }

      ctx.restore();
      return {
        overflowed: overflowed,
        width: EXPORT_W,
        height: EXPORT_H
      };
    });
  }

  function canvasToPngUint8Array(canvas) {
    return new Promise(function (resolve, reject) {
      if (canvas.toBlob) {
        canvas.toBlob(function (blob) {
          if (!blob) {
            reject(new Error('PNG export failed'));
            return;
          }
          var reader = new FileReader();
          reader.onload = function () {
            resolve(new Uint8Array(reader.result));
          };
          reader.onerror = function () {
            reject(new Error('Failed reading PNG blob'));
          };
          reader.readAsArrayBuffer(blob);
        }, 'image/png');
      } else {
        try {
          var dataUrl = canvas.toDataURL('image/png');
          var bin = atob(dataUrl.split(',')[1]);
          var arr = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          resolve(arr);
        } catch (err) {
          reject(err);
        }
      }
    });
  }

  var api = {
    LOGICAL_W: LOGICAL_W,
    LOGICAL_H: LOGICAL_H,
    EXPORT_W: EXPORT_W,
    EXPORT_H: EXPORT_H,
    EXPORT_SCALE: EXPORT_SCALE,
    TEMPLATES: TEMPLATES,
    renderCardToCanvas: renderCardToCanvas,
    canvasToPngUint8Array: canvasToPngUint8Array
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.ContentStudio = root.ContentStudio || {};
  root.ContentStudio.XhsRenderer = api;
})(typeof window !== 'undefined' ? window : globalThis);
