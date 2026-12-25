/**
 * Content Studio — Zero-dependency Standard ZIP Builder (STORE method 0 + CRC32)
 * Ideal for packaging PNG images offline (PNGs are already compressed) with zero external libs.
 */
(function (root) {
  'use strict';

  var CRC_TABLE = (function () {
    var table = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) {
        c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    var crc = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function encodeUtf8(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(str);
    }
    var utf8 = unescape(encodeURIComponent(str));
    var arr = new Uint8Array(utf8.length);
    for (var i = 0; i < utf8.length; i++) {
      arr[i] = utf8.charCodeAt(i);
    }
    return arr;
  }

  function writeU16(buf, offset, val) {
    buf[offset] = val & 0xff;
    buf[offset + 1] = (val >>> 8) & 0xff;
  }

  function writeU32(buf, offset, val) {
    buf[offset] = val & 0xff;
    buf[offset + 1] = (val >>> 8) & 0xff;
    buf[offset + 2] = (val >>> 16) & 0xff;
    buf[offset + 3] = (val >>> 24) & 0xff;
  }

  function getDosDateTime(date) {
    var d = date || new Date();
    var year = Math.max(1980, d.getFullYear()) - 1980;
    var month = d.getMonth() + 1;
    var day = d.getDate();
    var hours = d.getHours();
    var mins = d.getMinutes();
    var secs = Math.floor(d.getSeconds() / 2);
    return {
      dosDate: ((year & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f),
      dosTime: ((hours & 0x1f) << 11) | ((mins & 0x3f) << 5) | (secs & 0x1f)
    };
  }

  /**
   * Build a standard ZIP Uint8Array from an array of { name: string, data: Uint8Array }.
   */
  function buildZip(entries) {
    var list = entries || [];
    var now = getDosDateTime(new Date());
    var localParts = [];
    var centralParts = [];
    var offset = 0;

    for (var i = 0; i < list.length; i++) {
      var entry = list[i];
      var nameBytes = encodeUtf8(entry.name);
      var dataBytes =
        entry.data instanceof Uint8Array ? entry.data : new Uint8Array(entry.data || 0);
      var checksum = crc32(dataBytes);
      var size = dataBytes.length;

      // Local File Header (30 bytes + filename)
      var localHeader = new Uint8Array(30 + nameBytes.length);
      writeU32(localHeader, 0, 0x04034b50); // signature
      writeU16(localHeader, 4, 20); // version needed
      writeU16(localHeader, 6, 0x0800); // UTF-8 filename flag
      writeU16(localHeader, 8, 0); // method: STORE
      writeU16(localHeader, 10, now.dosTime);
      writeU16(localHeader, 12, now.dosDate);
      writeU32(localHeader, 14, checksum);
      writeU32(localHeader, 18, size);
      writeU32(localHeader, 22, size);
      writeU16(localHeader, 26, nameBytes.length);
      writeU16(localHeader, 28, 0); // extra length
      localHeader.set(nameBytes, 30);

      localParts.push(localHeader);
      localParts.push(dataBytes);

      // Central Directory Header (46 bytes + filename)
      var centralHeader = new Uint8Array(46 + nameBytes.length);
      writeU32(centralHeader, 0, 0x02014b50); // signature
      writeU16(centralHeader, 4, 20); // version made by
      writeU16(centralHeader, 6, 20); // version needed
      writeU16(centralHeader, 8, 0x0800); // UTF-8 flag
      writeU16(centralHeader, 10, 0); // method: STORE
      writeU16(centralHeader, 12, now.dosTime);
      writeU16(centralHeader, 14, now.dosDate);
      writeU32(centralHeader, 16, checksum);
      writeU32(centralHeader, 20, size);
      writeU32(centralHeader, 24, size);
      writeU16(centralHeader, 28, nameBytes.length);
      writeU16(centralHeader, 30, 0); // extra length
      writeU16(centralHeader, 32, 0); // comment length
      writeU16(centralHeader, 34, 0); // disk start
      writeU16(centralHeader, 36, 0); // internal attrs
      writeU32(centralHeader, 38, 0); // external attrs
      writeU32(centralHeader, 42, offset); // local header offset
      centralHeader.set(nameBytes, 46);

      centralParts.push(centralHeader);
      offset += localHeader.length + dataBytes.length;
    }

    var centralSize = 0;
    for (var c = 0; c < centralParts.length; c++) {
      centralSize += centralParts[c].length;
    }

    // End of Central Directory Record (22 bytes)
    var eocd = new Uint8Array(22);
    writeU32(eocd, 0, 0x06054b50); // signature
    writeU16(eocd, 4, 0); // disk number
    writeU16(eocd, 6, 0); // cd start disk
    writeU16(eocd, 8, list.length);
    writeU16(eocd, 10, list.length);
    writeU32(eocd, 12, centralSize);
    writeU32(eocd, 16, offset);
    writeU16(eocd, 20, 0); // comment length

    var totalLen = offset + centralSize + eocd.length;
    var out = new Uint8Array(totalLen);
    var pos = 0;

    for (var lp = 0; lp < localParts.length; lp++) {
      out.set(localParts[lp], pos);
      pos += localParts[lp].length;
    }
    for (var cp = 0; cp < centralParts.length; cp++) {
      out.set(centralParts[cp], pos);
      pos += centralParts[cp].length;
    }
    out.set(eocd, pos);

    return out;
  }

  function buildZipBlob(entries) {
    var bytes = buildZip(entries);
    return new Blob([bytes], { type: 'application/zip' });
  }

  var api = {
    crc32: crc32,
    buildZip: buildZip,
    buildZipBlob: buildZipBlob
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.ContentStudio = root.ContentStudio || {};
  root.ContentStudio.ZipBuilder = api;
})(typeof window !== 'undefined' ? window : globalThis);
