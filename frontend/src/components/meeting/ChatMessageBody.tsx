import React from "react";

const INLINE_TOKEN = /(\*\*[^*]+\*\*|~~[^~]+~~|`[^`]+`|\*[^*]+\*|https?:\/\/[^\s]+)/g;

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  return text.split(INLINE_TOKEN).filter(Boolean).map((token, index) => {
    const key = `${keyPrefix}-${index}`;
    if (token.startsWith("**") && token.endsWith("**")) {
      return <strong key={key}>{renderInline(token.slice(2, -2), key)}</strong>;
    }
    if (token.startsWith("~~") && token.endsWith("~~")) {
      return <s key={key}>{renderInline(token.slice(2, -2), key)}</s>;
    }
    if (token.startsWith("*") && token.endsWith("*")) {
      return <em key={key}>{renderInline(token.slice(1, -1), key)}</em>;
    }
    if (token.startsWith("`") && token.endsWith("`")) {
      return <code key={key}>{token.slice(1, -1)}</code>;
    }
    if (/^https?:\/\//i.test(token)) {
      const cleanUrl = token.replace(/[),.!?]+$/, "");
      let safeHref: string | null = null;
      try {
        const parsed = new URL(cleanUrl);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") safeHref = parsed.href;
      } catch {
        safeHref = null;
      }
      const trailing = token.slice(cleanUrl.length);
      return safeHref ? (
        <React.Fragment key={key}>
          <a href={safeHref} target="_blank" rel="noopener noreferrer">{cleanUrl}</a>{trailing}
        </React.Fragment>
      ) : token;
    }
    return token;
  });
}

export function ChatMessageBody({ body }: { body: string }) {
  return <>{body.split("\n").map((line, index) => (
    <React.Fragment key={index}>
      {index > 0 && <br />}
      {renderInline(line, `line-${index}`)}
    </React.Fragment>
  ))}</>;
}
