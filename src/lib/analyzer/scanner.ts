/**
 * A lightweight structural scanner for Gno source (Go syntax). It does not
 * type-check: it masks comments and string contents (preserving offsets and
 * newlines), then extracts the package clause, imports and top-level
 * declarations with their line numbers and body ranges. Rules run on this
 * structure, so patterns inside comments or strings never match.
 */

export interface ImportSpec {
  path: string;
  alias?: string;
  line: number;
}

export interface Param {
  names: string[];
  type: string;
}

export interface FuncDecl {
  name: string;
  receiver?: string;
  params: Param[];
  results: string;
  line: number;
  /** offsets into the source of the body braces (inclusive) */
  bodyStart: number;
  bodyEnd: number;
  /** masked body text (comments/strings blanked) */
  body: string;
  exported: boolean;
}

export interface VarDecl {
  name: string;
  type?: string;
  init?: string;
  line: number;
  exported: boolean;
}

export interface TypeDecl {
  name: string;
  line: number;
  body: string;
}

export interface ParsedFile {
  path: string;
  source: string;
  /** comments and string contents blanked */
  masked: string;
  /** comments blanked, strings kept */
  code: string;
  packageName?: string;
  imports: ImportSpec[];
  funcs: FuncDecl[];
  vars: VarDecl[];
  types: TypeDecl[];
  lineStarts: number[];
}

/**
 * Replaces comment contents (and, unless keepStrings, string/rune contents)
 * with spaces, keeping newlines and delimiters so offsets are unchanged.
 */
export function mask(src: string, keepStrings = false): string {
  const out = src.split("");
  let i = 0;
  const n = src.length;
  const blank = (from: number, to: number) => {
    for (let k = from; k < to; k++) if (out[k] !== "\n") out[k] = " ";
  };
  while (i < n) {
    const c = src[i];
    if (c === "/" && src[i + 1] === "/") {
      const end = src.indexOf("\n", i);
      const stop = end === -1 ? n : end;
      blank(i, stop);
      i = stop;
    } else if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      const stop = end === -1 ? n : end + 2;
      blank(i, stop);
      i = stop;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== "\n") {
        if (src[j] === "\\") j++;
        j++;
      }
      if (!keepStrings) blank(i + 1, Math.min(j, n));
      i = j + 1;
    } else if (c === "`") {
      const end = src.indexOf("`", i + 1);
      const stop = end === -1 ? n : end;
      if (!keepStrings) blank(i + 1, stop);
      i = stop + 1;
    } else {
      i++;
    }
  }
  return out.join("");
}

function lineStartsOf(src: string): number[] {
  const starts = [0];
  for (let i = 0; i < src.length; i++) if (src[i] === "\n") starts.push(i + 1);
  return starts;
}

export function lineAt(lineStarts: number[], offset: number): number {
  let lo = 0;
  let hi = lineStarts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (lineStarts[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

/** Index of the bracket matching the one at `open`, or -1. */
export function matchBracket(text: string, open: number): number {
  const pairs: Record<string, string> = { "(": ")", "{": "}", "[": "]" };
  const o = text[open];
  const c = pairs[o];
  if (!c) return -1;
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === o) depth++;
    else if (text[i] === c) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** Splits on commas at nesting depth zero. */
export function splitTopLevel(s: string, sep = ","): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if ("([{".includes(ch)) depth++;
    else if (")]}".includes(ch)) depth--;
    if (ch === sep && depth === 0) {
      parts.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) parts.push(cur);
  return parts.map((p) => p.trim()).filter(Boolean);
}

/** Parses a Go parameter list body ("a, b int, c string") into groups. */
export function parseParams(list: string): Param[] {
  const items = splitTopLevel(list);
  const params: Param[] = [];
  let pendingNames: string[] = [];
  for (const item of items) {
    const m = /^([A-Za-z_]\w*)\s+(.+)$/s.exec(item);
    if (m && !/^(func|map|chan|struct|interface)\b/.test(item)) {
      params.push({ names: [...pendingNames, m[1]], type: m[2].trim() });
      pendingNames = [];
    } else if (/^[A-Za-z_]\w*$/.test(item)) {
      pendingNames.push(item);
    } else {
      // unnamed parameter (type only)
      params.push({ names: [], type: item });
    }
  }
  // Names without a following type are actually unnamed types (e.g. "int, string").
  for (const t of pendingNames) params.push({ names: [], type: t });
  return params;
}

const IDENT = /[A-Za-z_]\w*/y;

export function parseFile(path: string, source: string): ParsedFile {
  const masked = mask(source);
  const code = mask(source, true);
  const lineStarts = lineStartsOf(source);
  const file: ParsedFile = { path, source, masked, code, imports: [], funcs: [], vars: [], types: [], lineStarts };

  const pkg = /^\s*package\s+([A-Za-z_]\w*)/m.exec(masked);
  if (pkg) file.packageName = pkg[1];

  let i = 0;
  const n = masked.length;
  let depth = 0;
  while (i < n) {
    const ch = masked[i];
    if (ch === "{" || ch === "(" || ch === "[") {
      depth++;
      i++;
      continue;
    }
    if (ch === "}" || ch === ")" || ch === "]") {
      depth--;
      i++;
      continue;
    }
    // Only consider keywords at the start of a line at top level.
    const atLineStart = i === 0 || masked[i - 1] === "\n";
    if (depth !== 0 || !atLineStart) {
      i++;
      continue;
    }
    IDENT.lastIndex = i;
    const kw = IDENT.exec(masked)?.[0];
    if (kw === "import") {
      i = parseImports(file, i + kw.length);
    } else if (kw === "func") {
      i = parseFunc(file, i);
    } else if (kw === "var") {
      i = parseVars(file, i + kw.length);
    } else if (kw === "type") {
      i = parseTypes(file, i + kw.length);
    } else {
      i++;
    }
  }
  return file;
}

function skipSpace(text: string, i: number): number {
  while (i < text.length && /\s/.test(text[i])) i++;
  return i;
}

function parseImports(file: ParsedFile, i: number): number {
  const { masked, source, lineStarts } = file;
  i = skipSpace(masked, i);
  const readSpec = (from: number, to: number) => {
    const re = /(?:([A-Za-z_.]\w*)\s+)?"([^"\n]*)"/g;
    const segment = masked.slice(from, to);
    let m: RegExpExecArray | null;
    while ((m = re.exec(segment))) {
      const start = from + m.index + m[0].indexOf('"');
      const end = source.indexOf('"', start + 1);
      file.imports.push({
        path: source.slice(start + 1, end),
        alias: m[1],
        line: lineAt(lineStarts, start),
      });
    }
  };
  if (masked[i] === "(") {
    const close = matchBracket(masked, i);
    const end = close === -1 ? masked.length : close;
    readSpec(i + 1, end);
    return end + 1;
  }
  const eol = masked.indexOf("\n", i);
  const end = eol === -1 ? masked.length : eol;
  readSpec(i, end);
  return end;
}

function parseFunc(file: ParsedFile, start: number): number {
  const { masked, source, lineStarts } = file;
  let i = skipSpace(masked, start + 4);
  let receiver: string | undefined;
  if (masked[i] === "(") {
    const close = matchBracket(masked, i);
    if (close === -1) return start + 4;
    receiver = source.slice(i + 1, close).trim();
    i = skipSpace(masked, close + 1);
  }
  IDENT.lastIndex = i;
  const name = IDENT.exec(masked)?.[0];
  if (!name) return start + 4;
  i = skipSpace(masked, i + name.length);
  // generic type params are not supported by Gno; skip if present anyway
  if (masked[i] === "[") {
    const close = matchBracket(masked, i);
    if (close !== -1) i = skipSpace(masked, close + 1);
  }
  if (masked[i] !== "(") return i;
  const pClose = matchBracket(masked, i);
  if (pClose === -1) return i;
  const params = parseParams(source.slice(i + 1, pClose));
  // results run until the body's opening brace at depth zero
  let j = pClose + 1;
  let depth = 0;
  while (j < masked.length) {
    const c = masked[j];
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === "{" && depth === 0) break;
    else if (c === "\n" && depth === 0) break; // function declaration without body
    j++;
  }
  const results = source.slice(pClose + 1, j).trim();
  if (masked[j] !== "{") return j;
  const bodyEnd = matchBracket(masked, j);
  if (bodyEnd === -1) return j + 1;
  file.funcs.push({
    name,
    receiver,
    params,
    results,
    line: lineAt(lineStarts, start),
    bodyStart: j,
    bodyEnd,
    body: masked.slice(j, bodyEnd + 1),
    exported: /^[A-Z]/.test(name),
  });
  return bodyEnd + 1;
}

function parseVarSpec(file: ParsedFile, text: string, offset: number) {
  // "a, b = x, y" | "a T" | "a T = x" | "a = x"
  const eq = (() => {
    let depth = 0;
    for (let k = 0; k < text.length; k++) {
      const c = text[k];
      if ("([{".includes(c)) depth++;
      else if (")]}".includes(c)) depth--;
      else if (c === "=" && depth === 0 && text[k + 1] !== "=" && text[k - 1] !== "!" && text[k - 1] !== "<" && text[k - 1] !== ">") return k;
    }
    return -1;
  })();
  const lhs = eq === -1 ? text : text.slice(0, eq);
  const init = eq === -1 ? undefined : text.slice(eq + 1).trim();
  const m = /^\s*([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s*(.*)$/s.exec(lhs);
  if (!m) return;
  const names = m[1].split(",").map((s) => s.trim());
  const type = m[2].trim() || undefined;
  const inits = init ? splitTopLevel(init) : [];
  names.forEach((name, idx) => {
    if (name === "_") return;
    file.vars.push({
      name,
      type,
      init: inits[idx] ?? (inits.length === 1 ? inits[0] : undefined),
      line: lineAt(file.lineStarts, offset),
      exported: /^[A-Z]/.test(name),
    });
  });
}

function parseVars(file: ParsedFile, i: number): number {
  const { masked } = file;
  i = skipSpace(masked, i);
  if (masked[i] === "(") {
    const close = matchBracket(masked, i);
    const end = close === -1 ? masked.length : close;
    // split specs by newlines at depth zero
    let depth = 0;
    let specStart = i + 1;
    for (let k = i + 1; k <= end; k++) {
      const c = masked[k];
      if ("([{".includes(c)) depth++;
      else if (")]}".includes(c) && k !== end) depth--;
      if ((c === "\n" && depth === 0) || k === end) {
        const spec = file.code.slice(specStart, k);
        if (spec.trim()) {
          const lead = spec.length - spec.trimStart().length;
          parseVarSpec(file, file.code.slice(specStart, k), specStart + lead);
        }
        specStart = k + 1;
      }
    }
    return end + 1;
  }
  // single spec, may span lines while brackets are open
  let k = i;
  let depth = 0;
  while (k < masked.length) {
    const c = masked[k];
    if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) depth--;
    else if (c === "\n" && depth === 0) break;
    k++;
  }
  parseVarSpec(file, file.code.slice(i, k), i);
  return k;
}

function parseTypes(file: ParsedFile, i: number): number {
  const { masked, source, lineStarts } = file;
  i = skipSpace(masked, i);
  const one = (from: number): number => {
    IDENT.lastIndex = from;
    const name = IDENT.exec(masked)?.[0];
    if (!name) return from + 1;
    let k = from + name.length;
    let depth = 0;
    const bodyStart = k;
    while (k < masked.length) {
      const c = masked[k];
      if (c === "{") {
        const close = matchBracket(masked, k);
        k = close === -1 ? masked.length : close + 1;
        continue;
      }
      if ("([".includes(c)) depth++;
      else if (")]".includes(c)) {
        if (depth === 0) break;
        depth--;
      } else if (c === "\n" && depth === 0) break;
      k++;
    }
    file.types.push({ name, line: lineAt(lineStarts, from), body: source.slice(bodyStart, k) });
    return k;
  };
  if (masked[i] === "(") {
    const close = matchBracket(masked, i);
    const end = close === -1 ? masked.length : close;
    let k = skipSpace(masked, i + 1);
    while (k < end) {
      k = one(k);
      k = skipSpace(masked, k);
    }
    return end + 1;
  }
  return one(i);
}
