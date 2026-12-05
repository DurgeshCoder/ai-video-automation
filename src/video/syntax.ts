export type SyntaxTokenKind =
  | "comment"
  | "string"
  | "keyword"
  | "number"
  | "plain";

export type SyntaxToken = {
  text: string;
  kind: SyntaxTokenKind;
};

const TOKEN_PATTERN =
  /(\/\/.*$|#.*$|--\s.*$|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`|\b(?:const|let|var|async|await|function|return|if|else|elif|for|while|import|from|export|default|def|class|try|except|catch|finally|with|as|new|type|interface|struct|func|package|defer|go|SELECT|FROM|WHERE|INSERT|INTO|VALUES|UPDATE|SET|GET|DEL|EXPIRE|TTL|true|false|null|undefined|None|nil|True|False)\b|\b\d+(?:\.\d+)?\b)/g;

const KEYWORD_PATTERN =
  /^(?:const|let|var|async|await|function|return|if|else|elif|for|while|import|from|export|default|def|class|try|except|catch|finally|with|as|new|type|interface|struct|func|package|defer|go|SELECT|FROM|WHERE|INSERT|INTO|VALUES|UPDATE|SET|GET|DEL|EXPIRE|TTL|true|false|null|undefined|None|nil|True|False)$/;

export function tokenizeCodeLine(line: string): SyntaxToken[] {
  const tokens: SyntaxToken[] = [];
  let cursor = 0;
  for (const match of line.matchAll(TOKEN_PATTERN)) {
    const index = match.index ?? 0;
    if (index > cursor) {
      tokens.push({ text: line.slice(cursor, index), kind: "plain" });
    }
    const text = match[0];
    let kind: SyntaxTokenKind = "plain";
    if (
      text.startsWith("//") ||
      text.startsWith("#") ||
      text.startsWith("-- ")
    ) {
      kind = "comment";
    } else if (
      text.startsWith("'") ||
      text.startsWith('"') ||
      text.startsWith("`")
    ) {
      kind = "string";
    } else if (KEYWORD_PATTERN.test(text)) {
      kind = "keyword";
    } else if (/^\d/.test(text)) {
      kind = "number";
    }
    tokens.push({ text, kind });
    cursor = index + text.length;
  }
  if (cursor < line.length) {
    tokens.push({ text: line.slice(cursor), kind: "plain" });
  }
  return tokens.length ? tokens : [{ text: line, kind: "plain" }];
}
