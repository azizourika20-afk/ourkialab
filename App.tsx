import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  FlaskConical,
  Plus,
  Calculator,
  FileSpreadsheet,
  FileText,
  History,
  Settings as SettingsIcon,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Search,
  Calendar,
  Eye,
  RotateCcw,
  Save,
  Info,
  X,
  ChevronRight,
  Sparkles,
  Beaker,
  ClipboardCheck,
  Sliders,
  Download,
  ArrowUpRight,
  Menu,
  Check,
  HelpCircle
} from 'lucide-react';

// ============================================================================
// 0. SELF-CONTAINED EXACT DECIMAL ARITHMETIC ENGINE (ES2015 Compatible)
// ============================================================================

class ExactDecimal {
  constructor(value = 0) {
    if (value instanceof ExactDecimal) {
      this.sign = value.sign;
      this.digits = value.digits;
      return;
    }
    const str = String(value).trim();
    if (!/^[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/.test(str)) {
      throw new Error('Invalid decimal string');
    }
    const parsed = ExactDecimal.parseToScaled(str);
    this.sign = parsed.sign;
    this.digits = parsed.digits;
  }

  static stripLeadingZeros(s) {
    return s.replace(/^0+/, '') || '0';
  }

  static compareMag(a, b) {
    const x = ExactDecimal.stripLeadingZeros(a);
    const y = ExactDecimal.stripLeadingZeros(b);
    if (x.length !== y.length) return x.length > y.length ? 1 : -1;
    if (x === y) return 0;
    return x > y ? 1 : -1;
  }

  static addMag(a, b) {
    let i = a.length - 1;
    let j = b.length - 1;
    let carry = 0;
    let out = '';
    while (i >= 0 || j >= 0 || carry > 0) {
      const da = i >= 0 ? a.charCodeAt(i--) - 48 : 0;
      const db = j >= 0 ? b.charCodeAt(j--) - 48 : 0;
      const sum = da + db + carry;
      out = String(sum % 10) + out;
      carry = Math.floor(sum / 10);
    }
    return ExactDecimal.stripLeadingZeros(out);
  }

  // Assumes |a| >= |b|
  static subMag(a, b) {
    let i = a.length - 1;
    let j = b.length - 1;
    let borrow = 0;
    let out = '';
    while (i >= 0) {
      let diff = a.charCodeAt(i--) - 48 - borrow - (j >= 0 ? b.charCodeAt(j--) - 48 : 0);
      if (diff < 0) {
        diff += 10;
        borrow = 1;
      } else {
        borrow = 0;
      }
      out = String(diff) + out;
    }
    return ExactDecimal.stripLeadingZeros(out);
  }

  static mulMag(a, b) {
    const x = ExactDecimal.stripLeadingZeros(a);
    const y = ExactDecimal.stripLeadingZeros(b);
    if (x === '0' || y === '0') return '0';
    const res = new Array(x.length + y.length).fill(0);
    for (let i = x.length - 1; i >= 0; i--) {
      const da = x.charCodeAt(i) - 48;
      for (let j = y.length - 1; j >= 0; j--) {
        const db = y.charCodeAt(j) - 48;
        const p = da * db + res[i + j + 1];
        res[i + j + 1] = p % 10;
        res[i + j] += Math.floor(p / 10);
      }
    }
    return ExactDecimal.stripLeadingZeros(res.join(''));
  }

  // Integer division with half-up rounding: round(num / den)
  static divRoundHalfUp(numStr, denStr) {
    const num = ExactDecimal.stripLeadingZeros(numStr);
    const den = ExactDecimal.stripLeadingZeros(denStr);
    if (den === '0') throw new Error('Division by zero');
    if (num === '0') return '0';

    let quot = '';
    let rem = '0';
    for (let i = 0; i < num.length; i++) {
      rem = ExactDecimal.stripLeadingZeros(rem + num[i]);
      let q = 0;
      while (ExactDecimal.compareMag(rem, den) >= 0) {
        rem = ExactDecimal.subMag(rem, den);
        q++;
      }
      quot += String(q);
    }
    quot = ExactDecimal.stripLeadingZeros(quot);

    // Round half-up: check if 2 * rem >= den
    const twiceRem = ExactDecimal.addMag(rem, rem);
    if (ExactDecimal.compareMag(twiceRem, den) >= 0) {
      quot = ExactDecimal.addMag(quot, '1');
    }
    return quot;
  }

  static parseToScaled(str) {
    let s = str.trim();
    let sign = 1;
    if (s.startsWith('-')) {
      sign = -1;
      s = s.slice(1);
    } else if (s.startsWith('+')) {
      s = s.slice(1);
    }

    let exp = 0;
    const eIdx = s.search(/[eE]/);
    if (eIdx !== -1) {
      exp = parseInt(s.slice(eIdx + 1), 10);
      s = s.slice(0, eIdx);
    }

    const parts = s.split('.');
    const intPart = parts[0] || '0';
    const fracPart = parts[1] || '';
    const rawDigits = ExactDecimal.stripLeadingZeros(intPart + fracPart);
    if (rawDigits === '0') {
      return { sign: 1, digits: '0' };
    }

    const shift = 18 - fracPart.length + exp;
    let digits;
    if (shift >= 0) {
      digits = rawDigits + '0'.repeat(shift);
    } else {
      const cut = -shift;
      if (cut >= rawDigits.length) {
        digits = '0';
      } else {
        digits = rawDigits.slice(0, rawDigits.length - cut);
      }
    }
    digits = ExactDecimal.stripLeadingZeros(digits);
    return { sign: digits === '0' ? 1 : sign, digits };
  }

  static fromRaw(sign, digits) {
    const d = new ExactDecimal('0');
    const clean = ExactDecimal.stripLeadingZeros(digits);
    d.sign = clean === '0' ? 1 : sign;
    d.digits = clean;
    return d;
  }

  isFinite() {
    return true;
  }

  compareTo(other) {
    const o = new ExactDecimal(other);
    if (this.digits === '0' && o.digits === '0') return 0;
    if (this.sign !== o.sign) return this.sign > o.sign ? 1 : -1;
    const magCmp = ExactDecimal.compareMag(this.digits, o.digits);
    return this.sign === 1 ? magCmp : -magCmp;
  }

  lte(other) {
    return this.compareTo(other) <= 0;
  }

  lt(other) {
    return this.compareTo(other) < 0;
  }

  plus(other) {
    const o = new ExactDecimal(other);
    if (this.sign === o.sign) {
      return ExactDecimal.fromRaw(this.sign, ExactDecimal.addMag(this.digits, o.digits));
    }
    const cmp = ExactDecimal.compareMag(this.digits, o.digits);
    if (cmp === 0) return ExactDecimal.fromRaw(1, '0');
    if (cmp > 0) {
      return ExactDecimal.fromRaw(this.sign, ExactDecimal.subMag(this.digits, o.digits));
    }
    return ExactDecimal.fromRaw(o.sign, ExactDecimal.subMag(o.digits, this.digits));
  }

  minus(other) {
    const o = new ExactDecimal(other);
    const negO = ExactDecimal.fromRaw(o.digits === '0' ? 1 : -o.sign, o.digits);
    return this.plus(negO);
  }

  times(other) {
    const o = new ExactDecimal(other);
    const prod = ExactDecimal.mulMag(this.digits, o.digits);
    const scaleFactor = '1' + '0'.repeat(18);
    const rounded = ExactDecimal.divRoundHalfUp(prod, scaleFactor);
    const resSign = this.sign * o.sign;
    return ExactDecimal.fromRaw(resSign, rounded);
  }

  dividedBy(other) {
    const o = new ExactDecimal(other);
    if (o.digits === '0') {
      throw new Error('Division by zero');
    }
    const scaledNum = this.digits === '0' ? '0' : this.digits + '0'.repeat(18);
    const rounded = ExactDecimal.divRoundHalfUp(scaledNum, o.digits);
    const resSign = this.sign * o.sign;
    return ExactDecimal.fromRaw(resSign, rounded);
  }

  toFixed(decimals = 3) {
    const dec = Math.max(0, Math.min(18, Number(decimals)));
    const drop = 18 - dec;
    let rounded = this.digits;
    if (drop > 0) {
      const div = '1' + '0'.repeat(drop);
      rounded = ExactDecimal.divRoundHalfUp(this.digits, div);
    }
    const isNeg = this.sign === -1 && rounded !== '0';
    if (dec === 0) {
      return `${isNeg ? '-' : ''}${rounded}`;
    }
    const padded = rounded.padStart(dec + 1, '0');
    const intPart = padded.slice(0, padded.length - dec);
    const fracPart = padded.slice(padded.length - dec);
    return `${isNeg ? '-' : ''}${intPart}.${fracPart}`;
  }

  toString() {
    const full = this.toFixed(10);
    return full.replace(/\.?0+$/, '') || '0';
  }
}

// ============================================================================
// 1. CONSTANTS, TYPES & DEFAULT CONFIGURATION
// ============================================================================

const STORAGE_KEYS = {
  SETTINGS: 'ourikalab_settings_v1',
  HISTORY: 'ourikalab_history_v1',
};

const DEFAULT_SETTINGS = {
  labName: 'OurikaLab Food Quality Control Laboratory',
  defaultBlank: '0.190',
  defaultFactor: '6.38',
  defaultSampleCount: 8,
  decimalPrecision: 3,
  includeFormulaInReports: true,
  showDetailedColumnsInSummary: true,
};

const FACTOR_PRESETS = [
  { label: 'Dairy / Milk (6.38)', value: '6.38' },
  { label: 'General Food / Meat (6.25)', value: '6.25' },
  { label: 'Wheat / Flour (5.70)', value: '5.70' },
  { label: 'Rice (5.95)', value: '5.95' },
  { label: 'Soy / Legumes (5.71)', value: '5.71' },
];

const SAMPLE_QC_DATASET = [
  { name: 'Raw Whole Milk (Tank A)', mass: '1.0245', volume: '4.120', blank: '0.190', factor: '6.38' },
  { name: 'Pasteurized Skim Milk', mass: '1.0510', volume: '4.280', blank: '0.190', factor: '6.38' },
  { name: 'Cheddar Curd Batch #42', mass: '0.5120', volume: '14.650', blank: '0.190', factor: '6.38' },
  { name: 'Greek Strained Yogurt', mass: '0.8450', volume: '9.820', blank: '0.190', factor: '6.38' },
  { name: 'Whey Protein Concentrate', mass: '0.2540', volume: '22.410', blank: '0.190', factor: '6.38' },
  { name: 'UHT Semi-Skimmed Milk', mass: '1.0180', volume: '3.980', blank: '0.190', factor: '6.38' },
  { name: 'Cream Cheese Base', mass: '0.7620', volume: '6.450', blank: '0.190', factor: '6.38' },
  { name: 'Infant Formula Powder', mass: '0.4980', volume: '8.740', blank: '0.190', factor: '6.38' },
];

// ============================================================================
// 2. HIGH-PRECISION KJELDAHL MATHEMATICAL ENGINE (Decimal.js)
// ============================================================================

function normalizeNumberString(val) {
  if (val === null || val === undefined) return '';
  return String(val).trim().replace(',', '.');
}

function calculateKjeldahlRow(row, precision = 3) {
  const fieldErrors = {
    mass: false,
    volume: false,
    blank: false,
    factor: false,
  };

  const rawMass = normalizeNumberString(row.mass);
  const rawVolume = normalizeNumberString(row.volume);
  const rawBlank = normalizeNumberString(row.blank || '0.190') || '0.190';
  const rawFactor = normalizeNumberString(row.factor || '6.38') || '6.38';

  const hasMass = rawMass !== '';
  const hasVolume = rawVolume !== '';
  const hasBlank = rawBlank !== '';
  const hasFactor = rawFactor !== '';

  if (!hasMass && !hasVolume) {
    return {
      isValid: false,
      status: 'empty',
      errorMessage: '',
      proteinFormatted: null,
      details: null,
      fieldErrors,
    };
  }

  let hasInvalidInput = false;
  let errorMsg = '';

  let massDec = null;
  if (!hasMass) {
    fieldErrors.mass = true;
    errorMsg = 'Sample mass M (g) is required.';
  } else {
    try {
      massDec = new ExactDecimal(rawMass);
      if (!massDec.isFinite() || massDec.lte(0)) {
        fieldErrors.mass = true;
        hasInvalidInput = true;
        errorMsg = 'Sample mass M (g) must be greater than zero.';
      }
    } catch (_e) {
      fieldErrors.mass = true;
      hasInvalidInput = true;
      errorMsg = 'Sample mass M (g) is not a valid number.';
    }
  }

  let volDec = null;
  if (!hasVolume) {
    fieldErrors.volume = true;
    if (!errorMsg) errorMsg = 'Titration volume V (mL) is required.';
  } else {
    try {
      volDec = new ExactDecimal(rawVolume);
      if (!volDec.isFinite() || volDec.lt(0)) {
        fieldErrors.volume = true;
        hasInvalidInput = true;
        errorMsg = 'Titration volume V (mL) cannot be negative.';
      }
    } catch (_e) {
      fieldErrors.volume = true;
      hasInvalidInput = true;
      errorMsg = 'Titration volume V (mL) is not a valid number.';
    }
  }

  let blankDec = null;
  if (!hasBlank) {
    fieldErrors.blank = true;
    hasInvalidInput = true;
    errorMsg = 'Blank value B (mL) is required.';
  } else {
    try {
      blankDec = new ExactDecimal(rawBlank);
      if (!blankDec.isFinite() || blankDec.lt(0)) {
        fieldErrors.blank = true;
        hasInvalidInput = true;
        errorMsg = 'Blank value B (mL) cannot be negative.';
      }
    } catch (_e) {
      fieldErrors.blank = true;
      hasInvalidInput = true;
      errorMsg = 'Blank value B (mL) is not a valid number.';
    }
  }

  let factorDec = null;
  if (!hasFactor) {
    fieldErrors.factor = true;
    hasInvalidInput = true;
    errorMsg = 'Protein conversion factor F is required.';
  } else {
    try {
      factorDec = new ExactDecimal(rawFactor);
      if (!factorDec.isFinite() || factorDec.lte(0)) {
        fieldErrors.factor = true;
        hasInvalidInput = true;
        errorMsg = 'Protein conversion factor F must be greater than zero.';
      }
    } catch (_e) {
      fieldErrors.factor = true;
      hasInvalidInput = true;
      errorMsg = 'Protein conversion factor F is not a valid number.';
    }
  }

  if (massDec && volDec && blankDec && !hasInvalidInput && volDec.lt(blankDec)) {
    fieldErrors.volume = true;
    hasInvalidInput = true;
    errorMsg = 'Titration volume V (mL) is less than blank value B (mL).';
  }

  if (hasInvalidInput) {
    return {
      isValid: false,
      status: 'invalid',
      errorMessage: errorMsg || 'Invalid input value.',
      proteinFormatted: null,
      details: null,
      fieldErrors,
    };
  }

  if (!massDec || !volDec || !blankDec || !factorDec) {
    return {
      isValid: false,
      status: 'incomplete',
      errorMessage: errorMsg || 'Missing required measurement.',
      proteinFormatted: null,
      details: null,
      fieldErrors,
    };
  }

  try {
    const netVolume = volDec.minus(blankDec);
    const nitrogenPercent = netVolume.times('0.1').times('1.4007').dividedBy(massDec);
    const proteinExact = netVolume
      .times(factorDec)
      .times('0.1')
      .times('1.4007')
      .dividedBy(massDec);

    const proteinFormatted = proteinExact.toFixed(precision);

    return {
      isValid: true,
      status: 'valid',
      errorMessage: '',
      proteinFormatted,
      details: {
        V: volDec.toString(),
        B: blankDec.toString(),
        M: massDec.toString(),
        F: factorDec.toString(),
        netVolume: netVolume.toFixed(4),
        nitrogenPercent: nitrogenPercent.toFixed(4),
        proteinRounded: proteinFormatted,
      },
      fieldErrors,
    };
  } catch (_err) {
    return {
      isValid: false,
      status: 'invalid',
      errorMessage: 'Arithmetic calculation error (check division or values).',
      proteinFormatted: null,
      details: null,
      fieldErrors,
    };
  }
}

function createEmptyRows(currentSettings = DEFAULT_SETTINGS) {
  const count = Math.max(1, Math.min(24, Number(currentSettings.defaultSampleCount) || 8));
  const defaultBlank = currentSettings.defaultBlank || '0.190';
  const defaultFactor = currentSettings.defaultFactor || '6.38';

  return Array.from({ length: count }, (_, idx) => ({
    id: `row-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    name: `Product ${idx + 1}`,
    mass: '',
    volume: '',
    blank: defaultBlank,
    factor: defaultFactor,
  }));
}

function generateReferenceCode(existingHistory = []) {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const prefix = `OUR-${y}${m}${d}-`;
  const seq = String((existingHistory.length % 999) + 1).padStart(3, '0');
  return `${prefix}${seq}`;
}

function getInitialHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.HISTORY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.error('Error loading history:', e);
  }
  return [];
}

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createZipArchive(files) {
  const encoder = new TextEncoder();
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  files.forEach((file) => {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = encoder.encode(file.content);
    const checksum = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  });

  const centralSize = centralChunks.reduce((sum, arr) => sum + arr.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localChunks, ...centralChunks, eocd], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generates and triggers download of a formatted Excel (.xlsx) laboratory analysis report.
 */
function exportSessionToExcel(sessionData) {
  const {
    reference,
    dateTime,
    labName,
    notes,
    rows,
    precision = 3,
  } = sessionData;

  const evaluated = rows.map((r) => ({
    ...r,
    calc: calculateKjeldahlRow(r, precision),
  }));

  const valid = evaluated.filter((r) => r.calc.isValid);
  const avgStr =
    valid.length > 0
      ? valid
          .reduce(
            (acc, item) => acc.plus(new ExactDecimal(item.calc.proteinFormatted)),
            new ExactDecimal(0)
          )
          .dividedBy(valid.length)
          .toFixed(precision)
      : '—';

  const minRow =
    valid.length > 0
      ? valid.reduce((m, cur) =>
          Number(cur.calc.proteinFormatted) < Number(m.calc.proteinFormatted) ? cur : m
        )
      : null;

  const maxRow =
    valid.length > 0
      ? valid.reduce((m, cur) =>
          Number(cur.calc.proteinFormatted) > Number(m.calc.proteinFormatted) ? cur : m
        )
      : null;

  const parsedDate = new Date(dateTime);
  const formattedDate = parsedDate.toLocaleDateString('en-GB', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const formattedTime = parsedDate.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });

  // Styles:
  // 0: Default
  // 1: Section Title (Dark Navy bold 12pt)
  // 2: Metadata Label (Bold slate)
  // 3: Table Header (White bold 10pt on #1E3A8A dark blue with borders)
  // 4: Data Cell Left/Center (Bordered)
  // 5: Data Cell Right Numeric (Bordered, right-aligned)
  // 6: Protein Result Cell (Bold teal/navy, right-aligned, bordered)

  const sheetRows = [];
  const pushRow = (cells, height = 20) => {
    const rIdx = sheetRows.length + 1;
    const xmlCells = cells
      .map((cell, cIdx) => {
        if (cell === null || cell === undefined || cell === '') return '';
        const ref = `${colIndexToLetter(cIdx)}${rIdx}`;
        const styleAttr = cell.s !== undefined ? ` s="${cell.s}"` : '';
        if (typeof cell.v === 'number' && Number.isFinite(cell.v)) {
          return `<c r="${ref}"${styleAttr}><v>${cell.v}</v></c>`;
        }
        return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${escapeXml(
          cell.v !== undefined ? cell.v : cell
        )}</t></is></c>`;
      })
      .join('');
    sheetRows.push(`<row r="${rIdx}" ht="${height}" customHeight="1">${xmlCells}</row>`);
  };

  pushRow([{ v: 'KJELDAHL PROTEIN ANALYSIS REPORT', s: 1 }], 24);
  pushRow([
    { v: 'Laboratory:', s: 2 },
    { v: labName || 'OurikaLab Food Quality Control Laboratory', s: 0 },
    { v: 'Analysis Reference:', s: 2 },
    { v: reference || '—', s: 0 },
  ], 19);
  pushRow([
    { v: 'Analysis Date:', s: 2 },
    { v: formattedDate, s: 0 },
    { v: 'Analysis Time:', s: 2 },
    { v: formattedTime, s: 0 },
  ], 19);
  pushRow([
    { v: 'Notes:', s: 2 },
    { v: notes || '—', s: 0 },
  ], 19);
  pushRow([], 10);

  pushRow(
    [
      { v: 'No.', s: 3 },
      { v: 'Product Name', s: 3 },
      { v: 'Mass (g)', s: 3 },
      { v: 'Volume (mL)', s: 3 },
      { v: 'Protein (%)', s: 3 },
    ],
    22
  );

  evaluated.forEach((item, index) => {
    const massNum = item.mass ? Number(normalizeNumberString(item.mass)) : null;
    const volNum = item.volume ? Number(normalizeNumberString(item.volume)) : null;
    const pNum = item.calc.isValid ? Number(item.calc.proteinFormatted) : null;

    pushRow(
      [
        { v: index + 1, s: 4 },
        { v: item.name || `Product ${index + 1}`, s: 4 },
        massNum !== null && Number.isFinite(massNum) ? { v: massNum, s: 5 } : { v: '—', s: 5 },
        volNum !== null && Number.isFinite(volNum) ? { v: volNum, s: 5 } : { v: '—', s: 5 },
        pNum !== null ? { v: pNum, s: 6 } : { v: '—', s: 5 },
      ],
      20
    );
  });

  pushRow([], 10);
  pushRow([{ v: 'Batch Summary Statistics', s: 1 }], 22);
  pushRow([
    { v: 'Completed Analyses:', s: 2 },
    { v: `${valid.length} / ${evaluated.length}`, s: 4 },
    { v: 'Average Protein (%):', s: 2 },
    { v: avgStr !== '—' ? Number(avgStr) : '—', s: 6 },
  ], 19);
  pushRow([
    { v: 'Minimum Protein (%):', s: 2 },
    { v: minRow ? `${minRow.calc.proteinFormatted}% (${minRow.name})` : '—', s: 4 },
    { v: 'Maximum Protein (%):', s: 2 },
    { v: maxRow ? `${maxRow.calc.proteinFormatted}% (${maxRow.name})` : '—', s: 4 },
  ], 19);

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Kjeldahl Analysis" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="5">
    <font><sz val="10"/><name val="Calibri"/><color rgb="FF0F172A"/></font>
    <font><b/><sz val="12"/><name val="Calibri"/><color rgb="FF1E3A8A"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/><color rgb="FF334155"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/><color rgb="FF0F766E"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E3A8A"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="7">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>
    <xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>
  </cellXfs>
</styleSheet>`;

  const worksheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>
    <col min="1" max="1" width="8" customWidth="1"/>
    <col min="2" max="2" width="34" customWidth="1"/>
    <col min="3" max="3" width="16" customWidth="1"/>
    <col min="4" max="4" width="16" customWidth="1"/>
    <col min="5" max="5" width="18" customWidth="1"/>
  </cols>
  <sheetData>
    ${sheetRows.join('\n    ')}
  </sheetData>
</worksheet>`;

  const zipBlob = createZipArchive([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { name: 'xl/styles.xml', content: stylesXml },
    { name: 'xl/worksheets/sheet1.xml', content: worksheetXml },
  ]);

  const safeRef = (reference || 'Report').replace(/[^a-zA-Z0-9-_]/g, '_');
  downloadBlob(zipBlob, `OurikaLab_Kjeldahl_${safeRef}.xlsx`);
}

/**
 * Escapes ASCII text for PDF content streams.
 */
function pdfTextEscape(str) {
  return String(str ?? '')
    .replace(/[^\x20-\x7E]/g, (ch) => {
      if (ch === '–' || ch === '—') return '-';
      return ' ';
    })
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

/**
 * Generates and downloads a formatted A4 PDF laboratory report preserving analysis metadata,
 * full sample columns, and batch summary statistics while omitting decorative header/footer,
 * calculation formula section, and signature blocks.
 */
function exportSessionToPDF(sessionData) {
  const {
    reference,
    dateTime,
    labName,
    notes,
    rows,
    precision = 3,
  } = sessionData;

  const evaluated = rows.map((r) => ({
    ...r,
    calc: calculateKjeldahlRow(r, precision),
  }));

  const valid = evaluated.filter((r) => r.calc.isValid);
  const avgStr =
    valid.length > 0
      ? valid
          .reduce(
            (acc, item) => acc.plus(new ExactDecimal(item.calc.proteinFormatted)),
            new ExactDecimal(0)
          )
          .dividedBy(valid.length)
          .toFixed(precision)
      : '—';

  const minRow =
    valid.length > 0
      ? valid.reduce((m, cur) =>
          Number(cur.calc.proteinFormatted) < Number(m.calc.proteinFormatted) ? cur : m
        )
      : null;

  const maxRow =
    valid.length > 0
      ? valid.reduce((m, cur) =>
          Number(cur.calc.proteinFormatted) > Number(m.calc.proteinFormatted) ? cur : m
        )
      : null;

  const parsedDate = new Date(dateTime);
  const formattedDate = parsedDate.toLocaleDateString('en-GB', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const formattedTime = parsedDate.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const ops = [];
  const drawRect = (x, y, w, h, fillRgb, strokeRgb = null) => {
    ops.push('q');
    if (fillRgb) ops.push(`${fillRgb} rg`);
    if (strokeRgb) {
      ops.push(`${strokeRgb} RG 0.6 w`);
    }
    ops.push(
      `${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re ${
        fillRgb && strokeRgb ? 'B' : fillRgb ? 'f' : 'S'
      }`
    );
    ops.push('Q');
  };

  const drawText = (text, x, y, size = 10, font = 'F1', rgb = '0.06 0.09 0.16') => {
    ops.push(
      `BT /${font} ${size} Tf ${rgb} rg 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${pdfTextEscape(
        text
      )}) Tj ET`
    );
  };

  const drawLine = (x1, y1, x2, y2, rgb = '0.80 0.84 0.88', width = 0.8) => {
    ops.push(
      `q ${rgb} RG ${width} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(
        2
      )} l S Q`
    );
  };

  const marginX = 42;
  const tableW = 595.28 - marginX * 2; // 511.28 pt

  // Report Title & Analysis Metadata Section
  drawText('KJELDAHL PROTEIN ANALYSIS REPORT', marginX, 790, 14, 'F2', '0.06 0.09 0.16');
  drawLine(marginX, 780, marginX + tableW, 780, '0.12 0.23 0.54', 1);

  drawRect(marginX, 712, tableW, 58, '0.97 0.98 0.99', '0.82 0.85 0.90');
  drawText('Analysis Reference:', marginX + 12, 754, 9, 'F2', '0.25 0.31 0.40');
  drawText(reference || '-', marginX + 115, 754, 9, 'F2', '0.06 0.09 0.16');

  drawText('Analysis Date & Time:', marginX + 265, 754, 9, 'F2', '0.25 0.31 0.40');
  drawText(`${formattedDate} ${formattedTime}`, marginX + 375, 754, 9, 'F1', '0.06 0.09 0.16');

  drawText('Laboratory:', marginX + 12, 736, 9, 'F2', '0.25 0.31 0.40');
  drawText((labName || 'OurikaLab QC').slice(0, 38), marginX + 75, 736, 9, 'F1', '0.06 0.09 0.16');

  drawText('Notes:', marginX + 12, 719, 9, 'F2', '0.25 0.31 0.40');
  drawText((notes || '-').slice(0, 78), marginX + 52, 719, 9, 'F1', '0.25 0.31 0.40');

  // Results Table with Product Name, Mass, Volume, Protein (%)
  let curY = 672;
  const headerH = 24;
  drawRect(marginX, curY, tableW, headerH, '0.12 0.23 0.54');

  const colNoX = marginX + 8;
  const colNameX = marginX + 36;
  const colMassX = marginX + 275;
  const colVolX = marginX + 345;
  const colProtX = marginX + 430;

  drawText('#', colNoX, curY + 8, 9, 'F2', '1 1 1');
  drawText('Product Name', colNameX, curY + 8, 9, 'F2', '1 1 1');
  drawText('Mass (g)', colMassX, curY + 8, 9, 'F2', '1 1 1');
  drawText('Vol (mL)', colVolX, curY + 8, 9, 'F2', '1 1 1');
  drawText('Protein (%)', colProtX, curY + 8, 9, 'F2', '1 1 1');

  const rowH = 22;
  evaluated.forEach((item, idx) => {
    curY -= rowH;
    const fill = idx % 2 === 1 ? '0.98 0.99 1' : '1 1 1';
    drawRect(marginX, curY, tableW, rowH, fill, '0.84 0.87 0.91');
    drawText(String(idx + 1), colNoX, curY + 7, 9, 'F1', '0.35 0.40 0.48');
    drawText(
      (item.name || `Product ${idx + 1}`).slice(0, 42),
      colNameX,
      curY + 7,
      9,
      'F1',
      '0.06 0.09 0.16'
    );
    drawText(
      item.mass ? normalizeNumberString(item.mass) : '-',
      colMassX,
      curY + 7,
      9,
      'F1',
      '0.15 0.20 0.28'
    );
    drawText(
      item.volume ? normalizeNumberString(item.volume) : '-',
      colVolX,
      curY + 7,
      9,
      'F1',
      '0.15 0.20 0.28'
    );
    drawText(
      item.calc.isValid ? `${item.calc.proteinFormatted}%` : '-',
      colProtX,
      curY + 7,
      9.5,
      'F2',
      '0.06 0.46 0.43'
    );
  });

  // Batch Summary Statistics Section
  curY -= 68;
  drawRect(marginX, curY, tableW, 56, '0.97 0.98 0.99', '0.82 0.85 0.90');
  drawText('Batch Summary Statistics', marginX + 12, curY + 41, 9.5, 'F2', '0.12 0.23 0.54');

  drawText('Completed Analyses:', marginX + 12, curY + 24, 9, 'F2', '0.25 0.31 0.40');
  drawText(`${valid.length} / ${evaluated.length}`, marginX + 115, curY + 24, 9, 'F1', '0.06 0.09 0.16');

  drawText('Average Protein (%):', marginX + 265, curY + 24, 9, 'F2', '0.25 0.31 0.40');
  drawText(
    avgStr !== '-' ? `${avgStr}%` : '-',
    marginX + 370,
    curY + 24,
    9.5,
    'F2',
    '0.06 0.46 0.43'
  );

  drawText('Minimum Protein (%):', marginX + 12, curY + 8, 9, 'F2', '0.25 0.31 0.40');
  drawText(
    minRow ? `${minRow.calc.proteinFormatted}% (${minRow.name.slice(0, 18)})` : '-',
    marginX + 115,
    curY + 8,
    8.5,
    'F1',
    '0.06 0.09 0.16'
  );

  drawText('Maximum Protein (%):', marginX + 265, curY + 8, 9, 'F2', '0.25 0.31 0.40');
  drawText(
    maxRow ? `${maxRow.calc.proteinFormatted}% (${maxRow.name.slice(0, 18)})` : '-',
    marginX + 370,
    curY + 8,
    8.5,
    'F1',
    '0.06 0.09 0.16'
  );

  const streamContent = ops.join('\n');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj',
    `6 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((obj) => {
    offsets.push(pdf.length);
    pdf += `${obj}\n`;
  });

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const pdfBlob = new Blob([pdf], { type: 'application/pdf' });
  const safeRef = (reference || 'Report').replace(/[^a-zA-Z0-9-_]/g, '_');
  downloadBlob(pdfBlob, `OurikaLab_Kjeldahl_${safeRef}.pdf`);
}

function colIndexToLetter(idx) {
  let s = '';
  let n = idx + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

// ============================================================================
// 4. CUSTOM BRAND LOGO COMPONENT
// ============================================================================

function OurikaLabLogo({ compact = false }) {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-[#0F172A] via-[#1E3A8A] to-[#0D9488] shadow-md shadow-teal-950/20 border border-white/15 shrink-0">
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="text-white"
        >
          {/* Kjeldahl Digestion Flask & Molecule Accent */}
          <path
            d="M9 3H15M10 3V8.2L5.4 16.2C4.5 17.7 5.6 19.6 7.3 19.6H16.7C18.4 19.6 19.5 17.7 18.6 16.2L14 8.2V3"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M7.2 15.2H16.8"
            stroke="#2DD4BF"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="12" cy="17.2" r="1.2" fill="#2DD4BF" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-lg tracking-tight text-slate-900">
              Ourika<span className="text-[#0D9488]">Lab</span>
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
              QC
            </span>
          </div>
          <p className="text-[11px] font-medium text-slate-500 tracking-wide">
            Kjeldahl Protein LIMS
          </p>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 5. MAIN APPLICATION COMPONENT
// ============================================================================

export default function App() {
  // Load persisted Settings
  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (saved) return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
    } catch (e) {
      console.error('Error loading settings:', e);
    }
    return DEFAULT_SETTINGS;
  });

  // Load persisted Analysis History
  const [history, setHistory] = useState(() => getInitialHistory());

  // Active Navigation View: 'workspace' | 'results' | 'history' | 'settings'
  const [activeTab, setActiveTab] = useState('workspace');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Current Batch Session State
  const [reference, setReference] = useState(() => generateReferenceCode(getInitialHistory()));
  const [analysisDate, setAnalysisDate] = useState(() => {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  });
  const [batchNotes, setBatchNotes] = useState('');
  const [rows, setRows] = useState(() => createEmptyRows(settings));

  // Explicit "Calculate All" trigger state & visual highlight
  const [batchCalculatedAt, setBatchCalculatedAt] = useState(null);
  const [showValidationErrors, setShowValidationErrors] = useState(false);

  // Modals & Notifications
  const [formulaModalRowIndex, setFormulaModalRowIndex] = useState(null);
  const [previewHistorySession, setPreviewHistorySession] = useState(null);
  const [confirmClearModal, setConfirmClearModal] = useState(false);
  const [confirmDeleteHistoryId, setConfirmDeleteHistoryId] = useState(null);
  const [toast, setToast] = useState(null);

  // History Filters
  const [historySearch, setHistorySearch] = useState('');
  const [historyDateFilter, setHistoryDateFilter] = useState('all'); // 'all' | 'today' | '7days' | 'custom'
  const [historyCustomDate, setHistoryCustomDate] = useState('');

  // Settings Draft State
  const [settingsDraft, setSettingsDraft] = useState(settings);

  // Refs for keyboard navigation and smooth scroll
  const inputRefs = useRef({});
  const resultsSectionRef = useRef(null);

  // Helper: Show non-blocking Toast notification
  const notify = (message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(timer);
  }, [toast]);

  // Persist history to localStorage whenever it changes
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history));
    } catch (e) {
      console.error('Failed to persist history:', e);
    }
  }, [history]);

  // Evaluate all rows in real-time using high-precision Decimal engine
  const evaluatedRows = useMemo(() => {
    return rows.map((row) => ({
      ...row,
      calc: calculateKjeldahlRow(row, settings.decimalPrecision),
    }));
  }, [rows, settings.decimalPrecision]);

  // Batch Summary Statistics
  const batchStats = useMemo(() => {
    const valid = evaluatedRows.filter((r) => r.calc.isValid);
    const invalid = evaluatedRows.filter((r) => r.calc.status === 'invalid' || r.calc.status === 'incomplete');
    const empty = evaluatedRows.filter((r) => r.calc.status === 'empty');

    if (valid.length === 0) {
      return {
        totalRows: rows.length,
        completedCount: 0,
        invalidCount: invalid.length,
        emptyCount: empty.length,
        average: null,
        min: null,
        max: null,
      };
    }

    const sum = valid.reduce(
      (acc, item) => acc.plus(new ExactDecimal(item.calc.proteinFormatted)),
      new ExactDecimal(0)
    );
    const average = sum
      .dividedBy(valid.length)
      .toFixed(settings.decimalPrecision);

    const minRow = valid.reduce((min, cur) =>
      Number(cur.calc.proteinFormatted) < Number(min.calc.proteinFormatted) ? cur : min
    );
    const maxRow = valid.reduce((max, cur) =>
      Number(cur.calc.proteinFormatted) > Number(max.calc.proteinFormatted) ? cur : max
    );

    return {
      totalRows: rows.length,
      completedCount: valid.length,
      invalidCount: invalid.length,
      emptyCount: empty.length,
      average,
      min: {
        value: minRow.calc.proteinFormatted,
        product: minRow.name || 'Unnamed Product',
      },
      max: {
        value: maxRow.calc.proteinFormatted,
        product: maxRow.name || 'Unnamed Product',
      },
    };
  }, [evaluatedRows, rows.length, settings.decimalPrecision]);

  // ==========================================================================
  // WORKSPACE HANDLERS
  // ==========================================================================

  const handleRowChange = (id, field, value) => {
    setRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    );
  };

  const handleAddRow = () => {
    setRows((prev) => [
      ...prev,
      {
        id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `Product ${prev.length + 1}`,
        mass: '',
        volume: '',
        blank: settings.defaultBlank || '0.190',
        factor: settings.defaultFactor || '6.38',
      },
    ]);
    notify('Added new product row to batch.');
  };

  const handleRemoveRow = (id) => {
    if (rows.length <= 1) {
      notify('At least 1 product row is required in the batch.', 'error');
      return;
    }
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleNewAnalysisSession = () => {
    const newRef = generateReferenceCode(history);
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());

    setReference(newRef);
    setAnalysisDate(now.toISOString().slice(0, 16));
    setBatchNotes('');
    setRows(createEmptyRows(settings));
    setBatchCalculatedAt(null);
    setShowValidationErrors(false);
    setActiveTab('workspace');
    setMobileMenuOpen(false);
    notify(`Started new analysis session (${newRef}).`);
  };

  const handleClearAllConfirmed = () => {
    setRows(createEmptyRows(settings));
    setBatchCalculatedAt(null);
    setShowValidationErrors(false);
    setConfirmClearModal(false);
    notify('Cleared all sample rows to default values.');
  };

  const handleLoadSampleDataset = () => {
    const mapped = SAMPLE_QC_DATASET.map((item, idx) => ({
      id: `sample-${Date.now()}-${idx}`,
      name: item.name,
      mass: item.mass,
      volume: item.volume,
      blank: settings.defaultBlank || item.blank,
      factor: settings.defaultFactor || item.factor,
    }));
    setRows(mapped);
    setShowValidationErrors(false);
    notify('Loaded 8-product Dairy QC reference dataset.');
  };

  const handleCalculateAll = () => {
    setShowValidationErrors(true);
    setBatchCalculatedAt(new Date().toISOString());

    if (batchStats.completedCount === 0) {
      notify('Please enter valid Mass (g) and Volume (mL) for at least one product.', 'error');
      return;
    }

    if (batchStats.invalidCount > 0) {
      notify(
        `Calculated ${batchStats.completedCount} valid products. ${batchStats.invalidCount} row(s) require attention.`,
        'warning'
      );
    } else {
      notify(`Batch calculation complete for all ${batchStats.completedCount} products.`);
    }

    setTimeout(() => {
      resultsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 100);
  };

  const handleSaveToHistory = () => {
    if (batchStats.completedCount === 0) {
      setShowValidationErrors(true);
      notify('Cannot save an empty session. Enter and calculate at least 1 product.', 'error');
      return;
    }

    const sessionRecord = {
      id: `hist-${Date.now()}`,
      reference: reference.trim() || generateReferenceCode(history),
      dateTime: analysisDate ? new Date(analysisDate).toISOString() : new Date().toISOString(),
      labName: settings.labName,
      notes: batchNotes.trim(),
      precision: settings.decimalPrecision,
      rows: rows.map((r) => ({ ...r })), // Deep snapshot so future setting changes never mutate history
    };

    setHistory((prev) => {
      // Replace if exact same reference exists, otherwise prepend
      const existsIdx = prev.findIndex((item) => item.reference === sessionRecord.reference);
      if (existsIdx >= 0) {
        const updated = [...prev];
        updated[existsIdx] = sessionRecord;
        return updated;
      }
      return [sessionRecord, ...prev];
    });

    notify(`Session ${sessionRecord.reference} saved to Analysis History.`);
  };

  // Keyboard navigation handler (ArrowUp, ArrowDown, Enter)
  const handleCellKeyDown = (e, rowIndex, colKey) => {
    const colOrder = ['name', 'mass', 'volume'];
    const colIdx = colOrder.indexOf(colKey);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextRow = Math.min(rows.length - 1, rowIndex + 1);
      inputRefs.current[`${nextRow}-${colKey}`]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevRow = Math.max(0, rowIndex - 1);
      inputRefs.current[`${prevRow}-${colKey}`]?.focus();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (colKey === 'volume') {
        // Jump down to the same column in the next row for rapid lab notebook entry
        const nextRow = Math.min(rows.length - 1, rowIndex + 1);
        inputRefs.current[`${nextRow}-${colKey}`]?.focus();
      } else if (colIdx < colOrder.length - 1) {
        const nextCol = colOrder[colIdx + 1];
        inputRefs.current[`${rowIndex}-${nextCol}`]?.focus();
      }
    }
  };

  // Export current session helpers
  const buildCurrentSessionObject = () => ({
    reference: reference || 'OUR-BATCH',
    dateTime: analysisDate ? new Date(analysisDate).toISOString() : new Date().toISOString(),
    labName: settings.labName,
    notes: batchNotes,
    precision: settings.decimalPrecision,
    rows,
  });

  const handleExportCurrentExcel = () => {
    if (batchStats.completedCount === 0) {
      notify('Calculate at least one product before exporting to Excel.', 'error');
      return;
    }
    try {
      exportSessionToExcel(buildCurrentSessionObject());
      notify('Excel report (.xlsx) downloaded successfully.');
    } catch (err) {
      console.error(err);
      notify('Failed to generate Excel file.', 'error');
    }
  };

  const handleExportCurrentPDF = () => {
    if (batchStats.completedCount === 0) {
      notify('Calculate at least one product before exporting to PDF.', 'error');
      return;
    }
    try {
      exportSessionToPDF(buildCurrentSessionObject());
      notify('Laboratory PDF certificate downloaded successfully.');
    } catch (err) {
      console.error(err);
      notify('Failed to generate PDF report.', 'error');
    }
  };

  // History actions
  const handleReopenHistorySession = (session) => {
    setReference(session.reference);
    const dt = new Date(session.dateTime);
    dt.setMinutes(dt.getMinutes() - dt.getTimezoneOffset());
    setAnalysisDate(dt.toISOString().slice(0, 16));
    setBatchNotes(session.notes || '');
    setRows(session.rows.map((r) => ({ ...r })));
    setBatchCalculatedAt(new Date().toISOString());
    setShowValidationErrors(true);
    setPreviewHistorySession(null);
    setActiveTab('workspace');
    notify(`Loaded session ${session.reference} into active workspace.`);
  };

  const handleDeleteHistoryConfirmed = () => {
    if (!confirmDeleteHistoryId) return;
    setHistory((prev) => prev.filter((item) => item.id !== confirmDeleteHistoryId));
    setConfirmDeleteHistoryId(null);
    notify('Analysis record deleted from history.');
  };

  // Settings save handler
  const handleSaveSettings = (e) => {
    e.preventDefault();
    const cleaned = {
      ...settingsDraft,
      defaultBlank: normalizeNumberString(settingsDraft.defaultBlank) || '0.190',
      defaultFactor: normalizeNumberString(settingsDraft.defaultFactor) || '6.38',
      defaultSampleCount: Math.max(1, Math.min(24, Number(settingsDraft.defaultSampleCount) || 8)),
      decimalPrecision: Number(settingsDraft.decimalPrecision) || 3,
    };
    setSettings(cleaned);
    setSettingsDraft(cleaned);
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(cleaned));
    } catch (err) {
      console.error(err);
    }
    notify('Laboratory configuration saved. Applies to new sessions without altering saved records.');
  };

  // Filtered History list
  const filteredHistory = useMemo(() => {
    return history.filter((session) => {
      // Search by reference or product name
      const q = historySearch.trim().toLowerCase();
      if (q) {
        const refMatch = (session.reference || '').toLowerCase().includes(q);
        const prodMatch = (session.rows || []).some((r) =>
          (r.name || '').toLowerCase().includes(q)
        );
        if (!refMatch && !prodMatch) return false;
      }

      // Date filter
      if (historyDateFilter !== 'all') {
        const itemDate = new Date(session.dateTime);
        const now = new Date();
        if (historyDateFilter === 'today') {
          if (itemDate.toDateString() !== now.toDateString()) return false;
        } else if (historyDateFilter === '7days') {
          const sevenDaysAgo = new Date();
          sevenDaysAgo.setDate(now.getDate() - 7);
          if (itemDate < sevenDaysAgo) return false;
        } else if (historyDateFilter === 'custom' && historyCustomDate) {
          const itemIsoDay = itemDate.toISOString().slice(0, 10);
          if (itemIsoDay !== historyCustomDate) return false;
        }
      }

      return true;
    });
  }, [history, historySearch, historyDateFilter, historyCustomDate]);

  // ==========================================================================
  // RENDER HELPERS
  // ==========================================================================

  const navItems = [
    { id: 'workspace', label: 'Kjeldahl Batch Analysis', icon: FlaskConical, badge: `${rows.length}` },
    { id: 'results', label: 'Results & Reports', icon: ClipboardCheck, badge: batchStats.completedCount > 0 ? `${batchStats.completedCount}` : null },
    { id: 'history', label: 'Analysis History', icon: History, badge: `${history.length}` },
    { id: 'settings', label: 'Settings', icon: SettingsIcon },
  ];

  const inspectedRow =
    formulaModalRowIndex !== null && evaluatedRows[formulaModalRowIndex]
      ? { row: evaluatedRows[formulaModalRowIndex], index: formulaModalRowIndex }
      : null;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-800 flex flex-col lg:flex-row font-sans antialiased">
      {/* ====================================================================
          LEFT SIDEBAR NAVIGATION (DESKTOP) & TOP BAR (MOBILE)
         ==================================================================== */}
      <aside className="hidden lg:flex lg:flex-col lg:w-72 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200/90 z-30">
        {/* Brand Header */}
        <div className="px-6 py-5 border-b border-slate-100">
          <OurikaLabLogo />
        </div>

        {/* Primary CTA: New Analysis */}
        <div className="px-5 pt-5 pb-3">
          <button
            onClick={handleNewAnalysisSession}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#0F172A] hover:bg-[#1E3A8A] text-white font-semibold text-sm shadow-sm transition-all duration-150 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#2DD4BF]" />
            <span>New Analysis Session</span>
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-4 py-3 space-y-1.5 overflow-y-auto">
          <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Laboratory Modules
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 cursor-pointer ${
                  active
                    ? 'bg-teal-50/90 text-[#0F172A] border border-teal-200/80 shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 border border-transparent'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon
                    className={`w-4.5 h-4.5 ${
                      active ? 'text-[#0D9488]' : 'text-slate-400'
                    }`}
                  />
                  <span>{item.label}</span>
                </div>
                {item.badge && (
                  <span
                    className={`text-xs font-mono px-2 py-0.5 rounded-full ${
                      active
                        ? 'bg-[#0D9488] text-white font-semibold'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Active Method Reference Card in Sidebar */}
        <div className="p-4 m-4 rounded-xl bg-slate-50 border border-slate-200/80">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-1.5">
            <Beaker className="w-3.5 h-3.5 text-[#0D9488]" />
            <span>Active Analytical Method</span>
          </div>
          <p className="text-[11px] font-mono text-slate-600 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200/70 leading-relaxed">
            %P = [(V - B) × F × 0.1 × 1.4007] / M
          </p>
          <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
            <span>Blank: <strong className="font-mono text-slate-700">{settings.defaultBlank} mL</strong></span>
            <span>Factor: <strong className="font-mono text-slate-700">{settings.defaultFactor}</strong></span>
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 py-3 flex items-center justify-between">
        <OurikaLabLogo />
        <div className="flex items-center gap-2">
          <button
            onClick={handleNewAnalysisSession}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F172A] text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5 text-[#2DD4BF]" />
            <span>New</span>
          </button>
          <button
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
            aria-label="Toggle Menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-3 space-y-1.5 shadow-lg">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                  active
                    ? 'bg-teal-50 text-[#0F172A] border border-teal-200'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${active ? 'text-[#0D9488]' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </div>
                {item.badge && (
                  <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* ====================================================================
          MAIN CONTENT AREA
         ==================================================================== */}
      <main className="flex-1 lg:pl-72 min-w-0">
        {/* Top Context Banner */}
        <div className="bg-white border-b border-slate-200/80 px-4 sm:px-8 py-4">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <span>{settings.labName}</span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
                <span className="text-[#0D9488] font-semibold">
                  {navItems.find((n) => n.id === activeTab)?.label}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
                {activeTab === 'workspace' && 'Kjeldahl Protein Batch Analysis'}
                {activeTab === 'results' && 'Batch Results & Analytical Reports'}
                {activeTab === 'history' && 'Laboratory Analysis Archive'}
                {activeTab === 'settings' && 'Laboratory & Method Configuration'}
              </h1>
            </div>

            {/* Quick Export & Action Bar */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleExportCurrentExcel}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 transition cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>Export Excel (.xlsx)</span>
              </button>
              <button
                onClick={handleExportCurrentPDF}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-[#1E3A8A] transition cursor-pointer"
              >
                <FileText className="w-4 h-4 text-[#2DD4BF]" />
                <span>Export PDF Report</span>
              </button>
            </div>
          </div>
        </div>

        {/* Page Body Container */}
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-6 space-y-6">
          {/* ================================================================
              VIEW 1: KJELDAHL BATCH ANALYSIS WORKSPACE
             ================================================================ */}
          {activeTab === 'workspace' && (
            <>
              {/* Session Metadata Card */}
              <section className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-[#1E3A8A]">
                      <ClipboardCheck className="w-4.5 h-4.5" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Analytical Batch Session Metadata
                      </h2>
                      <p className="text-xs text-slate-500">
                        Enter sample parameters across all {rows.length} positions or load a QC test batch.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleLoadSampleDataset}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100 transition cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#0D9488]" />
                      <span>Load Sample QC Dataset (8 Products)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearModal(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white text-slate-600 border border-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Clear All</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Analysis Reference
                    </label>
                    <input
                      type="text"
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                      placeholder="OUR-20261208-001"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono font-semibold text-slate-900 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Analysis Reference
                    </label>
                    <input
                      type="text"
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                      placeholder="OUR-20261208-001"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono font-semibold text-slate-900 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Analysis Date & Time
                    </label>
                    <input
                      type="datetime-local"
                      value={analysisDate}
                      onChange={(e) => setAnalysisDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-800 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Batch Notes (Optional)
                    </label>
                    <input
                      type="text"
                      value={batchNotes}
                      onChange={(e) => setBatchNotes(e.target.value)}
                      placeholder="e.g., Digestion block #2, H2SO4 Lot 19B"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-800 bg-slate-50/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
                    />
                  </div>
                </div>
              </section>

              {/* Main 8-Product Kjeldahl Batch Entry Table */}
              <section className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
                {/* Table Header Toolbar */}
                <div className="px-5 py-4 bg-slate-50/80 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-slate-900">
                        Multi-Product Kjeldahl Batch Grid ({rows.length} Positions)
                      </h2>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-teal-100/80 text-teal-900">
                        {batchStats.completedCount} / {rows.length} Valid
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Supports comma (<code className="font-mono">,</code>) or dot (<code className="font-mono">.</code>) decimals. Use <kbd className="px-1.5 py-0.5 text-[10px] bg-white border border-slate-300 rounded">↑</kbd> <kbd className="px-1.5 py-0.5 text-[10px] bg-white border border-slate-300 rounded">↓</kbd> or <kbd className="px-1.5 py-0.5 text-[10px] bg-white border border-slate-300 rounded">Enter</kbd> to navigate rows rapidly.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAddRow}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#0D9488]" />
                      <span>Add Row</span>
                    </button>
                  </div>
                </div>

                {/* Responsive Table Wrapper */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[740px]">
                    <thead>
                      <tr className="bg-[#0F172A] text-white text-xs uppercase tracking-wider">
                        <th className="py-3.5 px-3.5 font-semibold w-14 text-center">#</th>
                        <th className="py-3.5 px-3.5 font-semibold min-w-[220px]">
                          Product Name
                        </th>
                        <th className="py-3.5 px-3.5 font-semibold w-40">
                          Sample Mass <span className="text-teal-300 font-mono">M (g)</span>
                        </th>
                        <th className="py-3.5 px-3.5 font-semibold w-40">
                          Titration Vol <span className="text-teal-300 font-mono">V (mL)</span>
                        </th>
                        <th className="py-3.5 px-4 font-semibold w-40 text-right">
                          Protein (%)
                        </th>
                        <th className="py-3.5 px-3.5 font-semibold w-36 text-center">
                          Status & Details
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-200/80 text-sm">
                      {evaluatedRows.map((row, idx) => {
                        const { calc } = row;
                        const hasError =
                          (calc.status === 'invalid' ||
                            (showValidationErrors && calc.status === 'incomplete'));

                        return (
                          <tr
                            key={row.id}
                            className={`transition-colors ${
                              hasError
                                ? 'bg-rose-50/50'
                                : calc.isValid
                                ? 'bg-white hover:bg-teal-50/20'
                                : 'bg-white hover:bg-slate-50/80'
                            }`}
                          >
                            {/* Position Index */}
                            <td className="py-2.5 px-3.5 text-center font-mono text-xs font-bold text-slate-500">
                              <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-slate-100 text-slate-700">
                                {idx + 1}
                              </span>
                            </td>

                            {/* Editable Product Name */}
                            <td className="py-2.5 px-3">
                              <input
                                ref={(el) => (inputRefs.current[`${idx}-name`] = el)}
                                type="text"
                                value={row.name}
                                onChange={(e) => handleRowChange(row.id, 'name', e.target.value)}
                                onKeyDown={(e) => handleCellKeyDown(e, idx, 'name')}
                                placeholder={`Product ${idx + 1}`}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-900 font-medium bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
                              />
                            </td>

                            {/* Sample Mass M (g) */}
                            <td className="py-2.5 px-3">
                              <input
                                ref={(el) => (inputRefs.current[`${idx}-mass`] = el)}
                                type="text"
                                inputMode="decimal"
                                value={row.mass}
                                onChange={(e) => handleRowChange(row.id, 'mass', e.target.value)}
                                onKeyDown={(e) => handleCellKeyDown(e, idx, 'mass')}
                                placeholder="e.g. 1.0250"
                                className={`w-full px-2.5 py-1.5 rounded-lg border font-mono text-right transition focus:outline-none focus:ring-2 ${
                                  calc.fieldErrors.mass &&
                                  (calc.status === 'invalid' || showValidationErrors)
                                    ? 'border-rose-400 bg-rose-50 text-rose-900 focus:ring-rose-300'
                                    : 'border-slate-200 bg-white text-slate-900 focus:ring-[#0D9488]/30 focus:border-[#0D9488]'
                                }`}
                              />
                            </td>

                            {/* Titration Volume V (mL) */}
                            <td className="py-2.5 px-3">
                              <input
                                ref={(el) => (inputRefs.current[`${idx}-volume`] = el)}
                                type="text"
                                inputMode="decimal"
                                value={row.volume}
                                onChange={(e) => handleRowChange(row.id, 'volume', e.target.value)}
                                onKeyDown={(e) => handleCellKeyDown(e, idx, 'volume')}
                                placeholder="e.g. 4.120"
                                className={`w-full px-2.5 py-1.5 rounded-lg border font-mono text-right transition focus:outline-none focus:ring-2 ${
                                  calc.fieldErrors.volume &&
                                  (calc.status === 'invalid' || showValidationErrors)
                                    ? 'border-rose-400 bg-rose-50 text-rose-900 focus:ring-rose-300'
                                    : 'border-slate-200 bg-white text-slate-900 focus:ring-[#0D9488]/30 focus:border-[#0D9488]'
                                }`}
                              />
                            </td>

                            {/* Calculated Protein Percentage (%) */}
                            <td className="py-2.5 px-4 text-right">
                              {calc.isValid ? (
                                <div className="inline-flex items-baseline justify-end gap-0.5 px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200/80">
                                  <span className="font-mono font-bold text-base text-[#0F766E]">
                                    {calc.proteinFormatted}
                                  </span>
                                  <span className="font-mono text-xs font-semibold text-teal-600">
                                    %
                                  </span>
                                </div>
                              ) : (
                                <span className="font-mono text-slate-300 font-semibold select-none">
                                  —
                                </span>
                              )}
                            </td>

                            {/* Status & Row Controls */}
                            <td className="py-2.5 px-3.5">
                              <div className="flex items-center justify-center gap-1.5">
                                {calc.isValid && (
                                  <span
                                    title="Valid calculation"
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>Ready</span>
                                  </span>
                                )}

                                {calc.status === 'empty' && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-500">
                                    Empty
                                  </span>
                                )}

                                {(calc.status === 'invalid' || calc.status === 'incomplete') && (
                                  <span
                                    title={calc.errorMessage || 'Check inputs'}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800 border border-rose-200 cursor-help"
                                  >
                                    <AlertCircle className="w-3 h-3 shrink-0" />
                                    <span className="truncate max-w-[72px]">
                                      {calc.status === 'incomplete' ? 'Missing' : 'Invalid'}
                                    </span>
                                  </span>
                                )}

                                {/* Formula Step-by-Step Inspection */}
                                <button
                                  type="button"
                                  onClick={() => setFormulaModalRowIndex(idx)}
                                  title="Inspect calculation steps & formula"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#1E3A8A] hover:bg-slate-100 transition cursor-pointer"
                                >
                                  <Info className="w-4 h-4" />
                                </button>

                                {/* Remove Row */}
                                <button
                                  type="button"
                                  onClick={() => handleRemoveRow(row.id)}
                                  title="Remove product row"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Inline Validation Error Banner (if any row has an error) */}
                {evaluatedRows.some(
                  (r) =>
                    r.calc.status === 'invalid' ||
                    (showValidationErrors && r.calc.status === 'incomplete')
                ) && (
                  <div className="px-5 py-3 bg-rose-50 border-t border-rose-200 flex flex-col gap-1">
                    <div className="flex items-center gap-2 text-xs font-bold text-rose-800">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>Input Validation Alerts Detected:</span>
                    </div>
                    <ul className="pl-6 list-disc text-xs text-rose-700 space-y-0.5">
                      {evaluatedRows.map((r, i) => {
                        if (
                          r.calc.status === 'invalid' ||
                          (showValidationErrors && r.calc.status === 'incomplete')
                        ) {
                          return (
                            <li key={r.id}>
                              <strong>
                                Row {i + 1} ({r.name || `Product ${i + 1}`}):
                              </strong>{' '}
                              {r.calc.errorMessage}
                            </li>
                          );
                        }
                        return null;
                      })}
                    </ul>
                  </div>
                )}

                {/* Primary Bottom Action Bar */}
                <div className="px-5 py-4 bg-slate-50 border-t border-slate-200/90 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <HelpCircle className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>
                      Formula: <strong className="font-mono text-slate-700">Protein (%) = [(V - B) × F × 0.1 × 1.4007] / M</strong>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleSaveToHistory}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-white text-slate-800 border border-slate-300 hover:bg-slate-100 transition cursor-pointer"
                    >
                      <Save className="w-4 h-4 text-[#1E3A8A]" />
                      <span>Save Session to History</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleCalculateAll}
                      className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-sm font-bold bg-[#0D9488] hover:bg-[#0F766E] text-white shadow-md shadow-teal-900/15 transition cursor-pointer"
                    >
                      <Calculator className="w-4.5 h-4.5" />
                      <span>Calculate All ({rows.length} Products)</span>
                    </button>
                  </div>
                </div>
              </section>

              {/* ============================================================
                  INTEGRATED RESULTS SUMMARY & EXPORT SECTION
                 ============================================================ */}
              <div ref={resultsSectionRef}>
                <ResultsDashboardSection
                  reference={reference}
                  analysisDate={analysisDate}
                  evaluatedRows={evaluatedRows}
                  batchStats={batchStats}
                  settings={settings}
                  batchCalculatedAt={batchCalculatedAt}
                  onExportExcel={handleExportCurrentExcel}
                  onExportPDF={handleExportCurrentPDF}
                  onSaveHistory={handleSaveToHistory}
                  onInspectRow={(idx) => setFormulaModalRowIndex(idx)}
                />
              </div>
            </>
          )}

          {/* ================================================================
              VIEW 2: DEDICATED RESULTS & REPORT DASHBOARD
             ================================================================ */}
          {activeTab === 'results' && (
            <ResultsDashboardSection
              reference={reference}
              analysisDate={analysisDate}
              evaluatedRows={evaluatedRows}
              batchStats={batchStats}
              settings={settings}
              batchCalculatedAt={batchCalculatedAt}
              onExportExcel={handleExportCurrentExcel}
              onExportPDF={handleExportCurrentPDF}
              onSaveHistory={handleSaveToHistory}
              onInspectRow={(idx) => setFormulaModalRowIndex(idx)}
              onBackToWorkspace={() => setActiveTab('workspace')}
            />
          )}

          {/* ================================================================
              VIEW 3: PERSISTENT ANALYSIS HISTORY
             ================================================================ */}
          {activeTab === 'history' && (
            <section className="space-y-5">
              {/* Filter & Search Toolbar */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={historySearch}
                      onChange={(e) => setHistorySearch(e.target.value)}
                      placeholder="Search by reference (OUR-...), product name, or technician..."
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                      {[
                        { id: 'all', label: 'All Dates' },
                        { id: 'today', label: 'Today' },
                        { id: '7days', label: 'Last 7 Days' },
                        { id: 'custom', label: 'Specific Date' },
                      ].map((f) => (
                        <button
                          key={f.id}
                          onClick={() => setHistoryDateFilter(f.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                            historyDateFilter === f.id
                              ? 'bg-white text-slate-900 shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    {historyDateFilter === 'custom' && (
                      <input
                        type="date"
                        value={historyCustomDate}
                        onChange={(e) => setHistoryCustomDate(e.target.value)}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-800 bg-white"
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* History List */}
              {filteredHistory.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200/90 p-12 text-center">
                  <History className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                  <h3 className="text-base font-bold text-slate-800">
                    No Matching Analysis Records Found
                  </h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                    Save completed batch analyses from the Kjeldahl Workspace to build a permanent, searchable laboratory archive.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {filteredHistory.map((session) => {
                    const prec = session.precision || 3;
                    const evalList = (session.rows || []).map((r) =>
                      calculateKjeldahlRow(r, prec)
                    );
                    const validList = evalList.filter((c) => c.isValid);
                    const avg =
                      validList.length > 0
                        ? validList
                            .reduce(
                              (acc, c) => acc.plus(new ExactDecimal(c.proteinFormatted)),
                              new ExactDecimal(0)
                            )
                            .dividedBy(validList.length)
                            .toFixed(prec)
                        : '—';

                    return (
                      <div
                        key={session.id}
                        className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs hover:border-slate-300 transition"
                      >
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span className="font-mono font-bold text-sm px-2.5 py-1 rounded-lg bg-[#0F172A] text-white">
                                {session.reference}
                              </span>
                              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                                <Calendar className="w-3.5 h-3.5" />
                                {new Date(session.dateTime).toLocaleString('en-GB', {
                                  year: 'numeric',
                                  month: 'short',
                                  day: '2-digit',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                              <span className="text-xs text-slate-400">•</span>
                              <span className="text-xs font-medium text-slate-700">
                                {session.labName || 'OurikaLab QC'}
                              </span>
                            </div>

                            {session.notes && (
                              <p className="text-xs text-slate-500">{session.notes}</p>
                            )}

                            {/* Preview Badges of Products */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              {(session.rows || []).slice(0, 6).map((r, i) => (
                                <span
                                  key={i}
                                  className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium"
                                >
                                  {r.name}
                                </span>
                              ))}
                              {(session.rows || []).length > 6 && (
                                <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-500">
                                  +{session.rows.length - 6} more
                                </span>
                              )}
                            </div>
                          </div>

                          {/* KPI + Actions */}
                          <div className="flex flex-wrap items-center gap-3 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                            <div className="px-3.5 py-2 rounded-xl bg-teal-50/80 border border-teal-200/70 text-right">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-teal-800">
                                Mean Protein ({validList.length}/{session.rows.length})
                              </div>
                              <div className="font-mono font-bold text-base text-[#0F766E]">
                                {avg !== '—' ? `${avg}%` : '—'}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                onClick={() => setPreviewHistorySession(session)}
                                title="View Report Details"
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Inspect</span>
                              </button>

                              <button
                                onClick={() => handleReopenHistorySession(session)}
                                title="Reopen in Kjeldahl Workspace"
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-teal-50 text-teal-800 border border-teal-200 hover:bg-teal-100 transition cursor-pointer"
                              >
                                <ArrowUpRight className="w-3.5 h-3.5" />
                                <span>Reopen</span>
                              </button>

                              <button
                                onClick={() => {
                                  exportSessionToExcel(session);
                                  notify(`Exported ${session.reference} to Excel.`);
                                }}
                                title="Export to Excel (.xlsx)"
                                className="p-2 rounded-lg text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 transition cursor-pointer"
                              >
                                <FileSpreadsheet className="w-4 h-4" />
                              </button>

                              <button
                                onClick={() => {
                                  exportSessionToPDF(session);
                                  notify(`Exported ${session.reference} to PDF.`);
                                }}
                                title="Export to PDF (.pdf)"
                                className="p-2 rounded-lg text-slate-800 bg-slate-100 border border-slate-200 hover:bg-slate-200 transition cursor-pointer"
                              >
                                <FileText className="w-4 h-4" />
                              </button>

                              <button
                                onClick={() => setConfirmDeleteHistoryId(session.id)}
                                title="Delete Record"
                                className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* ================================================================
              VIEW 4: LABORATORY SETTINGS
             ================================================================ */}
          {activeTab === 'settings' && (
            <section className="max-w-3xl">
              <form
                onSubmit={handleSaveSettings}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden"
              >
                <div className="px-6 py-5 border-b border-slate-100 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-[#1E3A8A]">
                    <Sliders className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Analytical Defaults & Laboratory Profile
                    </h2>
                    <p className="text-xs text-slate-500">
                      Changes apply to new analyses and new rows without modifying saved historical reports.
                    </p>
                  </div>
                </div>

                <div className="p-6 space-y-6">
                  {/* Organization Details */}
                  <div className="grid grid-cols-1 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Laboratory Name
                      </label>
                      <input
                        type="text"
                        value={settingsDraft.labName}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, labName: e.target.value })
                        }
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
                      />
                    </div>
                  </div>

                  {/* Chemical & Method Defaults */}
                  <div className="pt-4 border-t border-slate-100">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                      Kjeldahl Method Constants & Batch Defaults
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Default Blank B (mL)
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={settingsDraft.defaultBlank}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              defaultBlank: e.target.value,
                            })
                          }
                          className="w-full px-3.5 py-2 rounded-xl border border-slate-200 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Default Factor F
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={settingsDraft.defaultFactor}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              defaultFactor: e.target.value,
                            })
                          }
                          className="w-full px-3.5 py-2 rounded-xl border border-slate-200 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Default Sample Count
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="24"
                          value={settingsDraft.defaultSampleCount}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              defaultSampleCount: Number(e.target.value),
                            })
                          }
                          className="w-full px-3.5 py-2 rounded-xl border border-slate-200 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Decimal Precision
                        </label>
                        <select
                          value={settingsDraft.decimalPrecision}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              decimalPrecision: Number(e.target.value),
                            })
                          }
                          className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
                        >
                          <option value={2}>2 decimal places (0.00)</option>
                          <option value={3}>3 decimal places (0.000)</option>
                          <option value={4}>4 decimal places (0.0000)</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Report Preferences */}
                  <div className="pt-4 border-t border-slate-100 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Report & Display Preferences
                    </h3>

                    <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 cursor-pointer">
                      <div>
                        <div className="text-sm font-semibold text-slate-800">
                          Show Sample Mass & Titration Volume Columns in Results Summary
                        </div>
                        <div className="text-xs text-slate-500">
                          Displays individual Mass (g) and Volume (mL) values alongside Product and Protein (%).
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={settingsDraft.showDetailedColumnsInSummary}
                        onChange={(e) =>
                          setSettingsDraft({
                            ...settingsDraft,
                            showDetailedColumnsInSummary: e.target.checked,
                          })
                        }
                        className="w-4 h-4 accent-[#0D9488] rounded"
                      />
                    </label>
                  </div>
                </div>

                <div className="px-6 py-4 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setSettingsDraft(DEFAULT_SETTINGS)}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Reset to Factory Defaults
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold bg-[#0F172A] hover:bg-[#1E3A8A] text-white transition cursor-pointer"
                  >
                    <Check className="w-4 h-4 text-[#2DD4BF]" />
                    <span>Save Configuration</span>
                  </button>
                </div>
              </form>
            </section>
          )}
        </div>
      </main>

      {/* ====================================================================
          MODAL 1: STEP-BY-STEP FORMULA & CALCULATION DETAILS INSPECTOR
         ==================================================================== */}
      {inspectedRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden">
            <div className="px-6 py-4 bg-[#0F172A] text-white flex items-center justify-between">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-teal-300">
                  Position #{inspectedRow.index + 1} • Calculation Audit
                </div>
                <h3 className="text-base font-bold">
                  {inspectedRow.row.name || `Product ${inspectedRow.index + 1}`}
                </h3>
              </div>
              <button
                onClick={() => setFormulaModalRowIndex(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {/* Formula Equation Banner */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  Standardized Kjeldahl Formula
                </div>
                <div className="font-mono text-sm font-bold text-[#1E3A8A]">
                  Protein (%) = [(V - B) × F × 0.1 × 1.4007] / M
                </div>
              </div>

              {inspectedRow.row.calc.isValid && inspectedRow.row.calc.details ? (
                <>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl border border-slate-200/80">
                      <span className="text-slate-500 block">Titration Volume (V)</span>
                      <span className="font-mono font-bold text-sm text-slate-900">
                        {inspectedRow.row.calc.details.V} mL
                      </span>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200/80">
                      <span className="text-slate-500 block">Blank Value (B)</span>
                      <span className="font-mono font-bold text-sm text-slate-900">
                        {inspectedRow.row.calc.details.B} mL
                      </span>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200/80">
                      <span className="text-slate-500 block">Sample Mass (M)</span>
                      <span className="font-mono font-bold text-sm text-slate-900">
                        {inspectedRow.row.calc.details.M} g
                      </span>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200/80">
                      <span className="text-slate-500 block">Conversion Factor (F)</span>
                      <span className="font-mono font-bold text-sm text-slate-900">
                        {inspectedRow.row.calc.details.F}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-teal-50/70 border border-teal-200 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-600">1. Net Titration Volume (V - B):</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {inspectedRow.row.calc.details.netVolume} mL
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600">2. Total Kjeldahl Nitrogen (%N):</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {inspectedRow.row.calc.details.nitrogenPercent} %
                      </span>
                    </div>
                    <div className="pt-2 border-t border-teal-200/80 flex justify-between items-baseline">
                      <span className="font-bold text-teal-950">3. Final Crude Protein (%):</span>
                      <span className="font-mono font-bold text-lg text-[#0F766E]">
                        {inspectedRow.row.calc.details.proteinRounded}%
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 pt-1 break-all">
                      = [({inspectedRow.row.calc.details.V} - {inspectedRow.row.calc.details.B}) ×{' '}
                      {inspectedRow.row.calc.details.F} × 0.1 × 1.4007] /{' '}
                      {inspectedRow.row.calc.details.M}
                    </div>
                  </div>
                </>
              ) : (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Calculation Incomplete or Invalid</div>
                    <p className="mt-1">
                      {inspectedRow.row.calc.errorMessage ||
                        'Enter valid positive Sample Mass (M) and Titration Volume (V) to view step-by-step arithmetic.'}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setFormulaModalRowIndex(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL 2: HISTORY SESSION PREVIEW
         ==================================================================== */}
      {previewHistorySession && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-[#0F172A] text-white flex items-center justify-between">
              <div>
                <div className="text-xs font-mono text-teal-300">
                  {previewHistorySession.reference}
                </div>
                <h3 className="text-base font-bold">
                  Archived Kjeldahl Batch Report
                </h3>
              </div>
              <button
                onClick={() => setPreviewHistorySession(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-500 block">Date & Time</span>
                  <strong className="text-slate-900">
                    {new Date(previewHistorySession.dateTime).toLocaleString('en-GB')}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Laboratory</span>
                  <strong className="text-slate-900">{previewHistorySession.labName}</strong>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-semibold">
                    <tr>
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">Product Name</th>
                      <th className="py-2.5 px-3 text-right">Mass (g)</th>
                      <th className="py-2.5 px-3 text-right">Vol (mL)</th>
                      <th className="py-2.5 px-3 text-right">Protein (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {(previewHistorySession.rows || []).map((r, i) => {
                      const c = calculateKjeldahlRow(r, previewHistorySession.precision || 3);
                      return (
                        <tr key={i}>
                          <td className="py-2 px-3 font-mono text-slate-500">{i + 1}</td>
                          <td className="py-2 px-3 font-medium text-slate-900">{r.name}</td>
                          <td className="py-2 px-3 text-right font-mono">{r.mass || '—'}</td>
                          <td className="py-2 px-3 text-right font-mono">{r.volume || '—'}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-[#0F766E]">
                            {c.isValid ? `${c.proteinFormatted}%` : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <button
                onClick={() => handleReopenHistorySession(previewHistorySession)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-teal-50 text-teal-900 border border-teal-200 hover:bg-teal-100 cursor-pointer"
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>Reopen in Workspace</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => exportSessionToExcel(previewHistorySession)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Excel (.xlsx)</span>
                </button>
                <button
                  onClick={() => exportSessionToPDF(previewHistorySession)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>PDF Report</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL 3: CONFIRM CLEAR ALL
         ==================================================================== */}
      {confirmClearModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Clear Current Batch?</h3>
                <p className="text-xs text-slate-500">
                  This will reset all {rows.length} product rows to empty inputs and default blank/factor values.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setConfirmClearModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleClearAllConfirmed}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer"
              >
                Yes, Clear All Rows
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL 4: CONFIRM DELETE HISTORY RECORD
         ==================================================================== */}
      {confirmDeleteHistoryId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Delete Archived Analysis?</h3>
                <p className="text-xs text-slate-500">
                  This action permanently removes the selected analysis session from local storage.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setConfirmDeleteHistoryId(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteHistoryConfirmed}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TOAST NOTIFICATION
         ==================================================================== */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm animate-fade-in">
          <div
            className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold ${
              toast.type === 'error'
                ? 'bg-rose-950 text-white border-rose-800'
                : toast.type === 'warning'
                ? 'bg-amber-950 text-amber-100 border-amber-800'
                : 'bg-[#0F172A] text-white border-slate-700'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#2DD4BF] shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 6. RESULTS DASHBOARD & EXPORT COMPONENT
// ============================================================================

function ResultsDashboardSection({
  reference,
  analysisDate,
  evaluatedRows,
  batchStats,
  settings,
  batchCalculatedAt,
  onExportExcel,
  onExportPDF,
  onSaveHistory,
  onInspectRow,
  onBackToWorkspace,
}) {
  return (
    <section
      className={`bg-white rounded-2xl border shadow-2xs overflow-hidden transition-all ${
        batchCalculatedAt ? 'border-teal-300/90 ring-2 ring-teal-500/10' : 'border-slate-200/90'
      }`}
    >
      {/* Results Header */}
      <div className="px-5 py-4 bg-gradient-to-r from-[#0F172A] to-[#1E3A8A] text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-white/10 text-teal-300">
              {reference}
            </span>
            {batchCalculatedAt && (
              <span className="text-[11px] text-slate-300">
                Updated {new Date(batchCalculatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
            )}
          </div>
          <h2 className="text-lg font-bold mt-1">
            Kjeldahl Batch Results & Statistical Summary
          </h2>
        </div>

        {/* Prominent Export Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          {onBackToWorkspace && (
            <button
              onClick={onBackToWorkspace}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
            >
              ← Edit Batch Data
            </button>
          )}
          <button
            onClick={onExportExcel}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-sm transition cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>EXPORT TO EXCEL (.xlsx)</span>
          </button>
          <button
            onClick={onExportPDF}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-[#14B8A6] hover:bg-[#2DD4BF] text-slate-950 shadow-sm transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>EXPORT TO PDF</span>
          </button>
        </div>
      </div>

      {/* 4 Summary KPI Cards */}
      <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-slate-50/70 border-b border-slate-200/80">
        {/* KPI 1: Completed Analyses */}
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">Completed Analyses</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-mono font-bold text-slate-900">
              {batchStats.completedCount}
            </span>
            <span className="text-xs font-mono text-slate-400">
              / {batchStats.totalRows} products
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {batchStats.invalidCount > 0
              ? `${batchStats.invalidCount} row(s) pending correction`
              : 'All entered rows verified'}
          </div>
        </div>

        {/* KPI 2: Average Protein % */}
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">Average Protein (%)</div>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-2xl font-mono font-bold text-[#0F766E]">
              {batchStats.average !== null ? `${batchStats.average}%` : '—'}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Arithmetic batch mean ({settings.decimalPrecision} dec.)
          </div>
        </div>

        {/* KPI 3: Minimum Protein % */}
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">Minimum Protein (%)</div>
          <div className="mt-1.5">
            <span className="text-2xl font-mono font-bold text-slate-900">
              {batchStats.min ? `${batchStats.min.value}%` : '—'}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-600 truncate" title={batchStats.min?.product}>
            {batchStats.min ? batchStats.min.product : 'Awaiting valid results'}
          </div>
        </div>

        {/* KPI 4: Maximum Protein % */}
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs">
          <div className="text-xs font-semibold text-slate-500">Maximum Protein (%)</div>
          <div className="mt-1.5">
            <span className="text-2xl font-mono font-bold text-[#1E3A8A]">
              {batchStats.max ? `${batchStats.max.value}%` : '—'}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-600 truncate" title={batchStats.max?.product}>
            {batchStats.max ? batchStats.max.product : 'Awaiting valid results'}
          </div>
        </div>
      </div>

      {/* Clean Results Output Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[540px]">
          <thead>
            <tr className="bg-slate-100/90 text-slate-700 text-xs uppercase tracking-wider border-b border-slate-200">
              <th className="py-3 px-4 font-semibold w-14 text-center">#</th>
              <th className="py-3 px-4 font-semibold">Product</th>
              {settings.showDetailedColumnsInSummary && (
                <>
                  <th className="py-3 px-4 font-semibold text-right">Mass (g)</th>
                  <th className="py-3 px-4 font-semibold text-right">Volume (mL)</th>
                </>
              )}
              <th className="py-3 px-5 font-semibold text-right">Protein (%)</th>
              <th className="py-3 px-4 font-semibold text-center w-24">Formula</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80 text-sm">
            {evaluatedRows.map((row, idx) => (
              <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                <td className="py-3 px-4 text-center font-mono text-xs text-slate-500">
                  {idx + 1}
                </td>
                <td className="py-3 px-4 font-semibold text-slate-900">
                  {row.name || `Product ${idx + 1}`}
                </td>
                {settings.showDetailedColumnsInSummary && (
                  <>
                    <td className="py-3 px-4 text-right font-mono text-slate-700">
                      {row.mass ? normalizeNumberString(row.mass) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-700">
                      {row.volume ? normalizeNumberString(row.volume) : '—'}
                    </td>
                  </>
                )}
                <td className="py-3 px-5 text-right">
                  {row.calc.isValid ? (
                    <span className="font-mono font-bold text-base text-[#0F766E]">
                      {row.calc.proteinFormatted}%
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-slate-400">
                      {row.calc.status === 'empty' ? '—' : 'Incomplete'}
                    </span>
                  )}
                </td>
                <td className="py-3 px-4 text-center">
                  <button
                    onClick={() => onInspectRow(idx)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 hover:text-[#1E3A8A] hover:bg-slate-100 transition cursor-pointer"
                  >
                    <Info className="w-3.5 h-3.5" />
                    <span>Details</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Footer Note & Quick Save */}
      <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
        <div>
          Date:{' '}
          <strong className="text-slate-700">
            {analysisDate ? new Date(analysisDate).toLocaleString('en-GB') : '—'}
          </strong>
        </div>
        <button
          onClick={onSaveHistory}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E3A8A] hover:text-[#0D9488] cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          <span>Archive Session to Analysis History</span>
        </button>
      </div>
    </section>
  );
}