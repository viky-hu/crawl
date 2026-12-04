export interface MaskedLineSplit {
  lines: HTMLSpanElement[];
  revert: () => void;
}

interface TextEntry {
  node: Text;
  ancestors: HTMLElement[];
}

interface LineRun {
  text: string;
  ancestors: HTMLElement[];
}

interface VisualLine {
  anchorCy: number;
  anchorHeight: number;
  runs: LineRun[];
}

interface GraphemeSlice {
  segment: string;
  start: number;
  end: number;
}

function getGraphemeSlices(text: string): GraphemeSlice[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter("zh-CN", { granularity: "grapheme" });
    const slices: GraphemeSlice[] = [];
    for (const part of segmenter.segment(text)) {
      slices.push({
        segment: part.segment,
        start: part.index,
        end: part.index + part.segment.length,
      });
    }
    return slices;
  }

  const slices: GraphemeSlice[] = [];
  let offset = 0;
  for (const ch of text) {
    slices.push({ segment: ch, start: offset, end: offset + ch.length });
    offset += ch.length;
  }
  return slices;
}

function sameAncestors(a: HTMLElement[], b: HTMLElement[]): boolean {
  return a.length === b.length && a.every((el, idx) => el === b[idx]);
}

function appendSegment(
  line: VisualLine,
  text: string,
  ancestors: HTMLElement[]
): void {
  const prevRun = line.runs[line.runs.length - 1];
  if (prevRun && sameAncestors(prevRun.ancestors, ancestors)) {
    prevRun.text += text;
  } else {
    line.runs.push({ text, ancestors });
  }
}

/**
 * Splits an element into masked visual lines using native browser Range rects
 * measured on the unmodified DOM. Unlike space-delimited word splitting, this
 * preserves exact CJK line breaks, kinsoku punctuation rules, and mixed-font
 * inline spans with zero reflow when reverted.
 */
export function splitVisualLinesWithMask(
  element: HTMLElement
): MaskedLineSplit {
  const originalHTML = element.innerHTML;
  const originalAriaLabel = element.getAttribute("aria-label");
  const originalAriaHidden = element.getAttribute("aria-hidden");
  const fullText = (element.textContent || "").replace(/\s+/g, " ").trim();
  let reverted = false;

  const revert = () => {
    if (reverted) return;
    reverted = true;
    element.innerHTML = originalHTML;
    if (originalAriaLabel !== null) {
      element.setAttribute("aria-label", originalAriaLabel);
    } else {
      element.removeAttribute("aria-label");
    }
    if (originalAriaHidden !== null) {
      element.setAttribute("aria-hidden", originalAriaHidden);
    } else {
      element.removeAttribute("aria-hidden");
    }
  };

  const textEntries: TextEntry[] = [];
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode();
  while (current) {
    const textNode = current as Text;
    if (textNode.data.length > 0) {
      const ancestors: HTMLElement[] = [];
      let parent = textNode.parentElement;
      while (parent && parent !== element) {
        ancestors.unshift(parent);
        parent = parent.parentElement;
      }
      textEntries.push({ node: textNode, ancestors });
    }
    current = walker.nextNode();
  }

  const range = document.createRange();
  const visualLines: VisualLine[] = [];

  for (const { node, ancestors } of textEntries) {
    const slices = getGraphemeSlices(node.data);
    for (const { segment, start, end } of slices) {
      const isWhitespace = /^\s+$/.test(segment);
      range.setStart(node, start);
      range.setEnd(node, end);
      const rects = range.getClientRects();

      let rect: DOMRect | null = null;
      for (let i = 0; i < rects.length; i += 1) {
        const candidate = rects[i];
        if (candidate.height > 0 && (!isWhitespace || candidate.width > 0)) {
          rect = candidate;
          break;
        }
      }

      if (!rect) {
        continue;
      }

      const rectCy = (rect.top + rect.bottom) / 2;
      const currentLine = visualLines[visualLines.length - 1];
      const belongsToCurrentLine =
        currentLine !== undefined &&
        Math.abs(rectCy - currentLine.anchorCy) <=
          Math.max(rect.height, currentLine.anchorHeight) * 0.55;

      if (belongsToCurrentLine) {
        appendSegment(currentLine, isWhitespace ? " " : segment, ancestors);
      } else {
        if (isWhitespace) {
          continue;
        }
        visualLines.push({
          anchorCy: rectCy,
          anchorHeight: rect.height,
          runs: [{ text: segment, ancestors }],
        });
      }
    }
  }

  if (visualLines.length === 0) {
    const maskEl = document.createElement("span");
    maskEl.style.display = "block";
    maskEl.style.overflow = "clip";
    maskEl.setAttribute("aria-hidden", "true");

    const lineEl = document.createElement("span");
    lineEl.style.display = "block";
    lineEl.style.position = "relative";
    while (element.firstChild) {
      lineEl.appendChild(element.firstChild);
    }
    maskEl.appendChild(lineEl);
    element.appendChild(maskEl);
    if (fullText) {
      element.setAttribute("aria-label", fullText);
    }
    return { lines: [lineEl], revert };
  }

  const fragment = document.createDocumentFragment();
  const lineElements: HTMLSpanElement[] = [];

  for (const line of visualLines) {
    const maskEl = document.createElement("span");
    maskEl.style.display = "block";
    maskEl.style.overflow = "clip";
    maskEl.setAttribute("aria-hidden", "true");

    const lineEl = document.createElement("span");
    lineEl.style.display = "block";
    lineEl.style.position = "relative";

    for (let r = 0; r < line.runs.length; r += 1) {
      const run = line.runs[r];
      const isLastRun = r === line.runs.length - 1;
      const text = isLastRun ? run.text.replace(/\s+$/, "") : run.text;
      if (!text) continue;

      if (run.ancestors.length === 0) {
        lineEl.appendChild(document.createTextNode(text));
      } else {
        let outer: HTMLElement | null = null;
        let inner: HTMLElement | null = null;
        for (const ancestor of run.ancestors) {
          const clone = ancestor.cloneNode(false) as HTMLElement;
          if (!outer) {
            outer = clone;
            inner = clone;
          } else {
            inner!.appendChild(clone);
            inner = clone;
          }
        }
        inner!.appendChild(document.createTextNode(text));
        lineEl.appendChild(outer!);
      }
    }

    maskEl.appendChild(lineEl);
    fragment.appendChild(maskEl);
    lineElements.push(lineEl);
  }

  element.replaceChildren(fragment);
  if (fullText) {
    element.setAttribute("aria-label", fullText);
  }

  return { lines: lineElements, revert };
}
