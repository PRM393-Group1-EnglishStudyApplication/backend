export interface ExplanationContent {
  why_wrong: string;
  why_correct: string;
  tip: string;
}

// LLM doi khi boc JSON trong markdown code fence (```json ... ``` hoac ``` ... ```)
function stripCodeFence(raw: string): string {
  const fenceMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return fenceMatch ? fenceMatch[1]!.trim() : raw.trim();
}

// Trich khoi {...} dau tien can bang ngoac, bo qua ngoac nam trong chuoi "..."
function extractFirstJsonObject(raw: string): string | null {
  const start = raw.indexOf('{');
  if (start === -1) {
    return null;
  }

  let depth = 0;
  let inString = false;
  let escapeNext = false;

  for (let i = start; i < raw.length; i += 1) {
    const char = raw[i];

    if (escapeNext) {
      escapeNext = false;
      continue;
    }
    if (char === '\\') {
      escapeNext = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      continue;
    }
    if (inString) {
      continue;
    }
    if (char === '{') {
      depth += 1;
    } else if (char === '}') {
      depth -= 1;
      if (depth === 0) {
        return raw.slice(start, i + 1);
      }
    }
  }

  return null;
}

function toStringField(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

// Parse phan hoi tu LLM thanh { why_wrong, why_correct, tip } (FR-4).
// Ham thuan -> unit test duoc (khong goi mang/DB).
// - Boc trong code fence hoac kem text thua -> strip fence + trich block {...} dau tien truoc khi parse.
// - Khong parse duoc du la JSON -> fallback dua toan bo text goc vao why_correct, 2 truong con lai rong.
export function parseExplanationResponse(raw: string): ExplanationContent {
  const stripped = stripCodeFence(raw);
  const candidate = extractFirstJsonObject(stripped) ?? stripped;

  try {
    const parsed = JSON.parse(candidate) as Record<string, unknown>;
    return {
      why_wrong: toStringField(parsed.why_wrong),
      why_correct: toStringField(parsed.why_correct),
      tip: toStringField(parsed.tip),
    };
  } catch {
    return { why_wrong: '', why_correct: raw.trim(), tip: '' };
  }
}
