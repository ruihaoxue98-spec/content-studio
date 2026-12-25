/**
 * Content Studio — Zero-dependency Markdown AST & Inline Parser
 * Supports headings, paragraphs, blockquotes, lists, code blocks,
 * tables, standalone images with captions, horizontal rules, and rich inline syntax.
 */
(function (root) {
  'use strict';

  function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeUrl(url) {
    if (!url) return '';
    var trimmed = String(url).trim();
    if (/^(javascript|vbscript|file):/i.test(trimmed)) {
      return '#';
    }
    if (/^data:/i.test(trimmed) && !/^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,/i.test(trimmed)) {
      return '#';
    }
    return trimmed;
  }

  function resolveImageSrc(src, assetsMap) {
    if (!src) return '';
    var trimmed = String(src).trim();
    var assets = assetsMap || (root.ContentStudio && root.ContentStudio.DEMO_ASSETS) || {};

    if (/^demo:([a-z0-9_-]+)$/i.test(trimmed)) {
      var key = trimmed.slice(5).toLowerCase();
      if (assets[key]) return assets[key];
    }
    if (trimmed === 'assets/reading-desk.jpg' || trimmed === './assets/reading-desk.jpg') {
      if (assets.reading) return assets.reading;
    }
    if (trimmed === 'assets/kyoto-cafe.jpg' || trimmed === './assets/kyoto-cafe.jpg') {
      if (assets.travel) return assets.travel;
    }
    return sanitizeUrl(trimmed);
  }

  /**
   * Tokenize inline Markdown:
   * `code`, ***boldItalic***, **bold**, ==highlight==, ~~strike~~, *italic*, [label](url), ![alt](src)
   */
  function parseInline(text) {
    if (!text) return [];
    var tokens = [];
    var src = String(text);
    var pos = 0;
    var len = src.length;

    var patterns = [
      { type: 'code', re: /^`([^`\n]+)`/ },
      { type: 'image', re: /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/ },
      { type: 'link', re: /^\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/ },
      { type: 'boldItalic', re: /^\*\*\*([^\s*](?:[^*]*?[^\s*])?)\*\*\*/ },
      { type: 'bold', re: /^\*\*([^\s*](?:[^*]*?[^\s*])?)\*\*/ },
      { type: 'bold', re: /^__([^\s_](?:[^_]*?[^\s_])?)__/ },
      { type: 'highlight', re: /^==([^=\n]+)==/ },
      { type: 'strike', re: /^~~([^~\n]+)~~/ },
      { type: 'italic', re: /^\*([^\s*](?:[^*\n]*?[^\s*])?)\*/ }
    ];

    var plainBuf = '';
    function flushPlain() {
      if (plainBuf) {
        tokens.push({ type: 'text', text: plainBuf });
        plainBuf = '';
      }
    }

    while (pos < len) {
      var ch = src[pos];

      // Handle escaped Markdown characters
      if (ch === '\\' && pos + 1 < len && /[\\`*_{}[\]()#+\-.!~=]/.test(src[pos + 1])) {
        plainBuf += src[pos + 1];
        pos += 2;
        continue;
      }

      var matched = false;
      if (ch === '`' || ch === '!' || ch === '[' || ch === '*' || ch === '_' || ch === '=' || ch === '~') {
        var slice = src.slice(pos);
        for (var i = 0; i < patterns.length; i++) {
          var p = patterns[i];
          var m = p.re.exec(slice);
          if (m) {
            flushPlain();
            if (p.type === 'code') {
              tokens.push({ type: 'code', text: m[1] });
            } else if (p.type === 'image') {
              tokens.push({ type: 'image', alt: m[1] || '', src: m[2] || '', title: m[3] || '' });
            } else if (p.type === 'link') {
              tokens.push({ type: 'link', text: m[1], href: sanitizeUrl(m[2]), title: m[3] || '' });
            } else {
              tokens.push({ type: p.type, text: m[1] });
            }
            pos += m[0].length;
            matched = true;
            break;
          }
        }
      }

      if (!matched) {
        plainBuf += ch;
        pos += 1;
      }
    }

    flushPlain();
    return tokens;
  }

  function isHrLine(line) {
    return /^\s*(?:[-*_]\s*){3,}$/.test(line);
  }

  function isHeadingLine(line) {
    return /^\s{0,3}(#{1,4})\s+(.+?)\s*#*$/.test(line);
  }

  function isFenceStart(line) {
    return /^\s{0,3}(```|~~~)\s*([a-zA-Z0-9_+-]*)\s*$/.exec(line);
  }

  function isBlockquoteLine(line) {
    return /^\s{0,3}>\s?/.test(line);
  }

  function isUnorderedListLine(line) {
    return /^\s*[-*+]\s+(.+)$/.exec(line);
  }

  function isOrderedListLine(line) {
    return /^\s*(\d+)\.\s+(.+)$/.exec(line);
  }

  function isStandaloneImageLine(line) {
    return /^\s*!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)\s*$/.exec(line);
  }

  function splitTableRow(line) {
    var trimmed = line.trim();
    if (trimmed.charAt(0) === '|') trimmed = trimmed.slice(1);
    if (trimmed.charAt(trimmed.length - 1) === '|') trimmed = trimmed.slice(0, -1);
    return trimmed.split('|').map(function (cell) {
      return cell.trim();
    });
  }

  function isTableSeparatorLine(line) {
    if (!line || line.indexOf('|') === -1) return false;
    var cells = splitTableRow(line);
    if (cells.length === 0) return false;
    return cells.every(function (cell) {
      return /^:?-{2,}:?$/.test(cell);
    });
  }

  function parseTableAligns(line) {
    return splitTableRow(line).map(function (cell) {
      var left = cell.charAt(0) === ':';
      var right = cell.charAt(cell.length - 1) === ':';
      if (left && right) return 'center';
      if (right) return 'right';
      return 'left';
    });
  }

  /**
   * Parse Markdown string into structured block AST.
   */
  function parseBlocks(markdown) {
    if (!markdown) return [];
    var lines = String(markdown).replace(/\r\n?/g, '\n').split('\n');
    var blocks = [];
    var i = 0;
    var n = lines.length;

    while (i < n) {
      var line = lines[i];

      // Skip blank lines
      if (/^\s*$/.test(line)) {
        i++;
        continue;
      }

      // 1. Fenced code block
      var fence = isFenceStart(line);
      if (fence) {
        var marker = fence[1];
        var lang = fence[2] || '';
        var codeLines = [];
        i++;
        while (i < n) {
          var endRe = new RegExp('^\\s{0,3}' + marker + '\\s*$');
          if (endRe.test(lines[i])) {
            i++;
            break;
          }
          codeLines.push(lines[i]);
          i++;
        }
        blocks.push({
          type: 'code',
          lang: lang,
          code: codeLines.join('\n')
        });
        continue;
      }

      // 2. Horizontal rule (also serves as manual page break in XHS mode)
      if (isHrLine(line)) {
        blocks.push({ type: 'hr' });
        i++;
        continue;
      }

      // 3. Heading H1-H4
      var hm = /^\s{0,3}(#{1,4})\s+(.+?)\s*#*$/.exec(line);
      if (hm) {
        var hText = hm[2].trim();
        blocks.push({
          type: 'heading',
          level: hm[1].length,
          text: hText,
          tokens: parseInline(hText)
        });
        i++;
        continue;
      }

      // 4. Standalone image with caption
      var imgMatch = isStandaloneImageLine(line);
      if (imgMatch) {
        blocks.push({
          type: 'image',
          alt: (imgMatch[1] || '').trim(),
          src: (imgMatch[2] || '').trim(),
          title: (imgMatch[3] || '').trim()
        });
        i++;
        continue;
      }

      // 5. Blockquote
      if (isBlockquoteLine(line)) {
        var qLines = [];
        while (i < n && isBlockquoteLine(lines[i])) {
          qLines.push(lines[i].replace(/^\s{0,3}>\s?/, ''));
          i++;
        }
        var qParagraphs = [];
        var curBuf = [];
        for (var q = 0; q < qLines.length; q++) {
          if (/^\s*$/.test(qLines[q])) {
            if (curBuf.length) {
              var pText = curBuf.join('\n').trim();
              qParagraphs.push({ text: pText, tokens: parseInline(pText) });
              curBuf = [];
            }
          } else {
            curBuf.push(qLines[q].trim());
          }
        }
        if (curBuf.length) {
          var lastText = curBuf.join('\n').trim();
          qParagraphs.push({ text: lastText, tokens: parseInline(lastText) });
        }
        if (qParagraphs.length) {
          blocks.push({
            type: 'blockquote',
            text: qParagraphs.map(function (p) { return p.text; }).join('\n'),
            paragraphs: qParagraphs
          });
        }
        continue;
      }

      // 6. GFM Table
      if (line.indexOf('|') !== -1 && i + 1 < n && isTableSeparatorLine(lines[i + 1])) {
        var headersRaw = splitTableRow(line);
        var aligns = parseTableAligns(lines[i + 1]);
        var headers = headersRaw.map(function (cell) {
          return { text: cell, tokens: parseInline(cell) };
        });
        i += 2;
        var rows = [];
        while (i < n && !/^\s*$/.test(lines[i]) && lines[i].indexOf('|') !== -1) {
          var rowCells = splitTableRow(lines[i]);
          var normalized = [];
          for (var c = 0; c < headers.length; c++) {
            var val = rowCells[c] != null ? rowCells[c] : '';
            normalized.push({ text: val, tokens: parseInline(val) });
          }
          rows.push(normalized);
          i++;
        }
        blocks.push({
          type: 'table',
          headers: headers,
          aligns: aligns,
          rows: rows
        });
        continue;
      }

      // 7. Unordered list
      var ulMatch = isUnorderedListLine(line);
      if (ulMatch) {
        var ulItems = [];
        while (i < n) {
          var um = isUnorderedListLine(lines[i]);
          if (!um) break;
          var itemText = um[1].trim();
          ulItems.push({ text: itemText, tokens: parseInline(itemText) });
          i++;
        }
        blocks.push({
          type: 'list',
          ordered: false,
          items: ulItems
        });
        continue;
      }

      // 8. Ordered list
      var olMatch = isOrderedListLine(line);
      if (olMatch) {
        var olItems = [];
        var startNum = parseInt(olMatch[1], 10) || 1;
        while (i < n) {
          var om = isOrderedListLine(lines[i]);
          if (!om) break;
          var oText = om[2].trim();
          olItems.push({ text: oText, tokens: parseInline(oText) });
          i++;
        }
        blocks.push({
          type: 'list',
          ordered: true,
          start: startNum,
          items: olItems
        });
        continue;
      }

      // 9. Paragraph
      var pLines = [];
      while (i < n) {
        var cur = lines[i];
        if (
          /^\s*$/.test(cur) ||
          isFenceStart(cur) ||
          isHrLine(cur) ||
          isHeadingLine(cur) ||
          isStandaloneImageLine(cur) ||
          isBlockquoteLine(cur) ||
          isUnorderedListLine(cur) ||
          isOrderedListLine(cur) ||
          (cur.indexOf('|') !== -1 && i + 1 < n && isTableSeparatorLine(lines[i + 1]))
        ) {
          break;
        }
        pLines.push(cur.trim());
        i++;
      }
      var paraText = pLines.join('\n').trim();
      if (paraText) {
        blocks.push({
          type: 'paragraph',
          text: paraText,
          tokens: parseInline(paraText)
        });
      }
    }

    return blocks;
  }

  function stripMarkdown(markdown) {
    if (!markdown) return '';
    return String(markdown)
      .replace(/```[\s\S]*?```/g, '')
      .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[#>*_`~=-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function countWords(markdown) {
    var plain = stripMarkdown(markdown);
    if (!plain) {
      return { total: 0, cjk: 0, latin: 0, readingMinutes: 1 };
    }
    var cjkMatches = plain.match(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g);
    var cjk = cjkMatches ? cjkMatches.length : 0;
    var nonCjk = plain.replace(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g, ' ').trim();
    var latinWords = nonCjk ? nonCjk.split(/\s+/).filter(Boolean).length : 0;
    var total = cjk + latinWords;
    var readingMinutes = Math.max(1, Math.ceil(total / 350));
    return {
      total: total,
      cjk: cjk,
      latin: latinWords,
      readingMinutes: readingMinutes
    };
  }

  var api = {
    parseBlocks: parseBlocks,
    parseInline: parseInline,
    escapeHtml: escapeHtml,
    sanitizeUrl: sanitizeUrl,
    resolveImageSrc: resolveImageSrc,
    stripMarkdown: stripMarkdown,
    countWords: countWords
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.ContentStudio = root.ContentStudio || {};
  root.ContentStudio.MarkdownParser = api;
})(typeof window !== 'undefined' ? window : globalThis);
