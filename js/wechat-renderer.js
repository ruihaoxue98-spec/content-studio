/**
 * Content Studio — WeChat Official Account Inline-CSS Renderer
 * Produces 100% inline-styled HTML (<section> root, zero <style> tags, zero CSS vars)
 * so pasted content retains exact typography & aesthetics inside mp.weixin.qq.com.
 */
(function (root) {
  'use strict';

  var Parser =
    (root.ContentStudio && root.ContentStudio.MarkdownParser) ||
    (typeof require === 'function' ? require('./markdown-parser.js') : null);

  function hexToRgba(hex, alpha) {
    var clean = String(hex || '#3D5A4C').replace('#', '').trim();
    if (clean.length === 3) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
      clean = '3D5A4C';
    }
    var r = parseInt(clean.slice(0, 2), 16);
    var g = parseInt(clean.slice(2, 4), 16);
    var b = parseInt(clean.slice(4, 6), 16);
    return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
  }

  var THEMES = {
    paper: {
      id: 'paper',
      name: '极简纸感',
      tagline: '温润留白 · 日常随笔',
      defaultAccent: '#3D5A4C',
      fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif',
      headingFont: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif',
      monoFont: '"JetBrains Mono", "SFMono-Regular", Menlo, Consolas, monospace',
      bg: '#FFFFFF',
      text: '#2B2926',
      muted: '#78736A',
      softBg: '#F7F5F0',
      border: '#E5E0D6',
      codeBg: '#F6F4EE',
      codeText: '#33302B',
      tableHeaderBg: '#F4F1EA',
      letterSpacing: '0.04em'
    },
    magazine: {
      id: 'magazine',
      name: '杂志衬线',
      tagline: '书卷雅致 · 深度长文',
      defaultAccent: '#8C5338',
      fontFamily: '"Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", Georgia, serif',
      headingFont: '"Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", Georgia, serif',
      monoFont: '"JetBrains Mono", Menlo, Consolas, monospace',
      bg: '#FFFFFF',
      text: '#242220',
      muted: '#7B746C',
      softBg: '#FAF8F4',
      border: '#E2DBD0',
      codeBg: '#F8F6F1',
      codeText: '#36322D',
      tableHeaderBg: '#F7F4EE',
      letterSpacing: '0.05em'
    },
    slate: {
      id: 'slate',
      name: '清爽科技灰',
      tagline: '冷静克制 · 复盘方法论',
      defaultAccent: '#355070',
      fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", "Segoe UI", "Microsoft YaHei", sans-serif',
      headingFont: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", "Segoe UI", sans-serif',
      monoFont: '"JetBrains Mono", "SFMono-Regular", Menlo, Consolas, monospace',
      bg: '#FFFFFF',
      text: '#222831',
      muted: '#687382',
      softBg: '#F4F6F8',
      border: '#DFE4EA',
      codeBg: '#F3F5F7',
      codeText: '#263238',
      tableHeaderBg: '#EEF2F6',
      letterSpacing: '0.03em'
    }
  };

  var ACCENT_PRESETS = [
    { name: '松烟绿', value: '#3D5A4C' },
    { name: '赭石棕', value: '#8C5338' },
    { name: '靛青蓝', value: '#355070' },
    { name: '墨炭黑', value: '#2B2A28' },
    { name: '焦糖琥珀', value: '#9A6B32' },
    { name: '豆沙灰红', value: '#8B4A4A' }
  ];

  function renderInlineTokens(tokens, ctx) {
    if (!tokens || !tokens.length) return '';
    var esc = Parser.escapeHtml;
    var t = ctx.theme;
    var accent = ctx.accent;

    return tokens
      .map(function (tok) {
        if (tok.type === 'text') {
          return esc(tok.text).replace(/\n/g, '<br />');
        }
        if (tok.type === 'bold') {
          return (
            '<strong style="font-weight: 700; color: ' +
            t.text +
            ';">' +
            esc(tok.text) +
            '</strong>'
          );
        }
        if (tok.type === 'italic') {
          return (
            '<em style="font-style: italic; color: ' +
            t.muted +
            ';">' +
            esc(tok.text) +
            '</em>'
          );
        }
        if (tok.type === 'boldItalic') {
          return (
            '<strong style="font-weight: 700; font-style: italic; color: ' +
            accent +
            ';">' +
            esc(tok.text) +
            '</strong>'
          );
        }
        if (tok.type === 'strike') {
          return (
            '<del style="text-decoration: line-through; color: ' +
            t.muted +
            ';">' +
            esc(tok.text) +
            '</del>'
          );
        }
        if (tok.type === 'highlight') {
          if (t.id === 'magazine') {
            return (
              '<span style="background-color: ' +
              hexToRgba(accent, 0.1) +
              '; border-bottom: 1.5px solid ' +
              hexToRgba(accent, 0.55) +
              '; padding: 1px 4px; color: ' +
              t.text +
              ';">' +
              esc(tok.text) +
              '</span>'
            );
          }
          return (
            '<span style="background-color: ' +
            hexToRgba(accent, 0.14) +
            '; color: ' +
            t.text +
            '; padding: 1px 5px; border-radius: 3px; font-weight: 500;">' +
            esc(tok.text) +
            '</span>'
          );
        }
        if (tok.type === 'code') {
          return (
            '<code style="font-family: ' +
            t.monoFont +
            '; font-size: ' +
            Math.max(12, ctx.fontSize - 2) +
            'px; background-color: ' +
            t.codeBg +
            '; color: ' +
            accent +
            '; padding: 2px 6px; border-radius: 4px; border: 1px solid ' +
            t.border +
            '; word-break: break-all;">' +
            esc(tok.text) +
            '</code>'
          );
        }
        if (tok.type === 'link') {
          return (
            '<a href="' +
            esc(tok.href) +
            '" style="color: ' +
            accent +
            '; text-decoration: none; border-bottom: 1px solid ' +
            hexToRgba(accent, 0.45) +
            '; padding-bottom: 1px; word-break: break-all;">' +
            esc(tok.text) +
            '</a>'
          );
        }
        if (tok.type === 'image') {
          var src = Parser.resolveImageSrc(tok.src, ctx.assets);
          return (
            '<img src="' +
            esc(src) +
            '" alt="' +
            esc(tok.alt) +
            '" style="max-width: 100%; height: auto; border-radius: 6px; vertical-align: middle;" />'
          );
        }
        return esc(tok.text || '');
      })
      .join('');
  }

  function renderHeading(block, ctx) {
    var t = ctx.theme;
    var accent = ctx.accent;
    var fs = ctx.fontSize;
    var content = renderInlineTokens(block.tokens, ctx);

    if (block.level === 1) {
      if (t.id === 'magazine') {
        return (
          '<section style="margin: 8px 0 28px 0; text-align: center; box-sizing: border-box;">' +
          '<section style="width: 36px; height: 2px; background-color: ' +
          accent +
          '; margin: 0 auto 14px auto;"></section>' +
          '<h1 style="margin: 0; font-family: ' +
          t.headingFont +
          '; font-size: ' +
          (fs + 7) +
          'px; font-weight: 700; line-height: 1.4; color: ' +
          t.text +
          '; letter-spacing: 0.06em;">' +
          content +
          '</h1>' +
          '<section style="width: 100%; height: 1px; background-color: ' +
          t.border +
          '; margin: 18px 0 0 0;"></section>' +
          '</section>'
        );
      }
      if (t.id === 'slate') {
        return (
          '<section style="margin: 6px 0 26px 0; box-sizing: border-box;">' +
          '<section style="width: 32px; height: 3px; background-color: ' +
          accent +
          '; border-radius: 2px; margin: 0 0 12px 0;"></section>' +
          '<h1 style="margin: 0; font-family: ' +
          t.headingFont +
          '; font-size: ' +
          (fs + 7) +
          'px; font-weight: 700; line-height: 1.38; color: ' +
          t.text +
          '; letter-spacing: 0.02em;">' +
          content +
          '</h1>' +
          '</section>'
        );
      }
      // paper
      return (
        '<section style="margin: 6px 0 26px 0; padding-bottom: 14px; border-bottom: 1px solid ' +
        t.border +
        '; box-sizing: border-box;">' +
        '<h1 style="margin: 0; font-family: ' +
        t.headingFont +
        '; font-size: ' +
        (fs + 6) +
        'px; font-weight: 700; line-height: 1.42; color: ' +
        t.text +
        '; letter-spacing: 0.04em;">' +
        content +
        '</h1>' +
        '</section>'
      );
    }

    if (block.level === 2) {
      if (t.id === 'magazine') {
        return (
          '<section style="margin: 34px 0 18px 0; text-align: center; box-sizing: border-box;">' +
          '<h2 style="margin: 0; display: inline-block; font-family: ' +
          t.headingFont +
          '; font-size: ' +
          (fs + 3) +
          'px; font-weight: 700; line-height: 1.45; color: ' +
          t.text +
          '; letter-spacing: 0.08em; padding-bottom: 8px; border-bottom: 1.5px solid ' +
          accent +
          ';">' +
          content +
          '</h2>' +
          '</section>'
        );
      }
      if (t.id === 'slate') {
        return (
          '<section style="margin: 32px 0 16px 0; padding: 8px 14px; background-color: ' +
          t.softBg +
          '; border-left: 3px solid ' +
          accent +
          '; border-radius: 0 4px 4px 0; box-sizing: border-box;">' +
          '<h2 style="margin: 0; font-family: ' +
          t.headingFont +
          '; font-size: ' +
          (fs + 2) +
          'px; font-weight: 700; line-height: 1.45; color: ' +
          t.text +
          '; letter-spacing: 0.03em;">' +
          content +
          '</h2>' +
          '</section>'
        );
      }
      // paper
      return (
        '<h2 style="margin: 32px 0 16px 0; padding-left: 12px; border-left: 3px solid ' +
        accent +
        '; font-family: ' +
        t.headingFont +
        '; font-size: ' +
        (fs + 3) +
        'px; font-weight: 700; line-height: 1.45; color: ' +
        t.text +
        '; letter-spacing: 0.04em; box-sizing: border-box;">' +
        content +
        '</h2>'
      );
    }

    if (block.level === 3) {
      return (
        '<h3 style="margin: 24px 0 12px 0; font-family: ' +
        t.headingFont +
        '; font-size: ' +
        (fs + 1) +
        'px; font-weight: 700; line-height: 1.5; color: ' +
        accent +
        '; letter-spacing: 0.03em; box-sizing: border-box;">' +
        (t.id === 'paper' ? '<span style="margin-right: 6px; opacity: 0.75;">·</span>' : '') +
        content +
        '</h3>'
      );
    }

    return (
      '<h4 style="margin: 20px 0 10px 0; font-family: ' +
      t.headingFont +
      '; font-size: ' +
      fs +
      'px; font-weight: 700; line-height: 1.5; color: ' +
      t.muted +
      '; letter-spacing: 0.04em; box-sizing: border-box;">' +
      content +
      '</h4>'
    );
  }

  function renderBlockquote(block, ctx) {
    var t = ctx.theme;
    var accent = ctx.accent;
    var fs = Math.max(13, ctx.fontSize - 1);

    var inner = block.paragraphs
      .map(function (p, idx) {
        var mb = idx < block.paragraphs.length - 1 ? '10px' : '0';
        return (
          '<p style="margin: 0 0 ' +
          mb +
          ' 0; font-size: ' +
          fs +
          'px; line-height: ' +
          ctx.lineHeight +
          '; color: ' +
          t.muted +
          '; letter-spacing: ' +
          t.letterSpacing +
          ';">' +
          renderInlineTokens(p.tokens, ctx) +
          '</p>'
        );
      })
      .join('');

    if (t.id === 'magazine') {
      return (
        '<blockquote style="margin: 22px 0; padding: 16px 20px; border-top: 1px solid ' +
        t.border +
        '; border-bottom: 1px solid ' +
        t.border +
        '; background-color: ' +
        t.softBg +
        '; box-sizing: border-box;">' +
        '<section style="font-family: Georgia, serif; font-size: 24px; line-height: 1; color: ' +
        hexToRgba(accent, 0.55) +
        '; margin: 0 0 6px 0;">“</section>' +
        inner +
        '</blockquote>'
      );
    }

    return (
      '<blockquote style="margin: 20px 0; padding: 14px 18px; background-color: ' +
      t.softBg +
      '; border-left: 3px solid ' +
      accent +
      '; border-radius: 0 6px 6px 0; box-sizing: border-box;">' +
      inner +
      '</blockquote>'
    );
  }

  function renderList(block, ctx) {
    var t = ctx.theme;
    var accent = ctx.accent;
    var start = block.start || 1;

    var itemsHtml = block.items
      .map(function (item, idx) {
        var marker = block.ordered
          ? '<span style="display: inline-block; min-width: 22px; color: ' +
            accent +
            '; font-weight: 600; font-size: ' +
            Math.max(13, ctx.fontSize - 1) +
            'px; margin-right: 4px;">' +
            (start + idx) +
            '.</span>'
          : '<span style="display: inline-block; width: 16px; color: ' +
            accent +
            '; font-weight: 700; margin-right: 4px;">•</span>';

        return (
          '<section style="margin: 0 0 9px 0; padding-left: 2px; font-size: ' +
          ctx.fontSize +
          'px; line-height: ' +
          ctx.lineHeight +
          '; color: ' +
          t.text +
          '; letter-spacing: ' +
          t.letterSpacing +
          '; box-sizing: border-box;">' +
          marker +
          '<span>' +
          renderInlineTokens(item.tokens, ctx) +
          '</span>' +
          '</section>'
        );
      })
      .join('');

    return (
      '<section style="margin: 14px 0 20px 0; box-sizing: border-box;">' +
      itemsHtml +
      '</section>'
    );
  }

  function renderCodeBlock(block, ctx) {
    var t = ctx.theme;
    var esc = Parser.escapeHtml;
    var langLabel = block.lang ? esc(block.lang.toUpperCase()) : 'TEXT';

    return (
      '<section style="margin: 20px 0; border-radius: 6px; border: 1px solid ' +
      t.border +
      '; background-color: ' +
      t.codeBg +
      '; overflow: hidden; box-sizing: border-box;">' +
      '<section style="padding: 6px 14px; border-bottom: 1px solid ' +
      t.border +
      '; font-family: ' +
      t.monoFont +
      '; font-size: 11px; letter-spacing: 0.08em; color: ' +
      t.muted +
      ';">' +
      langLabel +
      '</section>' +
      '<pre style="margin: 0; padding: 14px 16px; overflow-x: auto; font-family: ' +
      t.monoFont +
      '; font-size: ' +
      Math.max(12, ctx.fontSize - 2) +
      'px; line-height: 1.65; color: ' +
      t.codeText +
      '; white-space: pre; box-sizing: border-box;"><code style="font-family: ' +
      t.monoFont +
      '; background: transparent; padding: 0; border: none; color: ' +
      t.codeText +
      ';">' +
      esc(block.code) +
      '</code></pre>' +
      '</section>'
    );
  }

  function renderTable(block, ctx) {
    var t = ctx.theme;
    var fs = Math.max(13, ctx.fontSize - 1);
    var isMagazine = t.id === 'magazine';
    var cellBorder = isMagazine
      ? 'border-bottom: 1px solid ' + t.border + ';'
      : 'border: 1px solid ' + t.border + ';';

    var theadCells = block.headers
      .map(function (cell, idx) {
        var align = block.aligns[idx] || 'left';
        return (
          '<th style="padding: 10px 12px; text-align: ' +
          align +
          '; font-weight: 600; font-size: ' +
          fs +
          'px; color: ' +
          t.text +
          '; background-color: ' +
          t.tableHeaderBg +
          '; ' +
          (isMagazine
            ? 'border-top: 1.5px solid ' + t.text + '; border-bottom: 1px solid ' + t.text + ';'
            : cellBorder) +
          ' box-sizing: border-box;">' +
          renderInlineTokens(cell.tokens, ctx) +
          '</th>'
        );
      })
      .join('');

    var bodyRows = block.rows
      .map(function (row, rIdx) {
        var rowBg = !isMagazine && rIdx % 2 === 1 ? t.softBg : '#FFFFFF';
        var tds = row
          .map(function (cell, cIdx) {
            var align = block.aligns[cIdx] || 'left';
            return (
              '<td style="padding: 9px 12px; text-align: ' +
              align +
              '; font-size: ' +
              fs +
              'px; line-height: 1.6; color: ' +
              t.text +
              '; background-color: ' +
              rowBg +
              '; ' +
              cellBorder +
              ' box-sizing: border-box;">' +
              renderInlineTokens(cell.tokens, ctx) +
              '</td>'
            );
          })
          .join('');
        return '<tr>' + tds + '</tr>';
      })
      .join('');

    return (
      '<section style="margin: 22px 0; overflow-x: auto; box-sizing: border-box;">' +
      '<table style="width: 100%; border-collapse: collapse; border-spacing: 0; font-family: ' +
      t.fontFamily +
      '; box-sizing: border-box;">' +
      '<thead><tr>' +
      theadCells +
      '</tr></thead>' +
      '<tbody>' +
      bodyRows +
      '</tbody>' +
      '</table>' +
      '</section>'
    );
  }

  function renderImageBlock(block, ctx) {
    var t = ctx.theme;
    var esc = Parser.escapeHtml;
    var src = Parser.resolveImageSrc(block.src, ctx.assets);
    var caption = block.title || block.alt;

    var captionHtml = caption
      ? '<p style="margin: 10px 0 0 0; text-align: center; font-size: 12.5px; line-height: 1.5; color: ' +
        t.muted +
        '; letter-spacing: 0.04em;">' +
        '— ' +
        esc(caption) +
        ' —' +
        '</p>'
      : '';

    return (
      '<section style="margin: 24px 0; text-align: center; box-sizing: border-box;">' +
      '<img src="' +
      esc(src) +
      '" alt="' +
      esc(block.alt) +
      '" style="display: block; width: 100%; max-width: 100%; height: auto; border-radius: 6px; margin: 0 auto;" />' +
      captionHtml +
      '</section>'
    );
  }

  function renderHr(ctx) {
    var t = ctx.theme;
    if (t.id === 'magazine') {
      return (
        '<section style="margin: 28px 0; text-align: center; color: ' +
        t.muted +
        '; font-size: 13px; letter-spacing: 0.5em; opacity: 0.65;">· · ·</section>'
      );
    }
    return (
      '<section style="margin: 26px 0; height: 1px; background-color: ' +
      t.border +
      ';"></section>'
    );
  }

  function renderWechatHtml(markdown, options) {
    var opts = options || {};
    var theme = THEMES[opts.theme] || THEMES.paper;
    var fontSize = Number(opts.fontSize) || 15;
    var lineHeight = Number(opts.lineHeight) || 1.8;
    var accent = opts.accentColor || theme.defaultAccent;
    var assets = opts.assets || null;

    var blocks = Parser.parseBlocks(markdown || '');
    var ctx = {
      theme: theme,
      fontSize: fontSize,
      lineHeight: lineHeight,
      accent: accent,
      assets: assets
    };

    var bodyHtml = blocks
      .map(function (block) {
        switch (block.type) {
          case 'heading':
            return renderHeading(block, ctx);
          case 'paragraph':
            return (
              '<p style="margin: 0 0 18px 0; font-size: ' +
              fontSize +
              'px; line-height: ' +
              lineHeight +
              '; color: ' +
              theme.text +
              '; letter-spacing: ' +
              theme.letterSpacing +
              '; text-align: justify; word-break: break-word; box-sizing: border-box;">' +
              renderInlineTokens(block.tokens, ctx) +
              '</p>'
            );
          case 'blockquote':
            return renderBlockquote(block, ctx);
          case 'list':
            return renderList(block, ctx);
          case 'code':
            return renderCodeBlock(block, ctx);
          case 'table':
            return renderTable(block, ctx);
          case 'image':
            return renderImageBlock(block, ctx);
          case 'hr':
            return renderHr(ctx);
          default:
            return '';
        }
      })
      .join('\n');

    return (
      '<section data-content-studio="wechat" style="margin: 0 auto; padding: 24px 20px; background-color: ' +
      theme.bg +
      '; font-family: ' +
      theme.fontFamily +
      '; font-size: ' +
      fontSize +
      'px; line-height: ' +
      lineHeight +
      '; color: ' +
      theme.text +
      '; letter-spacing: ' +
      theme.letterSpacing +
      '; box-sizing: border-box; -webkit-font-smoothing: antialiased;">' +
      bodyHtml +
      '</section>'
    );
  }

  /**
   * Copy rendered inline-CSS HTML to clipboard for pasting directly into WeChat Editor.
   * Uses modern ClipboardItem API with robust execCommand('copy') fallback for file:// pages.
   */
  function copyWechatHtml(html, plainText) {
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === 'function' &&
      typeof ClipboardItem !== 'undefined'
    ) {
      try {
        var htmlBlob = new Blob([html], { type: 'text/html' });
        var textBlob = new Blob([plainText || ''], { type: 'text/plain' });
        return navigator.clipboard
          .write([new ClipboardItem({ 'text/html': htmlBlob, 'text/plain': textBlob })])
          .then(function () {
            return { ok: true, method: 'clipboard-api' };
          })
          .catch(function () {
            return legacyCopyHtml(html);
          });
      } catch (e) {
        return Promise.resolve(legacyCopyHtml(html));
      }
    }
    return Promise.resolve(legacyCopyHtml(html));
  }

  function legacyCopyHtml(html) {
    if (typeof document === 'undefined') {
      return { ok: false, method: 'none' };
    }
    var container = document.createElement('div');
    container.setAttribute('contenteditable', 'true');
    container.style.position = 'fixed';
    container.style.left = '-99999px';
    container.style.top = '0';
    container.style.opacity = '0';
    container.style.pointerEvents = 'none';
    container.innerHTML = html;
    document.body.appendChild(container);

    var selection = window.getSelection();
    var range = document.createRange();
    range.selectNodeContents(container);
    selection.removeAllRanges();
    selection.addRange(range);

    var success = false;
    try {
      success = document.execCommand('copy');
    } catch (err) {
      success = false;
    }

    selection.removeAllRanges();
    document.body.removeChild(container);
    return { ok: success, method: 'execCommand' };
  }

  var api = {
    THEMES: THEMES,
    ACCENT_PRESETS: ACCENT_PRESETS,
    hexToRgba: hexToRgba,
    renderWechatHtml: renderWechatHtml,
    copyWechatHtml: copyWechatHtml
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.ContentStudio = root.ContentStudio || {};
  root.ContentStudio.WechatRenderer = api;
})(typeof window !== 'undefined' ? window : globalThis);
