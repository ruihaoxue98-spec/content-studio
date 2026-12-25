/**
 * Content Studio — Xiaohongshu 3:4 Smart Pagination Engine
 * Supports manual pagination via `---` and automatic character/visual-weight pagination
 * that preserves semantic blocks, avoids orphan headings, and splits long paragraphs cleanly.
 */
(function (root) {
  'use strict';

  var Parser =
    (root.ContentStudio && root.ContentStudio.MarkdownParser) ||
    (typeof require === 'function' ? require('./markdown-parser.js') : null);

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatPageNumber(index, total) {
    return pad2(index + 1) + '/' + pad2(Math.max(1, total));
  }

  /**
   * Estimate visual character weight of a Markdown block on a 3:4 card.
   */
  function estimateBlockWeight(block) {
    if (!block) return 0;
    switch (block.type) {
      case 'heading': {
        var mult = block.level === 1 ? 1.65 : block.level === 2 ? 1.35 : 1.2;
        return Math.ceil((block.text || '').length * mult) + (block.level === 1 ? 38 : 26);
      }
      case 'paragraph':
        return (block.text || '').length + 18;
      case 'blockquote':
        return Math.ceil((block.text || '').length * 1.15) + 32;
      case 'list': {
        var sum = 14;
        for (var i = 0; i < block.items.length; i++) {
          sum += (block.items[i].text || '').length + 18;
        }
        return sum;
      }
      case 'code': {
        var lines = (block.code || '').split('\n').length;
        return lines * 26 + 38;
      }
      case 'table': {
        var rows = (block.rows ? block.rows.length : 0) + 1;
        return rows * 34 + 26;
      }
      case 'image':
        return 118;
      case 'hr':
        return 12;
      default:
        return 20;
    }
  }

  function countPageChars(blocks) {
    var total = 0;
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      if (b.type === 'heading' || b.type === 'paragraph' || b.type === 'blockquote') {
        total += (b.text || '').length;
      } else if (b.type === 'list') {
        for (var j = 0; j < b.items.length; j++) {
          total += (b.items[j].text || '').length;
        }
      } else if (b.type === 'code') {
        total += (b.code || '').length;
      } else if (b.type === 'table') {
        total += b.headers.reduce(function (acc, c) { return acc + (c.text || '').length; }, 0);
        for (var r = 0; r < b.rows.length; r++) {
          for (var c = 0; c < b.rows[r].length; c++) {
            total += (b.rows[r][c].text || '').length;
          }
        }
      }
    }
    return total;
  }

  /**
   * Split an overly long paragraph along natural Chinese/English sentence boundaries.
   */
  function splitLongParagraph(block, maxBudget) {
    var text = block.text || '';
    if (text.length <= maxBudget) return [block];

    var sentences = text.match(/[^。！？!?\n]+[。！？!?\n]*/g) || [text];
    var chunks = [];
    var current = '';

    for (var i = 0; i < sentences.length; i++) {
      var s = sentences[i];
      if (current && current.length + s.length > maxBudget) {
        chunks.push(current.trim());
        current = s;
      } else {
        current += s;
      }
      // Hard-split single ultra-long sentence without punctuation
      while (current.length > maxBudget) {
        chunks.push(current.slice(0, maxBudget).trim());
        current = current.slice(maxBudget);
      }
    }
    if (current.trim()) {
      chunks.push(current.trim());
    }

    return chunks.map(function (chunk) {
      return {
        type: 'paragraph',
        text: chunk,
        tokens: Parser.parseInline(chunk)
      };
    });
  }

  /**
   * Split a long list into smaller list blocks if it exceeds the available budget.
   */
  function splitLongList(block, maxBudget) {
    var totalWeight = estimateBlockWeight(block);
    if (totalWeight <= maxBudget || block.items.length <= 1) {
      return [block];
    }
    var parts = [];
    var startNum = block.start || 1;
    var curItems = [];
    var curWeight = 14;
    var curStart = startNum;

    for (var i = 0; i < block.items.length; i++) {
      var item = block.items[i];
      var iw = (item.text || '').length + 18;
      if (curItems.length > 0 && curWeight + iw > maxBudget) {
        parts.push({
          type: 'list',
          ordered: block.ordered,
          start: curStart,
          items: curItems
        });
        curStart += curItems.length;
        curItems = [item];
        curWeight = 14 + iw;
      } else {
        curItems.push(item);
        curWeight += iw;
      }
    }
    if (curItems.length > 0) {
      parts.push({
        type: 'list',
        ordered: block.ordered,
        start: curStart,
        items: curItems
      });
    }
    return parts;
  }

  /**
   * Paginate Markdown text or AST blocks into Xiaohongshu 3:4 card pages.
   * @param {string|Array} input Markdown text or parsed blocks
   * @param {object} options { mode: 'manual'|'auto', maxCharsPerPage: number }
   */
  function paginate(input, options) {
    var opts = options || {};
    var mode = opts.mode === 'auto' ? 'auto' : 'manual';
    var maxChars = Math.max(120, Math.min(420, Number(opts.maxCharsPerPage) || 220));
    var rawBlocks = typeof input === 'string' ? Parser.parseBlocks(input) : (input || []);

    var pagesBlocks = [];

    if (mode === 'manual') {
      var current = [];
      for (var i = 0; i < rawBlocks.length; i++) {
        var b = rawBlocks[i];
        if (b.type === 'hr') {
          if (current.length > 0) {
            pagesBlocks.push(current);
            current = [];
          }
        } else {
          current.push(b);
        }
      }
      if (current.length > 0) {
        pagesBlocks.push(current);
      }
    } else {
      // Auto mode: ignore `hr` forced breaks and reflow by visual character budget
      var normalized = [];
      var splitThreshold = Math.max(100, maxChars - 24);
      for (var k = 0; k < rawBlocks.length; k++) {
        var blk = rawBlocks[k];
        if (blk.type === 'hr') continue;
        if (blk.type === 'paragraph') {
          var pParts = splitLongParagraph(blk, splitThreshold);
          for (var pi = 0; pi < pParts.length; pi++) normalized.push(pParts[pi]);
        } else if (blk.type === 'list') {
          var lParts = splitLongList(blk, maxChars);
          for (var li = 0; li < lParts.length; li++) normalized.push(lParts[li]);
        } else {
          normalized.push(blk);
        }
      }

      var curPage = [];
      var curWeight = 0;

      for (var m = 0; m < normalized.length; m++) {
        var block = normalized[m];
        var weight = estimateBlockWeight(block);
        var nextBlock = m + 1 < normalized.length ? normalized[m + 1] : null;
        var nextWeight = nextBlock ? estimateBlockWeight(nextBlock) : 0;

        // Avoid orphan heading at the bottom of a card: only place a heading on the
        // current page if it AND its immediately following block both fit.
        var orphanHeading =
          block.type === 'heading' &&
          curPage.length > 0 &&
          curWeight + weight + nextWeight > maxChars;

        // Keep an opening sole heading paired with its immediately following block
        var soleHeadingNeedsPair =
          curPage.length === 1 && curPage[0].type === 'heading';

        if (
          curPage.length > 0 &&
          !soleHeadingNeedsPair &&
          (curWeight + weight > maxChars || orphanHeading)
        ) {
          pagesBlocks.push(curPage);
          curPage = [block];
          curWeight = weight;
        } else {
          curPage.push(block);
          curWeight += weight;
        }
      }
      if (curPage.length > 0) {
        pagesBlocks.push(curPage);
      }
    }

    if (pagesBlocks.length === 0) {
      pagesBlocks.push([
        {
          type: 'paragraph',
          text: '在左侧输入 Markdown 内容，即可实时生成 3:4 图文卡片。',
          tokens: Parser.parseInline('在左侧输入 Markdown 内容，即可实时生成 3:4 图文卡片。')
        }
      ]);
    }

    var total = pagesBlocks.length;
    return pagesBlocks.map(function (blocks, idx) {
      return {
        index: idx,
        total: total,
        pageNumber: formatPageNumber(idx, total),
        isCover: idx === 0,
        blocks: blocks,
        charCount: countPageChars(blocks)
      };
    });
  }

  var api = {
    paginate: paginate,
    estimateBlockWeight: estimateBlockWeight,
    formatPageNumber: formatPageNumber
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.ContentStudio = root.ContentStudio || {};
  root.ContentStudio.XhsPaginator = api;
})(typeof window !== 'undefined' ? window : globalThis);
